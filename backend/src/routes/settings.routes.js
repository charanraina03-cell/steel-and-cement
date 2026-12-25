const express = require('express');
const { pool } = require('../config/db');
const { authenticate, authorize, requirePermission } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { ok } = require('../utils/response');

const router = express.Router();
router.use(authenticate, requirePermission('settings.manage'));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query('SELECT * FROM settings WHERE id = 1');
    ok(res, rows[0] || {});
  })
);

router.put(
  '/',
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const {
      business_name,
      gstin,
      state_code,
      state_name,
      address,
      city,
      pincode,
      phone,
      email,
      invoice_prefix,
      po_prefix,
      order_prefix,
      receipt_prefix,
    } = req.body;

    await pool.query(
      `UPDATE settings SET
        business_name = COALESCE(?, business_name),
        gstin = COALESCE(?, gstin),
        state_code = COALESCE(?, state_code),
        state_name = COALESCE(?, state_name),
        address = COALESCE(?, address),
        city = COALESCE(?, city),
        pincode = COALESCE(?, pincode),
        phone = COALESCE(?, phone),
        email = COALESCE(?, email),
        invoice_prefix = COALESCE(?, invoice_prefix),
        po_prefix = COALESCE(?, po_prefix),
        order_prefix = COALESCE(?, order_prefix),
        receipt_prefix = COALESCE(?, receipt_prefix)
       WHERE id = 1`,
      [
        business_name ?? null,
        gstin ?? null,
        state_code ?? null,
        state_name ?? null,
        address ?? null,
        city ?? null,
        pincode ?? null,
        phone ?? null,
        email ?? null,
        invoice_prefix ?? null,
        po_prefix ?? null,
        order_prefix ?? null,
        receipt_prefix ?? null,
      ]
    );

    const [rows] = await pool.query('SELECT * FROM settings WHERE id = 1');
    ok(res, rows[0], 'Business settings saved');
  })
);

module.exports = router;
