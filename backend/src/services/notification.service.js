const { pool } = require('../config/db');

let tableReadyPromise = null;

async function ensureNotificationsTable() {
  if (!tableReadyPromise) {
    const isPg = process.env.DB_CLIENT === 'postgres';
    const ddl = isPg
      ? `CREATE TABLE IF NOT EXISTS notifications (
           id SERIAL PRIMARY KEY,
           user_id INT NULL REFERENCES users(id) ON DELETE CASCADE,
           target_role VARCHAR(30) NOT NULL DEFAULT 'staff',
           type VARCHAR(50) NOT NULL,
           title VARCHAR(180) NOT NULL,
           message TEXT NOT NULL,
           reference_type VARCHAR(50) NULL,
           reference_id INT NULL,
           is_read SMALLINT NOT NULL DEFAULT 0,
           created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
         )`
      : `CREATE TABLE IF NOT EXISTS notifications (
           id INT AUTO_INCREMENT PRIMARY KEY,
           user_id INT NULL,
           target_role VARCHAR(30) NOT NULL DEFAULT 'staff',
           type VARCHAR(50) NOT NULL,
           title VARCHAR(180) NOT NULL,
           message TEXT NOT NULL,
           reference_type VARCHAR(50) NULL,
           reference_id INT NULL,
           is_read TINYINT(1) NOT NULL DEFAULT 0,
           created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
           INDEX idx_notif_user (user_id, is_read),
           INDEX idx_notif_role (target_role, is_read)
         ) ENGINE=InnoDB`;

    tableReadyPromise = pool.query(ddl).catch((err) => {
      tableReadyPromise = null;
      throw err;
    });
  }
  return tableReadyPromise;
}

async function createNotification(connOrPool, {
  userId = null,
  targetRole = 'staff',
  type,
  title,
  message,
  referenceType = null,
  referenceId = null,
}) {
  await ensureNotificationsTable();
  const executor = connOrPool || pool;
  await executor.query(
    `INSERT INTO notifications (user_id, target_role, type, title, message, reference_type, reference_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [userId, targetRole, type, title, message, referenceType, referenceId]
  );
}

async function listNotifications(user) {
  await ensureNotificationsTable();
  if (user.role === 'customer') {
    const [rows] = await pool.query(
      `SELECT * FROM notifications
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 30`,
      [user.id]
    );
    return rows;
  }

  const [rows] = await pool.query(
    `SELECT * FROM notifications
     WHERE user_id = ? OR target_role = 'staff'
     ORDER BY created_at DESC
     LIMIT 30`,
    [user.id]
  );
  return rows;
}

async function markNotificationRead(id, user) {
  await ensureNotificationsTable();
  if (user.role === 'customer') {
    await pool.query('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [id, user.id]);
  } else {
    await pool.query(
      "UPDATE notifications SET is_read = 1 WHERE id = ? AND (user_id = ? OR target_role = 'staff')",
      [id, user.id]
    );
  }
}

async function markAllNotificationsRead(user) {
  await ensureNotificationsTable();
  if (user.role === 'customer') {
    await pool.query('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0', [user.id]);
  } else {
    await pool.query(
      "UPDATE notifications SET is_read = 1 WHERE (user_id = ? OR target_role = 'staff') AND is_read = 0",
      [user.id]
    );
  }
}

module.exports = {
  ensureNotificationsTable,
  createNotification,
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
};
