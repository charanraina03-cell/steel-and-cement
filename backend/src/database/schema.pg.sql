-- PostgreSQL 18 Schema for Steel & Cement Distributor Management System
-- Run against database: steel_cement_dms

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  phone VARCHAR(30),
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(30) NOT NULL DEFAULT 'staff' CHECK (role IN ('super_admin','admin','manager','sales_staff','inventory_staff','accountant','staff','delivery','customer')),
  is_active SMALLINT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY DEFAULT 1,
  business_name VARCHAR(200) NOT NULL DEFAULT 'Apex Steel & Cement Distributors Pvt. Ltd.',
  gstin VARCHAR(20) NOT NULL DEFAULT '27AABCA1234F1Z5',
  state_code VARCHAR(5) NOT NULL DEFAULT '27',
  state_name VARCHAR(80) NOT NULL DEFAULT 'Maharashtra',
  address TEXT NOT NULL,
  city VARCHAR(80) NOT NULL DEFAULT 'Pune',
  pincode VARCHAR(12) NOT NULL DEFAULT '411001',
  phone VARCHAR(30) NOT NULL DEFAULT '+91 98230 11223',
  email VARCHAR(160) NOT NULL DEFAULT 'billing@apexsteelcement.in',
  invoice_prefix VARCHAR(20) NOT NULL DEFAULT 'INV',
  po_prefix VARCHAR(20) NOT NULL DEFAULT 'PO',
  order_prefix VARCHAR(20) NOT NULL DEFAULT 'SO',
  receipt_prefix VARCHAR(20) NOT NULL DEFAULT 'RCPT',
  default_steel_gst NUMERIC(5,2) NOT NULL DEFAULT 18.00,
  default_cement_gst NUMERIC(5,2) NOT NULL DEFAULT 28.00,
  allow_interstate_igst SMALLINT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS categories (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  material_type VARCHAR(20) NOT NULL DEFAULT 'steel' CHECK (material_type IN ('steel','cement','other')),
  description VARCHAR(255),
  is_active SMALLINT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS brands (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  material_type VARCHAR(20) NOT NULL DEFAULT 'steel' CHECK (material_type IN ('steel','cement','other')),
  description VARCHAR(255),
  is_active SMALLINT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  sku VARCHAR(60) NOT NULL UNIQUE,
  name VARCHAR(180) NOT NULL,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON UPDATE CASCADE,
  brand VARCHAR(100) NOT NULL,
  size_grade VARCHAR(100),
  unit VARCHAR(40) NOT NULL DEFAULT 'MT',
  purchase_price NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  selling_price NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  gst_percent NUMERIC(5,2) NOT NULL DEFAULT 18.00,
  min_stock_level NUMERIC(12,2) NOT NULL DEFAULT 10.00,
  current_stock NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  reserved_stock NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  damaged_stock NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  image_url VARCHAR(255),
  description TEXT,
  is_active SMALLINT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_brand ON products(brand);
CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);

CREATE TABLE IF NOT EXISTS warehouses (
  id SERIAL PRIMARY KEY,
  name VARCHAR(140) NOT NULL,
  code VARCHAR(30) NOT NULL UNIQUE,
  address VARCHAR(255),
  city VARCHAR(80),
  manager_name VARCHAR(120),
  phone VARCHAR(30),
  is_default SMALLINT NOT NULL DEFAULT 0,
  is_active SMALLINT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS warehouse_stock (
  warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (warehouse_id, product_id)
);

CREATE TABLE IF NOT EXISTS stock_movements (
  id SERIAL PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  movement_type VARCHAR(30) NOT NULL,
  quantity NUMERIC(12,2) NOT NULL,
  stock_before NUMERIC(12,2) NOT NULL,
  stock_after NUMERIC(12,2) NOT NULL,
  reference_type VARCHAR(50),
  reference_id INTEGER,
  warehouse_id INTEGER,
  to_warehouse_id INTEGER,
  notes VARCHAR(255),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_movements_product_date ON stock_movements(product_id, created_at);

CREATE TABLE IF NOT EXISTS suppliers (
  id SERIAL PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  contact_person VARCHAR(120),
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(160),
  gstin VARCHAR(20),
  address VARCHAR(255),
  city VARCHAR(80),
  state_name VARCHAR(80) NOT NULL DEFAULT 'Maharashtra',
  state_code VARCHAR(5) NOT NULL DEFAULT '27',
  outstanding_balance NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  is_active SMALLINT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS purchases (
  id SERIAL PRIMARY KEY,
  po_number VARCHAR(50) NOT NULL UNIQUE,
  supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
  order_date DATE NOT NULL,
  expected_date DATE,
  status VARCHAR(20) NOT NULL DEFAULT 'ordered' CHECK (status IN ('draft','ordered','received','cancelled')),
  subtotal NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  gst_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  grand_total NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  paid_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  payment_status VARCHAR(20) NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid','partial','paid')),
  notes TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  received_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_purchases_status ON purchases(status);
CREATE INDEX IF NOT EXISTS idx_purchases_date ON purchases(order_date);

CREATE TABLE IF NOT EXISTS purchase_items (
  id SERIAL PRIMARY KEY,
  purchase_id INTEGER NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id),
  quantity NUMERIC(12,2) NOT NULL,
  unit_price NUMERIC(12,2) NOT NULL,
  gst_percent NUMERIC(5,2) NOT NULL,
  gst_amount NUMERIC(14,2) NOT NULL,
  total_amount NUMERIC(14,2) NOT NULL
);

CREATE TABLE IF NOT EXISTS customers (
  id SERIAL PRIMARY KEY,
  user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  name VARCHAR(160) NOT NULL,
  company_name VARCHAR(180),
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(160),
  gstin VARCHAR(20),
  address VARCHAR(255),
  city VARCHAR(80),
  state_name VARCHAR(80) NOT NULL DEFAULT 'Maharashtra',
  state_code VARCHAR(5) NOT NULL DEFAULT '27',
  pincode VARCHAR(12),
  credit_limit NUMERIC(14,2) NOT NULL DEFAULT 500000.00,
  outstanding_balance NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  is_active SMALLINT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customers_name ON customers(name);

CREATE TABLE IF NOT EXISTS sales_orders (
  id SERIAL PRIMARY KEY,
  order_number VARCHAR(50) NOT NULL UNIQUE,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  order_source VARCHAR(20) NOT NULL DEFAULT 'admin' CHECK (order_source IN ('admin','portal')),
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','processing','dispatched','delivered','cancelled')),
  subtotal NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  discount_percent NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  discount_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  gst_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  grand_total NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  delivery_address VARCHAR(255),
  notes TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_orders_status ON sales_orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON sales_orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_created ON sales_orders(created_at);

CREATE TABLE IF NOT EXISTS sales_order_items (
  id SERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id),
  quantity NUMERIC(12,2) NOT NULL,
  unit_price NUMERIC(12,2) NOT NULL,
  gst_percent NUMERIC(5,2) NOT NULL,
  gst_amount NUMERIC(14,2) NOT NULL,
  total_amount NUMERIC(14,2) NOT NULL
);

CREATE TABLE IF NOT EXISTS invoices (
  id SERIAL PRIMARY KEY,
  invoice_number VARCHAR(50) NOT NULL UNIQUE,
  order_id INTEGER NOT NULL UNIQUE REFERENCES sales_orders(id),
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  invoice_date DATE NOT NULL,
  due_date DATE,
  is_interstate SMALLINT NOT NULL DEFAULT 0,
  subtotal NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  discount_percent NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  discount_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  cgst_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  sgst_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  igst_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  grand_total NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  paid_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  payment_status VARCHAR(20) NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid','partial','paid')),
  notes TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(payment_status);
CREATE INDEX IF NOT EXISTS idx_invoices_date ON invoices(invoice_date);

CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  receipt_number VARCHAR(50) NOT NULL UNIQUE,
  party_type VARCHAR(20) NOT NULL CHECK (party_type IN ('customer','supplier')),
  customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
  invoice_id INTEGER REFERENCES invoices(id) ON DELETE SET NULL,
  purchase_id INTEGER REFERENCES purchases(id) ON DELETE SET NULL,
  amount NUMERIC(14,2) NOT NULL,
  payment_mode VARCHAR(20) NOT NULL DEFAULT 'bank_transfer' CHECK (payment_mode IN ('cash','upi','bank_transfer','card','credit')),
  reference_number VARCHAR(100),
  status VARCHAR(20) NOT NULL DEFAULT 'verified' CHECK (status IN ('verified','pending','failed')),
  payment_date DATE NOT NULL,
  notes VARCHAR(255),
  recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payments_date ON payments(payment_date);
CREATE INDEX IF NOT EXISTS idx_payments_party ON payments(party_type);

CREATE TABLE IF NOT EXISTS deliveries (
  id SERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL UNIQUE REFERENCES sales_orders(id) ON DELETE CASCADE,
  driver_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  vehicle_number VARCHAR(40),
  tracking_number VARCHAR(60),
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','assigned','dispatched','in_transit','delivered','failed')),
  scheduled_date DATE,
  dispatched_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  recipient_name VARCHAR(120),
  delivery_notes VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_deliveries_status ON deliveries(status);

CREATE TABLE IF NOT EXISTS permissions (
  perm_key VARCHAR(80) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  module VARCHAR(60) NOT NULL,
  description VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role VARCHAR(40) NOT NULL,
  perm_key VARCHAR(80) NOT NULL REFERENCES permissions(perm_key) ON DELETE CASCADE,
  PRIMARY KEY (role, perm_key)
);

CREATE TABLE IF NOT EXISTS user_permissions (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  perm_key VARCHAR(80) NOT NULL REFERENCES permissions(perm_key) ON DELETE CASCADE,
  allowed SMALLINT NOT NULL DEFAULT 1,
  PRIMARY KEY (user_id, perm_key)
);

CREATE TABLE IF NOT EXISTS expense_categories (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  description VARCHAR(255),
  is_active SMALLINT NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS expenses (
  id SERIAL PRIMARY KEY,
  expense_number VARCHAR(50) NOT NULL UNIQUE,
  category_id INTEGER NOT NULL REFERENCES expense_categories(id),
  title VARCHAR(160) NOT NULL,
  amount NUMERIC(14,2) NOT NULL,
  payment_mode VARCHAR(20) NOT NULL DEFAULT 'cash' CHECK (payment_mode IN ('cash','upi','bank_transfer','card')),
  reference_number VARCHAR(100),
  expense_date DATE NOT NULL,
  notes TEXT,
  recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date);

CREATE TABLE IF NOT EXISTS returns (
  id SERIAL PRIMARY KEY,
  return_number VARCHAR(50) NOT NULL UNIQUE,
  return_type VARCHAR(20) NOT NULL CHECK (return_type IN ('sales_return','purchase_return')),
  sales_order_id INTEGER REFERENCES sales_orders(id) ON DELETE SET NULL,
  invoice_id INTEGER REFERENCES invoices(id) ON DELETE SET NULL,
  purchase_id INTEGER REFERENCES purchases(id) ON DELETE SET NULL,
  customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
  return_date DATE NOT NULL,
  subtotal NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  gst_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  reason VARCHAR(255),
  status VARCHAR(20) NOT NULL DEFAULT 'processed' CHECK (status IN ('processed','cancelled')),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS return_items (
  id SERIAL PRIMARY KEY,
  return_id INTEGER NOT NULL REFERENCES returns(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id),
  quantity NUMERIC(12,2) NOT NULL,
  unit_price NUMERIC(12,2) NOT NULL,
  gst_percent NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  gst_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  user_name VARCHAR(120),
  user_role VARCHAR(40),
  action VARCHAR(80) NOT NULL,
  module VARCHAR(60) NOT NULL,
  entity_type VARCHAR(60),
  entity_id VARCHAR(60),
  details TEXT,
  ip_address VARCHAR(60),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_module ON audit_logs(module);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
