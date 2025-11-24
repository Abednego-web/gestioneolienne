import { useState } from 'react';
import api from '../api';

export default function Autoconsumption() {
  const hours = Array.from({ length: 24 }, (_, i) => i);
  const [battery, setBattery] = useState(20);
  const [production, setProduction] = useState(hours.map(h => ({ timestamp: h, kwh: Math.max(0, 2 + Math.sin(h / 3)) })));
  const [consumption, setConsumption] = useState(hours.map(h => ({ timestamp: h, kwh: 1.5 + (h % 6 === 0 ? 0.5 : 0) })));
  const [result, setResult] = useState(null);

  const submit = async () => {
    try {
      const { data } = await api.post('/consumption/optimize', { production, consumption, battery_capacity_kwh: battery });
      setResult(data);
    } catch (e) {
      alert(e.response?.data?.error || e.message);
    }
  };

  return (
    <div>
      <h2>Optimisation de l'autoconsommation</h2>
      <div className="card">
        <label>Capacité batterie (kWh)
          <input type="number" step="1" value={battery} onChange={(e) => setBattery(parseFloat(e.target.value))} />
        </label>
        <div style={{ marginTop: 8 }}>
          <button className="btn btn-primary" onClick={submit}>Optimiser</button>
        </div>
      </div>
      {result && (
        <div className="card">
          <div>Taux d'autoconsommation: {(result.selfConsumptionRate * 100).toFixed(1)}%</div>
        </div>
      )}
    </div>
  );
}