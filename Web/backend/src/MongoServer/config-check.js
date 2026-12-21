// The signing key must come from the environment: a key in a public repo lets anyone sign an admin token.
const jwtSecret = process.env.JWT_SECRET;

if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error('JWT_SECRET is missing or shorter than 32 characters. See "Environment Variables" in README.md');
}

module.exports = { jwtSecret };
