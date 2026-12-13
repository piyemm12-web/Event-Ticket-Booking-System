const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const db = require('../express-sqlite/database/db'); //Import database
const {
  signToken,
  authenticateToken,
  validateCredentials,
} = require('../middleware/auth');

const router = express.Router();
const SALT_ROUNDS = 10;

// Register

router.post('/register', validateCredentials, async (req, res) => {
  const { username, password } = req.body;

  try {
    //check whether username already exists
    const existingUser = db.prepare(
      'SELECT id FROM users WHERE username = ?'
    ).get(username);

    if (existingUser) {
      return res.status(409).json({
        error: 'Username already exists'
      });
    }

    //Hash Passwords
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    //Generate UUID
    const id = crypto.randomUUID()
    
    //Inserting user into SQLite
    db.prepare(`
            INSERT INTO users (id, username, password_hash)
            VALUES (?, ?, ?)
        `).run(id, username, passwordHash);

    return res.status(201).json({
      message: 'User registered successfully',
      user: {
        id,
        username
      }
    });
  } catch (err) {
    //Handle duplicate username, including concurrent requests

    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({
        error: 'Username already exists'
      });
    }

    console.error('Registration error:', err);

    return res.status(500).json({
      error: 'Failed to register user'
    });
  }
});

//Login
router.post('/login', validateCredentials, async (req, res) => {
  const { username, password } = req.body;
    try {
        // Find user in SQLite
        const user = db.prepare(`
            SELECT id, username, password_hash, role
            FROM users
            WHERE username = ?
        `).get(username);

        // Compare password
        const isValid = user
            ? await bcrypt.compare(password, user.password_hash)
            : false;

        if (!isValid) {
            return res.status(401).json({
                error: 'Invalid username or password'
            });
        }

        // Generate JWT
        const token = signToken({
            id: user.id,
            username: user.username,
            role: user.role
        });

        return res.json({
            token,
            user: {
                id: user.id,
                username: user.username,
                role: user.role}
        });

    } catch (err) {
        console.error('Login error:', err);
        return res.status(500).json({
            error: 'Failed to authenticate user'
        });
    }
});

//Get current user
router.get('/me', authenticateToken, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
