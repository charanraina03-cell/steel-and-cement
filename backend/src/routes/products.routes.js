const express = require('express');
const { pool } = require('../config/db');
const { authenticate, requirePermission } = require('../middleware/auth');
const { uploadProductImage } = require('../middleware/upload');
const { asyncHandler, AppError } = require('../middleware/errorHandler');
const { ok, created } = require('../utils/response');

const router = express.Router();

router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const { search = '', category_id, material_type, brand, low_stock, sort = 'name_asc' } = req.query;
    const where = ['p.is_active = 1'];
    const params = [];

    if (search) {
      where.push('(p.name LIKE ? OR p.sku LIKE ? OR p.brand LIKE ? OR p.size_grade LIKE ?)');
      const term = `%${search.trim()}%`;
      params.push(term, term, term, term);
    }
    if (category_id) {
      where.push('p.category_id = ?');
      params.push(Number(category_id));
    }
    if (material_type) {
      where.push('c.material_type = ?');
      params.push(material_type);
    }
    if (brand) {
      where.push('p.brand = ?');
      params.push(brand);
    }
    if (low_stock === 'true') {
      where.push('(p.current_stock - p.reserved_stock) <= p.min_stock_level');
    }

    const sortMap = {
      name_asc: 'p.name ASC',
      name_desc: 'p.name DESC',
      price_asc: 'p.selling_price ASC',
      price_desc: 'p.selling_price DESC',
      stock_asc: '(p.current_stock - p.reserved_stock) ASC',
      stock_desc: '(p.current_stock - p.reserved_stock) DESC',
      newest: 'p.created_at DESC',
    };
    const orderBy = sortMap[sort] || 'p.name ASC';

    const [rows] = await pool.query(
      `SELECT p.*, (p.current_stock - p.reserved_stock) AS available_stock,
              c.name AS category_name, c.material_type
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE ${where.join(' AND ')}
       ORDER BY ${orderBy}`,
      params
    );

    ok(res, rows);
  })
);

router.get(
  '/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      `SELECT p.*, (p.current_stock - p.reserved_stock) AS available_stock,
              c.name AS category_name, c.material_type
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE p.id = ? LIMIT 1`,
      [req.params.id]
    );
    if (!rows[0]) throw new AppError('Product not found', 404);
    ok(res, rows[0]);
  })
);

router.post(
  '/',
  authenticate,
  requirePermission('products.manage'),
  uploadProductImage.single('image'),
  asyncHandler(async (req, res) => {
    const {
      sku,
      name,
      category_id,
      brand,
      size_grade = '',
      unit = 'MT',
      purchase_price,
      selling_price,
      gst_percent = 18,
      min_stock_level = 10,
      current_stock = 0,
      description = '',
    } = req.body;

    if (!sku || !name || !category_id || !brand) {
      throw new AppError('SKU, name, category, and brand are required', 400);
    }
    const pPrice = Number(purchase_price || 0);
    const sPrice = Number(selling_price || 0);
    const gstPct = Number(gst_percent);
    const minStk = Number(min_stock_level);
    const curStk = Number(current_stock);
    if (!Number.isFinite(pPrice) || pPrice < 0 || !Number.isFinite(sPrice) || sPrice < 0 || !Number.isFinite(gstPct) || gstPct < 0 || gstPct > 100 || !Number.isFinite(minStk) || minStk < 0 || !Number.isFinite(curStk) || curStk < 0) {
      throw new AppError('Prices, GST, and stock levels must be valid non-negative numbers', 400);
    }

    const imageUrl = req.file ? `/uploads/products/${req.file.filename}` : null;

    const [result] = await pool.query(
      `INSERT INTO products
       (sku, name, category_id, brand, size_grade, unit, purchase_price, selling_price, gst_percent, min_stock_level, current_stock, image_url, description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        sku.trim().toUpperCase(),
        name.trim(),
        Number(category_id),
        brand.trim(),
        size_grade,
        unit,
        Number(purchase_price || 0),
        Number(selling_price || 0),
        Number(gst_percent || 18),
        Number(min_stock_level || 10),
        Number(current_stock || 0),
        imageUrl,
        description,
      ]
    );

    const [rows] = await pool.query('SELECT * FROM products WHERE id = ?', [result.insertId]);
    created(res, rows[0], 'Product added successfully');
  })
);

router.put(
  '/:id',
  authenticate,
  requirePermission('products.manage'),
  uploadProductImage.single('image'),
  asyncHandler(async (req, res) => {
    const [existing] = await pool.query('SELECT * FROM products WHERE id = ?', [req.params.id]);
    if (!existing[0]) throw new AppError('Product not found', 404);

    const {
      sku,
      name,
      category_id,
      brand,
      size_grade,
      unit,
      purchase_price,
      selling_price,
      gst_percent,
      min_stock_level,
      description,
    } = req.body;

    const imageUrl = req.file ? `/uploads/products/${req.file.filename}` : existing[0].image_url;

    await pool.query(
      `UPDATE products SET
        sku = COALESCE(?, sku),
        name = COALESCE(?, name),
        category_id = COALESCE(?, category_id),
        brand = COALESCE(?, brand),
        size_grade = COALESCE(?, size_grade),
        unit = COALESCE(?, unit),
        purchase_price = COALESCE(?, purchase_price),
        selling_price = COALESCE(?, selling_price),
        gst_percent = COALESCE(?, gst_percent),
        min_stock_level = COALESCE(?, min_stock_level),
        image_url = ?,
        description = COALESCE(?, description)
       WHERE id = ?`,
      [
        sku ? sku.trim().toUpperCase() : null,
        name ? name.trim() : null,
        category_id ? Number(category_id) : null,
        brand ? brand.trim() : null,
        size_grade ?? null,
        unit ?? null,
        purchase_price !== undefined ? Number(purchase_price) : null,
        selling_price !== undefined ? Number(selling_price) : null,
        gst_percent !== undefined ? Number(gst_percent) : null,
        min_stock_level !== undefined ? Number(min_stock_level) : null,
        imageUrl,
        description ?? null,
        req.params.id,
      ]
    );

    const [rows] = await pool.query('SELECT * FROM products WHERE id = ?', [req.params.id]);
    ok(res, rows[0], 'Product updated successfully');
  })
);

router.delete(
  '/:id',
  authenticate,
  requirePermission('products.manage'),
  asyncHandler(async (req, res) => {
    const [existing] = await pool.query('SELECT id FROM products WHERE id = ?', [req.params.id]);
    if (!existing[0]) throw new AppError('Product not found', 404);
    await pool.query('UPDATE products SET is_active = 0 WHERE id = ?', [req.params.id]);
    ok(res, null, 'Product deleted successfully');
  })
);

module.exports = router;
