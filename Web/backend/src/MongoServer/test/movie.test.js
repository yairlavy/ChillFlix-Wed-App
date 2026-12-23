const test = require('node:test');
const assert = require('node:assert');
const { ObjectId } = require('mongoose').Types;
const categoryService = require('../services/category');
const movieService = require('../services/movie');
const { getAllPromotedCategories } = require('../controllers/movie');

test('the home page leaves out movies the user already watched', async (t) => {
  const [seen, fresh] = [new ObjectId(), new ObjectId()];
  t.mock.method(categoryService, 'getAllPromotedCategories', async () => [{ name: 'Drama' }]);
  t.mock.method(movieService, 'findMovieBasedOnKey', async () => ({ movieList: [{ _id: seen }, { _id: fresh }] }));
  let body;
  const res = { status: () => res, json: (b) => { body = b; } };
  // a separate ObjectId object with the same value, as Mongo returns it
  await getAllPromotedCategories({ user: { watchlist: new Map([['1', new ObjectId(seen.toString())]]) } }, res);
  assert.deepStrictEqual(body.categoriesWithMovies[0].movieList.map((m) => m._id), [fresh]);
});
