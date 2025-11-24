const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const { db, initDb } = require('./db');

const app = express();
const PORT = process.env.PORT || 5000;

initDb();

app.use(cors());
app.use(express.json());

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'username et password requis' });
  const hash = crypto.createHash('sha256').update(password).digest('hex');
  db.get('SELECT id, username, role FROM users WHERE username = ? AND password_hash = ?', [username, hash], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.status(401).json({ error: 'invalid_credentials' });
    res.json({ ok: true, user: row });
  });
});

app.post('/api/auth/register', (req, res) => {
  const { username, password, role } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'username et password requis' });
  const hash = crypto.createHash('sha256').update(password).digest('hex');
  const r = (role && String(role).toLowerCase() === 'admin') ? 'admin' : 'client';
  db.run('INSERT INTO users(username, password_hash, role) VALUES (?, ?, ?)', [username, hash, r], function (err) {
    if (err) {
      if (String(err.message || '').includes('UNIQUE')) return res.status(409).json({ error: 'username_taken' });
      return res.status(500).json({ error: err.message });
    }
    res.json({ ok: true, user: { id: this.lastID, username, role: r } });
  });
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// 1. Dimensionnement des éoliennes
app.post('/api/sizing/calculate', (req, res) => {
  try {
    const {
      daily_kwh,
      turbine_rated_power_kw,
      capacity_factor,
      days_of_autonomy,
      battery_dod,
      battery_efficiency
    } = req.body;

    if (!daily_kwh || !turbine_rated_power_kw || capacity_factor === undefined) {
      return res.status(400).json({ error: 'daily_kwh, turbine_rated_power_kw et capacity_factor sont requis' });
    }

    const energy_per_turbine_per_day = turbine_rated_power_kw * 24 * Math.min(Math.max(capacity_factor, 0), 1);
    const turbines_needed = Math.max(1, Math.ceil(daily_kwh / Math.max(energy_per_turbine_per_day, 0.0001)));

    const autonomyDays = days_of_autonomy || 2;
    const dod = battery_dod !== undefined ? battery_dod : 0.8; // depth of discharge
    const battEff = battery_efficiency !== undefined ? battery_efficiency : 0.9;

    const required_storage_kwh = (daily_kwh * autonomyDays) / (dod * battEff);

    res.json({
      energy_per_turbine_per_day,
      turbines_needed,
      required_storage_kwh
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// 2. Prédiction de production
app.post('/api/forecast/predict', (req, res) => {
  try {
    const { rated_power_kw, turbine_count, points } = req.body; // points: [{ timestamp, wind_speed_ms }]
    if (!rated_power_kw || !turbine_count || !Array.isArray(points)) {
      return res.status(400).json({ error: 'rated_power_kw, turbine_count, points sont requis' });
    }

    const cutIn = 3;
    const rated = 12;
    const cutOut = 25;

    const results = points.map(p => {
      const v = p.wind_speed_ms;
      let power_kw = 0;
      if (v < cutIn || v >= cutOut) power_kw = 0;
      else if (v >= rated && v < cutOut) power_kw = rated_power_kw;
      else {
        const frac = (v - cutIn) / (rated - cutIn);
        power_kw = rated_power_kw * Math.pow(Math.max(Math.min(frac, 1), 0), 3);
      }
      const total_kw = power_kw * turbine_count;
      const energy_kwh = total_kw; // approx per 1-hour interval
      return { timestamp: p.timestamp, wind_speed_ms: v, power_kw: total_kw, energy_kwh };
    });

    const total_kwh = results.reduce((sum, r) => sum + r.energy_kwh, 0);
    res.json({ total_kwh, results });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// 3. Optimisation de l’autoconsommation
app.post('/api/consumption/optimize', (req, res) => {
  try {
    const { production, consumption, battery_capacity_kwh, charge_efficiency, discharge_efficiency } = req.body; // arrays of { timestamp, kwh }
    if (!Array.isArray(production) || !Array.isArray(consumption)) {
      return res.status(400).json({ error: 'production et consommation doivent être des tableaux' });
    }
    const battCap = battery_capacity_kwh || 0;
    const chEff = charge_efficiency || 0.95;
    const disEff = discharge_efficiency || 0.95;

    let batteryState = 0;
    const timeline = production.map((p, i) => {
      const prod = p.kwh;
      const cons = consumption[i] ? consumption[i].kwh : 0;
      let toLoad = Math.min(prod, cons);
      let surplus = prod - toLoad;
      let deficit = cons - toLoad;

      // charge battery with surplus
      if (surplus > 0 && battCap > 0) {
        const potentialCharge = surplus * chEff;
        const availableSpace = Math.max(battCap - batteryState, 0);
        const charged = Math.min(potentialCharge, availableSpace);
        batteryState += charged;
        surplus -= charged / chEff;
      }

      // discharge battery to cover deficit
      let fromBattery = 0;
      if (deficit > 0 && battCap > 0) {
        const availableEnergy = batteryState * disEff;
        fromBattery = Math.min(deficit, availableEnergy);
        batteryState -= fromBattery / disEff;
        deficit -= fromBattery;
      }

      return {
        timestamp: p.timestamp,
        production_kwh: prod,
        consumption_kwh: cons,
        direct_kwh: toLoad,
        battery_charge_kwh: Math.max((surplus > 0 ? (Math.min(surplus * chEff, Math.max(battCap - batteryState, 0))) : 0), 0),
        battery_discharge_kwh: fromBattery,
        grid_import_kwh: Math.max(deficit, 0),
        grid_export_kwh: Math.max(surplus, 0),
        battery_state_kwh: batteryState
      };
    });

    const totalDirect = timeline.reduce((s, t) => s + t.direct_kwh, 0);
    const totalCons = timeline.reduce((s, t) => s + t.consumption_kwh, 0);
    const selfConsumptionRate = totalCons ? totalDirect / totalCons : 0;

    res.json({ selfConsumptionRate, timeline });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// 4. Suivi et entretien (SQLite)
app.get('/api/turbines', (req, res) => {
  db.all('SELECT * FROM turbines', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post('/api/turbines', (req, res) => {
  const { name, location, install_date } = req.body;
  db.run('INSERT INTO turbines(name, location, install_date) VALUES (?, ?, ?)', [name, location, install_date], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ id: this.lastID });
  });
});

app.get('/api/maintenance/records', (req, res) => {
  db.all('SELECT * FROM maintenance ORDER BY date DESC', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post('/api/maintenance/records', (req, res) => {
  const { turbine_id, date, type, notes, cost } = req.body;
  db.run(
    'INSERT INTO maintenance(turbine_id, date, type, notes, cost) VALUES (?, ?, ?, ?, ?)',
    [turbine_id, date, type, notes, cost],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: this.lastID });
    }
  );
});

// 5. Étude de rentabilité
app.post('/api/roi/analyze', (req, res) => {
  try {
    const { install_cost, annual_maintenance_cost, annual_production_kwh, price_per_kwh, discount_rate, years } = req.body;
    const y = years || 20;
    const revenue = annual_production_kwh * price_per_kwh;
    const annual_net = revenue - (annual_maintenance_cost || 0);

    let cumulative = -install_cost;
    let payback_year = null;
    for (let i = 1; i <= y; i++) {
      cumulative += annual_net;
      if (payback_year === null && cumulative >= 0) payback_year = i;
    }

    const r = discount_rate || 0.08;
    let npv = -install_cost;
    for (let i = 1; i <= y; i++) {
      npv += annual_net / Math.pow(1 + r, i);
    }

    res.json({ revenue, annual_net, payback_year, npv });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// 6. Gestion du mix énergétique
app.post('/api/mix/dispatch', (req, res) => {
  try {
    const { wind_kwh, solar_kwh, load_kwh, battery_capacity_kwh, battery_state_kwh } = req.body;
    let batteryState = battery_state_kwh || 0;
    const battCap = battery_capacity_kwh || 0;

    const supply = (wind_kwh || 0) + (solar_kwh || 0);
    const direct = Math.min(supply, load_kwh || 0);
    let surplus = supply - direct;
    let deficit = (load_kwh || 0) - direct;

    let charge = 0;
    let discharge = 0;

    if (surplus > 0 && battCap > 0) {
      const space = Math.max(battCap - batteryState, 0);
      charge = Math.min(surplus, space);
      batteryState += charge;
      surplus -= charge;
    }

    if (deficit > 0 && battCap > 0) {
      discharge = Math.min(deficit, batteryState);
      batteryState -= discharge;
      deficit -= discharge;
    }

    res.json({ direct_kwh: direct, battery_charge_kwh: charge, battery_discharge_kwh: discharge, grid_import_kwh: Math.max(deficit, 0), grid_export_kwh: Math.max(surplus, 0), battery_state_kwh: batteryState });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// 7. Optimisation du placement
app.post('/api/placement/optimize', (req, res) => {
  try {
    const { sites } = req.body; // [{ name, avg_wind_speed_ms, turbulence_intensity, distance_to_grid_km, constraints_score }]
    if (!Array.isArray(sites)) return res.status(400).json({ error: 'sites doit être un tableau' });

    const ranked = sites.map(s => {
      const windScore = Math.pow(s.avg_wind_speed_ms || 0, 3);
      const score = windScore - 5 * (s.turbulence_intensity || 0) - 2 * (s.distance_to_grid_km || 0) + 10 * (s.constraints_score || 0);
      return { ...s, score };
    }).sort((a, b) => b.score - a.score);

    res.json({ ranked });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/sensors/latest', (req, res) => {
  const rated = 3;
  const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
  const wind = clamp(3 + Math.random() * 3, 0, 20);
  const rotorRpm = clamp(5 + Math.random() * 2, 0, 20);
  const dir = Math.floor(Math.random() * 360);
  const temp = clamp(20 + Math.random() * 10, -10, 60);
  const vibration = clamp(0.2 + (rotorRpm / 20) + (Math.random() * 0.5), 0, 5);
  const cutIn = 3, ratedV = 12, cutOut = 25;
  let powerKw = 0;
  if (wind >= cutIn && wind < cutOut) {
    if (wind >= ratedV) powerKw = rated;
    else {
      const frac = (wind - cutIn) / (ratedV - cutIn);
      powerKw = rated * Math.pow(Math.max(Math.min(frac, 1), 0), 3);
    }
  }
  res.json({ windSpeed: +wind.toFixed(2), rotorRpm: +rotorRpm.toFixed(2), powerKw: +powerKw.toFixed(2), directionDeg: dir, temperatureC: +temp.toFixed(1), vibrationMm: +vibration.toFixed(2) });
});

app.get('/api/sensors/timeline', (req, res) => {
  const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
  const rnd = (n = 1) => (Math.random() - 0.5) * n;
  const rated = 3;
  const period = (req.query.period || 'day');
  const power = (v) => {
    const cutIn = 3, ratedV = 12, cutOut = 25;
    if (v < cutIn || v >= cutOut) return 0;
    if (v >= ratedV && v < cutOut) return rated;
    const frac = (v - cutIn) / (ratedV - cutIn);
    return rated * Math.pow(Math.max(Math.min(frac, 1), 0), 3);
  };
  function genDay() {
    const labels = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0') + 'h');
    const base = Array.from({ length: 24 }, (_, i) => clamp(3 + Math.sin(i / 3) * 2 + (i % 5 === 0 ? 0.8 : 0) + rnd(0.6), 0, 20));
    const main = base.map(v => power(v));
    const compare = base.map((v) => power(clamp(v + rnd(1.0) - 0.3, 0, 20)));
    return { labels, main, compare, unit: 'kW' };
  }
  function genWeek() {
    const labels = Array.from({ length: 7 }, (_, i) => 'J' + (i + 1));
    const base = Array.from({ length: 7 }, (_, i) => clamp(4 + Math.sin(i) * 1.5 + rnd(0.8), 0, 20));
    const main = base.map(v => power(v) * 24);
    const compare = base.map((v) => power(clamp(v + rnd(1.2) - 0.2, 0, 20)) * 24);
    return { labels, main, compare, unit: 'kWh/j' };
  }
  function genMonth() {
    const labels = Array.from({ length: 30 }, (_, i) => String(i + 1).padStart(2, '0'));
    const base = Array.from({ length: 30 }, (_, i) => clamp(4 + Math.sin(i / 4) * 2 + rnd(1.0), 0, 20));
    const main = base.map(v => power(v) * 24);
    const compare = base.map((v) => power(clamp(v + rnd(1.5) - 0.2, 0, 20)) * 24);
    return { labels, main, compare, unit: 'kWh/j' };
  }
  const data = period === 'day' ? genDay() : period === 'week' ? genWeek() : genMonth();
  res.json(data);
});

app.get('/api/sensors/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
  const rated = 3; const cutIn = 3, ratedV = 12, cutOut = 25;
  const send = () => {
    const wind = clamp(3 + Math.random() * 3, 0, 20);
    const rotorRpm = clamp(5 + Math.random() * 2, 0, 20);
    const dir = Math.floor(Math.random() * 360);
    let powerKw = 0; if (wind >= cutIn && wind < cutOut) { powerKw = wind >= ratedV ? rated : rated * Math.pow(Math.max(Math.min((wind - cutIn) / (ratedV - cutIn), 1), 0), 3); }
    const payload = { windSpeed: +wind.toFixed(2), rotorRpm: +rotorRpm.toFixed(2), powerKw: +powerKw.toFixed(2), directionDeg: dir };
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };
  const id = setInterval(send, 2000); send();
  req.on('close', () => { clearInterval(id); });
});

app.get('/api/performance/timeline', (req, res) => {
  const turbineId = parseInt(req.query.turbine_id || '0', 10) || null;
  const period = (req.query.period || 'day');
  const fallback = () => ({ error: 'no_data' });
  const queryPerf = (cb) => {
    const sql = turbineId ? 'SELECT date, capacity_factor FROM performance WHERE turbine_id = ? ORDER BY date ASC' : 'SELECT date, capacity_factor FROM performance ORDER BY date ASC';
    db.all(sql, turbineId ? [turbineId] : [], (err, rows) => {
      if (err) return cb(err);
      cb(null, rows);
    });
  };
  const getRated = (cb) => {
    if (!turbineId) return cb(null, 3);
    db.get('SELECT rated_power_kw FROM turbines WHERE id = ?', [turbineId], (err, row) => {
      if (err) return cb(err);
      cb(null, row && row.rated_power_kw ? row.rated_power_kw : 3);
    });
  };
  queryPerf((err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!rows || !rows.length) return res.json(fallback());
    getRated((err2, ratedKw) => {
      if (err2) return res.status(500).json({ error: err2.message });
      const points = rows.map(r => ({ date: r.date, cf: Number(r.capacity_factor) || 0 }));
      function groupDay() {
        const last24 = points.slice(-24);
        const labels = last24.map((p, i) => String(i).padStart(2, '0') + 'h');
        const main = last24.map(p => ratedKw * 1 * p.cf); // kW approx (per hour slot)
        const compare = main.map(v => v * 0.9);
        return { labels, main, compare, unit: 'kW' };
      }
      function groupWeek() {
        const labels = [];
        const main = [];
        const compare = [];
        for (let i = 0; i < points.length; i += 24) {
          const slice = points.slice(i, i + 24);
          if (!slice.length) continue;
          const avgCf = slice.reduce((s, p) => s + p.cf, 0) / slice.length;
          main.push(ratedKw * 24 * avgCf);
          labels.push('J' + (labels.length + 1));
        }
        for (let i = 0; i < main.length; i++) compare.push(main[i] * 0.95);
        return { labels: labels.slice(-7), main: main.slice(-7), compare: compare.slice(-7), unit: 'kWh/j' };
      }
      function groupMonth() {
        const w = groupWeek();
        const labels = Array.from({ length: Math.min(30, w.labels.length) }, (_, i) => String(i + 1).padStart(2, '0'));
        const main = w.main.slice(-30);
        const compare = main.map(v => v * 0.97);
        return { labels, main, compare, unit: 'kWh/j' };
      }
      const data = period === 'day' ? groupDay() : period === 'week' ? groupWeek() : groupMonth();
      res.json(data);
    });
  });
});

app.get('/api/performance/daily', (req, res) => {
  const days = Math.max(parseInt(req.query.days || '30', 10), 1);
  const turbineId = parseInt(req.query.turbine_id || '0', 10) || null;
  const getRated = (cb) => {
    if (!turbineId) return cb(null, 3);
    db.get('SELECT rated_power_kw FROM turbines WHERE id = ?', [turbineId], (err, row) => {
      if (err) return cb(err);
      cb(null, row && row.rated_power_kw ? row.rated_power_kw : 3);
    });
  };
  db.all(turbineId ? 'SELECT date, capacity_factor FROM performance WHERE turbine_id = ? ORDER BY date DESC LIMIT ?' : 'SELECT date, capacity_factor FROM performance ORDER BY date DESC LIMIT ?', turbineId ? [turbineId, days] : [days], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    getRated((err2, ratedKw) => {
      if (err2) return res.status(500).json({ error: err2.message });
      const kwh = rows.map(r => ratedKw * 24 * (Number(r.capacity_factor) || 0)).reverse();
      res.json({ days: kwh.length, kwh });
    });
  });
});

app.listen(PORT, () => {
  console.log(`Backend server running on http://localhost:${PORT}`);
});