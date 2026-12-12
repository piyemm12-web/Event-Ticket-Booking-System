const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-production';
const TOKEN_EXPIRY = process.env.JWT_EXPIRES_IN || '1h';

/**
 * Signs a JWT payload with the configured secret and expiry.
 * @param {object} payload
 * @returns {string}
 */
function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: TOKEN_EXPIRY });
}

/**
 * Verifies the Bearer token in the Authorization header and attaches `req.user`.
 */
function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : null;

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    return next();
  } catch (err) {
    return res.status(403).json({ error: 'Invalid or expired token' });
  }
}

/**
 * Validates that `username` and `password` in the request body are non-empty strings.
 */
function validateCredentials(req, res, next) {
  const { username, password } = req.body || {};

  if (typeof username !== 'string' || username.trim().length === 0) {
    return res.status(400).json({ error: 'Username must be a non-empty string' });
  }
  if (typeof password !== 'string' || password.length === 0) {
    return res.status(400).json({ error: 'Password must be a non-empty string' });
  }

  req.body.username = username.trim();
  return next();
}

module.exports = {
  signToken,
  authenticateToken,
  validateCredentials,
};
