// Runs without a database: only User.findOne / save are replaced.
process.env.JWT_SECRET = 'x'.repeat(32);
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/user');
const users = require('../services/user');
const { hashPassword, verifyPassword } = require('../services/password');

const account = (extra = {}) => new User({
  name: 'Dana', email: 'd@example.com', username: 'dana', short_id: 7, password: hashPassword('correct horse'), ...extra,
});

const serve = async (t, path, router) => {
  const app = express().use(express.json()).use(path, router);
  const server = http.createServer(app).listen(0);
  t.after(() => server.close());
  await new Promise((r) => server.once('listening', r));
  return `http://127.0.0.1:${server.address().port}${path}`;
};

const bearer = (user) => ({ authorization: `Bearer ${jwt.sign({ id: user.id }, process.env.JWT_SECRET)}` });

test('sign-up and profile edits cannot set isAdmin', () => {
  const picked = users.pickEditable({ name: 'a', password: 'long enough', isAdmin: true, short_id: 1, watchlist: {} });
  assert.deepStrictEqual(Object.keys(picked), ['name', 'password']);
  assert.ok(verifyPassword('long enough', picked.password));
});

test('a query operator is refused at login', async (t) => {
  t.mock.method(User, 'findOne', async () => account());
  const url = await serve(t, '/tokens', require('../routes/tokens'));
  const post = (body) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  assert.strictEqual((await post({ username: { $ne: null }, password: { $ne: null } })).status, 400);
  assert.strictEqual((await post({ username: 'dana', password: 'wrong' })).status, 401);
  assert.strictEqual((await post({ username: 'dana', password: 'correct horse' })).status, 200);
});

test('an old plain-text password still signs in once and is then hashed', async (t) => {
  const old = account({ password: 'old password' });
  t.mock.method(User, 'findOne', async () => old);
  t.mock.method(old, 'save', async () => old);
  assert.ok(await users.findUserByUsernameAndPassword('dana', 'old password'));
  assert.match(old.password, /^scrypt\$/);
  assert.ok(await users.findUserByUsernameAndPassword('dana', 'old password'));
});

test('a user cannot read another user, and no response holds the password', async (t) => {
  const [me, other] = [account(), account({ username: 'other' })];
  t.mock.method(User, 'findById', async (id) => (id === me.id ? me : other));
  const url = await serve(t, '/users', require('../routes/user'));
  assert.strictEqual((await fetch(`${url}/${other.id}`, { headers: bearer(me) })).status, 403);
  const own = await (await fetch(`${url}/${me.id}`, { headers: bearer(me) })).json();
  assert.strictEqual(own.username, 'dana');
  assert.ok(!('password' in own));
});

test('an HTML file is refused as an avatar, and movie files need an admin', async (t) => {
  const me = account();
  t.mock.method(User, 'findById', async () => me);
  const url = await serve(t, '/upload', require('../routes/upload'));
  const send = (path, type, name) => {
    const form = new FormData();
    form.append(path === 'avatars' ? 'file' : 'poster_path', new Blob(['<script>1</script>'], { type }), name);
    return fetch(`${url}/${path}`, { method: 'POST', headers: bearer(me), body: form });
  };
  assert.strictEqual((await send('avatars', 'text/html', 'x.html')).status, 400);
  assert.strictEqual((await send('movieAsset', 'image/png', 'x.png')).status, 403);
  const ok = await send('avatars', 'image/png', 'x.html');
  const { storageName } = await ok.json();
  t.after(() => require('node:fs').rmSync(require('node:path').join(__dirname, '../Assets/avatars', storageName)));
  assert.match(storageName, /\.png$/);
});
