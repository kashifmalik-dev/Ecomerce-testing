const express = require('express');
const bcrypt = require('bcryptjs');
const { pool } = require('../db');
const { validateNewUser } = require('../validate');

const router = express.Router();
const ROUNDS = parseInt(process.env.BCRYPT_ROUNDS, 10) || 10;

// POST /users -> register a new user
router.post('/', async (req, res, next) => {
  try {
    const errors = validateNewUser(req.body);
    if (errors.length) {
      return res.status(400).json({ error: 'Validation failed', details: errors });
    }

    const { name, email, password } = req.body;
    const passwordHash = await bcrypt.hash(password, ROUNDS);

    const { rows } = await pool.query(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, name, email, created_at`,
      [name.trim(), email.trim(), passwordHash]
    );

    return res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Email is already registered' });
    }
    next(err);
  }
});

module.exports = router;
