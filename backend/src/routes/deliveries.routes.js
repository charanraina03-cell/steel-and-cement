const express = require('express');
const { pool, withTransaction } = require('../config/db');
const { authenticate, authorize, requirePermission } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../middleware/errorHandler');
const { ok } = require('../utils/response');
const { applyStockChange } = require('../services/inventory.service');

const router = express.Router();
router.use(authenticate, requirePermission('deliveries.view'));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { status } = req.query;
    const where = ['1=1'];
    const params = [];

    if (req.user.role === 'delivery') {
      where.push('d.driver_id = ?');
      params.push(req.user.id);
    }
    if (status) {
      where.push('d.status = ?');
      params.push(status);
    }

    const [rows] = await pool.query(
      `SELECT d.*, so.order_number, so.grand_total, so.delivery_address, so.status AS order_status,
              c.name AS customer_name, c.phone AS customer_phone, c.city AS customer_city,
              u.name AS driver_name, u.phone AS driver_phone
       FROM deliveries d
       JOIN sales_orders so ON so.id = d.order_id
       JOIN customers c ON c.id = so.customer_id
       LEFT JOIN users u ON u.id = d.driver_id
       WHERE ${where.join(' AND ')}
       ORDER BY d.created_at DESC`,
      params
    );
    ok(res, rows);
  })
);

router.get(
  '/drivers',
  authorize('admin', 'manager', 'staff'),
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      "SELECT id, name, phone, email FROM users WHERE role = 'delivery' AND is_active = 1 ORDER BY name ASC"
    );
    ok(res, rows);
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const { driver_id, vehicle_number, scheduled_date, status, recipient_name, delivery_notes } = req.body;

    const updated = await withTransaction(async (conn) => {
      const [rows] = await conn.query('SELECT * FROM deliveries WHERE id = ? FOR UPDATE', [req.params.id]);
      const delivery = rows[0];
      if (!delivery) throw new AppError('Delivery record not found', 404);

      if (req.user.role === 'delivery' && delivery.driver_id !== req.user.id) {
        throw new AppError('You can only update deliveries assigned to you', 403);
      }

      const nextStatus = status || delivery.status;
      const [oRows] = await conn.query('SELECT * FROM sales_orders WHERE id = ? FOR UPDATE', [delivery.order_id]);
      const order = oRows[0];

      if (['dispatched', 'in_transit', 'delivered'].includes(nextStatus) && !['dispatched', 'delivered'].includes(order.status)) {
        const [items] = await conn.query('SELECT * FROM sales_order_items WHERE order_id = ?', [order.id]);
        for (const item of items) {
          await applyStockChange(conn, {
            productId: item.product_id,
            movementType: 'sale_dispatch',
            quantity: item.quantity,
            referenceType: 'sales_order',
            referenceId: order.id,
            notes: `Dispatched via delivery #${delivery.id}`,
            userId: req.user.id,
          });
        }
      }

      if (nextStatus === 'dispatched' || nextStatus === 'in_transit') {
        await conn.query("UPDATE sales_orders SET status = 'dispatched' WHERE id = ?", [order.id]);
      } else if (nextStatus === 'delivered') {
        await conn.query("UPDATE sales_orders SET status = 'delivered' WHERE id = ?", [order.id]);
      }

      await conn.query(
        `UPDATE deliveries SET
          driver_id = COALESCE(?, driver_id),
          vehicle_number = COALESCE(?, vehicle_number),
          scheduled_date = COALESCE(?, scheduled_date),
          status = ?,
          dispatched_at = CASE WHEN ? IN ('dispatched','in_transit','delivered') AND dispatched_at IS NULL THEN NOW() ELSE dispatched_at END,
          delivered_at = CASE WHEN ? = 'delivered' AND delivered_at IS NULL THEN NOW() ELSE delivered_at END,
          recipient_name = COALESCE(?, recipient_name),
          delivery_notes = COALESCE(?, delivery_notes)
         WHERE id = ?`,
        [
          driver_id ?? null,
          vehicle_number ?? null,
          scheduled_date ?? null,
          nextStatus,
          nextStatus,
          nextStatus,
          recipient_name ?? null,
          delivery_notes ?? null,
          delivery.id,
        ]
      );

      const [resRows] = await conn.query('SELECT * FROM deliveries WHERE id = ?', [delivery.id]);
      return resRows[0];
    });

    ok(res, updated, 'Delivery updated');
  })
);

module.exports = router;
