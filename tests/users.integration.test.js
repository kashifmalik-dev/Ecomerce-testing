/**
 * Integration tests for POST /users
 * - Real PostgreSQL (no mocking of DB, HTTP layer, or hashing)
 * - Every test inserts uniquely-named data and removes it afterwards
 */
process.env.BCRYPT_ROUNDS = '4'; // faster hashing in tests; still real bcrypt

const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const { pool } = require('../src/db');
const { initDb } = require('../src/initDb');

const TEST_DOMAIN = '@itest.example.com';
const uniqueEmail = (label = 'user') =>
  `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${TEST_DOMAIN}`;

const findUserByEmail = async (email) =>
  (await pool.query('SELECT * FROM users WHERE LOWER(email) = LOWER($1)', [email])).rows;

const countUsers = async () =>
  Number((await pool.query('SELECT COUNT(*) FROM users WHERE email LIKE $1', [`%${TEST_DOMAIN}`])).rows[0].count);

beforeAll(async () => {
  await initDb();
});

// Clean up test data after every test, even if the test failed
afterEach(async () => {
  await pool.query('DELETE FROM users WHERE email LIKE $1', [`%${TEST_DOMAIN}`]);
});

afterAll(async () => {
  await pool.end();
});

describe('POST /users', () => {
  test('creates a user and stores it in the database', async () => {
    const email = uniqueEmail('alice');
    const payload = { name: 'Alice Johnson', email, password: 'S3cure-Pass!' };

    const res = await request(app).post('/users').send(payload);

    // HTTP response
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'Alice Johnson', email });
    expect(res.body.id).toEqual(expect.any(Number));
    expect(res.body.created_at).toBeDefined();

    // Never leak secrets
    expect(res.body.password).toBeUndefined();
    expect(res.body.password_hash).toBeUndefined();

    // Verify directly in PostgreSQL
    const rows = await findUserByEmail(email);
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(res.body.id);
    expect(rows[0].name).toBe('Alice Johnson');
    expect(rows[0].email).toBe(email);
    expect(rows[0].created_at).toBeInstanceOf(Date);
  });

  test('stores the password as a bcrypt hash, never in plain text', async () => {
    const email = uniqueEmail('bob');
    const password = 'Plain-Text-Secret-1';

    await request(app).post('/users').send({ name: 'Bob', email, password }).expect(201);

    const [row] = await findUserByEmail(email);
    expect(row.password_hash).not.toBe(password);
    expect(await bcrypt.compare(password, row.password_hash)).toBe(true);
  });

  test('rejects a duplicate email (case-insensitive) with 409 and stores only one row', async () => {
    const email = uniqueEmail('carol');
    const body = { name: 'Carol', email, password: 'password123' };

    await request(app).post('/users').send(body).expect(201);
    const dup = await request(app)
      .post('/users')
      .send({ ...body, email: email.toUpperCase() });

    expect(dup.status).toBe(409);
    expect(await findUserByEmail(email)).toHaveLength(1);
  });

  test.each([
    ['missing name', { email: uniqueEmail('v1'), password: 'password123' }],
    ['invalid email', { name: 'Dave', email: 'not-an-email', password: 'password123' }],
    ['short password', { name: 'Dave', email: uniqueEmail('v2'), password: 'short' }],
    ['empty body', {}],
  ])('returns 400 and writes nothing for %s', async (_label, payload) => {
    const before = await countUsers();
    const res = await request(app).post('/users').send(payload);

    expect(res.status).toBe(400);
    expect(res.body.details.length).toBeGreaterThan(0);
    expect(await countUsers()).toBe(before);
  });

  test('returns 400 for malformed JSON', async () => {
    const res = await request(app)
      .post('/users')
      .set('Content-Type', 'application/json')
      .send('{"name": "Broken",');

    expect(res.status).toBe(400);
  });
});
