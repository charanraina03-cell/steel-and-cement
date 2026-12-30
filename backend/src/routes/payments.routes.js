const express = require('express');
const { pool, withTransaction } = require('../config/db');
const { authenticate, requirePermission } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../middleware/errorHandler');
const { ok, created } = require('../utils/response');
const { round2, generateDocNumber } = require('../utils/gst');
const { createNotification } = require('../services/notification.service');
const { sendConfirmationEmail } = require('../services/email.service');

const router = express.Router();
router.use(authenticate, requirePermission('payments.view'));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { party_type, payment_mode, search = '' } = req.query;
    const where = ['1=1'];
    const params = [];

    if (party_type) {
      where.push('p.party_type = ?');
      params.push(party_type);
    }
    if (payment_mode) {
      where.push('p.payment_mode = ?');
      params.push(payment_mode);
    }
    if (search) {
      where.push('(p.receipt_number LIKE ? OR c.name LIKE ? OR s.name LIKE ? OR p.reference_number LIKE ?)');
      const term = `%${search}%`;
      params.push(term, term, term, term);
    }

    const [rows] = await pool.query(
      `SELECT p.*,
              COALESCE(c.name, s.name) AS party_name,
              inv.invoice_number,
              pur.po_number,
              u.name AS recorded_by_name
       FROM payments p
       LEFT JOIN customers c ON c.id = p.customer_id
       LEFT JOIN suppliers s ON s.id = p.supplier_id
       LEFT JOIN invoices inv ON inv.id = p.invoice_id
       LEFT JOIN purchases pur ON pur.id = p.purchase_id
       LEFT JOIN users u ON u.id = p.recorded_by
       WHERE ${where.join(' AND ')}
       ORDER BY p.payment_date DESC, p.created_at DESC`,
      params
    );
    ok(res, rows);
  })
);

router.post(
  '/',
  requirePermission('payments.manage'),
  asyncHandler(async (req, res) => {
    const {
      party_type,
      customer_id,
      supplier_id,
      invoice_id,
      purchase_id,
      amount,
      payment_mode = 'bank_transfer',
      reference_number,
      payment_date,
      status = 'verified',
      notes,
    } = req.body;

    const amt = round2(amount);
    if (!['customer', 'supplier'].includes(party_type)) {
      throw new AppError('party_type must be customer or supplier', 400);
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      throw new AppError('Payment amount must be greater than zero', 400);
    }
    if (!['cash', 'upi', 'bank_transfer', 'card', 'credit'].includes(payment_mode)) {
      throw new AppError('Invalid payment mode', 400);
    }

    const payment = await withTransaction(async (conn) => {
      if (reference_number && String(reference_number).trim() && ['upi', 'bank_transfer', 'card'].includes(payment_mode)) {
        const [dupRef] = await conn.query(
          'SELECT id, receipt_number FROM payments WHERE reference_number = ? AND party_type = ? LIMIT 1',
          [String(reference_number).trim(), party_type]
        );
        if (dupRef[0]) {
          throw new AppError(`Duplicate payment reference (${reference_number}) already recorded on ${dupRef[0].receipt_number}`, 409);
        }
      }
      const [sRows] = await conn.query('SELECT receipt_prefix FROM settings WHERE id = 1');
      const prefix = sRows[0]?.receipt_prefix || 'RCPT';
      const pDate = payment_date || new Date().toISOString().slice(0, 10);

      let resolvedCustomerId = customer_id || null;
      let resolvedSupplierId = supplier_id || null;

      if (party_type === 'customer') {
        if (invoice_id) {
          const [invRows] = await conn.query('SELECT * FROM invoices WHERE id = ? FOR UPDATE', [invoice_id]);
          const inv = invRows[0];
          if (!inv) throw new AppError('Invoice not found', 404);
          resolvedCustomerId = inv.customer_id;

          const remaining = round2(Number(inv.grand_total) - Number(inv.paid_amount));
          if (amt > remaining) {
            throw new AppError(`Payment exceeds remaining invoice balance (${remaining})`, 400);
          }

          if (status === 'verified') {
            const newPaid = round2(Number(inv.paid_amount) + amt);
            const payStatus = newPaid >= Number(inv.grand_total) ? 'paid' : 'partial';
            await conn.query('UPDATE invoices SET paid_amount = ?, payment_status = ? WHERE id = ?', [
              newPaid,
              payStatus,
              inv.id,
            ]);
          }
        }

        if (!resolvedCustomerId) throw new AppError('customer_id or invoice_id is required', 400);
        if (status === 'verified') {
          await conn.query(
            'UPDATE customers SET outstanding_balance = GREATEST(outstanding_balance - ?, 0) WHERE id = ?',
            [amt, resolvedCustomerId]
          );
        }
      } else {
        if (purchase_id) {
          const [purRows] = await conn.query('SELECT * FROM purchases WHERE id = ? FOR UPDATE', [purchase_id]);
          const pur = purRows[0];
          if (!pur) throw new AppError('Purchase order not found', 404);
          resolvedSupplierId = pur.supplier_id;

          const remaining = round2(Number(pur.grand_total) - Number(pur.paid_amount));
          if (amt > remaining) {
            throw new AppError(`Payment exceeds remaining PO balance (${remaining})`, 400);
          }

          if (status === 'verified') {
            const newPaid = round2(Number(pur.paid_amount) + amt);
            const payStatus = newPaid >= Number(pur.grand_total) ? 'paid' : 'partial';
            await conn.query('UPDATE purchases SET paid_amount = ?, payment_status = ? WHERE id = ?', [
              newPaid,
              payStatus,
              pur.id,
            ]);
          }
        }

        if (!resolvedSupplierId) throw new AppError('supplier_id or purchase_id is required', 400);
        if (status === 'verified') {
          await conn.query(
            'UPDATE suppliers SET outstanding_balance = GREATEST(outstanding_balance - ?, 0) WHERE id = ?',
            [amt, resolvedSupplierId]
          );
        }
      }

      const [ins] = await conn.query(
        `INSERT INTO payments
         (receipt_number, party_type, customer_id, supplier_id, invoice_id, purchase_id, amount, payment_mode, reference_number, status, payment_date, notes, recorded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          `TMP-${Date.now()}`,
          party_type,
          resolvedCustomerId,
          resolvedSupplierId,
          invoice_id || null,
          purchase_id || null,
          amt,
          payment_mode,
          reference_number || null,
          status,
          pDate,
          notes || null,
          req.user.id,
        ]
      );

      const receiptNumber = generateDocNumber(prefix, ins.insertId);
      await conn.query('UPDATE payments SET receipt_number = ? WHERE id = ?', [receiptNumber, ins.insertId]);

      const [rows] = await conn.query('SELECT * FROM payments WHERE id = ?', [ins.insertId]);
      return rows[0];
    });

    created(res, payment, 'Payment recorded successfully');
  })
);

router.patch(
  '/:id/verify',
  requirePermission('payments.manage'),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (conn) => {
      const [pRows] = await conn.query('SELECT * FROM payments WHERE id = ? FOR UPDATE', [req.params.id]);
      const pay = pRows[0];
      if (!pay) throw new AppError('Payment record not found', 404);
      if (pay.status === 'verified') throw new AppError('Payment is already verified', 400);

      const amt = round2(pay.amount);

      let customerEmail = null;
      let customerName = null;
      if (pay.party_type === 'customer') {
        if (pay.invoice_id) {
          const [invRows] = await conn.query('SELECT * FROM invoices WHERE id = ? FOR UPDATE', [pay.invoice_id]);
          const inv = invRows[0];
          if (inv) {
            const newPaid = round2(Number(inv.paid_amount) + amt);
            const payStatus = newPaid >= Number(inv.grand_total) ? 'paid' : 'partial';
            await conn.query('UPDATE invoices SET paid_amount = ?, payment_status = ? WHERE id = ?', [
              newPaid,
              payStatus,
              inv.id,
            ]);
          }
        }
        if (pay.customer_id) {
          await conn.query(
            'UPDATE customers SET outstanding_balance = GREATEST(outstanding_balance - ?, 0) WHERE id = ?',
            [amt, pay.customer_id]
          );
          const [custUsers] = await conn.query('SELECT user_id, email, name FROM customers WHERE id = ?', [pay.customer_id]);
          customerEmail = custUsers[0]?.email || null;
          customerName = custUsers[0]?.name || null;
          if (custUsers[0]?.user_id) {
            await createNotification(conn, {
              userId: custUsers[0].user_id,
              targetRole: 'customer',
              type: 'payment_verified',
              title: `Payment Confirmed (${pay.receipt_number})`,
              message: `Your payment of ₹${amt.toLocaleString('en-IN')} has been verified and confirmed.`,
              referenceType: 'payment',
              referenceId: pay.id,
            });
          }
        }
      } else {
        if (pay.purchase_id) {
          const [purRows] = await conn.query('SELECT * FROM purchases WHERE id = ? FOR UPDATE', [pay.purchase_id]);
          const pur = purRows[0];
          if (pur) {
            const newPaid = round2(Number(pur.paid_amount) + amt);
            const payStatus = newPaid >= Number(pur.grand_total) ? 'paid' : 'partial';
            await conn.query('UPDATE purchases SET paid_amount = ?, payment_status = ? WHERE id = ?', [
              newPaid,
              payStatus,
              pur.id,
            ]);
          }
        }
        if (pay.supplier_id) {
          await conn.query(
            'UPDATE suppliers SET outstanding_balance = GREATEST(outstanding_balance - ?, 0) WHERE id = ?',
            [amt, pay.supplier_id]
          );
        }
      }

      await conn.query("UPDATE payments SET status = 'verified' WHERE id = ?", [pay.id]);
      const [resRows] = await conn.query('SELECT * FROM payments WHERE id = ?', [pay.id]);
      return { payment: resRows[0], customerEmail, customerName };
    });

    if (updated.customerEmail) {
      sendConfirmationEmail({
        to: updated.customerEmail,
        subject: `Payment Confirmed (${updated.payment.receipt_number}) — Apex Steel & Cement`,
        heading: `Payment Confirmed (${updated.payment.receipt_number})`,
        bodyText: `Hello ${updated.customerName || 'Customer'}, your payment has been verified and applied to your account.`,
        details: [
          ['Receipt Number', updated.payment.receipt_number],
          ['Amount', `₹${Number(updated.payment.amount).toLocaleString('en-IN')}`],
          ['Mode', String(updated.payment.payment_mode).toUpperCase()],
        ],
      });
    }

    ok(res, updated.payment, 'Payment verified and confirmed');
  })
);

module.exports = router;
