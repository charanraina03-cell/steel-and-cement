const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool, withTransaction } = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../middleware/errorHandler');
const { ok, created } = require('../utils/response');
const { getUserPermissions } = require('../services/permissions.service');

const router = express.Router();

function signToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
      throw new AppError('Email and password are required', 400);
    }

    const [rows] = await pool.query(
      'SELECT id, name, email, phone, password_hash, role, is_active FROM users WHERE email = ? LIMIT 1',
      [String(email).trim().toLowerCase()]
    );
    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      throw new AppError('Invalid email or password', 401);
    }
    if (!user.is_active) {
      throw new AppError('Account is deactivated. Contact administrator.', 403);
    }

    let customer = null;
    if (user.role === 'customer') {
      const [cRows] = await pool.query('SELECT * FROM customers WHERE user_id = ? LIMIT 1', [user.id]);
      customer = cRows[0] || null;
    }

    let permissions = [];
    try {
      permissions = await getUserPermissions(user.id, user.role);
    } catch {
      permissions = [];
    }

    const token = signToken(user);
    ok(res, {
      token,
      user: { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role, permissions },
      customer,
    }, 'Logged in successfully');
  })
);

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const {
      name,
      email,
      phone,
      password,
      company_name,
      gstin,
      address,
      city,
      state_name = 'Maharashtra',
      state_code = '27',
      pincode,
    } = req.body;

    if (!name || !email || !phone || !password) {
      throw new AppError('Name, email, phone, and password are required', 400);
    }
    if (String(password).length < 6) {
      throw new AppError('Password must be at least 6 characters', 400);
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const passwordHash = await bcrypt.hash(password, 10);

    const result = await withTransaction(async (conn) => {
      const [existing] = await conn.query('SELECT id FROM users WHERE email = ?', [normalizedEmail]);
      if (existing.length > 0) {
        throw new AppError('Email is already registered', 409);
      }

      const [userRes] = await conn.query(
        'INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)',
        [name.trim(), normalizedEmail, phone.trim(), passwordHash, 'customer']
      );
      const userId = userRes.insertId;

      const [custRes] = await conn.query(
        `INSERT INTO customers
         (user_id, name, company_name, phone, email, gstin, address, city, state_name, state_code, pincode)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          userId,
          name.trim(),
          company_name || null,
          phone.trim(),
          normalizedEmail,
          gstin || null,
          address || null,
          city || null,
          state_name,
          state_code,
          pincode || null,
        ]
      );

      return {
        user: { id: userId, name: name.trim(), email: normalizedEmail, phone: phone.trim(), role: 'customer' },
        customerId: custRes.insertId,
      };
    });

    const token = signToken(result.user);
    created(res, { token, user: result.user, customerId: result.customerId }, 'Registration successful');
  })
);

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    let customer = null;
    if (req.user.role === 'customer') {
      const [rows] = await pool.query('SELECT * FROM customers WHERE user_id = ? LIMIT 1', [req.user.id]);
      customer = rows[0] || null;
    }
    ok(res, { user: req.user, customer });
  })
);

router.put(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const { name, phone, currentPassword, newPassword } = req.body;
    await withTransaction(async (conn) => {
      if (newPassword) {
        if (!currentPassword) {
          throw new AppError('Current password is required to set a new password', 400);
        }
        const [uRows] = await conn.query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
        if (!(await bcrypt.compare(currentPassword, uRows[0].password_hash))) {
          throw new AppError('Current password is incorrect', 400);
        }
        const hash = await bcrypt.hash(newPassword, 10);
        await conn.query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, req.user.id]);
      }

      if (name || phone) {
        await conn.query(
          'UPDATE users SET name = COALESCE(?, name), phone = COALESCE(?, phone) WHERE id = ?',
          [name || null, phone || null, req.user.id]
        );
      }
    });

    const [updated] = await pool.query(
      'SELECT id, name, email, phone, role, is_active FROM users WHERE id = ?',
      [req.user.id]
    );
    ok(res, updated[0], 'Profile updated');
  })
);

module.exports = router;
