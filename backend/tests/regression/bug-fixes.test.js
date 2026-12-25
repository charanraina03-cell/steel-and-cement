const { errorHandler } = require('../../src/middleware/errorHandler');
const { requirePermission } = require('../../src/middleware/auth');

function mockRes() {
  const res = { statusCode: 200, body: null };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (payload) => {
    res.body = payload;
    return res;
  };
  return res;
}

describe('Regression Suite for Fixed Production Bugs', () => {
  test('BUG-03: errorHandler maps MySQL ER_DUP_ENTRY, ER_NO_REFERENCED_ROW_2, ER_BAD_NULL_ERROR cleanly', () => {
    const r1 = mockRes();
    errorHandler({ code: 'ER_DUP_ENTRY', message: 'Duplicate entry ...' }, {}, r1, () => {});
    expect(r1.statusCode).toBe(409);

    const r2 = mockRes();
    errorHandler({ code: 'ER_NO_REFERENCED_ROW_2', message: 'Cannot add or update a child row' }, {}, r2, () => {});
    expect(r2.statusCode).toBe(400);
    expect(r2.body.message).not.toMatch(/child row/i);

    const r3 = mockRes();
    errorHandler({ code: 'ER_BAD_NULL_ERROR', message: 'Column cannot be null' }, {}, r3, () => {});
    expect(r3.statusCode).toBe(400);
  });

  test('BUG-02 & BUG-04: write permissions (orders.manage, payments.manage, products.manage) block view-only staff', () => {
    const viewOnlyUser = {
      id: 99,
      role: 'staff',
      permissions: ['orders.view', 'payments.view', 'products.view'],
    };

    for (const perm of ['orders.manage', 'payments.manage', 'products.manage', 'purchases.manage']) {
      let capturedErr = null;
      requirePermission(perm)({ user: viewOnlyUser }, {}, (err) => {
        capturedErr = err;
      });
      expect(capturedErr).not.toBeNull();
      expect(capturedErr.statusCode).toBe(403);
    }
  });
});
