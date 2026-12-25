const { applyStockChange, adjustStockTo } = require('../../src/services/inventory.service');

function createMockConn(productRow) {
  const queries = [];
  return {
    queries,
    async query(sql, params) {
      queries.push({ sql, params });
      if (sql.includes('FOR UPDATE')) {
        return [productRow ? [{ ...productRow }] : []];
      }
      return [{ affectedRows: 1 }];
    },
  };
}

describe('Inventory Service (Transactional Stock Calculations)', () => {
  test('stock_in increases current_stock and logs movement', async () => {
    const conn = createMockConn({ id: 1, name: 'TMT 12mm', current_stock: 40, reserved_stock: 5, damaged_stock: 0 });
    const res = await applyStockChange(conn, { productId: 1, movementType: 'stock_in', quantity: 10, userId: 1 });
    expect(res.before).toBe(40);
    expect(res.after).toBe(50);
    expect(conn.queries.some((q) => q.sql.includes('INSERT INTO stock_movements'))).toBe(true);
  });

  test('stock_out prevents negative available stock', async () => {
    const conn = createMockConn({ id: 1, name: 'TMT 12mm', current_stock: 10, reserved_stock: 4, damaged_stock: 0 });
    await expect(
      applyStockChange(conn, { productId: 1, movementType: 'stock_out', quantity: 7 })
    ).rejects.toThrow(/Insufficient available stock/);
  });

  test('reserve and sale_dispatch update reserved and current stock accurately', async () => {
    const conn1 = createMockConn({ id: 1, name: 'OPC 53', current_stock: 100, reserved_stock: 10, damaged_stock: 0 });
    const r1 = await applyStockChange(conn1, { productId: 1, movementType: 'reserve', quantity: 20 });
    expect(r1.reserved).toBe(30);
    expect(r1.after).toBe(100);

    const conn2 = createMockConn({ id: 1, name: 'OPC 53', current_stock: 100, reserved_stock: 30, damaged_stock: 0 });
    const r2 = await applyStockChange(conn2, { productId: 1, movementType: 'sale_dispatch', quantity: 20 });
    expect(r2.reserved).toBe(10);
    expect(r2.after).toBe(80);
  });

  test('rejects non-positive or NaN quantity', async () => {
    const conn = createMockConn({ id: 1, name: 'OPC 53', current_stock: 100, reserved_stock: 0, damaged_stock: 0 });
    await expect(applyStockChange(conn, { productId: 1, movementType: 'stock_in', quantity: 0 })).rejects.toThrow();
    await expect(applyStockChange(conn, { productId: 1, movementType: 'stock_in', quantity: NaN })).rejects.toThrow();
  });

  test('adjustStockTo rejects stock below reserved_stock or negative', async () => {
    const conn = createMockConn({ id: 1, name: 'OPC 53', current_stock: 50, reserved_stock: 15 });
    await expect(adjustStockTo(conn, { productId: 1, newStock: 10 })).rejects.toThrow(/reserved quantity/);
    await expect(adjustStockTo(conn, { productId: 1, newStock: -5 })).rejects.toThrow(/negative/);
  });
});
