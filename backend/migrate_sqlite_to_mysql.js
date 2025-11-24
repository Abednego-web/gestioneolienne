const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const { db, initDb } = require('./db');

function q(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.query(sql, params, (err, rows) => err ? reject(err) : resolve(rows));
  });
}

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err); else resolve(this && this.lastID);
    });
  });
}

function allSqlite(dbSqlite, sql, params = []) {
  return new Promise((resolve, reject) => {
    dbSqlite.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows));
  });
}

async function migrate() {
  initDb();
  const dbPath = path.join(__dirname, 'data', 'app.db');
  const sdb = new sqlite3.Database(dbPath);

  const turbines = await allSqlite(sdb, 'SELECT id, name, location, install_date, rated_power_kw FROM turbines');
  for (const r of turbines) {
    await run(
      'INSERT INTO turbines (id, name, location, install_date, rated_power_kw) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE name=VALUES(name), location=VALUES(location), install_date=VALUES(install_date), rated_power_kw=VALUES(rated_power_kw)',
      [r.id, r.name, r.location, r.install_date, r.rated_power_kw]
    );
  }

  const maintenance = await allSqlite(sdb, 'SELECT id, turbine_id, date, type, notes, cost FROM maintenance');
  for (const r of maintenance) {
    await run(
      'INSERT INTO maintenance (id, turbine_id, date, type, notes, cost) VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE turbine_id=VALUES(turbine_id), date=VALUES(date), type=VALUES(type), notes=VALUES(notes), cost=VALUES(cost)',
      [r.id, r.turbine_id, r.date, r.type, r.notes, r.cost]
    );
  }

  const faults = await allSqlite(sdb, 'SELECT id, turbine_id, date, description, severity FROM faults');
  for (const r of faults) {
    await run(
      'INSERT INTO faults (id, turbine_id, date, description, severity) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE turbine_id=VALUES(turbine_id), date=VALUES(date), description=VALUES(description), severity=VALUES(severity)',
      [r.id, r.turbine_id, r.date, r.description, r.severity]
    );
  }

  const sensors = await allSqlite(sdb, 'SELECT id, turbine_id, date, vibration, temperature FROM sensors');
  for (const r of sensors) {
    await run(
      'INSERT INTO sensors (id, turbine_id, date, vibration, temperature) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE turbine_id=VALUES(turbine_id), date=VALUES(date), vibration=VALUES(vibration), temperature=VALUES(temperature)',
      [r.id, r.turbine_id, r.date, r.vibration, r.temperature]
    );
  }

  const performance = await allSqlite(sdb, 'SELECT id, turbine_id, date, capacity_factor FROM performance');
  for (const r of performance) {
    await run(
      'INSERT INTO performance (id, turbine_id, date, capacity_factor) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE turbine_id=VALUES(turbine_id), date=VALUES(date), capacity_factor=VALUES(capacity_factor)',
      [r.id, r.turbine_id, r.date, r.capacity_factor]
    );
  }

  const users = await allSqlite(sdb, 'SELECT id, username, password_hash, role FROM users');
  for (const r of users) {
    await run(
      'INSERT INTO users (id, username, password_hash, role) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE username=VALUES(username), password_hash=VALUES(password_hash), role=VALUES(role)',
      [r.id, r.username, r.password_hash, r.role]
    );
  }

  sdb.close();
}

migrate().then(() => { process.exit(0); }).catch((e) => { console.error(e); process.exit(1); });