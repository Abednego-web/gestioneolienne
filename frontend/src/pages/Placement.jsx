import { useState } from 'react';
import api from '../api';

export default function Placement() {
  const [sites, setSites] = useState([
    { name: 'Site 1', avg_wind_speed_ms: 6, turbulence_intensity: 0.1, distance_to_grid_km: 2, constraints_score: 0.8 },
    { name: 'Site 2', avg_wind_speed_ms: 5, turbulence_intensity: 0.2, distance_to_grid_km: 1, constraints_score: 0.9 },
    { name: 'Site 3', avg_wind_speed_ms: 7, turbulence_intensity: 0.15, distance_to_grid_km: 3, constraints_score: 0.7 },
  ]);
  const [result, setResult] = useState(null);

  const updateSite = (idx, key, val) => {
    const next = [...sites];
    next[idx] = { ...next[idx], [key]: val };
    setSites(next);
  };

  const submit = async () => {
    try {
      const { data } = await api.post('/placement/optimize', { sites });
      setResult(data);
    } catch (e) {
      alert(e.response?.data?.error || e.message);
    }
  };

  return (
    <div>
      <h2>Optimisation du placement</h2>
      {sites.map((s, i) => (
        <div className="card" key={i}>
          <div className="grid">
            <input value={s.name} onChange={(e) => updateSite(i, 'name', e.target.value)} />
            <input type="number" step="0.1" value={s.avg_wind_speed_ms} onChange={(e) => updateSite(i, 'avg_wind_speed_ms', parseFloat(e.target.value))} />
            <input type="number" step="0.01" value={s.turbulence_intensity} onChange={(e) => updateSite(i, 'turbulence_intensity', parseFloat(e.target.value))} />
            <input type="number" step="0.1" value={s.distance_to_grid_km} onChange={(e) => updateSite(i, 'distance_to_grid_km', parseFloat(e.target.value))} />
            <input type="number" step="0.1" value={s.constraints_score} onChange={(e) => updateSite(i, 'constraints_score', parseFloat(e.target.value))} />
          </div>
        </div>
      ))}
      <button className="btn btn-primary" onClick={submit}>Classer les sites</button>
      {result && (
        <div className="card">
          <ul>
            {result.ranked.map((r, idx) => (
              <li key={idx}>{r.name} — Score {r.score.toFixed(2)}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}