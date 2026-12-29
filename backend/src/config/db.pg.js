const { Pool, types } = require('pg');

// Return NUMERIC/DECIMAL as JS numbers to match mysql2 decimalNumbers: true
types.setTypeParser(1700, (val) => (val === null ? null : parseFloat(val)));
types.setTypeParser(20, (val) => (val === null ? null : parseInt(val, 10)));

function translateSqlToPg(sql) {
  let out = sql
    .replace(/`([^`]+)`/g, '"$1"')
    .replace(/\bCURDATE\(\)/gi, 'CURRENT_DATE')
    .replace(/\bLIKE\b/g, 'ILIKE')
    .replace(/DATE_ADD\(\s*CURRENT_DATE\s*,\s*INTERVAL\s+(\d+)\s+DAY\s*\)/gi, "(CURRENT_DATE + INTERVAL '$1 days')")
    .replace(/DATE_SUB\(\s*CURRENT_DATE\s*,\s*INTERVAL\s+(\d+)\s+DAY\s*\)/gi, "(CURRENT_DATE - INTERVAL '$1 days')")
    .replace(/DATE_SUB\(\s*CURRENT_DATE\s*,\s*INTERVAL\s+([^\s)]+)\s+MONTH\s*\)/gi, "(CURRENT_DATE - ($1 || ' months')::interval)")
    .replace(/DATE_FORMAT\(([^,]+),\s*'%Y-%m-%d'\)/gi, "TO_CHAR($1, 'YYYY-MM-DD')")
    .replace(/DATE_FORMAT\(([^,]+),\s*'%Y-%m'\)/gi, "TO_CHAR($1, 'YYYY-MM')")
    .replace(/DATE_FORMAT\(([^,]+),\s*'%Y'\)/gi, "TO_CHAR($1, 'YYYY')")
    .replace(/CONCAT\(YEAR\(([^)]+)\),\s*'-W',\s*LPAD\(WEEK\([^)]+\),\s*2,\s*'0'\)\)/gi, "TO_CHAR($1, 'IYYY-\"W\"IW')")
    .replace(/DATE\(([^)]+)\)/gi, '($1)::date')
    .replace(/INSERT\s+IGNORE\s+INTO/gi, 'INSERT INTO');

  const isInsert = /^\s*INSERT\s+INTO/i.test(out);
  if (isInsert && !/\bRETURNING\b/i.test(out) && !/\bON\s+CONFLICT\b/i.test(out)) {
    if (/^\s*INSERT\s+INTO\s+(role_permissions|user_permissions|warehouse_stock)/i.test(out)) {
      out += ' ON CONFLICT DO NOTHING';
    } else {
      out += ' RETURNING id';
    }
  }

  let idx = 0;
  out = out.replace(/\?/g, () => `$${++idx}`);
  return out;
}

function formatPgResult(res, originalSql) {
  if (/^\s*(SELECT|WITH|SHOW)/i.test(originalSql)) {
    return [res.rows, res.fields];
  }
  return [
    {
      insertId: res.rows?.[0]?.id ?? null,
      affectedRows: res.rowCount ?? 0,
    },
    res.fields,
  ];
}

function createPgPool() {
  const poolConfig = process.env.DATABASE_URL
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl: process.env.PG_SSL === 'false' ? false : { rejectUnauthorized: false },
        max: 15,
      }
    : {
        host: process.env.PG_HOST || process.env.DB_HOST || 'localhost',
        port: Number(process.env.PG_PORT || 5432),
        user: process.env.PG_USER || 'postgres',
        password: process.env.PG_PASSWORD ?? '',
        database: process.env.PG_NAME || process.env.DB_NAME || 'steel_cement_dms',
        max: 15,
      };
  const pgPool = new Pool(poolConfig);

  const pool = {
    async query(sql, params = []) {
      const pgSql = translateSqlToPg(sql);
      const res = await pgPool.query(pgSql, params);
      return formatPgResult(res, sql);
    },
    async getConnection() {
      const client = await pgPool.connect();
      return {
        async beginTransaction() { await client.query('BEGIN'); },
        async commit() { await client.query('COMMIT'); },
        async rollback() { await client.query('ROLLBACK'); },
        release() { client.release(); },
        async query(sql, params = []) {
          const pgSql = translateSqlToPg(sql);
          const res = await client.query(pgSql, params);
          return formatPgResult(res, sql);
        },
      };
    },
    async end() {
      await pgPool.end();
    },
  };

  async function withTransaction(callback) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const result = await callback(conn);
      await conn.commit();
      return result;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  return { pool, withTransaction };
}

module.exports = { createPgPool, translateSqlToPg };
