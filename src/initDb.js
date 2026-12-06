const fs = require('fs');
const path = require('path');
const { pool } = require('./db');

// Creates the schema if it doesn't exist (idempotent)
async function initDb() {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8');
  await pool.query(sql);
}

module.exports = { initDb };
