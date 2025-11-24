import { useState } from 'react';
import api from '../api';

export default function Mix() {
  const [form, setForm] = useState({ wind_kwh: 10, solar_kwh: 5, load_kwh: 12, battery_capacity_kwh: 20, battery_state_kwh: 5 });
  const [result, setResult] = useState(null);

  const onChange = (e) => setForm({ ...form, [e.target.name]: parseFloat(e.target.value) });
  const submit = async () => {
    try {
      const { data } = await api.post('/mix/dispatch', form);
      setResult(data);
    } catch (e) {
      alert(e.response?.data?.error || e.message);
    }
  };

  return (
    <div>
      <h2>Gestion du mix énergétique</h2>
      <div className="card">
        <div className="grid">
          <label>Éolien (kWh)
            <input name="wind_kwh" type="number" step="0.1" value={form.wind_kwh} onChange={onChange} />
          </label>
          <label>Solaire (kWh)
            <input name="solar_kwh" type="number" step="0.1" value={form.solar_kwh} onChange={onChange} />
          </label>
          <label>Charge (kWh)
            <input name="load_kwh" type="number" step="0.1" value={form.load_kwh} onChange={onChange} />
          </label>
          <label>Capacité batterie
            <input name="battery_capacity_kwh" type="number" step="0.1" value={form.battery_capacity_kwh} onChange={onChange} />
          </label>
          <label>État batterie
            <input name="battery_state_kwh" type="number" step="0.1" value={form.battery_state_kwh} onChange={onChange} />
          </label>
        </div>
        <div style={{ marginTop: 8 }}>
          <button className="btn btn-primary" onClick={submit}>Dispatcher</button>
        </div>
      </div>
      {result && (
        <div className="card">
          <div>Direct: {result.direct_kwh} kWh</div>
          <div>Charge batt.: {result.battery_charge_kwh} kWh</div>
          <div>Décharge batt.: {result.battery_discharge_kwh} kWh</div>
          <div>Import réseau: {result.grid_import_kwh} kWh</div>
          <div>Export réseau: {result.grid_export_kwh} kWh</div>
          <div>État batterie: {result.battery_state_kwh} kWh</div>
        </div>
      )}
    </div>
  );
}