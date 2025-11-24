import { useState } from 'react';
import api from '../api';

export default function ROI() {
  const [form, setForm] = useState({
    install_cost: 15000,
    annual_maintenance_cost: 500,
    annual_production_kwh: 8000,
    price_per_kwh: 0.15,
    discount_rate: 0.08,
    years: 20,
  });
  const [result, setResult] = useState(null);

  const onChange = (e) => setForm({ ...form, [e.target.name]: parseFloat(e.target.value) });
  const submit = async () => {
    try {
      const { data } = await api.post('/roi/analyze', form);
      setResult(data);
    } catch (e) {
      alert(e.response?.data?.error || e.message);
    }
  };

  return (
    <div>
      <h2>Rentabilité</h2>
      <div className="grid">
        <label>Coût d'installation (Ar)
          <input name="install_cost" type="number" value={form.install_cost} onChange={onChange} />
        </label>
        <label>Coût annuel maintenance (Ar)
          <input name="annual_maintenance_cost" type="number" value={form.annual_maintenance_cost} onChange={onChange} />
        </label>
        <label>Production annuelle (kWh)
          <input name="annual_production_kwh" type="number" value={form.annual_production_kwh} onChange={onChange} />
        </label>
        <label>Prix du kWh (Ar)
          <input name="price_per_kwh" type="number" step="0.01" value={form.price_per_kwh} onChange={onChange} />
        </label>
        <label>Taux d'actualisation
          <input name="discount_rate" type="number" step="0.01" value={form.discount_rate} onChange={onChange} />
        </label>
        <label>Années
          <input name="years" type="number" value={form.years} onChange={onChange} />
        </label>
      </div>
      <button onClick={submit}>Calculer ROI</button>
      {result && (
        <div className="card">
          <div>Revenu annuel: {result.revenue.toFixed(2)} Ar</div>
          <div>Net annuel: {result.annual_net.toFixed(2)} Ar</div>
          <div>Payback (années): {result.payback_year ?? 'n/a'}</div>
          <div>NPV: {result.npv.toFixed(2)} Ar</div>
        </div>
      )}
    </div>
  );
}