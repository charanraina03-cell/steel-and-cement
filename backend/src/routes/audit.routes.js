const express = require('express');
const { pool } = require('../config/db');
const { authenticate, requirePermission } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { ok } = require('../utils/response');

const router = express.Router();
router.use(authenticate, requirePermission('audit.view', 'staff.manage'));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { module, action, limit = 100 } = req.query;
    const where = ['1=1'];
    const params = [];
    if (module) {
      where.push('module = ?');
      params.push(module);
    }
    if (action) {
      where.push('action LIKE ?');
      params.push(`%${action}%`);
    }

    const [rows] = await pool.query(
      `SELECT * FROM audit_logs WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT ?`,
      [...params, Math.min(Number(limit) || 100, 500)]
    );
    ok(res, rows);
  })
);

module.exports = router;
