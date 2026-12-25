const express = require('express');
const { pool } = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { ok } = require('../utils/response');
const { logAudit } = require('../services/audit.service');

const router = express.Router();
router.use(authenticate, authorize('super_admin', 'admin'));

const BACKUP_TABLES = [
  'settings',
  'categories',
  'brands',
  'warehouses',
  'products',
  'warehouse_stock',
  'suppliers',
  'customers',
  'purchases',
  'purchase_items',
  'sales_orders',
  'sales_order_items',
  'invoices',
  'payments',
  'deliveries',
  'expense_categories',
  'expenses',
  'returns',
  'return_items',
  'stock_movements',
];

router.get(
  '/export',
  asyncHandler(async (req, res) => {
    const snapshot = {
      exported_at: new Date().toISOString(),
      exported_by: req.user.email,
      tables: {},
    };

    for (const table of BACKUP_TABLES) {
      try {
        const [rows] = await pool.query(`SELECT * FROM \`${table}\``);
        snapshot.tables[table] = rows;
      } catch {
        snapshot.tables[table] = [];
      }
    }

    await logAudit({ user: req.user, action: 'EXPORT_BACKUP', module: 'backup', details: { tables: BACKUP_TABLES.length }, req });
    res.setHeader('Content-Disposition', `attachment; filename="steel-cement-dms-backup-${new Date().toISOString().slice(0, 10)}.json"`);
    res.json({ success: true, data: snapshot });
  })
);

router.get(
  '/status',
  asyncHandler(async (req, res) => {
    const counts = {};
    for (const table of BACKUP_TABLES) {
      try {
        const [[row]] = await pool.query(`SELECT COUNT(*) AS cnt FROM \`${table}\``);
        counts[table] = row.cnt;
      } catch {
        counts[table] = 0;
      }
    }
    ok(res, { counts, lastChecked: new Date().toISOString() });
  })
);

module.exports = router;
