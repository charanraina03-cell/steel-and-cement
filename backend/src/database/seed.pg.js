require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const bcrypt = require('bcryptjs');
const { PERMISSIONS, ROLE_DEFAULT_PERMISSIONS } = require('./migrate');

async function seedPostgres() {
  let client;
  if (process.env.DATABASE_URL) {
    client = new Client({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.PG_SSL === 'false' ? false : { rejectUnauthorized: false },
    });
    await client.connect();
  } else {
    const host = process.env.PG_HOST || 'localhost';
    const port = Number(process.env.PG_PORT || 5432);
    const user = process.env.PG_USER || 'postgres';
    const password = process.env.PG_PASSWORD || '';
    const dbName = process.env.PG_NAME || 'steel_cement_dms';

    // 1. Ensure database exists
    const adminClient = new Client({ host, port, user, password, database: 'postgres' });
    await adminClient.connect();
    try {
      const exists = await adminClient.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
      if (exists.rowCount === 0) {
        await adminClient.query(`CREATE DATABASE "${dbName}"`);
        console.log(`Created PostgreSQL database: ${dbName}`);
      }
    } finally {
      await adminClient.end();
    }

    // 2. Connect to target database and apply schema
    client = new Client({ host, port, user, password, database: dbName });
    await client.connect();
  }

  try {
    const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.pg.sql'), 'utf8');
    await client.query(schemaSql);

    // Seed permissions & role defaults
    for (const [key, name, mod, desc] of PERMISSIONS) {
      await client.query(
        `INSERT INTO permissions (perm_key, name, module, description)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (perm_key) DO UPDATE SET name = EXCLUDED.name, module = EXCLUDED.module, description = EXCLUDED.description`,
        [key, name, mod, desc]
      );
    }
    for (const [role, keys] of Object.entries(ROLE_DEFAULT_PERMISSIONS)) {
      for (const k of keys) {
        await client.query(
          'INSERT INTO role_permissions (role, perm_key) VALUES ($1, $2) ON CONFLICT DO NOTHING',
          [role, k]
        );
      }
    }

    const userCheck = await client.query('SELECT COUNT(*)::int AS cnt FROM users');
    if (userCheck.rows[0].cnt > 0) {
      console.log('PostgreSQL database already seeded.');
      return;
    }

    await client.query(
      `INSERT INTO settings (id, business_name, gstin, state_code, state_name, address, city, pincode, phone, email)
       VALUES (1, 'Apex Steel & Cement Distributors Pvt. Ltd.', '27AABCA1234F1Z5', '27', 'Maharashtra', 'Plot 42, MIDC Industrial Estate, Chakan', 'Pune', '410501', '+91 98230 11223', 'billing@apexsteelcement.in')`
    );

    const passwordHash = await bcrypt.hash('Password@123', 10);
    await client.query(
      `INSERT INTO users (name, email, phone, password_hash, role) VALUES
       ('Super Admin', 'superadmin@apexsteel.in', '+91 98230 10000', $1, 'super_admin'),
       ('Rajesh Deshmukh', 'admin@apexsteel.in', '+91 98230 10001', $1, 'admin'),
       ('Priya Kulkarni', 'manager@apexsteel.in', '+91 98230 10002', $1, 'manager'),
       ('Amit Sharma', 'staff@apexsteel.in', '+91 98230 10003', $1, 'staff'),
       ('Neha Joshi', 'sales@apexsteel.in', '+91 98230 10005', $1, 'sales_staff'),
       ('Rakesh Nair', 'inventory@apexsteel.in', '+91 98230 10006', $1, 'inventory_staff'),
       ('Sneha Patil', 'accounts@apexsteel.in', '+91 98230 10007', $1, 'accountant'),
       ('Suresh Pawar', 'driver@apexsteel.in', '+91 98230 10004', $1, 'delivery'),
       ('Vikram Patil', 'customer@builder.in', '+91 98230 20001', $1, 'customer')`,
      [passwordHash]
    );

    const custUser = (await client.query("SELECT id FROM users WHERE email = 'customer@builder.in'")).rows[0];
    const driverUser = (await client.query("SELECT id FROM users WHERE email = 'driver@apexsteel.in'")).rows[0];
    const adminUser = (await client.query("SELECT id FROM users WHERE email = 'admin@apexsteel.in'")).rows[0];

    const categories = [
      ['TMT Bars', 'steel', 'Thermo-Mechanically Treated reinforcement steel bars'],
      ['MS Rods', 'steel', 'Mild steel round and square rods'],
      ['Angles', 'steel', 'Equal and unequal structural steel angles'],
      ['Channels', 'steel', 'ISMC structural steel channels'],
      ['Sheets', 'steel', 'HR, CR, and galvanized steel sheets'],
      ['Pipes', 'steel', 'MS & GI structural and plumbing pipes'],
      ['Binding Wire', 'steel', 'Annealed GI & MS rebar binding wire'],
      ['OPC Cement', 'cement', 'Ordinary Portland Cement (43 & 53 Grade)'],
      ['PPC Cement', 'cement', 'Portland Pozzolana Cement'],
      ['PSC Cement', 'cement', 'Portland Slag Cement'],
      ['White Cement', 'cement', 'Decorative & architectural white cement'],
    ];
    for (const [name, type, desc] of categories) {
      await client.query('INSERT INTO categories (name, material_type, description) VALUES ($1, $2, $3)', [name, type, desc]);
    }

    const catRows = (await client.query('SELECT id, name FROM categories')).rows;
    const catMap = Object.fromEntries(catRows.map((c) => [c.name, c.id]));

    const products = [
      ['STL-TMT-12', 'Tata Tiscon 550SD TMT Bar 12mm', catMap['TMT Bars'], 'Tata Tiscon', '12mm / Fe 550D', 'MT', 56500, 61500, 18, 15, 48],
      ['STL-TMT-16', 'JSW Neosteel TMT Bar 16mm', catMap['TMT Bars'], 'JSW Steel', '16mm / Fe 550D', 'MT', 56000, 60800, 18, 15, 36],
      ['STL-TMT-08', 'SAIL SeQR TMT Bar 8mm', catMap['TMT Bars'], 'SAIL', '8mm / Fe 500D', 'MT', 57200, 62200, 18, 12, 9],
      ['STL-MSR-10', 'MS Round Bar 10mm', catMap['MS Rods'], 'SAIL', '10mm / IS 2062', 'MT', 53000, 58000, 18, 10, 22],
      ['STL-ANG-50', 'Structural Steel Angle 50x50x6mm', catMap['Angles'], 'JSW Steel', '50x50x6mm', 'MT', 54500, 59500, 18, 8, 18],
      ['STL-CHN-100', 'ISMC Channel 100x50mm', catMap['Channels'], 'Jindal Panther', '100x50mm', 'MT', 55800, 61000, 18, 8, 14],
      ['STL-SHT-20', 'HR Steel Sheet 2.0mm', catMap['Sheets'], 'Tata Steel', '2.0mm / 1250x2500mm', 'MT', 59000, 64500, 18, 6, 11],
      ['STL-PIP-40', 'APL Apollo MS Square Pipe 40x40mm', catMap['Pipes'], 'APL Apollo', '40x40x2.0mm', 'MT', 61000, 66800, 18, 8, 16],
      ['STL-BWR-20', 'GI Rebar Binding Wire 20 Gauge', catMap['Binding Wire'], 'Tata Wiron', '20 Gauge (25kg Coil)', 'Coil', 1750, 2050, 18, 40, 120],
      ['CEM-OPC-53', 'UltraTech Cement OPC 53 Grade', catMap['OPC Cement'], 'UltraTech', '50kg Bag / OPC 53', 'Bag', 365, 415, 28, 250, 1400],
      ['CEM-PPC-01', 'ACC Suraksha Power PPC Cement', catMap['PPC Cement'], 'ACC', '50kg Bag / PPC', 'Bag', 350, 398, 28, 250, 1150],
      ['CEM-PPC-02', 'Ambuja Plus Roof Special PPC', catMap['PPC Cement'], 'Ambuja', '50kg Bag / PPC', 'Bag', 355, 405, 28, 200, 180],
      ['CEM-PSC-01', 'JSW Concreel HD PSC Cement', catMap['PSC Cement'], 'JSW Cement', '50kg Bag / PSC', 'Bag', 345, 392, 28, 200, 620],
      ['CEM-WHT-25', 'Birla White Portland Cement', catMap['White Cement'], 'Birla White', '25kg Bag', 'Bag', 460, 535, 28, 60, 140],
    ];
    for (const p of products) {
      await client.query(
        `INSERT INTO products (sku, name, category_id, brand, size_grade, unit, purchase_price, selling_price, gst_percent, min_stock_level, current_stock)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        p
      );
    }

    await client.query(
      `INSERT INTO suppliers (name, contact_person, phone, email, gstin, address, city, state_name, state_code, outstanding_balance) VALUES
       ('Tata Steel Downstream Ltd.', 'Manoj Verma', '+91 98111 22334', 'orders@tatasteel-dist.in', '27AAACT2727Q1ZW', 'Bhosari MIDC Sector 7', 'Pune', 'Maharashtra', '27', 245000),
       ('UltraTech Cement Depot', 'Kiran Joshi', '+91 98222 33445', 'depot@ultratech-west.in', '27AAACU1234A1Z9', 'Talegaon Logistics Park', 'Pune', 'Maharashtra', '27', 120000),
       ('JSW Steel Supply Corp', 'Rohan Mehta', '+91 98333 44556', 'sales@jswsupply.in', '27AAACJ4321B1Z2', 'Kalamboli Steel Market', 'Navi Mumbai', 'Maharashtra', '27', 0)`
    );

    await client.query(
      `INSERT INTO customers (user_id, name, company_name, phone, email, gstin, address, city, state_name, state_code, pincode, credit_limit, outstanding_balance) VALUES
       ($1, 'Vikram Patil', 'Patil Infra & Builders', '+91 98230 20001', 'customer@builder.in', '27AABCP9988K1Z1', 'Baner Road, Plot 14', 'Pune', 'Maharashtra', '27', '411045', 1500000, 185000),
       (NULL, 'Sandeep Kulkarni', 'Shree Sai Constructions', '+91 98230 20002', 'accounts@shreesaiconst.in', '27AADCS1122M1Z4', 'Kothrud Industrial Area', 'Pune', 'Maharashtra', '27', '411038', 1000000, 92000)`,
      [custUser.id]
    );

    const supRows = (await client.query('SELECT id FROM suppliers ORDER BY id')).rows;
    const custRows = (await client.query('SELECT id FROM customers ORDER BY id')).rows;
    const prodRows = (await client.query('SELECT id FROM products ORDER BY id')).rows;

    await client.query(
      `INSERT INTO purchases (po_number, supplier_id, order_date, status, subtotal, gst_amount, grand_total, paid_amount, payment_status, created_by, received_at)
       VALUES
       ('PO-2026-00001', $1, CURRENT_DATE - INTERVAL '18 days', 'received', 565000, 101700, 666700, 421700, 'partial', $3, NOW()),
       ('PO-2026-00002', $2, CURRENT_DATE - INTERVAL '7 days', 'received', 182500, 51100, 233600, 113600, 'partial', $3, NOW())`,
      [supRows[0].id, supRows[1].id, adminUser.id]
    );

    await client.query(
      `INSERT INTO sales_orders (order_number, customer_id, order_source, status, subtotal, gst_amount, grand_total, delivery_address, created_by, created_at)
       VALUES
       ('SO-2026-00001', $1, 'admin', 'delivered', 307500, 55350, 362850, 'Baner Road, Plot 14, Pune', $3, NOW() - INTERVAL '14 days'),
       ('SO-2026-00002', $2, 'admin', 'dispatched', 207500, 58100, 265600, 'Kothrud Industrial Area, Pune', $3, NOW() - INTERVAL '4 days'),
       ('SO-2026-00003', $1, 'portal', 'confirmed', 184500, 33210, 217710, 'Baner Road, Plot 14, Pune', $4, NOW() - INTERVAL '1 day')`,
      [custRows[0].id, custRows[1].id, adminUser.id, custUser.id]
    );

    const soRows = (await client.query('SELECT id FROM sales_orders ORDER BY id')).rows;
    await client.query(
      `INSERT INTO sales_order_items (order_id, product_id, quantity, unit_price, gst_percent, gst_amount, total_amount)
       VALUES
       ($1, $2, 5, 61500, 18, 55350, 362850),
       ($3, $4, 500, 415, 28, 58100, 265600),
       ($5, $6, 3, 61500, 18, 33210, 217710)`,
      [soRows[0].id, prodRows[0].id, soRows[1].id, prodRows[9].id, soRows[2].id, prodRows[0].id]
    );

    await client.query(
      `INSERT INTO invoices (invoice_number, order_id, customer_id, invoice_date, due_date, is_interstate, subtotal, cgst_amount, sgst_amount, igst_amount, grand_total, paid_amount, payment_status, created_by)
       VALUES
       ('INV-2026-00001', $1, $2, CURRENT_DATE - INTERVAL '14 days', CURRENT_DATE + INTERVAL '1 day', 0, 307500, 27675, 27675, 0, 362850, 177850, 'partial', $5),
       ('INV-2026-00002', $3, $4, CURRENT_DATE - INTERVAL '4 days', CURRENT_DATE + INTERVAL '11 days', 0, 207500, 29050, 29050, 0, 265600, 173600, 'partial', $5)`,
      [soRows[0].id, custRows[0].id, soRows[1].id, custRows[1].id, adminUser.id]
    );

    const invRows = (await client.query('SELECT id FROM invoices ORDER BY id')).rows;
    await client.query(
      `INSERT INTO payments (receipt_number, party_type, customer_id, invoice_id, amount, payment_mode, reference_number, status, payment_date, recorded_by)
       VALUES
       ('RCPT-2026-00001', 'customer', $1, $2, 177850, 'bank_transfer', 'NEFT-8849201', 'verified', CURRENT_DATE - INTERVAL '10 days', $5),
       ('RCPT-2026-00002', 'customer', $3, $4, 173600, 'upi', 'UPI-99201842', 'verified', CURRENT_DATE - INTERVAL '2 days', $5)`,
      [custRows[0].id, invRows[0].id, custRows[1].id, invRows[1].id, adminUser.id]
    );

    await client.query(
      `INSERT INTO deliveries (order_id, driver_id, vehicle_number, tracking_number, status, scheduled_date, dispatched_at, delivered_at, recipient_name)
       VALUES
       ($1, $4, 'MH-12-TR-4482', 'TRK-101', 'delivered', CURRENT_DATE - INTERVAL '13 days', NOW() - INTERVAL '13 days', NOW() - INTERVAL '12 days', 'Vikram Patil'),
       ($2, $4, 'MH-12-TR-8810', 'TRK-102', 'in_transit', CURRENT_DATE, NOW(), NULL, NULL),
       ($3, NULL, NULL, 'TRK-103', 'pending', CURRENT_DATE + INTERVAL '1 day', NULL, NULL, NULL)`,
      [soRows[0].id, soRows[1].id, soRows[2].id, driverUser.id]
    );

    await client.query(
      `INSERT INTO warehouses (name, code, address, city, manager_name, phone, is_default)
       VALUES ('Main Chakan Yard', 'WH-MAIN', 'Plot 42, MIDC Industrial Estate, Chakan', 'Pune', 'Priya Kulkarni', '+91 98230 11223', 1),
              ('Taloja Steel Depot', 'WH-TALOJA', 'Plot G-18, Taloja MIDC', 'Navi Mumbai', 'Amit Sharma', '+91 98230 10003', 0)`
    );

    const expCats = [
      ['Transport Expenses', 'Truck freight, diesel, and delivery transport charges'],
      ['Labour Expenses', 'Yard and warehouse labour wages'],
      ['Loading and Unloading', 'Crane, forklift, and hamali loading/unloading'],
      ['Shop Expenses', 'Office utilities, rent, stationery, and maintenance'],
      ['Other Expenses', 'Miscellaneous operational expenses'],
    ];
    for (const [name, desc] of expCats) {
      await client.query('INSERT INTO expense_categories (name, description) VALUES ($1, $2) ON CONFLICT DO NOTHING', [name, desc]);
    }
    const expCatRows = (await client.query('SELECT id, name FROM expense_categories')).rows;
    const expMap = Object.fromEntries(expCatRows.map((c) => [c.name, c.id]));
    await client.query(
      `INSERT INTO expenses (expense_number, category_id, title, amount, payment_mode, reference_number, expense_date, notes, recorded_by)
       VALUES
       ('EXP-2026-00001', $1, 'Diesel & Truck Freight - Pune Route', 18500, 'bank_transfer', 'UTR-550129', CURRENT_DATE - INTERVAL '6 days', 'TMT delivery freight', $3),
       ('EXP-2026-00002', $2, 'Crane & Hamali Unloading Charges', 6400, 'cash', NULL, CURRENT_DATE - INTERVAL '3 days', 'Cement wagon unloading', $3)`,
      [expMap['Transport Expenses'], expMap['Loading and Unloading'], adminUser.id]
    );

    console.log('PostgreSQL seed completed successfully!');
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  seedPostgres()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('PostgreSQL seed failed:', err.message);
      process.exit(1);
    });
}

module.exports = { seedPostgres };
