import { useState } from "react";
import { Ship } from "lucide-react";

const CARRIERS = ["Maersk", "MSC", "CMA CGM", "Hapag-Lloyd", "COSCO", "Evergreen"];

export default function BidForm({ onSubmit, disabled }) {
  const [f, setF] = useState({
    carrier_name: "Maersk",
    freight_charges: 2400,
    origin_charges: 300,
    destination_charges: 400,
    transit_days: 21,
    validity_days: 14,
    remarks: "",
  });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const total = Number(f.freight_charges || 0) + Number(f.origin_charges || 0) + Number(f.destination_charges || 0);

  async function submit(e) {
    e.preventDefault();
    setErr("");
    if (!f.carrier_name.trim()) return setErr("Carrier name is required.");
    setBusy(true);
    try {
      await onSubmit({
        ...f,
        freight_charges: Number(f.freight_charges),
        origin_charges: Number(f.origin_charges),
        destination_charges: Number(f.destination_charges),
        transit_days: Number(f.transit_days),
        validity_days: Number(f.validity_days),
      });
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="bg-white rounded-2xl shadow-card border p-5">
      <h3 className="font-bold flex items-center gap-2">
        <Ship size={18} className="text-blue-600" /> Submit Quote
      </h3>
      <p className="text-xs text-slate-500 mt-0.5">Freight + Origin + Destination = Total. Lowest total becomes L1.</p>

      <div className="grid sm:grid-cols-2 gap-3 mt-4 text-sm">
        <label className="sm:col-span-2">
          <span className="font-semibold">Carrier Name *</span>
          <input list="carriers" value={f.carrier_name} onChange={(e) => set("carrier_name", e.target.value)}
            className="mt-1 w-full border rounded-xl px-3 py-2.5" placeholder="Carrier" />
          <datalist id="carriers">{CARRIERS.map((c) => <option key={c} value={c} />)}</datalist>
        </label>
        <label><span className="font-semibold">Freight $</span>
          <input type="number" min={0} value={f.freight_charges} onChange={(e) => set("freight_charges", e.target.value)} className="mt-1 w-full border rounded-xl px-3 py-2.5" /></label>
        <label><span className="font-semibold">Origin $</span>
          <input type="number" min={0} value={f.origin_charges} onChange={(e) => set("origin_charges", e.target.value)} className="mt-1 w-full border rounded-xl px-3 py-2.5" /></label>
        <label><span className="font-semibold">Destination $</span>
          <input type="number" min={0} value={f.destination_charges} onChange={(e) => set("destination_charges", e.target.value)} className="mt-1 w-full border rounded-xl px-3 py-2.5" /></label>
        <label><span className="font-semibold">Transit (days)</span>
          <input type="number" min={1} value={f.transit_days} onChange={(e) => set("transit_days", e.target.value)} className="mt-1 w-full border rounded-xl px-3 py-2.5" /></label>
        <label><span className="font-semibold">Transit (days) — validity</span>
          <input type="number" min={1} value={f.validity_days} onChange={(e) => set("validity_days", e.target.value)} className="mt-1 w-full border rounded-xl px-3 py-2.5" /></label>
        <label><span className="font-semibold">Validity (days)</span>
          <input type="number" min={1} value={f.validity_days} onChange={(e) => set("validity_days", e.target.value)} className="mt-1 w-full border rounded-xl px-3 py-2.5 hidden" />
        </label>
      </div>

      <div className="mt-3 flex items-center justify-between bg-slate-50 border rounded-xl px-4 py-3">
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total quote</span>
        <span className="text-xl font-extrabold">${total.toLocaleString()}</span>
      </div>

      {err && <p className="mt-3 text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{err}</p>}

      <button disabled={busy || disabled}
        className="mt-4 w-full py-3 rounded-xl bg-ink text-white font-semibold text-sm hover:opacity-90 disabled:opacity-40">
        {busy ? "Placing bid…" : disabled ? "Bidding closed" : "Place Bid"}
      </button>
    </form>
  );
}
