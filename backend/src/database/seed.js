require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const { runMigrations } = require('./migrate');

async function seed() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
  });

  try {
    const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    await connection.query(schemaSql);
    await connection.query(`USE \`${process.env.DB_NAME || 'steel_cement_dms'}\``);

    const [[userCheck]] = await connection.query('SELECT COUNT(*) AS cnt FROM users');
    if (userCheck.cnt > 0) {
      console.log('Database already seeded. Skipping duplicate seed.');
      return;
    }

    await connection.query(
      `INSERT INTO settings (id, business_name, gstin, state_code, state_name, address, city, pincode, phone, email)
       VALUES (1, 'Apex Steel & Cement Distributors Pvt. Ltd.', '27AABCA1234F1Z5', '27', 'Maharashtra', 'Plot 42, MIDC Industrial Estate, Chakan', 'Pune', '410501', '+91 98230 11223', 'billing@apexsteelcement.in')`
    );

    const passwordHash = await bcrypt.hash('Password@123', 10);
    await connection.query(
      `INSERT INTO users (name, email, phone, password_hash, role) VALUES
       ('Rajesh Deshmukh', 'admin@apexsteel.in', '+91 98230 10001', ?, 'admin'),
       ('Priya Kulkarni', 'manager@apexsteel.in', '+91 98230 10002', ?, 'manager'),
       ('Amit Sharma', 'staff@apexsteel.in', '+91 98230 10003', ?, 'staff'),
       ('Suresh Pawar', 'driver@apexsteel.in', '+91 98230 10004', ?, 'delivery'),
       ('Vikram Patil', 'customer@builder.in', '+91 98230 20001', ?, 'customer')`,
      [passwordHash, passwordHash, passwordHash, passwordHash, passwordHash]
    );

    const [[custUser]] = await connection.query("SELECT id FROM users WHERE email = 'customer@builder.in'");
    const [[driverUser]] = await connection.query("SELECT id FROM users WHERE email = 'driver@apexsteel.in'");
    const [[adminUser]] = await connection.query("SELECT id FROM users WHERE email = 'admin@apexsteel.in'");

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
      await connection.query(
        'INSERT INTO categories (name, material_type, description) VALUES (?, ?, ?)',
        [name, type, desc]
      );
    }

    const [catRows] = await connection.query('SELECT id, name FROM categories');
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
      await connection.query(
        `INSERT INTO products (sku, name, category_id, brand, size_grade, unit, purchase_price, selling_price, gst_percent, min_stock_level, current_stock)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        p
      );
    }

    await connection.query(
      `INSERT INTO suppliers (name, contact_person, phone, email, gstin, address, city, state_name, state_code, outstanding_balance) VALUES
       ('Tata Steel Downstream Ltd.', 'Manoj Verma', '+91 98111 22334', 'orders@tatasteel-dist.in', '27AAACT2727Q1ZW', 'Bhosari MIDC Sector 7', 'Pune', 'Maharashtra', '27', 245000),
       ('UltraTech Cement Depot', 'Kiran Joshi', '+91 98222 33445', 'depot@ultratech-west.in', '27AAACU1234A1Z9', 'Talegaon Logistics Park', 'Pune', 'Maharashtra', '27', 120000),
       ('JSW Steel Supply Corp', 'Rohan Mehta', '+91 98333 44556', 'sales@jswsupply.in', '27AAACJ4321B1Z2', 'Kalamboli Steel Market', 'Navi Mumbai', 'Maharashtra', '27', 0)`
    );

    await connection.query(
      `INSERT INTO customers (user_id, name, company_name, phone, email, gstin, address, city, state_name, state_code, pincode, credit_limit, outstanding_balance) VALUES
       (?, 'Vikram Patil', 'Patil Infra & Builders LLP', '+91 98230 20001', 'customer@builder.in', '27AABCP9876K1Z1', 'Baner Highway Side, Plot 14', 'Pune', 'Maharashtra', '27', '411045', 1500000, 185000),
       (NULL, 'Neha Deshpande', 'Sahyadri Constructions', '+91 98230 20002', 'neha@sahyadribuild.in', '27AABCS5544M1Z8', 'Kothrud Paud Road', 'Pune', 'Maharashtra', '27', '411038', 1000000, 92000),
       (NULL, 'Arjun Nair', 'Apex Horizon Developers', '+91 98230 20003', 'arjun@apexhorizon.in', '24AABCA8899N1Z3', 'SG Highway, Bodakdev', 'Ahmedabad', 'Gujarat', '24', '380054', 2000000, 0)`,
      [custUser.id]
    );

    const [supRows] = await connection.query('SELECT id FROM suppliers ORDER BY id');
    const [custRows] = await connection.query('SELECT id FROM customers ORDER BY id');
    const [prodRows] = await connection.query('SELECT id, sku, selling_price, purchase_price, gst_percent FROM products ORDER BY id');

    // Seed 2 Purchases
    await connection.query(
      `INSERT INTO purchases (po_number, supplier_id, order_date, expected_date, status, subtotal, gst_amount, grand_total, paid_amount, payment_status, created_by, received_at)
       VALUES
       ('PO-2026-00001', ?, DATE_SUB(CURDATE(), INTERVAL 18 DAY), DATE_SUB(CURDATE(), INTERVAL 15 DAY), 'received', 565000, 101700, 666700, 421700, 'partial', ?, NOW()),
       ('PO-2026-00002', ?, DATE_SUB(CURDATE(), INTERVAL 8 DAY), DATE_SUB(CURDATE(), INTERVAL 5 DAY), 'received', 365000, 102200, 467200, 347200, 'partial', ?, NOW())`,
      [supRows[0].id, adminUser.id, supRows[1].id, adminUser.id]
    );

    // Seed 3 Sales Orders + Invoices + Payments + Deliveries
    await connection.query(
      `INSERT INTO sales_orders (order_number, customer_id, order_source, status, subtotal, gst_amount, grand_total, delivery_address, created_by, created_at)
       VALUES
       ('SO-2026-00001', ?, 'admin', 'delivered', 307500, 55350, 362850, 'Baner Highway Side, Plot 14, Pune', ?, DATE_SUB(NOW(), INTERVAL 14 DAY)),
       ('SO-2026-00002', ?, 'portal', 'dispatched', 207500, 58100, 265600, 'Kothrud Paud Road, Pune', ?, DATE_SUB(NOW(), INTERVAL 4 DAY)),
       ('SO-2026-00003', ?, 'portal', 'confirmed', 184500, 33210, 217710, 'Baner Highway Side, Plot 14, Pune', ?, DATE_SUB(NOW(), INTERVAL 1 DAY))`,
      [custRows[0].id, adminUser.id, custRows[1].id, adminUser.id, custRows[0].id, custUser.id]
    );

    const [soRows] = await connection.query('SELECT id, order_number, customer_id, subtotal, gst_amount, grand_total FROM sales_orders ORDER BY id');

    await connection.query(
      `INSERT INTO sales_order_items (order_id, product_id, quantity, unit_price, gst_percent, gst_amount, total_amount)
       VALUES
       (?, ?, 5, 61500, 18, 55350, 362850),
       (?, ?, 500, 415, 28, 58100, 265600),
       (?, ?, 3, 61500, 18, 33210, 217710)`,
      [soRows[0].id, prodRows[0].id, soRows[1].id, prodRows[9].id, soRows[2].id, prodRows[0].id]
    );

    await connection.query(
      `INSERT INTO invoices (invoice_number, order_id, customer_id, invoice_date, due_date, is_interstate, subtotal, cgst_amount, sgst_amount, igst_amount, grand_total, paid_amount, payment_status, created_by)
       VALUES
       ('INV-2026-00001', ?, ?, DATE_SUB(CURDATE(), INTERVAL 14 DAY), DATE_ADD(CURDATE(), INTERVAL 1 DAY), 0, 307500, 27675, 27675, 0, 362850, 177850, 'partial', ?),
       ('INV-2026-00002', ?, ?, DATE_SUB(CURDATE(), INTERVAL 4 DAY), DATE_ADD(CURDATE(), INTERVAL 11 DAY), 0, 207500, 29050, 29050, 0, 265600, 173600, 'partial', ?)`,
      [soRows[0].id, custRows[0].id, adminUser.id, soRows[1].id, custRows[1].id, adminUser.id]
    );

    const [invRows] = await connection.query('SELECT id FROM invoices ORDER BY id');

    await connection.query(
      `INSERT INTO payments (receipt_number, party_type, customer_id, invoice_id, amount, payment_mode, reference_number, status, payment_date, recorded_by)
       VALUES
       ('RCPT-2026-00001', 'customer', ?, ?, 177850, 'bank_transfer', 'NEFT-8849201', 'verified', DATE_SUB(CURDATE(), INTERVAL 10 DAY), ?),
       ('RCPT-2026-00002', 'customer', ?, ?, 173600, 'upi', 'UPI-99201842', 'verified', DATE_SUB(CURDATE(), INTERVAL 2 DAY), ?)`,
      [custRows[0].id, invRows[0].id, adminUser.id, custRows[1].id, invRows[1].id, adminUser.id]
    );

    await connection.query(
      `INSERT INTO deliveries (order_id, driver_id, vehicle_number, tracking_number, status, scheduled_date, dispatched_at, delivered_at, recipient_name)
       VALUES
       (?, ?, 'MH-12-TR-4482', 'TRK-101', 'delivered', DATE_SUB(CURDATE(), INTERVAL 13 DAY), DATE_SUB(NOW(), INTERVAL 13 DAY), DATE_SUB(NOW(), INTERVAL 12 DAY), 'Vikram Patil'),
       (?, ?, 'MH-12-TR-8810', 'TRK-102', 'in_transit', CURDATE(), NOW(), NULL, NULL),
       (?, NULL, NULL, 'TRK-103', 'pending', DATE_ADD(CURDATE(), INTERVAL 1 DAY), NULL, NULL, NULL)`,
      [soRows[0].id, driverUser.id, soRows[1].id, driverUser.id, soRows[2].id]
    );

    await connection.query(
      `INSERT INTO stock_movements (product_id, movement_type, quantity, stock_before, stock_after, reference_type, notes, created_by)
       VALUES
       (?, 'purchase_receipt', 10, 38, 48, 'purchase', 'Initial PO-2026-00001 receipt', ?),
       (?, 'sale_dispatch', 5, 53, 48, 'sales_order', 'Dispatched SO-2026-00001', ?)`,
      [prodRows[0].id, adminUser.id, prodRows[0].id, adminUser.id]
    );

    await runMigrations(connection);

    const [[expCheck]] = await connection.query('SELECT COUNT(*) AS cnt FROM expenses');
    if (expCheck.cnt === 0) {
      const [expCats] = await connection.query('SELECT id, name FROM expense_categories');
      const expMap = Object.fromEntries(expCats.map((c) => [c.name, c.id]));
      await connection.query(
        `INSERT INTO expenses (expense_number, category_id, title, amount, payment_mode, reference_number, expense_date, notes, recorded_by)
         VALUES
         ('EXP-2026-00001', ?, 'Diesel & Truck Freight - Pune Route', 18500, 'bank_transfer', 'UTR-550129', DATE_SUB(CURDATE(), INTERVAL 6 DAY), 'TMT delivery freight', ?),
         ('EXP-2026-00002', ?, 'Crane & Hamali Unloading Charges', 6400, 'cash', NULL, DATE_SUB(CURDATE(), INTERVAL 3 DAY), 'Cement wagon unloading', ?)`,
        [expMap['Transport Expenses'], adminUser.id, expMap['Loading and Unloading'], adminUser.id]
      );
    }

    console.log('Seed completed successfully!');
  } finally {
    await connection.end();
  }
}

seed().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
