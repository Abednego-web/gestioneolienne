import { useState } from 'react';
import api from '../api';

export default function Forecast() {
  const [rated, setRated] = useState(3);
  const [count, setCount] = useState(2);
  const [points, setPoints] = useState(() => Array.from({ length: 24 }, (_, i) => ({ timestamp: i, wind_speed_ms: 5 + Math.sin(i / 3) * 2 })));
  const [result, setResult] = useState(null);

  const submit = async () => {
    try {
      const { data } = await api.post('/forecast/predict', { rated_power_kw: rated, turbine_count: count, points });
      setResult(data);
    } catch (e) {
      alert(e.response?.data?.error || e.message);
    }
  };

  return (
    <div>
      <h2>Prédiction de production</h2>
      <div className="card">
        <div className="grid">
          <label>Puissance nominale (kW)
            <input type="number" step="0.1" value={rated} onChange={(e) => setRated(parseFloat(e.target.value))} />
          </label>
          <label>Nombre d'éoliennes
            <input type="number" value={count} onChange={(e) => setCount(parseInt(e.target.value))} />
          </label>
        </div>
        <div style={{ marginTop: 8 }}>
          <button className="btn btn-primary" onClick={submit}>Prédire 24h</button>
        </div>
      </div>
      {result && (
        <div className="card">
          <div>Énergie totale: {result.total_kwh.toFixed(2)} kWh</div>
        </div>
      )}
    </div>
  );
}