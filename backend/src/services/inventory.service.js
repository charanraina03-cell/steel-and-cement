const { AppError } = require('../middleware/errorHandler');

async function applyStockChange(conn, {
  productId,
  movementType,
  quantity,
  referenceType = null,
  referenceId = null,
  notes = null,
  userId = null,
}) {
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new AppError('Quantity must be greater than zero', 400);
  }

  const [rows] = await conn.query(
    'SELECT id, name, current_stock, reserved_stock, damaged_stock FROM products WHERE id = ? FOR UPDATE',
    [productId]
  );
  const product = rows[0];
  if (!product) {
    throw new AppError(`Product #${productId} not found`, 404);
  }

  const before = Number(product.current_stock);
  const reserved = Number(product.reserved_stock);
  const damaged = Number(product.damaged_stock);
  const available = before - reserved;

  let after = before;
  let nextReserved = reserved;
  let nextDamaged = damaged;

  switch (movementType) {
    case 'stock_in':
    case 'purchase_receipt':
      after = before + qty;
      break;

    case 'stock_out':
      if (available < qty) {
        throw new AppError(`Insufficient available stock for ${product.name}. Available: ${available}`, 400);
      }
      after = before - qty;
      break;

    case 'damaged':
      if (available < qty) {
        throw new AppError(`Cannot mark ${qty} damaged for ${product.name}. Available: ${available}`, 400);
      }
      after = before - qty;
      nextDamaged = damaged + qty;
      break;

    case 'reserve':
      if (available < qty) {
        throw new AppError(`Insufficient available stock for ${product.name}. Available: ${available}`, 400);
      }
      nextReserved = reserved + qty;
      break;

    case 'release':
      nextReserved = Math.max(0, reserved - qty);
      break;

    case 'sale_dispatch':
      if (reserved >= qty) {
        nextReserved = reserved - qty;
        after = before - qty;
      } else if (before >= qty) {
        after = before - qty;
      } else {
        throw new AppError(`Insufficient stock to dispatch ${product.name}`, 400);
      }
      break;

    case 'sale_cancel':
      nextReserved = Math.max(0, reserved - qty);
      break;

    case 'adjustment':
      // Adjustment sets absolute stock level when qty is passed, handled via adjustStockTo
      throw new AppError('Use adjustStockTo for absolute stock adjustments', 400);

    default:
      throw new AppError(`Unsupported movement type: ${movementType}`, 400);
  }

  await conn.query(
    'UPDATE products SET current_stock = ?, reserved_stock = ?, damaged_stock = ? WHERE id = ?',
    [after, nextReserved, nextDamaged, productId]
  );

  await conn.query(
    `INSERT INTO stock_movements
     (product_id, movement_type, quantity, stock_before, stock_after, reference_type, reference_id, notes, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [productId, movementType, qty, before, after, referenceType, referenceId, notes, userId]
  );

  return { before, after, reserved: nextReserved, damaged: nextDamaged };
}

async function adjustStockTo(conn, { productId, newStock, notes = null, userId = null }) {
  const target = Number(newStock);
  if (!Number.isFinite(target) || target < 0) {
    throw new AppError('Adjusted stock cannot be negative', 400);
  }

  const [rows] = await conn.query(
    'SELECT id, name, current_stock, reserved_stock FROM products WHERE id = ? FOR UPDATE',
    [productId]
  );
  const product = rows[0];
  if (!product) {
    throw new AppError(`Product #${productId} not found`, 404);
  }

  if (target < Number(product.reserved_stock)) {
    throw new AppError(
      `Cannot set stock below reserved quantity (${product.reserved_stock}) for ${product.name}`,
      400
    );
  }

  const before = Number(product.current_stock);
  const diff = Math.abs(target - before);

  await conn.query('UPDATE products SET current_stock = ? WHERE id = ?', [target, productId]);
  await conn.query(
    `INSERT INTO stock_movements
     (product_id, movement_type, quantity, stock_before, stock_after, reference_type, notes, created_by)
     VALUES (?, 'adjustment', ?, ?, ?, 'manual', ?, ?)`,
    [productId, diff, before, target, notes || 'Manual stock adjustment', userId]
  );

  return { before, after: target };
}

module.exports = { applyStockChange, adjustStockTo };
