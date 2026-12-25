const express = require('express');
const { pool, withTransaction } = require('../config/db');
const { authenticate, requirePermission } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../middleware/errorHandler');
const { ok } = require('../utils/response');
const { applyStockChange, adjustStockTo } = require('../services/inventory.service');

const router = express.Router();
router.use(authenticate, requirePermission('inventory.view'));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { search = '', category_id, low_stock } = req.query;
    const where = ['p.is_active = 1'];
    const params = [];

    if (search) {
      where.push('(p.name LIKE ? OR p.sku LIKE ? OR p.brand LIKE ?)');
      const term = `%${search.trim()}%`;
      params.push(term, term, term);
    }
    if (category_id) {
      where.push('p.category_id = ?');
      params.push(Number(category_id));
    }
    if (low_stock === 'true') {
      where.push('(p.current_stock - p.reserved_stock) <= p.min_stock_level');
    }

    const [items] = await pool.query(
      `SELECT p.id, p.sku, p.name, p.brand, p.size_grade, p.unit,
              p.purchase_price, p.selling_price, p.min_stock_level,
              p.current_stock, p.reserved_stock, p.damaged_stock,
              (p.current_stock - p.reserved_stock) AS available_stock,
              (p.current_stock * p.purchase_price) AS stock_cost_value,
              (p.current_stock * p.selling_price) AS stock_sale_value,
              c.name AS category_name, c.material_type
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE ${where.join(' AND ')}
       ORDER BY available_stock ASC, p.name ASC`,
      params
    );

    const summary = items.reduce(
      (acc, item) => {
        acc.totalUnits += Number(item.current_stock);
        acc.totalAvailable += Number(item.available_stock);
        acc.totalReserved += Number(item.reserved_stock);
        acc.totalDamaged += Number(item.damaged_stock);
        acc.totalCostValuation += Number(item.stock_cost_value);
        acc.totalSaleValuation += Number(item.stock_sale_value);
        if (Number(item.available_stock) <= Number(item.min_stock_level)) {
          acc.lowStockCount += 1;
        }
        return acc;
      },
      {
        totalUnits: 0,
        totalAvailable: 0,
        totalReserved: 0,
        totalDamaged: 0,
        totalCostValuation: 0,
        totalSaleValuation: 0,
        lowStockCount: 0,
      }
    );

    ok(res, { items, summary });
  })
);

router.get(
  '/movements',
  asyncHandler(async (req, res) => {
    const { product_id, movement_type, limit = 100 } = req.query;
    const where = ['1=1'];
    const params = [];

    if (product_id) {
      where.push('sm.product_id = ?');
      params.push(Number(product_id));
    }
    if (movement_type) {
      where.push('sm.movement_type = ?');
      params.push(movement_type);
    }

    const [rows] = await pool.query(
      `SELECT sm.*, p.name AS product_name, p.sku, p.unit, u.name AS user_name
       FROM stock_movements sm
       JOIN products p ON p.id = sm.product_id
       LEFT JOIN users u ON u.id = sm.created_by
       WHERE ${where.join(' AND ')}
       ORDER BY sm.created_at DESC
       LIMIT ?`,
      [...params, Math.min(Number(limit) || 100, 300)]
    );

    ok(res, rows);
  })
);

router.post(
  '/move',
  asyncHandler(async (req, res) => {
    const { product_id, movement_type, quantity, new_stock, notes } = req.body;
    if (!product_id || !movement_type) {
      throw new AppError('product_id and movement_type are required', 400);
    }

    const result = await withTransaction(async (conn) => {
      if (movement_type === 'adjustment') {
        return adjustStockTo(conn, {
          productId: Number(product_id),
          newStock: Number(new_stock),
          notes,
          userId: req.user.id,
        });
      }

      if (!['stock_in', 'stock_out', 'damaged'].includes(movement_type)) {
        throw new AppError('Allowed manual movements: stock_in, stock_out, damaged, adjustment', 400);
      }

      return applyStockChange(conn, {
        productId: Number(product_id),
        movementType: movement_type,
        quantity: Number(quantity),
        referenceType: 'manual',
        notes,
        userId: req.user.id,
      });
    });

    ok(res, result, 'Inventory updated successfully');
  })
);

module.exports = router;
