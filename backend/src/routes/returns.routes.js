const express = require('express');
const { pool, withTransaction } = require('../config/db');
const { authenticate, requirePermission } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../middleware/errorHandler');
const { ok, created } = require('../utils/response');
const { calculateLineTax, generateDocNumber, round2 } = require('../utils/gst');
const { applyStockChange } = require('../services/inventory.service');
const { logAudit } = require('../services/audit.service');

const router = express.Router();
router.use(authenticate, requirePermission('returns.view'));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { return_type } = req.query;
    const where = ['1=1'];
    const params = [];
    if (return_type) {
      where.push('r.return_type = ?');
      params.push(return_type);
    }

    const [rows] = await pool.query(
      `SELECT r.*, c.name AS customer_name, s.name AS supplier_name,
              so.order_number, p.po_number, u.name AS created_by_name
       FROM returns r
       LEFT JOIN customers c ON c.id = r.customer_id
       LEFT JOIN suppliers s ON s.id = r.supplier_id
       LEFT JOIN sales_orders so ON so.id = r.sales_order_id
       LEFT JOIN purchases p ON p.id = r.purchase_id
       LEFT JOIN users u ON u.id = r.created_by
       WHERE ${where.join(' AND ')}
       ORDER BY r.created_at DESC`,
      params
    );
    ok(res, rows);
  })
);

router.post(
  '/',
  requirePermission('returns.manage'),
  asyncHandler(async (req, res) => {
    const { return_type, sales_order_id, invoice_id, purchase_id, customer_id, supplier_id, return_date, reason, items = [] } = req.body;
    if (!['sales_return', 'purchase_return'].includes(return_type)) {
      throw new AppError('return_type must be sales_return or purchase_return', 400);
    }
    if (!Array.isArray(items) || items.length === 0) {
      throw new AppError('At least one return item is required', 400);
    }

    const createdReturn = await withTransaction(async (conn) => {
      let subtotal = 0;
      let gstAmount = 0;
      let totalAmount = 0;
      const computedItems = [];

      for (const item of items) {
        const qty = Number(item.quantity);
        if (!item.product_id || !Number.isFinite(qty) || qty <= 0) {
          throw new AppError('Valid product_id and positive quantity required', 400);
        }
        const [[prod]] = await conn.query('SELECT id, selling_price, purchase_price, gst_percent FROM products WHERE id = ?', [item.product_id]);
        if (!prod) throw new AppError(`Product #${item.product_id} not found`, 404);

        const unitPrice = item.unit_price != null
          ? Number(item.unit_price)
          : (return_type === 'sales_return' ? Number(prod.selling_price) : Number(prod.purchase_price));
        const gstPct = item.gst_percent != null ? Number(item.gst_percent) : Number(prod.gst_percent);
        const line = calculateLineTax(qty, unitPrice, gstPct);

        subtotal = round2(subtotal + line.lineSubtotal);
        gstAmount = round2(gstAmount + line.gstAmount);
        totalAmount = round2(totalAmount + line.totalAmount);

        computedItems.push({ product_id: prod.id, qty, unitPrice, gstPct, gstAmt: line.gstAmount, totalAmt: line.totalAmount });
      }

      const [ins] = await conn.query(
        `INSERT INTO returns (return_number, return_type, sales_order_id, invoice_id, purchase_id, customer_id, supplier_id, return_date, subtotal, gst_amount, total_amount, reason, created_by)
         VALUES ('TMP', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          return_type,
          sales_order_id || null,
          invoice_id || null,
          purchase_id || null,
          customer_id || null,
          supplier_id || null,
          return_date || new Date().toISOString().slice(0, 10),
          subtotal,
          gstAmount,
          totalAmount,
          reason || null,
          req.user.id,
        ]
      );
      const retNo = generateDocNumber(return_type === 'sales_return' ? 'SR' : 'PR', ins.insertId);
      await conn.query('UPDATE returns SET return_number = ? WHERE id = ?', [retNo, ins.insertId]);

      for (const ci of computedItems) {
        await conn.query(
          `INSERT INTO return_items (return_id, product_id, quantity, unit_price, gst_percent, gst_amount, total_amount)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [ins.insertId, ci.product_id, ci.qty, ci.unitPrice, ci.gstPct, ci.gstAmt, ci.totalAmt]
        );

        await applyStockChange(conn, {
          productId: ci.product_id,
          movementType: return_type === 'sales_return' ? 'stock_in' : 'stock_out',
          quantity: ci.qty,
          referenceType: return_type,
          referenceId: ins.insertId,
          notes: `${retNo}: ${reason || return_type}`,
          userId: req.user.id,
        });
      }

      if (return_type === 'sales_return' && customer_id) {
        await conn.query(
          'UPDATE customers SET outstanding_balance = GREATEST(outstanding_balance - ?, 0) WHERE id = ?',
          [totalAmount, customer_id]
        );
      } else if (return_type === 'purchase_return' && supplier_id) {
        await conn.query(
          'UPDATE suppliers SET outstanding_balance = GREATEST(outstanding_balance - ?, 0) WHERE id = ?',
          [totalAmount, supplier_id]
        );
      }

      const [[row]] = await conn.query('SELECT * FROM returns WHERE id = ?', [ins.insertId]);
      return row;
    });

    await logAudit({ user: req.user, action: 'CREATE_RETURN', module: 'returns', entityType: 'return', entityId: createdReturn.id, details: createdReturn, req });
    created(res, createdReturn, 'Return processed and stock updated');
  })
);

module.exports = router;
