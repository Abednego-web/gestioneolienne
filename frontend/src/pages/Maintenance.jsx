import { useEffect, useState } from "react";
import api from "../api";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import jsPDF from "jspdf";
import { FaFileCsv, FaFileExcel, FaFilePdf, FaUpload } from "react-icons/fa";

export default function Maintenance() {
  const [turbines, setTurbines] = useState([]);
  const [newTurbine, setNewTurbine] = useState({ name: "Turbine A", location: "Ferme", install_date: "2025-01-01" });
  const [record, setRecord] = useState({ turbine_id: 1, date: "2025-02-01", type: "Inspection", notes: "RAS", cost: 0 });
  const [records, setRecords] = useState([]);

  const load = async () => {
    const { data: ts } = await api.get("/turbines");
    setTurbines(ts);
    const { data: rs } = await api.get("/maintenance/records");
    setRecords(rs);
  };

  useEffect(() => { load(); }, []);

  const addTurbine = async () => { await api.post("/turbines", newTurbine); await load(); };
  const addRecord = async () => { await api.post("/maintenance/records", record); await load(); };

  // -----------------------------
  // Import CSV / Excel
  // -----------------------------
  const importCSV = async (file, kind) => {
    const text = await file.text();
    const rows = text.split("\n").map(row => row.split(","));
    const headers = rows[0];
    const data = rows.slice(1).map(r => {
      const obj = {};
      headers.forEach((h, i) => obj[h.trim()] = r[i]?.trim());
      return obj;
    });
    if (kind === "turbines") {
      for (const item of data) await api.post("/turbines", item);
    } else {
      for (const item of data) await api.post("/maintenance/records", item);
    }
    load();
  };

  const importExcel = async (file, kind) => {
    const data = await file.arrayBuffer();
    const workbook = XLSX.read(data);
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const json = XLSX.utils.sheet_to_json(worksheet);
    if (kind === "turbines") {
      for (const item of json) await api.post("/turbines", item);
    } else {
      for (const item of json) await api.post("/maintenance/records", item);
    }
    load();
  };

  // -----------------------------
  // Export CSV / Excel / PDF
  // -----------------------------
  const exportRecordsCSV = () => {
    if (!records.length) return;
    const headers = Object.keys(records[0]).join(",");
    const rows = records.map(r => Object.values(r).join(",")).join("\n");
    const blob = new Blob([headers + "\n" + rows], { type: "text/csv;charset=utf-8" });
    saveAs(blob, "maintenance_records.csv");
  };

  const exportRecordsExcel = () => {
    const ws = XLSX.utils.json_to_sheet(records);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Records");
    XLSX.writeFile(wb, "maintenance_records.xlsx");
  };

  const exportRecordsXLSX = exportRecordsExcel; // Alias

  const exportRecordsPDF = () => {
    const doc = new jsPDF();
    doc.setFontSize(12);
    let y = 10;
    records.forEach(r => {
      doc.text(`${r.date} - ${r.type} - ${r.cost} Ar (Turbine ${r.turbine_id})`, 10, y);
      y += 8;
    });
    doc.save("maintenance_records.pdf");
  };

  // -----------------------------
  // JSX
  // -----------------------------
  return (
    <div className="max-w-6xl mx-auto p-6 space-y-8">
      <h2 className="text-3xl font-bold text-center text-blue-700 mb-6">Suivi et entretien des Éoliennes</h2>

      {/* Ajouter une éolienne */}
      <div className="bg-white shadow-lg rounded-xl p-6 space-y-4">
        <h3 className="text-xl font-semibold text-gray-800 mb-4">Ajouter une éolienne</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <input placeholder="Nom" value={newTurbine.name} onChange={e => setNewTurbine({ ...newTurbine, name: e.target.value })} className="p-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-400" />
          <input placeholder="Lieu" value={newTurbine.location} onChange={e => setNewTurbine({ ...newTurbine, location: e.target.value })} className="p-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-400" />
          <input type="date" value={newTurbine.install_date} onChange={e => setNewTurbine({ ...newTurbine, install_date: e.target.value })} className="p-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-400" />
        </div>
        <button onClick={addTurbine} className="mt-4 px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-md shadow transition duration-300">Ajouter</button>
      </div>

      {/* Ajouter maintenance */}
      <div className="bg-white shadow-lg rounded-xl p-6 space-y-4">
        <h3 className="text-xl font-semibold text-gray-800 mb-4">Ajouter maintenance</h3>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <select value={record.turbine_id} onChange={e => setRecord({ ...record, turbine_id: parseInt(e.target.value) })} className="p-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400">
            {turbines.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <input type="date" value={record.date} onChange={e => setRecord({ ...record, date: e.target.value })} className="p-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400" />
          <input placeholder="Type" value={record.type} onChange={e => setRecord({ ...record, type: e.target.value })} className="p-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400" />
          <input placeholder="Notes" value={record.notes} onChange={e => setRecord({ ...record, notes: e.target.value })} className="p-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400" />
          <input type="number" placeholder="Coût" value={record.cost} onChange={e => setRecord({ ...record, cost: parseFloat(e.target.value) })} className="p-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400" />
        </div>
        <button onClick={addRecord} className="mt-4 px-6 py-2 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-md shadow transition duration-300">Ajouter</button>
      </div>

      {/* Import / Export */}
      <div className="bg-white shadow-2xl rounded-2xl p-6 space-y-6">
        <h3 className="text-2xl font-bold text-gray-700 mb-4 text-center flex items-center justify-center gap-2">
          <FaUpload className="text-blue-500" /> Import / Export
        </h3>

        {/* Import Section */}
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 space-y-3">
          <h4 className="text-xl font-semibold text-blue-700 mb-2">Importer</h4>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 bg-blue-500 text-white px-4 py-2 rounded-md cursor-pointer hover:bg-blue-600 transition transform hover:-translate-y-1 shadow-lg">
              <FaFileCsv /> CSV Éoliennes
              <input type="file" accept=".csv" className="hidden" onChange={e => e.target.files?.[0] && importCSV(e.target.files[0], 'turbines')} />
            </label>
            <label className="flex items-center gap-2 bg-blue-500 text-white px-4 py-2 rounded-md cursor-pointer hover:bg-blue-600 transition transform hover:-translate-y-1 shadow-lg">
              <FaFileExcel /> XLSX/ODS Éoliennes
              <input type="file" accept=".xlsx,.ods" className="hidden" onChange={e => e.target.files?.[0] && importExcel(e.target.files[0], 'turbines')} />
            </label>
            <label className="flex items-center gap-2 bg-green-500 text-white px-4 py-2 rounded-md cursor-pointer hover:bg-green-600 transition transform hover:-translate-y-1 shadow-lg">
              <FaFileCsv /> CSV Maintenance
              <input type="file" accept=".csv" className="hidden" onChange={e => e.target.files?.[0] && importCSV(e.target.files[0], 'maintenance')} />
            </label>
            <label className="flex items-center gap-2 bg-green-500 text-white px-4 py-2 rounded-md cursor-pointer hover:bg-green-600 transition transform hover:-translate-y-1 shadow-lg">
              <FaFileExcel /> XLSX/ODS Maintenance
              <input type="file" accept=".xlsx,.ods" className="hidden" onChange={e => e.target.files?.[0] && importExcel(e.target.files[0], 'maintenance')} />
            </label>
          </div>
        </div>

        {/* Export Section */}
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 space-y-3">
          <h4 className="text-xl font-semibold text-yellow-700 mb-2">Exporter</h4>
          <div className="flex flex-wrap gap-4">
            <button className="flex items-center gap-2 bg-yellow-500 text-white px-4 py-2 rounded-md hover:bg-yellow-600 transition transform hover:-translate-y-1 shadow-lg" onClick={exportRecordsCSV}>
              <FaFileCsv /> CSV
            </button>
            <button className="flex items-center gap-2 bg-yellow-500 text-white px-4 py-2 rounded-md hover:bg-yellow-600 transition transform hover:-translate-y-1 shadow-lg" onClick={exportRecordsExcel}>
              <FaFileExcel /> Excel
            </button>
            <button className="flex items-center gap-2 bg-yellow-500 text-white px-4 py-2 rounded-md hover:bg-yellow-600 transition transform hover:-translate-y-1 shadow-lg" onClick={exportRecordsXLSX}>
              <FaFileExcel /> XLSX
            </button>
            <button className="flex items-center gap-2 bg-red-500 text-white px-4 py-2 rounded-md hover:bg-red-600 transition transform hover:-translate-y-1 shadow-lg" onClick={exportRecordsPDF}>
              <FaFilePdf /> PDF
            </button>
          </div>
        </div>
      </div>

      {/* Liste Éoliennes */}
      <div className="bg-white shadow-lg rounded-xl p-6 space-y-4">
        <h3 className="text-xl font-semibold text-gray-800 mb-2">Éoliennes</h3>
        <ul className="list-disc pl-6">
          {turbines.map(t => <li key={t.id}>{t.name} - {t.location} - {t.install_date}</li>)}
        </ul>
      </div>

      {/* Historique Maintenance */}
      <div className="bg-white shadow-lg rounded-xl p-6 space-y-4">
        <h3 className="text-xl font-semibold text-gray-800 mb-2">Historique Maintenance</h3>
        <ul className="list-disc pl-6 space-y-1">
          {records.map(r => <li key={r.id}>{r.date} - {r.type} - {r.cost} Ar (Turbine {r.turbine_id})</li>)}
        </ul>
      </div>
    </div>
  );
}
