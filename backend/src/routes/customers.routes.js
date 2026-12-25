const express = require('express');
const bcrypt = require('bcryptjs');
const { pool, withTransaction } = require('../config/db');
const { authenticate, authorize, requirePermission } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../middleware/errorHandler');
const { ok, created } = require('../utils/response');

const router = express.Router();
router.use(authenticate, requirePermission('customers.view'));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { search = '' } = req.query;
    const where = ['c.is_active = 1'];
    const params = [];
    if (search) {
      where.push('(c.name LIKE ? OR c.company_name LIKE ? OR c.phone LIKE ? OR c.gstin LIKE ?)');
      const term = `%${search.trim()}%`;
      params.push(term, term, term, term);
    }

    const [rows] = await pool.query(
      `SELECT c.*,
              (SELECT COUNT(*) FROM sales_orders so WHERE so.customer_id = c.id AND so.status != 'cancelled') AS total_orders
       FROM customers c
       WHERE ${where.join(' AND ')}
       ORDER BY c.name ASC`,
      params
    );
    ok(res, rows);
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query('SELECT * FROM customers WHERE id = ? LIMIT 1', [req.params.id]);
    if (!rows[0]) throw new AppError('Customer not found', 404);

    const [orders] = await pool.query(
      'SELECT * FROM sales_orders WHERE customer_id = ? ORDER BY created_at DESC LIMIT 20',
      [req.params.id]
    );
    const [payments] = await pool.query(
      "SELECT * FROM payments WHERE party_type = 'customer' AND customer_id = ? ORDER BY payment_date DESC LIMIT 20",
      [req.params.id]
    );
    const [invoices] = await pool.query(
      'SELECT * FROM invoices WHERE customer_id = ? ORDER BY invoice_date DESC LIMIT 20',
      [req.params.id]
    );

    ok(res, { ...rows[0], orders, payments, invoices });
  })
);

router.get(
  '/:id/ledger',
  asyncHandler(async (req, res) => {
    const [custRows] = await pool.query('SELECT * FROM customers WHERE id = ? LIMIT 1', [req.params.id]);
    if (!custRows[0]) throw new AppError('Customer not found', 404);

    const [invoices] = await pool.query(
      `SELECT invoice_date AS tx_date, invoice_number AS ref_no, 'Invoice' AS tx_type, grand_total AS debit, 0 AS credit, notes
       FROM invoices WHERE customer_id = ?`,
      [req.params.id]
    );
    const [payments] = await pool.query(
      `SELECT payment_date AS tx_date, receipt_number AS ref_no, CONCAT('Payment (', payment_mode, ')') AS tx_type, 0 AS debit, amount AS credit, notes
       FROM payments WHERE party_type = 'customer' AND customer_id = ? AND status = 'verified'`,
      [req.params.id]
    );
    let returns = [];
    try {
      const [retRows] = await pool.query(
        `SELECT return_date AS tx_date, return_number AS ref_no, 'Sales Return' AS tx_type, 0 AS debit, total_amount AS credit, reason AS notes
         FROM returns WHERE return_type = 'sales_return' AND customer_id = ? AND status = 'processed'`,
        [req.params.id]
      );
      returns = retRows;
    } catch {
      returns = [];
    }

    const entries = [...invoices, ...payments, ...returns].sort((a, b) => new Date(a.tx_date) - new Date(b.tx_date));
    let running = 0;
    const ledger = entries.map((e) => {
      running = Math.round((running + Number(e.debit) - Number(e.credit)) * 100) / 100;
      return { ...e, balance: running };
    });

    ok(res, { customer: custRows[0], ledger, closing_balance: running });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const {
      name,
      company_name,
      phone,
      email,
      gstin,
      address,
      city,
      state_name = 'Maharashtra',
      state_code = '27',
      pincode,
      credit_limit = 500000,
      portal_password,
    } = req.body;

    if (!name || !phone) throw new AppError('Customer name and phone are required', 400);

    const customer = await withTransaction(async (conn) => {
      let userId = null;
      if (email && portal_password) {
        const normalizedEmail = email.trim().toLowerCase();
        const [existing] = await conn.query('SELECT id FROM users WHERE email = ?', [normalizedEmail]);
        if (existing.length > 0) throw new AppError('Email already registered as a user', 409);

        const hash = await bcrypt.hash(portal_password, 10);
        const [uRes] = await conn.query(
          'INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)',
          [name.trim(), normalizedEmail, phone.trim(), hash, 'customer']
        );
        userId = uRes.insertId;
      }

      const [cRes] = await conn.query(
        `INSERT INTO customers
         (user_id, name, company_name, phone, email, gstin, address, city, state_name, state_code, pincode, credit_limit)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          userId,
          name.trim(),
          company_name || null,
          phone.trim(),
          email ? email.trim().toLowerCase() : null,
          gstin || null,
          address || null,
          city || null,
          state_name,
          state_code,
          pincode || null,
          Number(credit_limit || 500000),
        ]
      );
      const [rows] = await conn.query('SELECT * FROM customers WHERE id = ?', [cRes.insertId]);
      return rows[0];
    });

    created(res, customer, 'Customer created');
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const [existing] = await pool.query('SELECT id FROM customers WHERE id = ?', [req.params.id]);
    if (!existing[0]) throw new AppError('Customer not found', 404);

    const { name, company_name, phone, email, gstin, address, city, state_name, state_code, pincode, credit_limit } = req.body;
    await pool.query(
      `UPDATE customers SET
        name = COALESCE(?, name),
        company_name = COALESCE(?, company_name),
        phone = COALESCE(?, phone),
        email = COALESCE(?, email),
        gstin = COALESCE(?, gstin),
        address = COALESCE(?, address),
        city = COALESCE(?, city),
        state_name = COALESCE(?, state_name),
        state_code = COALESCE(?, state_code),
        pincode = COALESCE(?, pincode),
        credit_limit = COALESCE(?, credit_limit)
       WHERE id = ?`,
      [
        name || null,
        company_name ?? null,
        phone || null,
        email ?? null,
        gstin ?? null,
        address ?? null,
        city ?? null,
        state_name ?? null,
        state_code ?? null,
        pincode ?? null,
        credit_limit !== undefined ? Number(credit_limit) : null,
        req.params.id,
      ]
    );
    const [rows] = await pool.query('SELECT * FROM customers WHERE id = ?', [req.params.id]);
    ok(res, rows[0], 'Customer updated');
  })
);

router.delete(
  '/:id',
  authorize('admin', 'manager'),
  asyncHandler(async (req, res) => {
    await pool.query('UPDATE customers SET is_active = 0 WHERE id = ?', [req.params.id]);
    ok(res, null, 'Customer removed');
  })
);

module.exports = router;
