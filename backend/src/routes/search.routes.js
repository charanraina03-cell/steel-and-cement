const express = require('express');
const { pool } = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { ok } = require('../utils/response');
const { ERP_ROLES } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, authorize(...ERP_ROLES));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q || q.length < 2) {
      return ok(res, { products: [], customers: [], suppliers: [], orders: [], invoices: [] });
    }
    const term = `%${q}%`;

    const [products] = await pool.query(
      `SELECT id, sku, name, brand, current_stock, unit, selling_price FROM products WHERE is_active = 1 AND (name LIKE ? OR sku LIKE ? OR brand LIKE ?) LIMIT 5`,
      [term, term, term]
    );
    const [customers] = await pool.query(
      `SELECT id, name, company_name, phone, outstanding_balance FROM customers WHERE is_active = 1 AND (name LIKE ? OR company_name LIKE ? OR phone LIKE ?) LIMIT 5`,
      [term, term, term]
    );
    const [suppliers] = await pool.query(
      `SELECT id, name, phone, outstanding_balance FROM suppliers WHERE is_active = 1 AND (name LIKE ? OR phone LIKE ?) LIMIT 5`,
      [term, term]
    );
    const [orders] = await pool.query(
      `SELECT so.id, so.order_number, so.status, so.grand_total, c.name AS customer_name FROM sales_orders so JOIN customers c ON c.id = so.customer_id WHERE so.order_number LIKE ? OR c.name LIKE ? LIMIT 5`,
      [term, term]
    );
    const [invoices] = await pool.query(
      `SELECT i.id, i.invoice_number, i.payment_status, i.grand_total, c.name AS customer_name FROM invoices i JOIN customers c ON c.id = i.customer_id WHERE i.invoice_number LIKE ? OR c.name LIKE ? LIMIT 5`,
      [term, term]
    );

    ok(res, { products, customers, suppliers, orders, invoices });
  })
);

module.exports = router;
