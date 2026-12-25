const { authorize, requirePermission } = require('../../src/middleware/auth');

function runMiddleware(mw, req) {
  return new Promise((resolve) => {
    mw(req, {}, (err) => resolve(err || null));
  });
}

describe('RBAC Authorization & Permission Middleware', () => {
  test('authorize allows super_admin for any role-restricted route', async () => {
    const err = await runMiddleware(authorize('admin'), { user: { id: 1, role: 'super_admin' } });
    expect(err).toBeNull();
  });

  test('authorize blocks unauthorized role with 403', async () => {
    const err = await runMiddleware(authorize('admin', 'manager'), { user: { id: 2, role: 'sales_staff' } });
    expect(err).not.toBeNull();
    expect(err.statusCode).toBe(403);
  });

  test('requirePermission allows admin/super_admin unconditionally', async () => {
    const err = await runMiddleware(requirePermission('settings.manage'), { user: { id: 1, role: 'admin', permissions: [] } });
    expect(err).toBeNull();
  });

  test('requirePermission blocks staff lacking required permission with 403', async () => {
    const err = await runMiddleware(requirePermission('staff.manage'), {
      user: { id: 3, role: 'sales_staff', permissions: ['orders.view', 'orders.manage'] },
    });
    expect(err).not.toBeNull();
    expect(err.statusCode).toBe(403);
  });

  test('requirePermission allows staff when permission is granted', async () => {
    const err = await runMiddleware(requirePermission('orders.manage'), {
      user: { id: 3, role: 'sales_staff', permissions: ['orders.view', 'orders.manage'] },
    });
    expect(err).toBeNull();
  });
});
