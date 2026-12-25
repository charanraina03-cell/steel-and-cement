const express = require('express');
const { pool, withTransaction } = require('../config/db');
const { authenticate, authorize, requirePermission } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../middleware/errorHandler');
const { ok, created } = require('../utils/response');
const { calculateLineTax, round2, generateDocNumber } = require('../utils/gst');
const { applyStockChange } = require('../services/inventory.service');

const router = express.Router();
router.use(authenticate, requirePermission('purchases.view'));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { status, supplier_id, search = '' } = req.query;
    const where = ['1=1'];
    const params = [];
    if (status) {
      where.push('p.status = ?');
      params.push(status);
    }
    if (supplier_id) {
      where.push('p.supplier_id = ?');
      params.push(Number(supplier_id));
    }
    if (search) {
      where.push('(p.po_number LIKE ? OR s.name LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }

    const [rows] = await pool.query(
      `SELECT p.*, s.name AS supplier_name, s.phone AS supplier_phone, s.gstin AS supplier_gstin,
              u.name AS created_by_name
       FROM purchases p
       JOIN suppliers s ON s.id = p.supplier_id
       LEFT JOIN users u ON u.id = p.created_by
       WHERE ${where.join(' AND ')}
       ORDER BY p.created_at DESC`,
      params
    );
    ok(res, rows);
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      `SELECT p.*, s.name AS supplier_name, s.phone AS supplier_phone, s.email AS supplier_email,
              s.gstin AS supplier_gstin, s.address AS supplier_address, s.city AS supplier_city,
              s.state_name AS supplier_state
       FROM purchases p
       JOIN suppliers s ON s.id = p.supplier_id
       WHERE p.id = ? LIMIT 1`,
      [req.params.id]
    );
    if (!rows[0]) throw new AppError('Purchase order not found', 404);

    const [items] = await pool.query(
      `SELECT pi.*, pr.name AS product_name, pr.sku, pr.unit, pr.brand
       FROM purchase_items pi
       JOIN products pr ON pr.id = pi.product_id
       WHERE pi.purchase_id = ?`,
      [req.params.id]
    );

    const [payments] = await pool.query(
      "SELECT * FROM payments WHERE party_type = 'supplier' AND purchase_id = ? ORDER BY payment_date DESC",
      [req.params.id]
    );

    ok(res, { ...rows[0], items, payments });
  })
);

router.post(
  '/',
  requirePermission('purchases.manage'),
  asyncHandler(async (req, res) => {
    const { supplier_id, order_date, expected_date, items, notes, receive_now = false } = req.body;
    if (!supplier_id || !Array.isArray(items) || items.length === 0) {
      throw new AppError('Supplier and at least one item are required', 400);
    }

    const purchase = await withTransaction(async (conn) => {
      const [sRows] = await conn.query('SELECT id FROM suppliers WHERE id = ? AND is_active = 1', [supplier_id]);
      if (!sRows[0]) throw new AppError('Supplier not found', 404);

      const [settingsRows] = await conn.query('SELECT po_prefix FROM settings WHERE id = 1');
      const prefix = settingsRows[0]?.po_prefix || 'PO';

      let subtotal = 0;
      let gstTotal = 0;
      const computedItems = [];

      for (const item of items) {
        const [pRows] = await conn.query('SELECT id, gst_percent, purchase_price FROM products WHERE id = ?', [item.product_id]);
        if (!pRows[0]) throw new AppError(`Product #${item.product_id} not found`, 404);

        const qty = Number(item.quantity);
        const unitPrice = Number(item.unit_price ?? pRows[0].purchase_price);
        const gstPercent = Number(item.gst_percent ?? pRows[0].gst_percent);
        if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(unitPrice) || unitPrice < 0 || !Number.isFinite(gstPercent) || gstPercent < 0) {
          throw new AppError('Invalid item quantity, price, or GST percentage', 400);
        }

        const calc = calculateLineTax(qty, unitPrice, gstPercent);
        subtotal = round2(subtotal + calc.lineSubtotal);
        gstTotal = round2(gstTotal + calc.gstAmount);
        computedItems.push({
          product_id: Number(item.product_id),
          quantity: qty,
          unit_price: unitPrice,
          gst_percent: gstPercent,
          gst_amount: calc.gstAmount,
          total_amount: calc.totalAmount,
        });
      }

      const grandTotal = round2(subtotal + gstTotal);
      const poDate = order_date || new Date().toISOString().slice(0, 10);
      const status = receive_now ? 'received' : 'ordered';

      const [ins] = await conn.query(
        `INSERT INTO purchases (po_number, supplier_id, order_date, expected_date, status, subtotal, gst_amount, grand_total, notes, created_by, received_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          `TMP-${Date.now()}`,
          supplier_id,
          poDate,
          expected_date || null,
          status,
          subtotal,
          gstTotal,
          grandTotal,
          notes || null,
          req.user.id,
          receive_now ? new Date() : null,
        ]
      );

      const poNumber = generateDocNumber(prefix, ins.insertId);
      await conn.query('UPDATE purchases SET po_number = ? WHERE id = ?', [poNumber, ins.insertId]);

      for (const ci of computedItems) {
        await conn.query(
          `INSERT INTO purchase_items (purchase_id, product_id, quantity, unit_price, gst_percent, gst_amount, total_amount)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [ins.insertId, ci.product_id, ci.quantity, ci.unit_price, ci.gst_percent, ci.gst_amount, ci.total_amount]
        );

        if (receive_now) {
          await applyStockChange(conn, {
            productId: ci.product_id,
            movementType: 'purchase_receipt',
            quantity: ci.quantity,
            referenceType: 'purchase',
            referenceId: ins.insertId,
            notes: `Stock received against ${poNumber}`,
            userId: req.user.id,
          });
        }
      }

      await conn.query(
        'UPDATE suppliers SET outstanding_balance = outstanding_balance + ? WHERE id = ?',
        [grandTotal, supplier_id]
      );

      const [createdRows] = await conn.query('SELECT * FROM purchases WHERE id = ?', [ins.insertId]);
      return createdRows[0];
    });

    created(res, purchase, 'Purchase order created');
  })
);

router.post(
  '/:id/receive',
  authorize('admin', 'manager', 'staff'),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (conn) => {
      const [rows] = await conn.query('SELECT * FROM purchases WHERE id = ? FOR UPDATE', [req.params.id]);
      const po = rows[0];
      if (!po) throw new AppError('Purchase order not found', 404);
      if (po.status === 'received') throw new AppError('Stock already received for this purchase order', 400);
      if (po.status === 'cancelled') throw new AppError('Cannot receive a cancelled purchase order', 400);

      const [items] = await conn.query('SELECT * FROM purchase_items WHERE purchase_id = ?', [po.id]);
      for (const item of items) {
        await applyStockChange(conn, {
          productId: item.product_id,
          movementType: 'purchase_receipt',
          quantity: item.quantity,
          referenceType: 'purchase',
          referenceId: po.id,
          notes: `Stock received against ${po.po_number}`,
          userId: req.user.id,
        });
      }

      await conn.query("UPDATE purchases SET status = 'received', received_at = NOW() WHERE id = ?", [po.id]);
      const [resRows] = await conn.query('SELECT * FROM purchases WHERE id = ?', [po.id]);
      return resRows[0];
    });

    ok(res, updated, 'Stock received and inventory updated');
  })
);

router.post(
  '/:id/cancel',
  authorize('admin', 'manager'),
  asyncHandler(async (req, res) => {
    await withTransaction(async (conn) => {
      const [rows] = await conn.query('SELECT * FROM purchases WHERE id = ? FOR UPDATE', [req.params.id]);
      const po = rows[0];
      if (!po) throw new AppError('Purchase order not found', 404);
      if (po.status === 'received') throw new AppError('Cannot cancel a received purchase order', 400);
      if (po.status === 'cancelled') throw new AppError('Purchase order is already cancelled', 400);

      await conn.query("UPDATE purchases SET status = 'cancelled' WHERE id = ?", [po.id]);
      const unpaid = round2(Number(po.grand_total) - Number(po.paid_amount));
      if (unpaid > 0) {
        await conn.query(
          'UPDATE suppliers SET outstanding_balance = GREATEST(outstanding_balance - ?, 0) WHERE id = ?',
          [unpaid, po.supplier_id]
        );
      }
    });
    ok(res, null, 'Purchase order cancelled');
  })
);

module.exports = router;
