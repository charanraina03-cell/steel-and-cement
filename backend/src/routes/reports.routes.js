const express = require('express');
const { pool } = require('../config/db');
const { authenticate, requirePermission } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { ok } = require('../utils/response');

const router = express.Router();
router.use(authenticate, requirePermission('reports.view'));

router.get(
  '/sales',
  asyncHandler(async (req, res) => {
    const { period = 'monthly', from, to } = req.query;
    const where = ["so.status != 'cancelled'"];
    const params = [];

    if (from) {
      where.push('DATE(so.created_at) >= ?');
      params.push(from);
    }
    if (to) {
      where.push('DATE(so.created_at) <= ?');
      params.push(to);
    }

    const groupExpr = {
      daily: "DATE_FORMAT(so.created_at, '%Y-%m-%d')",
      weekly: "CONCAT(YEAR(so.created_at), '-W', LPAD(WEEK(so.created_at, 1), 2, '0'))",
      monthly: "DATE_FORMAT(so.created_at, '%Y-%m')",
      annual: "DATE_FORMAT(so.created_at, '%Y')",
    }[period] || "DATE_FORMAT(so.created_at, '%Y-%m')";

    const [rows] = await pool.query(
      `SELECT ${groupExpr} AS period_label,
              COUNT(*) AS order_count,
              COALESCE(SUM(so.subtotal), 0) AS subtotal,
              COALESCE(SUM(so.gst_amount), 0) AS gst_amount,
              COALESCE(SUM(so.grand_total), 0) AS grand_total
       FROM sales_orders so
       WHERE ${where.join(' AND ')}
       GROUP BY period_label
       ORDER BY period_label ASC`,
      params
    );
    ok(res, rows);
  })
);

router.get(
  '/purchases',
  asyncHandler(async (req, res) => {
    const { from, to } = req.query;
    const where = ["p.status != 'cancelled'"];
    const params = [];
    if (from) {
      where.push('p.order_date >= ?');
      params.push(from);
    }
    if (to) {
      where.push('p.order_date <= ?');
      params.push(to);
    }

    const [rows] = await pool.query(
      `SELECT p.id, p.po_number, p.order_date, p.status, p.subtotal, p.gst_amount, p.grand_total, p.paid_amount, p.payment_status,
              s.name AS supplier_name
       FROM purchases p
       JOIN suppliers s ON s.id = p.supplier_id
       WHERE ${where.join(' AND ')}
       ORDER BY p.order_date DESC`,
      params
    );
    ok(res, rows);
  })
);

router.get(
  '/inventory',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(`
      SELECT p.id, p.sku, p.name, p.brand, p.unit, p.current_stock, p.reserved_stock, p.damaged_stock,
             (p.current_stock - p.reserved_stock) AS available_stock,
             p.purchase_price, p.selling_price,
             (p.current_stock * p.purchase_price) AS cost_valuation,
             (p.current_stock * p.selling_price) AS retail_valuation,
             c.name AS category_name, c.material_type
      FROM products p
      JOIN categories c ON c.id = p.category_id
      WHERE p.is_active = 1
      ORDER BY cost_valuation DESC
    `);
    ok(res, rows);
  })
);

router.get(
  '/profit-loss',
  asyncHandler(async (req, res) => {
    const { from, to } = req.query;
    const salesWhere = ["so.status != 'cancelled'"];
    const purWhere = ["p.status != 'cancelled'"];
    const sParams = [];
    const pParams = [];

    if (from) {
      salesWhere.push('DATE(so.created_at) >= ?');
      purWhere.push('p.order_date >= ?');
      sParams.push(from);
      pParams.push(from);
    }
    if (to) {
      salesWhere.push('DATE(so.created_at) <= ?');
      purWhere.push('p.order_date <= ?');
      sParams.push(to);
      pParams.push(to);
    }

    const [[sales]] = await pool.query(
      `SELECT COALESCE(SUM(subtotal), 0) AS sales_net, COALESCE(SUM(gst_amount), 0) AS output_gst, COALESCE(SUM(grand_total), 0) AS sales_gross
       FROM sales_orders so WHERE ${salesWhere.join(' AND ')}`,
      sParams
    );
    const [[purchases]] = await pool.query(
      `SELECT COALESCE(SUM(subtotal), 0) AS purchases_net, COALESCE(SUM(gst_amount), 0) AS input_gst, COALESCE(SUM(grand_total), 0) AS purchases_gross
       FROM purchases p WHERE ${purWhere.join(' AND ')}`,
      pParams
    );

    let totalExpenses = 0;
    try {
      const expWhere = ['1=1'];
      const eParams = [];
      if (from) { expWhere.push('expense_date >= ?'); eParams.push(from); }
      if (to) { expWhere.push('expense_date <= ?'); eParams.push(to); }
      const [[expRow]] = await pool.query(`SELECT COALESCE(SUM(amount), 0) AS total_expenses FROM expenses WHERE ${expWhere.join(' AND ')}`, eParams);
      totalExpenses = Number(expRow?.total_expenses || 0);
    } catch {
      totalExpenses = 0;
    }

    const grossProfit = Number(sales.sales_net) - Number(purchases.purchases_net);
    const netProfit = Math.round((grossProfit - totalExpenses) * 100) / 100;
    const netGstPayable = Number(sales.output_gst) - Number(purchases.input_gst);

    ok(res, {
      ...sales,
      ...purchases,
      total_expenses: totalExpenses,
      gross_profit: grossProfit,
      net_profit: netProfit,
      net_gst_payable: netGstPayable,
    });
  })
);

router.get(
  '/gst',
  asyncHandler(async (req, res) => {
    const { from, to } = req.query;
    const where = ['1=1'];
    const params = [];
    if (from) {
      where.push('i.invoice_date >= ?');
      params.push(from);
    }
    if (to) {
      where.push('i.invoice_date <= ?');
      params.push(to);
    }

    const [rows] = await pool.query(
      `SELECT i.invoice_number, i.invoice_date, i.is_interstate, i.subtotal, i.cgst_amount, i.sgst_amount, i.igst_amount, i.grand_total,
              c.name AS customer_name, c.gstin AS customer_gstin
       FROM invoices i
       JOIN customers c ON c.id = i.customer_id
       WHERE ${where.join(' AND ')}
       ORDER BY i.invoice_date DESC`,
      params
    );
    ok(res, rows);
  })
);

router.get(
  '/outstanding',
  asyncHandler(async (req, res) => {
    const [customers] = await pool.query(
      'SELECT id, name, company_name, phone, gstin, outstanding_balance, credit_limit FROM customers WHERE is_active = 1 AND outstanding_balance > 0 ORDER BY outstanding_balance DESC'
    );
    const [suppliers] = await pool.query(
      'SELECT id, name, contact_person, phone, gstin, outstanding_balance FROM suppliers WHERE is_active = 1 AND outstanding_balance > 0 ORDER BY outstanding_balance DESC'
    );
    ok(res, { customers, suppliers });
  })
);

router.get(
  '/deliveries',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(`
      SELECT d.id, d.status, d.tracking_number, d.vehicle_number, d.scheduled_date, d.dispatched_at, d.delivered_at,
             so.order_number, c.name AS customer_name, c.city, u.name AS driver_name
      FROM deliveries d
      JOIN sales_orders so ON so.id = d.order_id
      JOIN customers c ON c.id = so.customer_id
      LEFT JOIN users u ON u.id = d.driver_id
      ORDER BY d.created_at DESC
    `);
    ok(res, rows);
  })
);

router.get(
  '/expenses',
  asyncHandler(async (req, res) => {
    const { from, to } = req.query;
    const where = ['1=1'];
    const params = [];
    if (from) { where.push('e.expense_date >= ?'); params.push(from); }
    if (to) { where.push('e.expense_date <= ?'); params.push(to); }
    const [rows] = await pool.query(
      `SELECT e.expense_number, e.expense_date, e.title, ec.name AS category_name, e.payment_mode, e.amount, e.notes
       FROM expenses e
       JOIN expense_categories ec ON ec.id = e.category_id
       WHERE ${where.join(' AND ')}
       ORDER BY e.expense_date DESC`,
      params
    );
    ok(res, rows);
  })
);

module.exports = router;
