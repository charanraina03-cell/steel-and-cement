const express = require('express');
const bcrypt = require('bcryptjs');
const { pool, withTransaction } = require('../config/db');
const { authenticate, authorize, requirePermission } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../middleware/errorHandler');
const { ok, created } = require('../utils/response');
const { getUserPermissions } = require('../services/permissions.service');
const { logAudit } = require('../services/audit.service');

const STAFF_ROLES = ['super_admin', 'admin', 'manager', 'sales_staff', 'inventory_staff', 'accountant', 'staff', 'delivery'];

const router = express.Router();
router.use(authenticate, requirePermission('staff.manage'));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      "SELECT id, name, email, phone, role, is_active, created_at FROM users WHERE role != 'customer' ORDER BY created_at DESC"
    );
    ok(res, rows);
  })
);

router.get(
  '/permissions',
  asyncHandler(async (req, res) => {
    const [perms] = await pool.query('SELECT * FROM permissions ORDER BY module, perm_key');
    const [rolePerms] = await pool.query('SELECT * FROM role_permissions');
    ok(res, { permissions: perms, rolePermissions: rolePerms, roles: STAFF_ROLES });
  })
);

router.get(
  '/:id/permissions',
  asyncHandler(async (req, res) => {
    const [[user]] = await pool.query('SELECT id, name, role FROM users WHERE id = ?', [req.params.id]);
    if (!user) throw new AppError('Staff member not found', 404);
    const effective = await getUserPermissions(user.id, user.role);
    const [overrides] = await pool.query('SELECT perm_key, allowed FROM user_permissions WHERE user_id = ?', [user.id]);
    ok(res, { user, effective, overrides });
  })
);

router.put(
  '/:id/permissions',
  authorize('super_admin', 'admin'),
  asyncHandler(async (req, res) => {
    const { permissions = [] } = req.body;
    const [[user]] = await pool.query('SELECT id, name, role FROM users WHERE id = ?', [req.params.id]);
    if (!user) throw new AppError('Staff member not found', 404);

    await withTransaction(async (conn) => {
      const [allPerms] = await conn.query('SELECT perm_key FROM permissions');
      await conn.query('DELETE FROM user_permissions WHERE user_id = ?', [user.id]);
      const allowedSet = new Set(permissions);
      for (const p of allPerms) {
        await conn.query(
          'INSERT INTO user_permissions (user_id, perm_key, allowed) VALUES (?, ?, ?)',
          [user.id, p.perm_key, allowedSet.has(p.perm_key) ? 1 : 0]
        );
      }
    });

    await logAudit({ user: req.user, action: 'UPDATE_PERMISSIONS', module: 'staff', entityType: 'user', entityId: user.id, details: { count: permissions.length }, req });
    const updated = await getUserPermissions(user.id, user.role);
    ok(res, { effective: updated }, 'Permissions updated');
  })
);

router.post(
  '/',
  authorize('super_admin', 'admin'),
  asyncHandler(async (req, res) => {
    const { name, email, phone, password, role = 'sales_staff' } = req.body;
    if (!name || !email || !password) throw new AppError('Name, email, and password are required', 400);
    if (!STAFF_ROLES.includes(role)) {
      throw new AppError('Invalid staff role', 400);
    }

    const hash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      'INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)',
      [name.trim(), email.trim().toLowerCase(), phone || null, hash, role]
    );
    const [rows] = await pool.query(
      'SELECT id, name, email, phone, role, is_active, created_at FROM users WHERE id = ?',
      [result.insertId]
    );
    await logAudit({ user: req.user, action: 'CREATE_STAFF', module: 'staff', entityType: 'user', entityId: result.insertId, details: { email, role }, req });
    created(res, rows[0], 'Staff member created');
  })
);

router.put(
  '/:id',
  authorize('super_admin', 'admin'),
  asyncHandler(async (req, res) => {
    const { name, phone, role, is_active } = req.body;
    if (role && !STAFF_ROLES.includes(role)) {
      throw new AppError('Invalid role', 400);
    }

    await pool.query(
      `UPDATE users SET
        name = COALESCE(?, name),
        phone = COALESCE(?, phone),
        role = COALESCE(?, role),
        is_active = COALESCE(?, is_active)
       WHERE id = ? AND role != 'customer'`,
      [name || null, phone ?? null, role || null, is_active ?? null, req.params.id]
    );

    const [rows] = await pool.query(
      'SELECT id, name, email, phone, role, is_active, created_at FROM users WHERE id = ?',
      [req.params.id]
    );
    if (!rows[0]) throw new AppError('Staff member not found', 404);
    await logAudit({ user: req.user, action: 'UPDATE_STAFF', module: 'staff', entityType: 'user', entityId: req.params.id, details: { role, is_active }, req });
    ok(res, rows[0], 'Staff member updated');
  })
);

module.exports = router;
