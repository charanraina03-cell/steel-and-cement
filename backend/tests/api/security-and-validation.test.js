process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret_key_for_jest';
const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../../src/app');

describe('REST API Security, Validation & Error Handling', () => {
  test('GET /api/health returns 200 OK', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  test('Protected /api routes include rate-limit headers', async () => {
    const res = await request(app).get('/api/products');
    expect(res.headers['ratelimit-limit']).toBeDefined();
  });

  test('Unknown API route returns 404 JSON', async () => {
    const res = await request(app).get('/api/nonexistent-endpoint-xyz');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  test.each([
    ['GET', '/api/dashboard/overview'],
    ['GET', '/api/products'],
    ['GET', '/api/inventory'],
    ['GET', '/api/customers'],
    ['GET', '/api/suppliers'],
    ['GET', '/api/orders'],
    ['GET', '/api/purchases'],
    ['GET', '/api/invoices'],
    ['GET', '/api/payments'],
    ['GET', '/api/expenses'],
    ['GET', '/api/returns'],
    ['GET', '/api/warehouses'],
    ['GET', '/api/reports/sales'],
    ['GET', '/api/staff'],
    ['GET', '/api/audit-logs'],
    ['GET', '/api/backup/export'],
    ['GET', '/api/search?q=TMT'],
  ])('%s %s rejects unauthenticated requests with 401', async (method, path) => {
    const res = await request(app)[method.toLowerCase()](path);
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test('Rejects malformed JWT with 401', async () => {
    const res = await request(app)
      .get('/api/dashboard/overview')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(res.status).toBe(401);
  });

  test('Rejects expired JWT with 401', async () => {
    const expired = jwt.sign({ id: 1, role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '-10s' });
    const res = await request(app)
      .get('/api/dashboard/overview')
      .set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/expired|invalid/i);
  });

  test('POST /api/auth/login rejects empty credentials with 400', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: '', password: '' });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('POST /api/auth/register rejects short password with 400', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Test Buyer',
      email: 'buyer@test.com',
      phone: '9999999999',
      password: '123',
    });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/6 characters/i);
  });
});
