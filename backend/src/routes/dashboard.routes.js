const express = require('express');
const { pool } = require('../config/db');
const { authenticate, requirePermission } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { ok } = require('../utils/response');

const router = express.Router();

router.use(authenticate, requirePermission('dashboard.view'));

router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const [[salesStats]] = await pool.query(`
      SELECT
        COALESCE(SUM(CASE WHEN status != 'cancelled' THEN grand_total ELSE 0 END), 0) AS totalSales,
        COUNT(CASE WHEN status IN ('pending', 'confirmed', 'processing') THEN 1 END) AS pendingOrders
      FROM sales_orders
    `);

    const [[purchaseStats]] = await pool.query(`
      SELECT
        COALESCE(SUM(CASE WHEN status != 'cancelled' THEN grand_total ELSE 0 END), 0) AS totalPurchases,
        COALESCE(SUM(CASE WHEN status != 'cancelled' THEN paid_amount ELSE 0 END), 0) AS totalExpenses
      FROM purchases
    `);

    const [[revenueStats]] = await pool.query(`
      SELECT
        COALESCE(SUM(CASE WHEN party_type = 'customer' AND status = 'verified' THEN amount ELSE 0 END), 0) AS totalRevenue
      FROM payments
    `);

    const [[outstandingStats]] = await pool.query(`
      SELECT
        COALESCE(SUM(grand_total - paid_amount), 0) AS outstandingPayments
      FROM invoices
      WHERE payment_status != 'paid'
    `);

    const [[productStats]] = await pool.query(`
      SELECT
        COUNT(CASE WHEN is_active = 1 THEN 1 END) AS totalProducts,
        COALESCE(SUM(CASE WHEN is_active = 1 THEN GREATEST(current_stock - reserved_stock, 0) ELSE 0 END), 0) AS availableStock
      FROM products
    `);

    const [[customerCount]] = await pool.query('SELECT COUNT(*) AS totalCustomers FROM customers WHERE is_active = 1');
    const [[supplierCount]] = await pool.query('SELECT COUNT(*) AS totalSuppliers FROM suppliers WHERE is_active = 1');

    const [monthlySeries] = await pool.query(`
      SELECT
        m.month_key AS month,
        COALESCE(s.sales, 0) AS sales,
        COALESCE(p.purchases, 0) AS purchases,
        COALESCE(pay.revenue, 0) AS revenue
      FROM (
        SELECT DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL seq.n MONTH), '%Y-%m') AS month_key
        FROM (SELECT 0 n UNION SELECT 1 UNION SELECT 2 UNION SELECT 3 UNION SELECT 4 UNION SELECT 5) seq
      ) m
      LEFT JOIN (
        SELECT DATE_FORMAT(created_at, '%Y-%m') AS mk, SUM(grand_total) AS sales
        FROM sales_orders WHERE status != 'cancelled'
        GROUP BY mk
      ) s ON s.mk = m.month_key
      LEFT JOIN (
        SELECT DATE_FORMAT(order_date, '%Y-%m') AS mk, SUM(grand_total) AS purchases
        FROM purchases WHERE status != 'cancelled'
        GROUP BY mk
      ) p ON p.mk = m.month_key
      LEFT JOIN (
        SELECT DATE_FORMAT(payment_date, '%Y-%m') AS mk, SUM(amount) AS revenue
        FROM payments WHERE party_type = 'customer' AND status = 'verified'
        GROUP BY mk
      ) pay ON pay.mk = m.month_key
      ORDER BY m.month_key ASC
    `);

    const [recentOrders] = await pool.query(`
      SELECT so.id, so.order_number, so.status, so.grand_total, so.created_at,
             c.name AS customer_name, c.company_name
      FROM sales_orders so
      JOIN customers c ON c.id = so.customer_id
      ORDER BY so.created_at DESC
      LIMIT 6
    `);

    const [recentTransactions] = await pool.query(`
      SELECT p.id, p.receipt_number, p.party_type, p.amount, p.payment_mode, p.payment_date, p.status,
             COALESCE(c.name, s.name) AS party_name
      FROM payments p
      LEFT JOIN customers c ON c.id = p.customer_id
      LEFT JOIN suppliers s ON s.id = p.supplier_id
      ORDER BY p.created_at DESC
      LIMIT 6
    `);

    const [lowStockAlerts] = await pool.query(`
      SELECT p.id, p.sku, p.name, p.brand, p.unit, p.current_stock, p.reserved_stock, p.min_stock_level,
             (p.current_stock - p.reserved_stock) AS available_stock,
             cat.name AS category_name
      FROM products p
      JOIN categories cat ON cat.id = p.category_id
      WHERE p.is_active = 1 AND (p.current_stock - p.reserved_stock) <= p.min_stock_level
      ORDER BY available_stock ASC
      LIMIT 8
    `);

    const [pendingDeliveries] = await pool.query(`
      SELECT d.id, d.status, d.scheduled_date, d.vehicle_number, d.tracking_number,
             so.order_number, c.name AS customer_name, c.city,
             u.name AS driver_name
      FROM deliveries d
      JOIN sales_orders so ON so.id = d.order_id
      JOIN customers c ON c.id = so.customer_id
      LEFT JOIN users u ON u.id = d.driver_id
      WHERE d.status IN ('pending', 'assigned', 'dispatched', 'in_transit')
      ORDER BY d.scheduled_date ASC, d.created_at DESC
      LIMIT 6
    `);

    const [topProducts] = await pool.query(`
      SELECT p.id, p.name, p.sku, p.brand, p.unit,
             SUM(soi.quantity) AS total_qty,
             SUM(soi.total_amount) AS total_revenue
      FROM sales_order_items soi
      JOIN sales_orders so ON so.id = soi.order_id
      JOIN products p ON p.id = soi.product_id
      WHERE so.status != 'cancelled'
      GROUP BY p.id, p.name, p.sku, p.brand, p.unit
      ORDER BY total_revenue DESC
      LIMIT 5
    `);

    const [[topCheck]] = await pool.query(`
      SELECT COUNT(CASE WHEN is_active = 1 AND (current_stock - reserved_stock) <= min_stock_level THEN 1 END) AS lowStockProducts
      FROM products
    `);

    let operatingExpenses = 0;
    try {
      const [[expRow]] = await pool.query('SELECT COALESCE(SUM(amount), 0) AS totalOpExp FROM expenses');
      operatingExpenses = Number(expRow?.totalOpExp || 0);
    } catch {
      operatingExpenses = 0;
    }

    const [dailySeries] = await pool.query(`
      SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS day,
             COALESCE(SUM(grand_total), 0) AS sales,
             COUNT(*) AS orders
      FROM sales_orders
      WHERE status != 'cancelled' AND created_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY)
      GROUP BY day
      ORDER BY day ASC
    `);

    const totalSales = Number(salesStats.totalSales);
    const totalPurchases = Number(purchaseStats.totalPurchases);
    const totalExpenses = operatingExpenses > 0 ? operatingExpenses : Number(purchaseStats.totalExpenses);
    const totalProfit = Math.round((totalSales - totalPurchases - operatingExpenses) * 100) / 100;

    const profitAnalysis = monthlySeries.map((m) => ({
      month: m.month,
      sales: Number(m.sales),
      purchases: Number(m.purchases),
      revenue: Number(m.revenue),
      profit: Math.round((Number(m.sales) - Number(m.purchases)) * 100) / 100,
    }));

    ok(res, {
      kpis: {
        totalSales,
        totalPurchases,
        totalRevenue: Number(revenueStats.totalRevenue),
        totalExpenses,
        totalProfit,
        totalProducts: Number(productStats.totalProducts),
        lowStockProducts: Number(topCheck.lowStockProducts),
        totalCustomers: Number(customerCount.totalCustomers),
        totalSuppliers: Number(supplierCount.totalSuppliers),
        availableStock: Number(productStats.availableStock),
        pendingOrders: Number(salesStats.pendingOrders),
        outstandingPayments: Number(outstandingStats.outstandingPayments),
      },
      dailySeries,
      monthlySeries,
      profitAnalysis,
      recentOrders,
      recentTransactions,
      lowStockAlerts,
      pendingDeliveries,
      topProducts,
    });
  })
);

module.exports = router;
