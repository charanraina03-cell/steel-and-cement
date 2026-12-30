const express = require('express');
const { pool, withTransaction } = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../middleware/errorHandler');
const { ok, created } = require('../utils/response');
const { calculateLineTax, round2, generateDocNumber } = require('../utils/gst');
const { applyStockChange } = require('../services/inventory.service');
const { createNotification } = require('../services/notification.service');
const { sendConfirmationEmail } = require('../services/email.service');

const router = express.Router();

// Public catalog browsing for portal
router.get(
  '/catalog',
  asyncHandler(async (req, res) => {
    const { search = '', category_id, material_type, brand, sort = 'name_asc' } = req.query;
    const where = ['p.is_active = 1'];
    const params = [];

    if (search) {
      where.push('(p.name LIKE ? OR p.brand LIKE ? OR p.size_grade LIKE ? OR p.sku LIKE ?)');
      const term = `%${search.trim()}%`;
      params.push(term, term, term, term);
    }
    if (category_id) {
      where.push('p.category_id = ?');
      params.push(Number(category_id));
    }
    if (material_type) {
      where.push('c.material_type = ?');
      params.push(material_type);
    }
    if (brand) {
      where.push('p.brand = ?');
      params.push(brand);
    }

    const sortMap = {
      name_asc: 'p.name ASC',
      price_asc: 'p.selling_price ASC',
      price_desc: 'p.selling_price DESC',
      newest: 'p.created_at DESC',
    };

    const [products] = await pool.query(
      `SELECT p.id, p.sku, p.name, p.brand, p.size_grade, p.unit, p.selling_price, p.gst_percent,
              GREATEST(p.current_stock - p.reserved_stock, 0) AS available_stock,
              p.image_url, p.description, p.category_id,
              c.name AS category_name, c.material_type
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE ${where.join(' AND ')}
       ORDER BY ${sortMap[sort] || 'p.name ASC'}`,
      params
    );

    const [categories] = await pool.query(
      'SELECT id, name, material_type, description FROM categories WHERE is_active = 1 ORDER BY material_type, name'
    );

    ok(res, { products, categories });
  })
);

router.get(
  '/catalog/:id',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      `SELECT p.id, p.sku, p.name, p.brand, p.size_grade, p.unit, p.selling_price, p.gst_percent,
              GREATEST(p.current_stock - p.reserved_stock, 0) AS available_stock,
              p.image_url, p.description, p.category_id,
              c.name AS category_name, c.material_type
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE p.id = ? AND p.is_active = 1 LIMIT 1`,
      [req.params.id]
    );
    if (!rows[0]) throw new AppError('Product not found', 404);
    ok(res, rows[0]);
  })
);

// Protected customer routes
router.use(authenticate, authorize('customer'));

async function getCustomerForUser(userId) {
  const [rows] = await pool.query('SELECT * FROM customers WHERE user_id = ? LIMIT 1', [userId]);
  if (!rows[0]) throw new AppError('Customer profile not found', 404);
  return rows[0];
}

router.get(
  '/profile',
  asyncHandler(async (req, res) => {
    const customer = await getCustomerForUser(req.user.id);
    ok(res, customer);
  })
);

router.put(
  '/profile',
  asyncHandler(async (req, res) => {
    const customer = await getCustomerForUser(req.user.id);
    const { name, company_name, phone, gstin, address, city, state_name, state_code, pincode } = req.body;

    await pool.query(
      `UPDATE customers SET
        name = COALESCE(?, name),
        company_name = COALESCE(?, company_name),
        phone = COALESCE(?, phone),
        gstin = COALESCE(?, gstin),
        address = COALESCE(?, address),
        city = COALESCE(?, city),
        state_name = COALESCE(?, state_name),
        state_code = COALESCE(?, state_code),
        pincode = COALESCE(?, pincode)
       WHERE id = ?`,
      [
        name || null,
        company_name ?? null,
        phone || null,
        gstin ?? null,
        address ?? null,
        city ?? null,
        state_name ?? null,
        state_code ?? null,
        pincode ?? null,
        customer.id,
      ]
    );
    const [updated] = await pool.query('SELECT * FROM customers WHERE id = ?', [customer.id]);
    ok(res, updated[0], 'Profile updated');
  })
);

router.post(
  '/orders',
  asyncHandler(async (req, res) => {
    const customer = await getCustomerForUser(req.user.id);
    const { items, delivery_address, notes } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      throw new AppError('Cart is empty', 400);
    }

    const order = await withTransaction(async (conn) => {
      const [sRows] = await conn.query('SELECT order_prefix FROM settings WHERE id = 1');
      const prefix = sRows[0]?.order_prefix || 'SO';

      let subtotal = 0;
      let gstTotal = 0;
      const computed = [];

      for (const item of items) {
        const [pRows] = await conn.query(
          'SELECT id, name, selling_price, gst_percent, current_stock, reserved_stock FROM products WHERE id = ? AND is_active = 1 FOR UPDATE',
          [item.product_id]
        );
        const product = pRows[0];
        if (!product) throw new AppError('One of the products is unavailable', 404);

        const qty = Number(item.quantity);
        const available = Number(product.current_stock) - Number(product.reserved_stock);
        if (qty <= 0) throw new AppError('Quantity must be greater than zero', 400);
        if (available < qty) {
          throw new AppError(`Insufficient stock for ${product.name}. Available: ${available}`, 400);
        }

        const calc = calculateLineTax(qty, product.selling_price, product.gst_percent);
        subtotal = round2(subtotal + calc.lineSubtotal);
        gstTotal = round2(gstTotal + calc.gstAmount);
        computed.push({
          product_id: product.id,
          quantity: qty,
          unit_price: product.selling_price,
          gst_percent: product.gst_percent,
          gst_amount: calc.gstAmount,
          total_amount: calc.totalAmount,
        });
      }

      const grandTotal = round2(subtotal + gstTotal);
      const addr = delivery_address || [customer.address, customer.city, customer.state_name].filter(Boolean).join(', ');

      const [ins] = await conn.query(
        `INSERT INTO sales_orders
         (order_number, customer_id, order_source, status, subtotal, gst_amount, grand_total, delivery_address, notes, created_by)
         VALUES (?, ?, 'portal', 'pending', ?, ?, ?, ?, ?, ?)`,
        [`TMP-${Date.now()}`, customer.id, subtotal, gstTotal, grandTotal, addr, notes || null, req.user.id]
      );

      const orderNumber = generateDocNumber(prefix, ins.insertId);
      await conn.query('UPDATE sales_orders SET order_number = ? WHERE id = ?', [orderNumber, ins.insertId]);

      for (const ci of computed) {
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
          notes: `Portal order ${orderNumber}`,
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
        type: 'order_placed',
        title: `New Portal Order ${orderNumber}`,
        message: `${customer.company_name || customer.name} placed an order for ₹${grandTotal.toLocaleString('en-IN')}.`,
        referenceType: 'sales_order',
        referenceId: ins.insertId,
      });

      await createNotification(conn, {
        userId: req.user.id,
        targetRole: 'customer',
        type: 'order_placed',
        title: `Order Placed (${orderNumber})`,
        message: `Your order ${orderNumber} for ₹${grandTotal.toLocaleString('en-IN')} has been received and stock is reserved.`,
        referenceType: 'sales_order',
        referenceId: ins.insertId,
      });

      const [rows] = await conn.query('SELECT * FROM sales_orders WHERE id = ?', [ins.insertId]);
      return rows[0];
    });

    if (customer.email) {
      sendConfirmationEmail({
        to: customer.email,
        subject: `Order Placed (${order.order_number}) — Apex Steel & Cement`,
        heading: `Order ${order.order_number} Received`,
        bodyText: `Hello ${customer.name}, thank you for your order. Stock has been reserved and our team will confirm dispatch shortly.`,
        details: [
          ['Order Number', order.order_number],
          ['Status', 'PENDING CONFIRMATION'],
          ['Grand Total', `₹${Number(order.grand_total).toLocaleString('en-IN')}`],
        ],
      });
    }

    created(res, order, 'Order placed successfully');
  })
);

router.get(
  '/orders',
  asyncHandler(async (req, res) => {
    const customer = await getCustomerForUser(req.user.id);
    const [orders] = await pool.query(
      `SELECT so.*, d.status AS delivery_status, d.tracking_number, d.vehicle_number, d.scheduled_date,
              i.id AS invoice_id, i.invoice_number, i.payment_status
       FROM sales_orders so
       LEFT JOIN deliveries d ON d.order_id = so.id
       LEFT JOIN invoices i ON i.order_id = so.id
       WHERE so.customer_id = ?
       ORDER BY so.created_at DESC`,
      [customer.id]
    );

    for (const ord of orders) {
      const [items] = await pool.query(
        `SELECT soi.*, p.name AS product_name, p.unit, p.brand
         FROM sales_order_items soi
         JOIN products p ON p.id = soi.product_id
         WHERE soi.order_id = ?`,
        [ord.id]
      );
      ord.items = items;
    }

    ok(res, orders);
  })
);

router.get(
  '/invoices',
  asyncHandler(async (req, res) => {
    const customer = await getCustomerForUser(req.user.id);
    const [rows] = await pool.query(
      `SELECT i.*, so.order_number
       FROM invoices i
       JOIN sales_orders so ON so.id = i.order_id
       WHERE i.customer_id = ?
       ORDER BY i.invoice_date DESC`,
      [customer.id]
    );
    ok(res, rows);
  })
);

router.get(
  '/invoices/:id',
  asyncHandler(async (req, res) => {
    const customer = await getCustomerForUser(req.user.id);
    const [rows] = await pool.query(
      `SELECT i.*, so.order_number, so.delivery_address,
              c.name AS customer_name, c.company_name, c.phone AS customer_phone, c.email AS customer_email,
              c.gstin AS customer_gstin, c.address AS customer_address, c.city AS customer_city,
              c.state_name AS customer_state, c.state_code AS customer_state_code
       FROM invoices i
       JOIN sales_orders so ON so.id = i.order_id
       JOIN customers c ON c.id = i.customer_id
       WHERE i.id = ? AND i.customer_id = ? LIMIT 1`,
      [req.params.id, customer.id]
    );
    if (!rows[0]) throw new AppError('Invoice not found', 404);

    const [items] = await pool.query(
      `SELECT soi.*, p.name AS product_name, p.sku, p.unit, p.brand
       FROM sales_order_items soi
       JOIN products p ON p.id = soi.product_id
       WHERE soi.order_id = ?`,
      [rows[0].order_id]
    );
    const [settings] = await pool.query('SELECT * FROM settings WHERE id = 1');
    ok(res, { ...rows[0], items, business: settings[0] || null });
  })
);

router.get(
  '/payments',
  asyncHandler(async (req, res) => {
    const customer = await getCustomerForUser(req.user.id);
    const [rows] = await pool.query(
      `SELECT p.*, i.invoice_number
       FROM payments p
       LEFT JOIN invoices i ON i.id = p.invoice_id
       WHERE p.party_type = 'customer' AND p.customer_id = ?
       ORDER BY p.payment_date DESC`,
      [customer.id]
    );
    ok(res, rows);
  })
);

router.post(
  '/payments',
  asyncHandler(async (req, res) => {
    const customer = await getCustomerForUser(req.user.id);
    const { invoice_id, amount, payment_mode = 'upi', reference_number, notes } = req.body;

    const amt = round2(amount);
    if (!invoice_id) throw new AppError('invoice_id is required', 400);
    if (!Number.isFinite(amt) || amt <= 0) throw new AppError('Amount must be greater than zero', 400);
    if (!['upi', 'bank_transfer', 'card', 'cash'].includes(payment_mode)) {
      throw new AppError('Invalid payment mode', 400);
    }
    if (!reference_number || !String(reference_number).trim()) {
      throw new AppError('Transaction / UTR reference number is required for verification', 400);
    }

    const payment = await withTransaction(async (conn) => {
      const [invRows] = await conn.query(
        'SELECT * FROM invoices WHERE id = ? AND customer_id = ? FOR UPDATE',
        [invoice_id, customer.id]
      );
      const inv = invRows[0];
      if (!inv) throw new AppError('Invoice not found', 404);

      const remaining = round2(Number(inv.grand_total) - Number(inv.paid_amount));
      if (amt > remaining) {
        throw new AppError(`Payment exceeds remaining invoice balance (${remaining})`, 400);
      }

      const [sRows] = await conn.query('SELECT receipt_prefix FROM settings WHERE id = 1');
      const prefix = sRows[0]?.receipt_prefix || 'RCPT';
      const pDate = new Date().toISOString().slice(0, 10);

      const [ins] = await conn.query(
        `INSERT INTO payments
         (receipt_number, party_type, customer_id, invoice_id, amount, payment_mode, reference_number, status, payment_date, notes, recorded_by)
         VALUES (?, 'customer', ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
        [
          `TMP-${Date.now()}`,
          customer.id,
          inv.id,
          amt,
          payment_mode,
          String(reference_number).trim(),
          pDate,
          notes || null,
          req.user.id,
        ]
      );

      const receiptNumber = generateDocNumber(prefix, ins.insertId);
      await conn.query('UPDATE payments SET receipt_number = ? WHERE id = ?', [receiptNumber, ins.insertId]);

      await createNotification(conn, {
        userId: null,
        targetRole: 'staff',
        type: 'payment_submitted',
        title: `Payment Pending Confirmation (${receiptNumber})`,
        message: `${customer.company_name || customer.name} submitted ₹${amt.toLocaleString('en-IN')} (${payment_mode.toUpperCase()} Ref: ${String(reference_number).trim()}) for ${inv.invoice_number}.`,
        referenceType: 'payment',
        referenceId: ins.insertId,
      });

      await createNotification(conn, {
        userId: req.user.id,
        targetRole: 'customer',
        type: 'payment_submitted',
        title: `Payment Submitted (${receiptNumber})`,
        message: `Your payment of ₹${amt.toLocaleString('en-IN')} for ${inv.invoice_number} is pending admin confirmation.`,
        referenceType: 'payment',
        referenceId: ins.insertId,
      });

      const [rows] = await conn.query('SELECT * FROM payments WHERE id = ?', [ins.insertId]);
      return rows[0];
    });

    created(res, payment, 'Payment submitted for confirmation');
  })
);

module.exports = router;
