require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const PERMISSIONS = [
  ['dashboard.view', 'View Dashboard', 'Dashboard', 'Access executive or staff dashboard'],
  ['products.view', 'View Products', 'Catalog', 'View product catalog and pricing'],
  ['products.manage', 'Manage Products', 'Catalog', 'Create, edit, and delete products & categories'],
  ['inventory.view', 'View Inventory', 'Inventory', 'View stock levels, warehouses, and movements'],
  ['inventory.manage', 'Manage Inventory', 'Inventory', 'Stock in/out, adjustments, damaged stock, transfers'],
  ['warehouses.manage', 'Manage Warehouses', 'Inventory', 'Create and manage warehouses'],
  ['purchases.view', 'View Purchases', 'Procurement', 'View purchase orders and history'],
  ['purchases.manage', 'Manage Purchases', 'Procurement', 'Create, receive, and cancel purchase orders'],
  ['suppliers.view', 'View Suppliers', 'Procurement', 'View suppliers and supplier ledgers'],
  ['suppliers.manage', 'Manage Suppliers', 'Procurement', 'Create and edit suppliers'],
  ['customers.view', 'View Customers', 'Sales', 'View customers and customer ledgers'],
  ['customers.manage', 'Manage Customers', 'Sales', 'Create and edit customers'],
  ['orders.view', 'View Sales Orders', 'Sales', 'View sales orders'],
  ['orders.manage', 'Manage Sales Orders', 'Sales', 'Create, confirm, dispatch, and cancel sales orders'],
  ['invoices.view', 'View Invoices', 'Billing', 'View and print GST invoices'],
  ['invoices.manage', 'Manage Invoices', 'Billing', 'Generate and edit GST invoices'],
  ['payments.view', 'View Payments', 'Billing', 'View customer and supplier payments'],
  ['payments.manage', 'Manage Payments', 'Billing', 'Record and verify payments'],
  ['returns.view', 'View Returns', 'Returns', 'View sales and purchase returns'],
  ['returns.manage', 'Manage Returns', 'Returns', 'Process sales and purchase returns'],
  ['expenses.view', 'View Expenses', 'Expenses', 'View business expenses'],
  ['expenses.manage', 'Manage Expenses', 'Expenses', 'Add and delete expenses'],
  ['deliveries.view', 'View Deliveries', 'Logistics', 'View delivery assignments'],
  ['deliveries.manage', 'Manage Deliveries', 'Logistics', 'Update delivery status and assign drivers'],
  ['reports.view', 'View Reports', 'Reports', 'View and export analytical & GST reports'],
  ['staff.manage', 'Manage Staff & Roles', 'Admin', 'Create staff accounts and assign permissions'],
  ['settings.manage', 'Manage Settings & Backup', 'Admin', 'Update GST/business settings and backups'],
  ['audit.view', 'View Audit Logs', 'Admin', 'View system audit trail'],
];

const ROLE_DEFAULT_PERMISSIONS = {
  super_admin: PERMISSIONS.map((p) => p[0]),
  admin: PERMISSIONS.map((p) => p[0]),
  manager: PERMISSIONS.map((p) => p[0]).filter((k) => k !== 'settings.manage'),
  sales_staff: [
    'dashboard.view', 'products.view', 'inventory.view',
    'customers.view', 'customers.manage', 'orders.view', 'orders.manage',
    'invoices.view', 'invoices.manage', 'payments.view', 'payments.manage',
    'returns.view', 'deliveries.view',
  ],
  inventory_staff: [
    'dashboard.view', 'products.view', 'products.manage',
    'inventory.view', 'inventory.manage', 'warehouses.manage',
    'purchases.view', 'purchases.manage', 'suppliers.view',
    'returns.view', 'returns.manage', 'deliveries.view', 'deliveries.manage',
  ],
  accountant: [
    'dashboard.view', 'customers.view', 'suppliers.view',
    'orders.view', 'invoices.view', 'invoices.manage',
    'payments.view', 'payments.manage', 'expenses.view', 'expenses.manage',
    'returns.view', 'reports.view',
  ],
  staff: [
    'dashboard.view', 'products.view', 'inventory.view',
    'customers.view', 'customers.manage', 'orders.view', 'orders.manage',
    'invoices.view', 'invoices.manage', 'payments.view', 'payments.manage',
    'deliveries.view',
  ],
  delivery: ['deliveries.view', 'deliveries.manage'],
  customer: [],
};

async function ensureColumn(conn, dbName, table, column, definition) {
  const [rows] = await conn.query(
    `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [dbName, table, column]
  );
  if (rows[0].cnt === 0) {
    await conn.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  }
}

async function runMigrations(existingConn = null) {
  const dbName = process.env.DB_NAME || 'steel_cement_dms';
  const conn = existingConn || (await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
  }));

  try {
    const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    await conn.query(schemaSql);
    await conn.query(`USE \`${dbName}\``);

    // 1. Expand users.role ENUM
    await conn.query(`
      ALTER TABLE users MODIFY COLUMN role
      ENUM('super_admin','admin','manager','sales_staff','inventory_staff','accountant','staff','delivery','customer')
      NOT NULL DEFAULT 'staff'
    `);

    // 2. Expand stock_movements.movement_type & add warehouse columns
    await conn.query(`
      ALTER TABLE stock_movements MODIFY COLUMN movement_type
      ENUM('opening_stock','stock_in','stock_out','adjustment','damaged','reserve','release','purchase_receipt','sale_dispatch','sale_cancel','transfer_in','transfer_out','sales_return','purchase_return')
      NOT NULL
    `);
    await ensureColumn(conn, dbName, 'stock_movements', 'warehouse_id', 'INT NULL AFTER reference_id');
    await ensureColumn(conn, dbName, 'stock_movements', 'to_warehouse_id', 'INT NULL AFTER warehouse_id');

    // 3. Settings GST configurable fields
    await ensureColumn(conn, dbName, 'settings', 'default_steel_gst', 'DECIMAL(5,2) NOT NULL DEFAULT 18.00');
    await ensureColumn(conn, dbName, 'settings', 'default_cement_gst', 'DECIMAL(5,2) NOT NULL DEFAULT 28.00');
    await ensureColumn(conn, dbName, 'settings', 'allow_interstate_igst', 'TINYINT(1) NOT NULL DEFAULT 1');

    // 4. Discount fields on sales_orders and invoices
    await ensureColumn(conn, dbName, 'sales_orders', 'discount_percent', 'DECIMAL(5,2) NOT NULL DEFAULT 0.00 AFTER subtotal');
    await ensureColumn(conn, dbName, 'sales_orders', 'discount_amount', 'DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER discount_percent');
    await ensureColumn(conn, dbName, 'invoices', 'discount_percent', 'DECIMAL(5,2) NOT NULL DEFAULT 0.00 AFTER subtotal');
    await ensureColumn(conn, dbName, 'invoices', 'discount_amount', 'DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER discount_percent');

    // 5. RBAC tables
    await conn.query(`
      CREATE TABLE IF NOT EXISTS permissions (
        perm_key VARCHAR(80) PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        module VARCHAR(60) NOT NULL,
        description VARCHAR(255) NULL
      ) ENGINE=InnoDB;

      CREATE TABLE IF NOT EXISTS role_permissions (
        role VARCHAR(40) NOT NULL,
        perm_key VARCHAR(80) NOT NULL,
        PRIMARY KEY (role, perm_key),
        CONSTRAINT fk_rp_perm FOREIGN KEY (perm_key) REFERENCES permissions(perm_key) ON DELETE CASCADE
      ) ENGINE=InnoDB;

      CREATE TABLE IF NOT EXISTS user_permissions (
        user_id INT NOT NULL,
        perm_key VARCHAR(80) NOT NULL,
        allowed TINYINT(1) NOT NULL DEFAULT 1,
        PRIMARY KEY (user_id, perm_key),
        CONSTRAINT fk_up_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_up_perm FOREIGN KEY (perm_key) REFERENCES permissions(perm_key) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);

    // 6. Brands & Warehouses
    await conn.query(`
      CREATE TABLE IF NOT EXISTS brands (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(120) NOT NULL UNIQUE,
        material_type ENUM('steel','cement','other') NOT NULL DEFAULT 'steel',
        description VARCHAR(255) NULL,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB;

      CREATE TABLE IF NOT EXISTS warehouses (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(140) NOT NULL,
        code VARCHAR(30) NOT NULL UNIQUE,
        address VARCHAR(255) NULL,
        city VARCHAR(80) NULL,
        manager_name VARCHAR(120) NULL,
        phone VARCHAR(30) NULL,
        is_default TINYINT(1) NOT NULL DEFAULT 0,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB;

      CREATE TABLE IF NOT EXISTS warehouse_stock (
        warehouse_id INT NOT NULL,
        product_id INT NOT NULL,
        quantity DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (warehouse_id, product_id),
        CONSTRAINT fk_ws_warehouse FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE,
        CONSTRAINT fk_ws_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);

    // 7. Expenses
    await conn.query(`
      CREATE TABLE IF NOT EXISTS expense_categories (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL UNIQUE,
        description VARCHAR(255) NULL,
        is_active TINYINT(1) NOT NULL DEFAULT 1
      ) ENGINE=InnoDB;

      CREATE TABLE IF NOT EXISTS expenses (
        id INT AUTO_INCREMENT PRIMARY KEY,
        expense_number VARCHAR(50) NOT NULL UNIQUE,
        category_id INT NOT NULL,
        title VARCHAR(160) NOT NULL,
        amount DECIMAL(14,2) NOT NULL,
        payment_mode ENUM('cash','upi','bank_transfer','card') NOT NULL DEFAULT 'cash',
        reference_number VARCHAR(100) NULL,
        expense_date DATE NOT NULL,
        notes TEXT NULL,
        recorded_by INT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_exp_cat FOREIGN KEY (category_id) REFERENCES expense_categories(id),
        CONSTRAINT fk_exp_user FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL,
        INDEX idx_expenses_date (expense_date),
        INDEX idx_expenses_cat (category_id)
      ) ENGINE=InnoDB;
    `);

    // 8. Returns (Sales Return & Purchase Return)
    await conn.query(`
      CREATE TABLE IF NOT EXISTS returns (
        id INT AUTO_INCREMENT PRIMARY KEY,
        return_number VARCHAR(50) NOT NULL UNIQUE,
        return_type ENUM('sales_return','purchase_return') NOT NULL,
        sales_order_id INT NULL,
        invoice_id INT NULL,
        purchase_id INT NULL,
        customer_id INT NULL,
        supplier_id INT NULL,
        return_date DATE NOT NULL,
        subtotal DECIMAL(14,2) NOT NULL DEFAULT 0.00,
        gst_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
        total_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
        reason VARCHAR(255) NULL,
        status ENUM('processed','cancelled') NOT NULL DEFAULT 'processed',
        created_by INT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_ret_order FOREIGN KEY (sales_order_id) REFERENCES sales_orders(id) ON DELETE SET NULL,
        CONSTRAINT fk_ret_inv FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE SET NULL,
        CONSTRAINT fk_ret_pur FOREIGN KEY (purchase_id) REFERENCES purchases(id) ON DELETE SET NULL,
        CONSTRAINT fk_ret_cust FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL,
        CONSTRAINT fk_ret_sup FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL,
        CONSTRAINT fk_ret_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
        INDEX idx_returns_type (return_type),
        INDEX idx_returns_date (return_date)
      ) ENGINE=InnoDB;

      CREATE TABLE IF NOT EXISTS return_items (
        id INT AUTO_INCREMENT PRIMARY KEY,
        return_id INT NOT NULL,
        product_id INT NOT NULL,
        quantity DECIMAL(12,2) NOT NULL,
        unit_price DECIMAL(12,2) NOT NULL,
        gst_percent DECIMAL(5,2) NOT NULL DEFAULT 0.00,
        gst_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
        total_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
        CONSTRAINT fk_ritems_ret FOREIGN KEY (return_id) REFERENCES returns(id) ON DELETE CASCADE,
        CONSTRAINT fk_ritems_prod FOREIGN KEY (product_id) REFERENCES products(id)
      ) ENGINE=InnoDB;
    `);

    // 9. Audit Logs
    await conn.query(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NULL,
        user_name VARCHAR(120) NULL,
        user_role VARCHAR(40) NULL,
        action VARCHAR(80) NOT NULL,
        module VARCHAR(60) NOT NULL,
        entity_type VARCHAR(60) NULL,
        entity_id VARCHAR(60) NULL,
        details TEXT NULL,
        ip_address VARCHAR(60) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
        INDEX idx_audit_module (module),
        INDEX idx_audit_created (created_at)
      ) ENGINE=InnoDB;
    `);

    // Seed permissions & role_permissions idempotently
    for (const [key, name, mod, desc] of PERMISSIONS) {
      await conn.query(
        `INSERT INTO permissions (perm_key, name, module, description)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name = VALUES(name), module = VALUES(module), description = VALUES(description)`,
        [key, name, mod, desc]
      );
    }

    for (const [role, keys] of Object.entries(ROLE_DEFAULT_PERMISSIONS)) {
      for (const k of keys) {
        await conn.query(
          'INSERT IGNORE INTO role_permissions (role, perm_key) VALUES (?, ?)',
          [role, k]
        );
      }
    }

    // Seed default expense categories
    const expCats = [
      ['Transport Expenses', 'Truck freight, diesel, and delivery transport charges'],
      ['Labour Expenses', 'Yard and warehouse labour wages'],
      ['Loading and Unloading', 'Crane, forklift, and hamali loading/unloading'],
      ['Shop Expenses', 'Office utilities, rent, stationery, and maintenance'],
      ['Other Expenses', 'Miscellaneous operational expenses'],
    ];
    for (const [name, desc] of expCats) {
      await conn.query(
        'INSERT IGNORE INTO expense_categories (name, description) VALUES (?, ?)',
        [name, desc]
      );
    }

    // Seed default warehouse if none exists
    const [[whCount]] = await conn.query('SELECT COUNT(*) AS cnt FROM warehouses');
    if (whCount.cnt === 0) {
      await conn.query(
        `INSERT INTO warehouses (name, code, address, city, manager_name, phone, is_default)
         VALUES ('Main Chakan Yard', 'WH-MAIN', 'Plot 42, MIDC Industrial Estate, Chakan', 'Pune', 'Priya Kulkarni', '+91 98230 11223', 1),
                ('Taloja Steel Depot', 'WH-TALOJA', 'Plot G-18, Taloja MIDC', 'Navi Mumbai', 'Amit Sharma', '+91 98230 10003', 0)`
      );
      const [[mainWh]] = await conn.query("SELECT id FROM warehouses WHERE is_default = 1 LIMIT 1");
      if (mainWh) {
        await conn.query(
          `INSERT IGNORE INTO warehouse_stock (warehouse_id, product_id, quantity)
           SELECT ?, id, current_stock FROM products`,
          [mainWh.id]
        );
      }
    }

    // Seed brands from existing products
    await conn.query(`
      INSERT IGNORE INTO brands (name, material_type)
      SELECT DISTINCT p.brand, c.material_type
      FROM products p
      JOIN categories c ON c.id = p.category_id
      WHERE p.brand IS NOT NULL AND p.brand != ''
    `);

    console.log('Migrations completed successfully.');
  } finally {
    if (!existingConn) await conn.end();
  }
}

if (require.main === module) {
  runMigrations()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}

module.exports = { runMigrations, PERMISSIONS, ROLE_DEFAULT_PERMISSIONS };
