const express = require('express');
const { pool } = require('../config/db');
const { authenticate, authorize, requirePermission } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../middleware/errorHandler');
const { ok, created } = require('../utils/response');

const router = express.Router();
router.use(authenticate, requirePermission('suppliers.view'));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { search = '' } = req.query;
    const where = ['is_active = 1'];
    const params = [];
    if (search) {
      where.push('(name LIKE ? OR contact_person LIKE ? OR phone LIKE ? OR gstin LIKE ?)');
      const term = `%${search.trim()}%`;
      params.push(term, term, term, term);
    }

    const [rows] = await pool.query(
      `SELECT s.*,
              (SELECT COUNT(*) FROM purchases p WHERE p.supplier_id = s.id AND p.status != 'cancelled') AS total_orders
       FROM suppliers s
       WHERE ${where.join(' AND ')}
       ORDER BY s.name ASC`,
      params
    );
    ok(res, rows);
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query('SELECT * FROM suppliers WHERE id = ? LIMIT 1', [req.params.id]);
    if (!rows[0]) throw new AppError('Supplier not found', 404);

    const [purchases] = await pool.query(
      'SELECT * FROM purchases WHERE supplier_id = ? ORDER BY created_at DESC LIMIT 20',
      [req.params.id]
    );
    const [payments] = await pool.query(
      "SELECT * FROM payments WHERE party_type = 'supplier' AND supplier_id = ? ORDER BY payment_date DESC LIMIT 20",
      [req.params.id]
    );

    ok(res, { ...rows[0], purchases, payments });
  })
);

router.get(
  '/:id/ledger',
  asyncHandler(async (req, res) => {
    const [supRows] = await pool.query('SELECT * FROM suppliers WHERE id = ? LIMIT 1', [req.params.id]);
    if (!supRows[0]) throw new AppError('Supplier not found', 404);

    const [purchases] = await pool.query(
      `SELECT order_date AS tx_date, po_number AS ref_no, 'Purchase Bill' AS tx_type, grand_total AS credit, 0 AS debit, notes
       FROM purchases WHERE supplier_id = ? AND status != 'cancelled'`,
      [req.params.id]
    );
    const [payments] = await pool.query(
      `SELECT payment_date AS tx_date, receipt_number AS ref_no, CONCAT('Payment (', payment_mode, ')') AS tx_type, 0 AS credit, amount AS debit, notes
       FROM payments WHERE party_type = 'supplier' AND supplier_id = ? AND status = 'verified'`,
      [req.params.id]
    );
    let returns = [];
    try {
      const [retRows] = await pool.query(
        `SELECT return_date AS tx_date, return_number AS ref_no, 'Purchase Return' AS tx_type, 0 AS credit, total_amount AS debit, reason AS notes
         FROM returns WHERE return_type = 'purchase_return' AND supplier_id = ? AND status = 'processed'`,
        [req.params.id]
      );
      returns = retRows;
    } catch {
      returns = [];
    }

    const entries = [...purchases, ...payments, ...returns].sort((a, b) => new Date(a.tx_date) - new Date(b.tx_date));
    let running = 0;
    const ledger = entries.map((e) => {
      running = Math.round((running + Number(e.credit) - Number(e.debit)) * 100) / 100;
      return { ...e, balance: running };
    });

    ok(res, { supplier: supRows[0], ledger, closing_balance: running });
  })
);

router.post(
  '/',
  authorize('admin', 'manager'),
  asyncHandler(async (req, res) => {
    const { name, contact_person, phone, email, gstin, address, city, state_name = 'Maharashtra', state_code = '27' } = req.body;
    if (!name || !phone) throw new AppError('Supplier name and phone are required', 400);

    const [result] = await pool.query(
      `INSERT INTO suppliers (name, contact_person, phone, email, gstin, address, city, state_name, state_code)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [name.trim(), contact_person || null, phone.trim(), email || null, gstin || null, address || null, city || null, state_name, state_code]
    );
    const [rows] = await pool.query('SELECT * FROM suppliers WHERE id = ?', [result.insertId]);
    created(res, rows[0], 'Supplier added');
  })
);

router.put(
  '/:id',
  authorize('admin', 'manager'),
  asyncHandler(async (req, res) => {
    const { name, contact_person, phone, email, gstin, address, city, state_name, state_code } = req.body;
    const [existing] = await pool.query('SELECT id FROM suppliers WHERE id = ?', [req.params.id]);
    if (!existing[0]) throw new AppError('Supplier not found', 404);

    await pool.query(
      `UPDATE suppliers SET
        name = COALESCE(?, name),
        contact_person = COALESCE(?, contact_person),
        phone = COALESCE(?, phone),
        email = COALESCE(?, email),
        gstin = COALESCE(?, gstin),
        address = COALESCE(?, address),
        city = COALESCE(?, city),
        state_name = COALESCE(?, state_name),
        state_code = COALESCE(?, state_code)
       WHERE id = ?`,
      [name || null, contact_person ?? null, phone || null, email ?? null, gstin ?? null, address ?? null, city ?? null, state_name ?? null, state_code ?? null, req.params.id]
    );
    const [rows] = await pool.query('SELECT * FROM suppliers WHERE id = ?', [req.params.id]);
    ok(res, rows[0], 'Supplier updated');
  })
);

router.delete(
  '/:id',
  authorize('admin'),
  asyncHandler(async (req, res) => {
    await pool.query('UPDATE suppliers SET is_active = 0 WHERE id = ?', [req.params.id]);
    ok(res, null, 'Supplier removed');
  })
);

module.exports = router;
