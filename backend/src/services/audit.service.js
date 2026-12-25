const { pool } = require('../config/db');

async function logAudit({ user = null, action, module, entityType = null, entityId = null, details = null, req = null }) {
  try {
    const ip = req ? (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || null) : null;
    const serialized = details && typeof details !== 'string' ? JSON.stringify(details) : details;
    await pool.query(
      `INSERT INTO audit_logs (user_id, user_name, user_role, action, module, entity_type, entity_id, details, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        user?.id || null,
        user?.name || null,
        user?.role || null,
        action,
        module,
        entityType,
        entityId != null ? String(entityId) : null,
        serialized,
        ip,
      ]
    );
  } catch (err) {
    console.error('Audit log error:', err.message);
  }
}

module.exports = { logAudit };
