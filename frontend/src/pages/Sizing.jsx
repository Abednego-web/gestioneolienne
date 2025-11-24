import { useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { FaBatteryFull, FaWind } from "react-icons/fa";
import api from "../api";

export default function Sizing() {
  const [form, setForm] = useState({
    daily_kwh: 30,
    turbine_rated_power_kw: 3,
    capacity_factor: 0.3,
    days_of_autonomy: 2,
    battery_dod: 0.8,
    battery_efficiency: 0.9,
  });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showResult, setShowResult] = useState(false);

  const onChange = (e) => setForm({ ...form, [e.target.name]: parseFloat(e.target.value) });

  const submit = async () => {
    setLoading(true);
    setShowResult(false); // reset animation
    try {
      const { data } = await api.post("/sizing/calculate", form);
      setResult(data);
      setTimeout(() => setShowResult(true), 100); // fade-in delay
    } catch (e) {
      alert(e.response?.data?.error || e.message);
    } finally {
      setLoading(false);
    }
  };

  const chartData = result
    ? [
        { name: "Énergie/jour", value: result.energy_per_turbine_per_day },
        { name: "Stockage", value: result.required_storage_kwh },
        { name: "Éoliennes", value: result.turbines_needed },
      ]
    : [];

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-8">
      <h2 className="text-4xl font-bold text-center text-blue-700 mb-6">Dimensionnement des Éoliennes</h2>

      {/* Formulaire */}
      <div className="bg-white shadow-2xl rounded-2xl p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[
            { label: "Besoin quotidien (kWh)", name: "daily_kwh", icon: <FaWind className="text-blue-500" />, step: 0.1 },
            { label: "Puissance nominale (kW)", name: "turbine_rated_power_kw", icon: <FaWind className="text-blue-500" />, step: 0.1 },
            { label: "Facteur de capacité (0-1)", name: "capacity_factor", icon: null, step: 0.01 },
            { label: "Jours d'autonomie", name: "days_of_autonomy", icon: null, step: 1 },
            { label: "Profondeur de décharge (0-1)", name: "battery_dod", icon: <FaBatteryFull className="text-yellow-500" />, step: 0.01 },
            { label: "Efficacité batterie (0-1)", name: "battery_efficiency", icon: <FaBatteryFull className="text-yellow-500" />, step: 0.01 },
          ].map(({ label, name, icon, step }) => (
            <label key={name} className="flex flex-col text-gray-700 font-medium">
              <span className="flex items-center gap-2">{icon}{label}</span>
              <input
                name={name}
                type="number"
                step={step}
                value={form[name]}
                onChange={onChange}
                placeholder={`Entrez ${label.toLowerCase()}`}
                className="mt-2 p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-400 focus:outline-none shadow-sm transition duration-300 hover:shadow-md"
              />
            </label>
          ))}
        </div>

        {/* Bouton stylé avec glow */}
        <button
          onClick={submit}
          disabled={loading}
          className={`w-full md:w-auto mt-4 px-8 py-3 rounded-xl font-bold text-white shadow-lg transition-all duration-300 transform ${
            loading
              ? "bg-gray-400 cursor-not-allowed"
              : "bg-gradient-to-r from-blue-500 to-blue-700 hover:scale-105 hover:shadow-2xl hover:from-blue-400 hover:to-blue-600"
          }`}
        >
          {loading ? "Calcul…" : "Calculer"}
        </button>
      </div>

      {/* Résultats animés */}
      {result && (
        <div
          className={`bg-green-50 border-l-4 border-green-400 p-6 rounded-2xl shadow-2xl space-y-4 transition-opacity duration-700 ${
            showResult ? "opacity-100" : "opacity-0"
          }`}
        >
          <div className="flex items-center gap-2 text-xl font-bold text-green-700 mb-2">
            <FaBatteryFull /> Résultats
          </div>

          <div className="space-y-2">
            <div>Énergie/jour par éolienne: <span className="font-bold">{result.energy_per_turbine_per_day.toFixed(2)} kWh</span></div>
            <div>Nombre d'éoliennes: <span className="font-bold">{result.turbines_needed}</span></div>
            <div>Stockage requis: <span className="font-bold">{result.required_storage_kwh.toFixed(2)} kWh</span></div>
          </div>

          {/* Graphique avec animation des barres */}
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={chartData} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="value" fill="#34D399" radius={[6, 6, 0, 0]}>
                {chartData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fillOpacity={showResult ? 1 : 0} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
