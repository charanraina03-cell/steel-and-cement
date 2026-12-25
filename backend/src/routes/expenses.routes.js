const express = require('express');
const { pool } = require('../config/db');
const { authenticate, requirePermission } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../middleware/errorHandler');
const { ok, created } = require('../utils/response');
const { generateDocNumber } = require('../utils/gst');
const { logAudit } = require('../services/audit.service');

const router = express.Router();
router.use(authenticate, requirePermission('expenses.view', 'reports.view'));

router.get(
  '/categories',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query('SELECT * FROM expense_categories WHERE is_active = 1 ORDER BY name ASC');
    ok(res, rows);
  })
);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { category_id, from, to, search = '' } = req.query;
    const where = ['1=1'];
    const params = [];

    if (category_id) {
      where.push('e.category_id = ?');
      params.push(Number(category_id));
    }
    if (from) {
      where.push('e.expense_date >= ?');
      params.push(from);
    }
    if (to) {
      where.push('e.expense_date <= ?');
      params.push(to);
    }
    if (search) {
      where.push('(e.title LIKE ? OR e.expense_number LIKE ? OR e.reference_number LIKE ?)');
      const term = `%${search.trim()}%`;
      params.push(term, term, term);
    }

    const [rows] = await pool.query(
      `SELECT e.*, ec.name AS category_name, u.name AS recorded_by_name
       FROM expenses e
       JOIN expense_categories ec ON ec.id = e.category_id
       LEFT JOIN users u ON u.id = e.recorded_by
       WHERE ${where.join(' AND ')}
       ORDER BY e.expense_date DESC, e.id DESC`,
      params
    );

    const [byCategory] = await pool.query(
      `SELECT ec.name AS category_name, COALESCE(SUM(e.amount), 0) AS total_amount, COUNT(e.id) AS count
       FROM expense_categories ec
       LEFT JOIN expenses e ON e.category_id = ec.id
       GROUP BY ec.id, ec.name
       ORDER BY total_amount DESC`
    );

    const totalExpenses = rows.reduce((sum, r) => sum + Number(r.amount), 0);
    ok(res, { items: rows, byCategory, totalExpenses });
  })
);

router.post(
  '/',
  requirePermission('expenses.manage'),
  asyncHandler(async (req, res) => {
    const { category_id, title, amount, payment_mode = 'cash', reference_number, expense_date, notes } = req.body;
    const amt = Number(amount);
    if (!category_id || !title || !Number.isFinite(amt) || amt <= 0) {
      throw new AppError('Category, title, and positive amount are required', 400);
    }

    const [ins] = await pool.query(
      `INSERT INTO expenses (expense_number, category_id, title, amount, payment_mode, reference_number, expense_date, notes, recorded_by)
       VALUES ('TMP', ?, ?, ?, ?, ?, ?, ?, ?)`,
      [category_id, title.trim(), amt, payment_mode, reference_number || null, expense_date || new Date().toISOString().slice(0, 10), notes || null, req.user.id]
    );
    const expNo = generateDocNumber('EXP', ins.insertId);
    await pool.query('UPDATE expenses SET expense_number = ? WHERE id = ?', [expNo, ins.insertId]);

    const [[row]] = await pool.query(
      `SELECT e.*, ec.name AS category_name FROM expenses e JOIN expense_categories ec ON ec.id = e.category_id WHERE e.id = ?`,
      [ins.insertId]
    );
    await logAudit({ user: req.user, action: 'CREATE_EXPENSE', module: 'expenses', entityType: 'expense', entityId: ins.insertId, details: { expNo, amt, title }, req });
    created(res, row, 'Expense recorded');
  })
);

router.delete(
  '/:id',
  requirePermission('expenses.manage'),
  asyncHandler(async (req, res) => {
    const [resDel] = await pool.query('DELETE FROM expenses WHERE id = ?', [req.params.id]);
    if (resDel.affectedRows === 0) throw new AppError('Expense not found', 404);
    await logAudit({ user: req.user, action: 'DELETE_EXPENSE', module: 'expenses', entityType: 'expense', entityId: req.params.id, req });
    ok(res, null, 'Expense deleted');
  })
);

module.exports = router;
