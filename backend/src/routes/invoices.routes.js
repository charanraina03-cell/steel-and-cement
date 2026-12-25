const express = require('express');
const { pool, withTransaction } = require('../config/db');
const { authenticate, requirePermission } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../middleware/errorHandler');
const { ok, created } = require('../utils/response');
const { splitGstByState, generateDocNumber, round2 } = require('../utils/gst');
const { logAudit } = require('../services/audit.service');

const router = express.Router();
router.use(authenticate, requirePermission('invoices.view'));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { payment_status, search = '' } = req.query;
    const where = ['1=1'];
    const params = [];

    if (payment_status) {
      where.push('i.payment_status = ?');
      params.push(payment_status);
    }
    if (search) {
      where.push('(i.invoice_number LIKE ? OR c.name LIKE ? OR c.company_name LIKE ? OR so.order_number LIKE ?)');
      const term = `%${search}%`;
      params.push(term, term, term, term);
    }

    const [rows] = await pool.query(
      `SELECT i.*, so.order_number, c.name AS customer_name, c.company_name, c.gstin AS customer_gstin
       FROM invoices i
       JOIN sales_orders so ON so.id = i.order_id
       JOIN customers c ON c.id = i.customer_id
       WHERE ${where.join(' AND ')}
       ORDER BY i.created_at DESC`,
      params
    );
    ok(res, rows);
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      `SELECT i.*, so.order_number, so.delivery_address,
              c.name AS customer_name, c.company_name, c.phone AS customer_phone, c.email AS customer_email,
              c.gstin AS customer_gstin, c.address AS customer_address, c.city AS customer_city,
              c.state_name AS customer_state, c.state_code AS customer_state_code, c.pincode AS customer_pincode
       FROM invoices i
       JOIN sales_orders so ON so.id = i.order_id
       JOIN customers c ON c.id = i.customer_id
       WHERE i.id = ? LIMIT 1`,
      [req.params.id]
    );
    if (!rows[0]) throw new AppError('Invoice not found', 404);

    const [items] = await pool.query(
      `SELECT soi.*, p.name AS product_name, p.sku, p.unit, p.brand, p.size_grade
       FROM sales_order_items soi
       JOIN products p ON p.id = soi.product_id
       WHERE soi.order_id = ?`,
      [rows[0].order_id]
    );
    const [settings] = await pool.query('SELECT * FROM settings WHERE id = 1');
    const [payments] = await pool.query(
      "SELECT * FROM payments WHERE party_type = 'customer' AND invoice_id = ? ORDER BY payment_date DESC",
      [req.params.id]
    );

    ok(res, { ...rows[0], items, business: settings[0] || null, payments });
  })
);

router.post(
  '/generate',
  asyncHandler(async (req, res) => {
    const { order_id, due_days = 15, notes } = req.body;
    if (!order_id) throw new AppError('order_id is required', 400);

    const invoice = await withTransaction(async (conn) => {
      const [existing] = await conn.query('SELECT id FROM invoices WHERE order_id = ?', [order_id]);
      if (existing[0]) throw new AppError('Invoice already exists for this order', 409);

      const [oRows] = await conn.query('SELECT * FROM sales_orders WHERE id = ? FOR UPDATE', [order_id]);
      const order = oRows[0];
      if (!order) throw new AppError('Sales order not found', 404);
      if (order.status === 'cancelled') throw new AppError('Cannot invoice a cancelled order', 400);

      const [cRows] = await conn.query('SELECT * FROM customers WHERE id = ?', [order.customer_id]);
      const [sRows] = await conn.query('SELECT state_code, invoice_prefix FROM settings WHERE id = 1');

      const businessState = sRows[0]?.state_code || '27';
      const prefix = sRows[0]?.invoice_prefix || 'INV';
      const tax = splitGstByState(order.gst_amount, businessState, cRows[0]?.state_code);

      const invoiceDate = new Date();
      const dueDate = new Date(invoiceDate.getTime() + Number(due_days) * 86400000);

      const [ins] = await conn.query(
        `INSERT INTO invoices
         (invoice_number, order_id, customer_id, invoice_date, due_date, is_interstate, subtotal, cgst_amount, sgst_amount, igst_amount, grand_total, notes, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          `TMP-${Date.now()}`,
          order.id,
          order.customer_id,
          invoiceDate.toISOString().slice(0, 10),
          dueDate.toISOString().slice(0, 10),
          tax.isInterstate ? 1 : 0,
          order.subtotal,
          tax.cgst,
          tax.sgst,
          tax.igst,
          order.grand_total,
          notes || null,
          req.user.id,
        ]
      );

      const invoiceNumber = generateDocNumber(prefix, ins.insertId);
      await conn.query('UPDATE invoices SET invoice_number = ? WHERE id = ?', [invoiceNumber, ins.insertId]);

      await conn.query(
        'UPDATE customers SET outstanding_balance = outstanding_balance + ? WHERE id = ?',
        [order.grand_total, order.customer_id]
      );

      const [invRows] = await conn.query('SELECT * FROM invoices WHERE id = ?', [ins.insertId]);
      return invRows[0];
    });

    await logAudit({ user: req.user, action: 'GENERATE_INVOICE', module: 'invoices', entityType: 'invoice', entityId: invoice.id, details: { invoice_number: invoice.invoice_number }, req });
    created(res, invoice, 'GST invoice generated');
  })
);

router.put(
  '/:id',
  requirePermission('invoices.manage'),
  asyncHandler(async (req, res) => {
    const { due_date, discount_percent = 0, notes } = req.body;
    const discPct = Math.min(Math.max(Number(discount_percent) || 0, 0), 100);

    const updated = await withTransaction(async (conn) => {
      const [rows] = await conn.query('SELECT * FROM invoices WHERE id = ? FOR UPDATE', [req.params.id]);
      const inv = rows[0];
      if (!inv) throw new AppError('Invoice not found', 404);

      const [[order]] = await conn.query('SELECT subtotal, gst_amount FROM sales_orders WHERE id = ?', [inv.order_id]);
      const baseSubtotal = Number(order?.subtotal || inv.subtotal);
      const baseGst = Number(order?.gst_amount || (Number(inv.cgst_amount) + Number(inv.sgst_amount) + Number(inv.igst_amount)));

      const discountAmount = round2((baseSubtotal * discPct) / 100);
      const taxableAfterDisc = round2(baseSubtotal - discountAmount);
      const ratio = baseSubtotal > 0 ? taxableAfterDisc / baseSubtotal : 1;
      const newGst = round2(baseGst * ratio);
      const newGrandTotal = round2(taxableAfterDisc + newGst);

      const [[cust]] = await conn.query('SELECT state_code FROM customers WHERE id = ?', [inv.customer_id]);
      const [[setRow]] = await conn.query('SELECT state_code FROM settings WHERE id = 1');
      const tax = splitGstByState(newGst, setRow?.state_code || '27', cust?.state_code);

      const diffTotal = round2(newGrandTotal - Number(inv.grand_total));
      const paidAmt = Number(inv.paid_amount);
      const nextStatus = paidAmt >= newGrandTotal ? 'paid' : paidAmt > 0 ? 'partial' : 'unpaid';

      await conn.query(
        `UPDATE invoices
         SET due_date = COALESCE(?, due_date),
             discount_percent = ?,
             discount_amount = ?,
             cgst_amount = ?,
             sgst_amount = ?,
             igst_amount = ?,
             grand_total = ?,
             payment_status = ?,
             notes = COALESCE(?, notes)
         WHERE id = ?`,
        [due_date || null, discPct, discountAmount, tax.cgst, tax.sgst, tax.igst, newGrandTotal, nextStatus, notes ?? null, inv.id]
      );

      if (diffTotal !== 0) {
        await conn.query(
          'UPDATE customers SET outstanding_balance = GREATEST(outstanding_balance + ?, 0) WHERE id = ?',
          [diffTotal, inv.customer_id]
        );
      }

      const [[nextInv]] = await conn.query('SELECT * FROM invoices WHERE id = ?', [inv.id]);
      return nextInv;
    });

    await logAudit({ user: req.user, action: 'EDIT_INVOICE', module: 'invoices', entityType: 'invoice', entityId: updated.id, details: { discount_percent: discPct, grand_total: updated.grand_total }, req });
    ok(res, updated, 'Invoice updated');
  })
);

module.exports = router;
