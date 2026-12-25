require('dotenv').config();
const os = require('os');
const app = require('./app');
const { pool } = require('./config/db');

const PORT = Number(process.env.PORT || 5000);
const HOST = process.env.HOST || '0.0.0.0';

function getLanIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return 'localhost';
}

async function start() {
  const dbClient = process.env.DB_CLIENT === 'postgres' ? 'PostgreSQL' : 'MySQL';
  try {
    await pool.query('SELECT 1');
    console.log(`${dbClient} connected successfully.`);
  } catch (err) {
    console.error(`${dbClient} connection warning:`, err.message);
    console.error(`Ensure ${dbClient} is running and credentials in backend/.env are configured.`);
  }

  app.listen(PORT, HOST, () => {
    const lanIp = getLanIp();
    console.log(`Server listening on http://localhost:${PORT} (LAN: http://${lanIp}:${PORT})`);
  });
}

start();
