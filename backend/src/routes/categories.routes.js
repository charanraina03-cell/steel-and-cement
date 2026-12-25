const express = require('express');
const { pool } = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../middleware/errorHandler');
const { ok, created } = require('../utils/response');

const router = express.Router();

router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(`
      SELECT c.*, COUNT(p.id) AS product_count
      FROM categories c
      LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1
      GROUP BY c.id
      ORDER BY c.material_type ASC, c.name ASC
    `);
    ok(res, rows);
  })
);

router.post(
  '/',
  authenticate,
  authorize('admin', 'manager'),
  asyncHandler(async (req, res) => {
    const { name, material_type = 'steel', description = null } = req.body;
    if (!name || !name.trim()) throw new AppError('Category name is required', 400);

    const [result] = await pool.query(
      'INSERT INTO categories (name, material_type, description) VALUES (?, ?, ?)',
      [name.trim(), material_type, description]
    );
    const [rows] = await pool.query('SELECT * FROM categories WHERE id = ?', [result.insertId]);
    created(res, rows[0], 'Category created');
  })
);

router.put(
  '/:id',
  authenticate,
  authorize('admin', 'manager'),
  asyncHandler(async (req, res) => {
    const { name, material_type, description, is_active } = req.body;
    const [existing] = await pool.query('SELECT * FROM categories WHERE id = ?', [req.params.id]);
    if (!existing[0]) throw new AppError('Category not found', 404);

    await pool.query(
      `UPDATE categories
       SET name = COALESCE(?, name),
           material_type = COALESCE(?, material_type),
           description = COALESCE(?, description),
           is_active = COALESCE(?, is_active)
       WHERE id = ?`,
      [name || null, material_type || null, description ?? null, is_active ?? null, req.params.id]
    );

    const [rows] = await pool.query('SELECT * FROM categories WHERE id = ?', [req.params.id]);
    ok(res, rows[0], 'Category updated');
  })
);

router.delete(
  '/:id',
  authenticate,
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const [used] = await pool.query('SELECT COUNT(*) AS cnt FROM products WHERE category_id = ?', [req.params.id]);
    if (used[0].cnt > 0) {
      throw new AppError('Cannot delete category that has products assigned', 400);
    }
    await pool.query('DELETE FROM categories WHERE id = ?', [req.params.id]);
    ok(res, null, 'Category deleted');
  })
);

module.exports = router;
