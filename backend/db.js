const mysql = require('mysql2');
const crypto = require('crypto');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_USER = process.env.DB_USER || 'root';
const DB_PASSWORD = process.env.DB_PASSWORD || '';
const DB_DATABASE = process.env.DB_DATABASE || 'gestioneolienne';

const pool = mysql.createPool({
  host: DB_HOST,
  port: DB_PORT,
  user: DB_USER,
  password: DB_PASSWORD,
  database: DB_DATABASE,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

const db = {
  query(sql, params, cb) {
    pool.query(sql, params, (err, results) => cb && cb(err, results));
  },
  get(sql, params, cb) {
    pool.query(sql, params, (err, results) => {
      if (err) return cb(err);
      cb(null, (Array.isArray(results) && results[0]) || null);
    });
  },
  all(sql, params, cb) {
    pool.query(sql, params, (err, results) => cb && cb(err, results));
  },
  run(sql, params, cb) {
    pool.query(sql, params, (err, result) => {
      if (!cb) return;
      const ctx = { lastID: result && result.insertId };
      cb.call(ctx, err);
    });
  }
};

function initDb() {
  const createStatements = [
    `CREATE TABLE IF NOT EXISTS turbines (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255),
      location VARCHAR(255),
      install_date VARCHAR(50),
      rated_power_kw DOUBLE DEFAULT 3
    )`,
    `CREATE TABLE IF NOT EXISTS maintenance (
      id INT AUTO_INCREMENT PRIMARY KEY,
      turbine_id INT,
      date VARCHAR(50),
      type VARCHAR(255),
      notes TEXT,
      cost DOUBLE,
      FOREIGN KEY (turbine_id) REFERENCES turbines(id)
    )`,
    `CREATE TABLE IF NOT EXISTS faults (
      id INT AUTO_INCREMENT PRIMARY KEY,
      turbine_id INT,
      date VARCHAR(50),
      description TEXT,
      severity VARCHAR(50),
      FOREIGN KEY (turbine_id) REFERENCES turbines(id)
    )`,
    `CREATE TABLE IF NOT EXISTS sensors (
      id INT AUTO_INCREMENT PRIMARY KEY,
      turbine_id INT,
      date VARCHAR(50),
      vibration DOUBLE,
      temperature DOUBLE,
      FOREIGN KEY (turbine_id) REFERENCES turbines(id)
    )`,
    `CREATE TABLE IF NOT EXISTS performance (
      id INT AUTO_INCREMENT PRIMARY KEY,
      turbine_id INT,
      date VARCHAR(50),
      capacity_factor DOUBLE,
      FOREIGN KEY (turbine_id) REFERENCES turbines(id)
    )`,
    `CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      username VARCHAR(255) UNIQUE,
      password_hash VARCHAR(64),
      role VARCHAR(50)
    )`
  ];

  createStatements.forEach(sql => pool.query(sql));

  const adminHash = crypto.createHash('sha256').update('admin').digest('hex');
  const clientHash = crypto.createHash('sha256').update('client').digest('hex');
  pool.query('INSERT IGNORE INTO users(username, password_hash, role) VALUES (?, ?, ?)', ['admin', adminHash, 'admin']);
  pool.query('INSERT IGNORE INTO users(username, password_hash, role) VALUES (?, ?, ?)', ['client', clientHash, 'client']);
}

module.exports = { db, initDb };