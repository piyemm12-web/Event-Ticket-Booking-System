const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const {
  signToken,
  authenticateToken,
  validateCredentials,
} = require('../middleware/auth');

const router = express.Router();
const SALT_ROUNDS = 10;

// In-memory user store keyed by username (replace with a database in production).
const users = new Map();

router.post('/register', validateCredentials, async (req, res) => {
  const { username, password } = req.body;

  if (users.has(username)) {
    return res.status(409).json({ error: 'Username already exists' });
  }

  try {
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const user = {
      id: crypto.randomUUID(),
      username,
      passwordHash,
    };
    users.set(username, user);

    return res.status(201).json({
      message: 'User registered successfully',
      user: { id: user.id, username: user.username },
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to register user' });
  }
});

router.post('/login', validateCredentials, async (req, res) => {
  const { username, password } = req.body;
  const user = users.get(username);

  try {
    const isValid = user ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const token = signToken({ id: user.id, username: user.username });
    return res.json({
      token,
      user: { id: user.id, username: user.username },
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to authenticate user' });
  }
});

router.get('/me', authenticateToken, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
