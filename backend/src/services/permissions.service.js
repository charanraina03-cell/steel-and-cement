const { pool } = require('../config/db');

async function getUserPermissions(userId, role) {
  if (role === 'super_admin' || role === 'admin') {
    const [allPerms] = await pool.query('SELECT perm_key FROM permissions');
    return allPerms.map((p) => p.perm_key);
  }

  const [roleRows] = await pool.query(
    'SELECT perm_key FROM role_permissions WHERE role = ?',
    [role]
  );
  const permSet = new Set(roleRows.map((r) => r.perm_key));

  const [userRows] = await pool.query(
    'SELECT perm_key, allowed FROM user_permissions WHERE user_id = ?',
    [userId]
  );
  for (const row of userRows) {
    if (row.allowed) permSet.add(row.perm_key);
    else permSet.delete(row.perm_key);
  }

  return Array.from(permSet);
}

module.exports = { getUserPermissions };
