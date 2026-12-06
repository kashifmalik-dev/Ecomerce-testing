const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateNewUser(body) {
  const errors = [];
  const { name, email, password } = body || {};

  if (typeof name !== 'string' || name.trim().length === 0 || name.length > 100) {
    errors.push('name is required (1-100 characters)');
  }
  if (typeof email !== 'string' || !EMAIL_RE.test(email) || email.length > 255) {
    errors.push('a valid email is required');
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
    errors.push('password is required (8-72 characters)');
  }
  return errors;
}

module.exports = { validateNewUser };
