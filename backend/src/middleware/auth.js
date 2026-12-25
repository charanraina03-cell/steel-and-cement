const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const { AppError } = require('./errorHandler');
const { getUserPermissions } = require('../services/permissions.service');

const ERP_ROLES = ['super_admin', 'admin', 'manager', 'sales_staff', 'inventory_staff', 'accountant', 'staff', 'delivery'];

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
    if (!token) {
      throw new AppError('Authentication required', 401);
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const [rows] = await pool.query(
      'SELECT id, name, email, phone, role, is_active FROM users WHERE id = ? LIMIT 1',
      [decoded.id]
    );
    const user = rows[0];
    if (!user || !user.is_active) {
      throw new AppError('Invalid or inactive user account', 401);
    }

    let permissions = [];
    try {
      permissions = await getUserPermissions(user.id, user.role);
    } catch {
      permissions = [];
    }

    req.user = { ...user, permissions };
    next();
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return next(new AppError('Invalid or expired session token', 401));
    }
    next(err);
  }
}

function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401));
    }
    if (req.user.role === 'super_admin') {
      return next();
    }
    if (!roles.includes(req.user.role)) {
      return next(new AppError('You do not have permission to perform this action', 403));
    }
    next();
  };
}

function requirePermission(...requiredPerms) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401));
    }
    if (req.user.role === 'super_admin' || req.user.role === 'admin') {
      return next();
    }
    const userPerms = req.user.permissions || [];
    const hasAny = requiredPerms.some((p) => userPerms.includes(p));
    if (!hasAny) {
      return next(new AppError('Insufficient permissions for this action', 403));
    }
    next();
  };
}

module.exports = { authenticate, authorize, requirePermission, ERP_ROLES };
