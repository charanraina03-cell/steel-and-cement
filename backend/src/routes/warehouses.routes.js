const express = require('express');
const { pool, withTransaction } = require('../config/db');
const { authenticate, requirePermission } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../middleware/errorHandler');
const { ok, created } = require('../utils/response');
const { logAudit } = require('../services/audit.service');

const router = express.Router();
router.use(authenticate, requirePermission('inventory.view', 'warehouses.manage'));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const [warehouses] = await pool.query('SELECT * FROM warehouses ORDER BY is_default DESC, name ASC');
    const [stock] = await pool.query(
      `SELECT ws.warehouse_id, ws.product_id, ws.quantity, p.sku, p.name AS product_name, p.brand, p.unit, p.min_stock_level
       FROM warehouse_stock ws
       JOIN products p ON p.id = ws.product_id
       WHERE p.is_active = 1
       ORDER BY p.name ASC`
    );
    ok(res, { warehouses, stock });
  })
);

router.post(
  '/',
  requirePermission('warehouses.manage'),
  asyncHandler(async (req, res) => {
    const { name, code, address, city, manager_name, phone, is_default = 0 } = req.body;
    if (!name || !code) throw new AppError('Warehouse name and code are required', 400);

    const [result] = await pool.query(
      `INSERT INTO warehouses (name, code, address, city, manager_name, phone, is_default)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [name.trim(), code.trim().toUpperCase(), address || null, city || null, manager_name || null, phone || null, is_default ? 1 : 0]
    );
    const [rows] = await pool.query('SELECT * FROM warehouses WHERE id = ?', [result.insertId]);
    await logAudit({ user: req.user, action: 'CREATE_WAREHOUSE', module: 'warehouses', entityType: 'warehouse', entityId: result.insertId, details: { name, code }, req });
    created(res, rows[0], 'Warehouse created');
  })
);

router.post(
  '/transfer',
  requirePermission('inventory.manage', 'warehouses.manage'),
  asyncHandler(async (req, res) => {
    const { from_warehouse_id, to_warehouse_id, product_id, quantity, notes } = req.body;
    const qty = Number(quantity);
    if (!from_warehouse_id || !to_warehouse_id || !product_id || !Number.isFinite(qty) || qty <= 0) {
      throw new AppError('Valid source warehouse, destination warehouse, product, and positive quantity are required', 400);
    }
    if (Number(from_warehouse_id) === Number(to_warehouse_id)) {
      throw new AppError('Source and destination warehouses must be different', 400);
    }

    const result = await withTransaction(async (conn) => {
      const [fromRows] = await conn.query(
        'SELECT quantity FROM warehouse_stock WHERE warehouse_id = ? AND product_id = ? FOR UPDATE',
        [from_warehouse_id, product_id]
      );
      const fromQty = Number(fromRows[0]?.quantity || 0);
      if (fromQty < qty) {
        throw new AppError(`Insufficient stock in source warehouse. Available: ${fromQty}`, 400);
      }

      await conn.query(
        'UPDATE warehouse_stock SET quantity = quantity - ? WHERE warehouse_id = ? AND product_id = ?',
        [qty, from_warehouse_id, product_id]
      );
      await conn.query(
        `INSERT INTO warehouse_stock (warehouse_id, product_id, quantity)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE quantity = quantity + VALUES(quantity)`,
        [to_warehouse_id, product_id, qty]
      );

      const [[prod]] = await conn.query('SELECT current_stock FROM products WHERE id = ?', [product_id]);
      const curr = Number(prod?.current_stock || 0);

      await conn.query(
        `INSERT INTO stock_movements (product_id, movement_type, quantity, stock_before, stock_after, reference_type, warehouse_id, to_warehouse_id, notes, created_by)
         VALUES (?, 'transfer_out', ?, ?, ?, 'warehouse_transfer', ?, ?, ?, ?)`,
        [product_id, qty, curr, curr, from_warehouse_id, to_warehouse_id, notes || 'Inter-warehouse transfer', req.user.id]
      );

      return { product_id, from_warehouse_id, to_warehouse_id, transferred: qty };
    });

    await logAudit({ user: req.user, action: 'STOCK_TRANSFER', module: 'warehouses', entityType: 'product', entityId: product_id, details: result, req });
    ok(res, result, 'Stock transferred between warehouses');
  })
);

module.exports = router;
