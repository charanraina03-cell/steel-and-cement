const express = require('express');
const { pool, withTransaction } = require('../config/db');
const { authenticate, requirePermission } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../middleware/errorHandler');
const { ok, created } = require('../utils/response');
const { calculateLineTax, round2, generateDocNumber } = require('../utils/gst');
const { applyStockChange } = require('../services/inventory.service');
const { createNotification } = require('../services/notification.service');
const { sendConfirmationEmail } = require('../services/email.service');

const router = express.Router();
router.use(authenticate, requirePermission('orders.view'));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { status, search = '' } = req.query;
    const where = ['1=1'];
    const params = [];

    if (status) {
      where.push('so.status = ?');
      params.push(status);
    }
    if (search) {
      where.push('(so.order_number LIKE ? OR c.name LIKE ? OR c.company_name LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    const [rows] = await pool.query(
      `SELECT so.*, c.name AS customer_name, c.company_name, c.phone AS customer_phone,
              inv.id AS invoice_id, inv.invoice_number, inv.payment_status,
              d.status AS delivery_status
       FROM sales_orders so
       JOIN customers c ON c.id = so.customer_id
       LEFT JOIN invoices inv ON inv.order_id = so.id
       LEFT JOIN deliveries d ON d.order_id = so.id
       WHERE ${where.join(' AND ')}
       ORDER BY so.created_at DESC`,
      params
    );
    ok(res, rows);
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      `SELECT so.*, c.name AS customer_name, c.company_name, c.phone AS customer_phone,
              c.email AS customer_email, c.gstin AS customer_gstin, c.address AS customer_address,
              c.city AS customer_city, c.state_name AS customer_state, c.state_code AS customer_state_code
       FROM sales_orders so
       JOIN customers c ON c.id = so.customer_id
       WHERE so.id = ? LIMIT 1`,
      [req.params.id]
    );
    if (!rows[0]) throw new AppError('Sales order not found', 404);

    const [items] = await pool.query(
      `SELECT soi.*, p.name AS product_name, p.sku, p.unit, p.brand, p.size_grade
       FROM sales_order_items soi
       JOIN products p ON p.id = soi.product_id
       WHERE soi.order_id = ?`,
      [req.params.id]
    );
    const [invoices] = await pool.query('SELECT * FROM invoices WHERE order_id = ?', [req.params.id]);
    const [deliveries] = await pool.query('SELECT * FROM deliveries WHERE order_id = ?', [req.params.id]);

    ok(res, { ...rows[0], items, invoice: invoices[0] || null, delivery: deliveries[0] || null });
  })
);

router.post(
  '/',
  requirePermission('orders.manage'),
  asyncHandler(async (req, res) => {
    const { customer_id, items, delivery_address, notes, confirm_now = true } = req.body;
    if (!customer_id || !Array.isArray(items) || items.length === 0) {
      throw new AppError('Customer and at least one product item are required', 400);
    }

    const order = await withTransaction(async (conn) => {
      const [cRows] = await conn.query('SELECT * FROM customers WHERE id = ? AND is_active = 1', [customer_id]);
      if (!cRows[0]) throw new AppError('Customer not found', 404);

      const [settingsRows] = await conn.query('SELECT order_prefix FROM settings WHERE id = 1');
      const prefix = settingsRows[0]?.order_prefix || 'SO';

      let subtotal = 0;
      let gstTotal = 0;
      const computedItems = [];
      const qtyByProduct = new Map();

      for (const item of items) {
        const [pRows] = await conn.query(
          'SELECT id, name, selling_price, gst_percent, current_stock, reserved_stock FROM products WHERE id = ? FOR UPDATE',
          [item.product_id]
        );
        const product = pRows[0];
        if (!product) throw new AppError(`Product #${item.product_id} not found`, 404);

        const qty = Number(item.quantity);
        if (!Number.isFinite(qty) || qty <= 0) {
          throw new AppError('Item quantity must be a positive number', 400);
        }

        const prevQty = qtyByProduct.get(product.id) || 0;
        const nextTotalQty = prevQty + qty;
        const available = Number(product.current_stock) - Number(product.reserved_stock);
        if (available < nextTotalQty) {
          throw new AppError(`Insufficient available stock for ${product.name}. Available: ${available}`, 400);
        }
        qtyByProduct.set(product.id, nextTotalQty);

        const unitPrice = Number(item.unit_price ?? product.selling_price);
        const gstPercent = Number(item.gst_percent ?? product.gst_percent);
        if (!Number.isFinite(unitPrice) || unitPrice < 0) {
          throw new AppError('Unit price must be a non-negative number', 400);
        }
        if (!Number.isFinite(gstPercent) || gstPercent < 0 || gstPercent > 100) {
          throw new AppError('GST percent must be between 0 and 100', 400);
        }
        const calc = calculateLineTax(qty, unitPrice, gstPercent);

        subtotal = round2(subtotal + calc.lineSubtotal);
        gstTotal = round2(gstTotal + calc.gstAmount);
        computedItems.push({
          product_id: product.id,
          quantity: qty,
          unit_price: unitPrice,
          gst_percent: gstPercent,
          gst_amount: calc.gstAmount,
          total_amount: calc.totalAmount,
        });
      }

      const grandTotal = round2(subtotal + gstTotal);
      const status = confirm_now ? 'confirmed' : 'pending';
      const address = delivery_address || [cRows[0].address, cRows[0].city, cRows[0].state_name].filter(Boolean).join(', ');

      const [ins] = await conn.query(
        `INSERT INTO sales_orders (order_number, customer_id, order_source, status, subtotal, gst_amount, grand_total, delivery_address, notes, created_by)
         VALUES (?, ?, 'admin', ?, ?, ?, ?, ?, ?, ?)`,
        [`TMP-${Date.now()}`, customer_id, status, subtotal, gstTotal, grandTotal, address, notes || null, req.user.id]
      );

      const orderNumber = generateDocNumber(prefix, ins.insertId);
      await conn.query('UPDATE sales_orders SET order_number = ? WHERE id = ?', [orderNumber, ins.insertId]);

      for (const ci of computedItems) {
        await conn.query(
          `INSERT INTO sales_order_items (order_id, product_id, quantity, unit_price, gst_percent, gst_amount, total_amount)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [ins.insertId, ci.product_id, ci.quantity, ci.unit_price, ci.gst_percent, ci.gst_amount, ci.total_amount]
        );

        await applyStockChange(conn, {
          productId: ci.product_id,
          movementType: 'reserve',
          quantity: ci.quantity,
          referenceType: 'sales_order',
          referenceId: ins.insertId,
          notes: `Reserved for ${orderNumber}`,
          userId: req.user.id,
        });
      }

      await conn.query(
        `INSERT INTO deliveries (order_id, status, tracking_number, scheduled_date)
         VALUES (?, 'pending', ?, DATE_ADD(CURDATE(), INTERVAL 2 DAY))`,
        [ins.insertId, `TRK-${ins.insertId}${Math.floor(100 + Math.random() * 900)}`]
      );

      await createNotification(conn, {
        userId: null,
        targetRole: 'staff',
        type: 'order_confirmed',
        title: `Order ${orderNumber} ${status === 'confirmed' ? 'Confirmed' : 'Created'}`,
        message: `Sales order ${orderNumber} for ${cRows[0].company_name || cRows[0].name} (₹${grandTotal.toLocaleString('en-IN')}) is ${status}.`,
        referenceType: 'sales_order',
        referenceId: ins.insertId,
      });

      if (cRows[0].user_id) {
        await createNotification(conn, {
          userId: cRows[0].user_id,
          targetRole: 'customer',
          type: 'order_confirmed',
          title: `Order ${orderNumber} ${status === 'confirmed' ? 'Confirmed' : 'Placed'}`,
          message: `Your order ${orderNumber} for ₹${grandTotal.toLocaleString('en-IN')} has been ${status}.`,
          referenceType: 'sales_order',
          referenceId: ins.insertId,
        });
      }

      const [createdRows] = await conn.query('SELECT * FROM sales_orders WHERE id = ?', [ins.insertId]);
      return { order: createdRows[0], customer: cRows[0] };
    });

    if (order.customer?.email) {
      sendConfirmationEmail({
        to: order.customer.email,
        subject: `Order ${order.order.order_number} Confirmed — Apex Steel & Cement`,
        heading: `Order ${order.order.order_number} ${order.order.status === 'confirmed' ? 'Confirmed' : 'Created'}`,
        bodyText: `Hello ${order.customer.name}, your sales order has been ${order.order.status}.`,
        details: [
          ['Order Number', order.order.order_number],
          ['Status', order.order.status.toUpperCase()],
          ['Grand Total', `₹${Number(order.order.grand_total).toLocaleString('en-IN')}`],
        ],
      });
    }

    created(res, order.order, 'Sales order created and stock reserved');
  })
);

router.patch(
  '/:id/status',
  asyncHandler(async (req, res) => {
    const { status } = req.body;
    const allowed = ['pending', 'confirmed', 'processing', 'dispatched', 'delivered', 'cancelled'];
    if (!allowed.includes(status)) throw new AppError('Invalid order status', 400);

    const updated = await withTransaction(async (conn) => {
      const [rows] = await conn.query('SELECT * FROM sales_orders WHERE id = ? FOR UPDATE', [req.params.id]);
      const order = rows[0];
      if (!order) throw new AppError('Order not found', 404);
      if (order.status === 'cancelled') throw new AppError('Cancelled orders cannot be modified', 400);
      if (order.status === status) return order;

      const [items] = await conn.query('SELECT * FROM sales_order_items WHERE order_id = ?', [order.id]);

      if (status === 'cancelled') {
        if (['dispatched', 'delivered'].includes(order.status)) {
          throw new AppError('Cannot cancel an order that has already been dispatched or delivered', 400);
        }
        for (const item of items) {
          await applyStockChange(conn, {
            productId: item.product_id,
            movementType: 'sale_cancel',
            quantity: item.quantity,
            referenceType: 'sales_order',
            referenceId: order.id,
            notes: `Released stock on cancellation of ${order.order_number}`,
            userId: req.user.id,
          });
        }
      } else if (status === 'dispatched' && !['dispatched', 'delivered'].includes(order.status)) {
        for (const item of items) {
          await applyStockChange(conn, {
            productId: item.product_id,
            movementType: 'sale_dispatch',
            quantity: item.quantity,
            referenceType: 'sales_order',
            referenceId: order.id,
            notes: `Dispatched against ${order.order_number}`,
            userId: req.user.id,
          });
        }
        await conn.query(
          "UPDATE deliveries SET status = 'dispatched', dispatched_at = COALESCE(dispatched_at, NOW()) WHERE order_id = ?",
          [order.id]
        );
      } else if (status === 'delivered') {
        if (order.status !== 'dispatched') {
          for (const item of items) {
            await applyStockChange(conn, {
              productId: item.product_id,
              movementType: 'sale_dispatch',
              quantity: item.quantity,
              referenceType: 'sales_order',
              referenceId: order.id,
              notes: `Dispatched & delivered against ${order.order_number}`,
              userId: req.user.id,
            });
          }
        }
        await conn.query(
          "UPDATE deliveries SET status = 'delivered', dispatched_at = COALESCE(dispatched_at, NOW()), delivered_at = NOW() WHERE order_id = ?",
          [order.id]
        );
      }

      await conn.query('UPDATE sales_orders SET status = ? WHERE id = ?', [status, order.id]);

      const label = status.charAt(0).toUpperCase() + status.slice(1);
      await createNotification(conn, {
        userId: null,
        targetRole: 'staff',
        type: 'order_status',
        title: `Order ${order.order_number} ${label}`,
        message: `Sales order ${order.order_number} status updated to "${status}".`,
        referenceType: 'sales_order',
        referenceId: order.id,
      });

      const [custUsers] = await conn.query(
        'SELECT c.user_id, COALESCE(c.email, u.email) AS email, c.name FROM customers c LEFT JOIN users u ON u.id = c.user_id WHERE c.id = ?',
        [order.customer_id]
      );
      if (custUsers[0]?.user_id) {
        await createNotification(conn, {
          userId: custUsers[0].user_id,
          targetRole: 'customer',
          type: 'order_status',
          title: `Order ${order.order_number} ${label}`,
          message: `Your order ${order.order_number} status has been updated to "${status}".`,
          referenceType: 'sales_order',
          referenceId: order.id,
        });
      }

      const [resRows] = await conn.query('SELECT * FROM sales_orders WHERE id = ?', [order.id]);
      return { order: resRows[0], customer: custUsers[0] || null };
    });

    let emailResult = { sent: false, reason: 'no_recipient' };
    if (updated.customer?.email) {
      const label = status.charAt(0).toUpperCase() + status.slice(1);
      emailResult = await sendConfirmationEmail({
        to: updated.customer.email,
        subject: `Order ${updated.order.order_number} ${label} — Apex Steel & Cement`,
        heading: `Order ${updated.order.order_number} ${label}`,
        bodyText: `Hello ${updated.customer.name}, your order status has been updated to ${status}.`,
        details: [
          ['Order Number', updated.order.order_number],
          ['Status', status.toUpperCase()],
          ['Grand Total', `₹${Number(updated.order.grand_total).toLocaleString('en-IN')}`],
        ],
      });
    }

    ok(res, updated.order, `Order status updated to ${status}`, 200, {
      emailResult,
      recipientEmail: updated.customer?.email || null,
    });
  })
);

module.exports = router;
