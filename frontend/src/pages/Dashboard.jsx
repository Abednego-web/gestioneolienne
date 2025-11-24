// frontend/src/pages/Dashboard.jsx
import { useEffect, useMemo, useRef, useState } from 'react';
import api from '../api';

export default function Dashboard({ globalPeriod }) {
  const [turbines, setTurbines] = useState([]);
  const [records, setRecords] = useState([]);
  const [period, setPeriod] = useState('day');
  const [withCompare, setWithCompare] = useState(true);
  const [remoteSeries, setRemoteSeries] = useState(null);
  const [selectedTurbine, setSelectedTurbine] = useState('');
  const [loadingInfo, setLoadingInfo] = useState(true);
  const [loadingSeries, setLoadingSeries] = useState(true);
  const cacheRef = useRef(new Map());

  const [telemetry, setTelemetry] = useState({ windSpeed: 4.2, rotorRpm: 6.0, powerKw: 1.8, directionDeg: 30, temperatureC: 25.0, vibrationMm: 1.2 });
  const ratedKw = 3;

  useEffect(() => {
    const load = async () => {
      try {
        setLoadingInfo(true);
        const { data: ts } = await api.get('/turbines');
        const { data: rs } = await api.get('/maintenance/records');
        setTurbines(ts || []);
        setRecords(rs || []);
      } finally { setLoadingInfo(false); }
    };
    load();
  }, []);

  useEffect(() => {
    const loadSeries = async () => {
      const key = `${period}|${selectedTurbine || 'all'}`;
      const cached = cacheRef.current.get(key);
      if (cached) { setRemoteSeries(cached); setLoadingSeries(false); return; }
      try {
        setLoadingSeries(true);
        const { data } = await api.get('/performance/timeline', { params: { period, turbine_id: selectedTurbine || undefined } });
        setRemoteSeries(data);
        cacheRef.current.set(key, data);
      } catch (_) {}
      finally { setLoadingSeries(false); }
    };
    loadSeries();
  }, [period, selectedTurbine]);

  useEffect(() => {
    if (globalPeriod) setPeriod(globalPeriod);
  }, [globalPeriod]);

  useEffect(() => {
    const es = new EventSource('http://localhost:5000/api/sensors/stream');
    es.onmessage = (ev) => {
      try { const payload = JSON.parse(ev.data); setTelemetry((t) => ({ ...t, ...payload })); } catch (_) {}
    };
    es.onerror = () => { es.close(); };
    return () => es.close();
  }, []);

  const kpis = useMemo(() => {
    const now = new Date();
    const last30 = new Date(now);
    last30.setDate(now.getDate() - 30);
    const maintLast30 = records.filter(r => {
      const d = new Date(r.date);
      return !isNaN(d) && d >= last30;
    }).length;
    const totalCost = records.reduce((s, r) => s + (Number(r.cost) || 0), 0);
    const energy24h = (period === 'day' && remoteSeries && Array.isArray(remoteSeries.main)
      ? remoteSeries.main.reduce((s, v) => s + v, 0)
      : generateDaySeries(ratedKw).main.reduce((s, v) => s + v, 0));
    return { turbinesCount: turbines.length, maintLast30, totalCost, energy24h };
  }, [turbines, records]);

  const series = useMemo(() => {
    const base = (remoteSeries && Array.isArray(remoteSeries.labels) && Array.isArray(remoteSeries.main))
      ? remoteSeries
      : (period === 'day' ? generateDaySeries(ratedKw) : period === 'week' ? generateWeekSeries(ratedKw) : generateMonthSeries(ratedKw));
    return base;
  }, [remoteSeries, period]);

  const powerCurve = useMemo(() => {
    const xs = Array.from({ length: 24 }, (_, i) => i + 1);
    return xs.map(v => ({ v, p: powerFromWind(v, ratedKw) }));
  }, []);

  const download = (content, filename, type) => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const exportCSV = () => {
    const header = ['Label','Main','Compare'];
    const rows = series.labels.map((l,i) => [l, series.main[i], (withCompare && series.compare ? series.compare[i] : '')]);
    const csv = [header.join(','), ...rows.map(r => r.join(','))].join('\n');
    download(csv, 'timeline.csv', 'text/csv;charset=utf-8');
  };
  const exportExcel = () => {
    const table = `<table><thead><tr><th>Label</th><th>Main</th>${withCompare && series.compare ? '<th>Compare</th>' : ''}</tr></thead><tbody>${series.labels.map((l,i)=>`<tr><td>${l}</td><td>${series.main[i]}</td>${withCompare && series.compare ? `<td>${series.compare[i]}</td>`:''}</tr>`).join('')}</tbody></table>`;
    const html = `\uFEFF<html><head><meta charset="UTF-8"></head><body>${table}</body></html>`;
    download(html, 'timeline.xls', 'application/vnd.ms-excel');
  };
  const exportPDF = () => {
    const w = window.open('');
    const now = new Date().toLocaleString();
    const style = '<style>@page{margin:16mm} body{font-family:sans-serif;padding:12px;} h1{margin:0 0 6px} .meta{font-size:12px;margin-bottom:12px;color:#555} table{width:100%;border-collapse:collapse} th,td{border:1px solid #999;padding:6px;text-align:center} thead{background:#f1f5f9}</style>';
    const head = `<h1>Série de performance</h1><div class=meta>Généré: ${now}</div>`;
    const table = `<table><thead><tr><th>Label</th><th>Main</th>${withCompare && series.compare ? '<th>Compare</th>' : ''}</tr></thead><tbody>${series.labels.map((l,i)=>`<tr><td>${l}</td><td>${series.main[i]}</td>${withCompare && series.compare ? `<td>${series.compare[i]}</td>`:''}</tr>`).join('')}</tbody></table>`;
    w.document.write(style + head + table); w.document.close(); w.focus(); w.print(); w.close();
  };

  return (
    <div>
      <h2>Tableau de bord</h2>

      <div className="kpi-grid fade-in">
        <div className="kpi c1"><div className="title">🌀 Éoliennes</div><div className="value">{kpis.turbinesCount}</div><div className="sub">Actives</div></div>
        <div className="kpi c2"><div className="title">🔧 Interventions (30j)</div><div className="value">{kpis.maintLast30}</div><div className="sub">Maintenance</div></div>
        <div className="kpi c3"><div className="title">💰 Coût total</div><div className="value">{Math.round(kpis.totalCost).toLocaleString()} Ar</div><div className="sub">Cumul</div></div>
        <div className="kpi c4"><div className="title">⚡ Énergie 24h</div><div className="value">{kpis.energy24h.toFixed(0)} kWh</div><div className="sub">Estimation</div></div>
        <div className="kpi c5"><div className="title">🌬️ Vitesse vent</div><div className="value">{telemetry.windSpeed.toFixed(1)} m/s</div><div className="sub">{telemetry.windSpeed > 5 ? '↗' : '↘'} aujourd'hui</div></div>
        <div className="kpi c6"><div className="title">⚡ Puissance</div><div className="value">{telemetry.powerKw.toFixed(1)} kW</div><div className="sub">{telemetry.powerKw > 1.5 ? '+2% aujourd\'hui' : '-2% aujourd\'hui'}</div></div>
      </div>

      <div className="dashboard-main" style={{ marginTop: 16 }}>
        <div className="chart-card">
          <div className="legend">
            <span><i className="dot" style={{ background: '#00bcd4' }} /> Série principale</span>
            {withCompare && <span><i className="dot" style={{ background: '#ff9800' }} /> Comparaison</span>}
            <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 8 }}>
              <select value={selectedTurbine} onChange={e => setSelectedTurbine(e.target.value)}>
                <option value="">Toutes éoliennes</option>
                {turbines.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <select value={period} onChange={e => setPeriod(e.target.value)}>
                <option value="day">Jour</option>
                <option value="week">Semaine</option>
                <option value="month">Mois</option>
              </select>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <input type="checkbox" checked={withCompare} onChange={e => setWithCompare(e.target.checked)} />
                Comparer
              </label>
              <button className="btn" onClick={exportCSV}>CSV</button>
              <button className="btn" onClick={exportExcel}>Excel</button>
              <button className="btn" onClick={async () => {
                const XLSX = (await import('xlsx')).default || (await import('xlsx'));
                const rows = series.labels.map((l,i)=>({ Label: l, Main: series.main[i], Compare: (withCompare && series.compare ? series.compare[i] : '') }));
                const ws = XLSX.utils.json_to_sheet(rows);
                const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Timeline');
                const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
                const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
                const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'timeline.xlsx'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
              }}>XLSX</button>
              <button className="btn" onClick={exportPDF}>PDF</button>
            </span>
          </div>
          {loadingSeries ? <div className="skeleton" style={{ height: 260 }} /> : <LineChart labels={series.labels} main={series.main} compare={withCompare ? series.compare : null} unit={series.unit} />}
        </div>
        <div className="side-panel">
          <div className="card"><h3>Vitesse rotor</h3><Gauge value={telemetry.rotorRpm} max={20} unit="RPM" /></div>
          <div className="card"><h3>Direction</h3><Compass deg={telemetry.directionDeg} /></div>
          <div className="card"><h3>Température</h3><div style={{ fontSize: 24, fontWeight: 600 }}>{telemetry.temperatureC.toFixed(1)} °C</div></div>
          <div className="card"><h3>Vibration</h3><div style={{ fontSize: 24, fontWeight: 600 }}>{telemetry.vibrationMm.toFixed(2)} mm/s</div></div>
        </div>
      </div>
    </div>
  );
}

function clamp(v, min, max) { return Math.max(min, Math.min(v, max)); }
function rnd(n = 1) { return (Math.random() - 0.5) * n; }

function powerFromWind(v, ratedKw) {
  const cutIn = 3, rated = 12, cutOut = 25;
  if (v < cutIn || v >= cutOut) return 0;
  if (v >= rated && v < cutOut) return ratedKw;
  const frac = (v - cutIn) / (rated - cutIn);
  return ratedKw * Math.pow(clamp(frac, 0, 1), 3);
}

function generateDaySeries(ratedKw) {
  const labels = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0') + 'h');
  const base = Array.from({ length: 24 }, (_, i) => clamp(3 + Math.sin(i / 3) * 2 + (i % 5 === 0 ? 0.8 : 0) + rnd(0.6), 0, 20));
  const main = base.map(v => powerFromWind(v, ratedKw));
  const compare = base.map((v, i) => powerFromWind(clamp(v + rnd(1.0) - 0.3, 0, 20), ratedKw));
  return { labels, main, compare, unit: 'kW' };
}

function generateWeekSeries(ratedKw) {
  const labels = Array.from({ length: 7 }, (_, i) => 'J' + (i + 1));
  const base = Array.from({ length: 7 }, (_, i) => clamp(4 + Math.sin(i) * 1.5 + rnd(0.8), 0, 20));
  const main = base.map(v => powerFromWind(v, ratedKw) * 24);
  const compare = base.map((v, i) => powerFromWind(clamp(v + rnd(1.2) - 0.2, 0, 20), ratedKw) * 24);
  return { labels, main, compare, unit: 'kWh/j' };
}

function generateMonthSeries(ratedKw) {
  const labels = Array.from({ length: 30 }, (_, i) => String(i + 1).padStart(2, '0'));
  const base = Array.from({ length: 30 }, (_, i) => clamp(4 + Math.sin(i / 4) * 2 + rnd(1.0), 0, 20));
  const main = base.map(v => powerFromWind(v, ratedKw) * 24);
  const compare = base.map((v, i) => powerFromWind(clamp(v + rnd(1.5) - 0.2, 0, 20), ratedKw) * 24);
  return { labels, main, compare, unit: 'kWh/j' };
}

function LineChart({ labels, main, compare, unit }) {
  const width = 800, height = 260, padding = 40;
  const xStep = (width - padding * 2) / Math.max(labels.length - 1, 1);
  const maxY = Math.max(...main, ...(compare || [0]), 1);
  const y = v => height - padding - (v / maxY) * (height - padding * 2);
  const x = i => padding + i * xStep;
  const toPath = arr => arr.map((v, i) => `${i === 0 ? 'M' : 'L'} ${x(i)} ${y(v)}`).join(' ');

  return (
    <svg width={width} height={height}>
      <line x1={padding} y1={padding} x2={padding} y2={height - padding} stroke="#333" />
      <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="#333" />
      <text x={width / 2} y={padding - 10} fontSize="12" textAnchor="middle">{unit}</text>
      <path d={toPath(main)} fill="none" stroke="#00bcd4" strokeWidth="2" />
      {main.map((v, i) => <circle key={'m'+i} cx={x(i)} cy={y(v)} r="3" fill="#00bcd4" />)}
      {compare && (
        <>
          <path d={toPath(compare)} fill="none" stroke="#ff9800" strokeWidth="2" />
          {compare.map((v, i) => <circle key={'c'+i} cx={x(i)} cy={y(v)} r="3" fill="#ff9800" />)}
        </>
      )}
      {labels.map((t, i) => <text key={'t'+i} x={x(i)} y={height - padding + 14} fontSize="10" textAnchor="middle">{t}</text>)}
    </svg>
  );
}

function Gauge({ value, max, unit }) {
  const width = 220, height = 140, cx = width / 2, cy = height - 10, r = 60;
  const frac = Math.min(Math.max(value / max, 0), 1);
  const theta = Math.PI - frac * Math.PI;
  const toXY = t => [cx + r * Math.cos(t), cy - r * Math.sin(t)];
  const [x1, y1] = toXY(Math.PI);
  const [x2, y2] = toXY(0);
  const arc = `M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`;
  const [nx, ny] = [cx + (r - 5) * Math.cos(theta), cy - (r - 5) * Math.sin(theta)];
  return (
    <svg width={width} height={height}>
      <path d={arc} stroke="#ddd" strokeWidth="10" fill="none" />
      <path d={arc} stroke="#7bd389" strokeWidth="6" fill="none" strokeDasharray="180" strokeDashoffset={180 - 180 * frac} />
      <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="#333" strokeWidth="3" />
      <text x={cx} y={cy - r - 12} textAnchor="middle" fontSize="12">{value.toFixed(1)} {unit}</text>
    </svg>
  );
}

function Compass({ deg }) {
  const width = 220, height = 180, cx = width / 2, cy = height / 2, r = 60;
  const theta = (deg - 90) * (Math.PI / 180);
  const [nx, ny] = [cx + r * Math.cos(theta), cy + r * Math.sin(theta)];
  const dirs = ['N','NE','E','SE','S','SW','W','NW'];
  return (
    <svg width={width} height={height}>
      <circle cx={cx} cy={cy} r={r} fill="#eaf2ff" stroke="#b8b8ff" />
      {dirs.map((d, i) => {
        const a = (i * 45) * (Math.PI / 180);
        const [tx, ty] = [cx + (r + 14) * Math.cos(a), cy + (r + 14) * Math.sin(a)];
        return <text key={d} x={tx} y={ty} fontSize="10" textAnchor="middle" dominantBaseline="middle">{d}</text>;
      })}
      <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="#00c9a7" strokeWidth="4" />
      <text x={cx} y={height - 12} fontSize="12" textAnchor="middle">{Math.round(deg)}°</text>
    </svg>
  );
}

function PowerCurve({ points }) {
  const width = 220, height = 160, padding = 24;
  const maxV = Math.max(...points.map(p => p.v));
  const maxP = Math.max(...points.map(p => p.p));
  const x = v => padding + (v / maxV) * (width - padding * 2);
  const y = p => height - padding - (p / maxP) * (height - padding * 2);
  const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(p.v)} ${y(p.p)}`).join(' ');
  return (
    <svg width={width} height={height}>
      <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="#333" />
      <line x1={padding} y1={padding} x2={padding} y2={height - padding} stroke="#333" />
      <path d={d} fill="none" stroke="#6c63ff" strokeWidth="2" />
      <text x={width/2} y={padding - 6} fontSize="12" textAnchor="middle">kW vs m/s</text>
    </svg>
  );
}