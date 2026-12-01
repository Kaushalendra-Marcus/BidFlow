import { useState } from "react";
import { X, Info } from "lucide-react";

function toLocalInput(dt) {
  const d = dt ? new Date(dt) : new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function CreateRFQModal({ open, onClose, onSubmit }) {
  const now = new Date();
  const [form, setForm] = useState({
    title: "",
    bid_start: toLocalInput(now),
    bid_close: toLocalInput(new Date(now.getTime() + 2 * 3600 * 1000)),
    forced_close: toLocalInput(new Date(now.getTime() + 6 * 3600 * 1000)),
    pickup_date: toLocalInput(new Date(now.getTime() + 7 * 86400 * 1000)),
    trigger_window_mins: 10,
    extension_mins: 5,
    trigger_type: "BID_RECEIVED",
    origin_port: "Nhava Sheva",
    destination_port: "Rotterdam",
    container_type: "40ft Standard",
  });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  if (!open) return null;
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  async function handleSubmit(e) {
    e.preventDefault();
    setErr("");
    const start = new Date(form.bid_start);
    const close = new Date(form.bid_close);
    const forced = new Date(form.forced_close);
    if (!(close > start)) return setErr("Bid Close must be after Bid Start.");
    if (!(forced > close)) return setErr("Forced Close must be greater than Bid Close (validation rule).");
    setBusy(true);
    try {
      await onSubmit({
        ...form,
        bid_start: start.toISOString(),
        bid_close: close.toISOString(),
        forced_close: forced.toISOString(),
        pickup_date: new Date(form.pickup_date).toISOString(),
        trigger_window_mins: Number(form.trigger_window_mins),
        extension_mins: Number(form.extension_mins),
      });
      onClose();
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onClick={onClose}>
      <div
        className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b flex items-center justify-between bg-slate-50">
          <div>
            <h2 className="font-bold text-lg">New RFQ — British Auction</h2>
            <p className="text-xs text-slate-500">Auction auto-extends per X / Y config. Never exceeds forced close.</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-200 rounded-lg"><X size={18} /></button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[75vh] overflow-auto">
          <label className="sm:col-span-2 text-sm">
            <span className="font-semibold">RFQ Name / Reference *</span>
            <input required value={form.title} onChange={(e) => set("title", e.target.value)}
              placeholder="e.g. Nhava Sheva → Hamburg — 40ft × 4"
              className="mt-1 w-full border rounded-xl px-3 py-2.5 outline-none focus:ring-2 ring-blue-500" />
          </label>

          <label className="text-sm">
            <span className="font-semibold">Bid Start *</span>
            <input type="datetime-local" value={form.bid_start} onChange={(e) => set("bid_start", e.target.value)}
              className="mt-1 w-full border rounded-xl px-3 py-2.5" />
          </label>
          <label className="text-sm">
            <span className="font-semibold">Bid Close *</span>
            <input type="datetime-local" value={form.bid_close} onChange={(e) => set("bid_close", e.target.value)}
              className="mt-1 w-full border rounded-xl px-3 py-2.5" />
          </label>
          <label className="text-sm">
            <span className="font-semibold">Forced Bid Close * (must be later)</span>
            <input type="datetime-local" value={form.forced_close} onChange={(e) => set("forced_close", e.target.value)}
              className="mt-1 w-full border rounded-xl px-3 py-2.5 border-red-200" />
          </label>
          <label className="text-sm">
            <span className="font-semibold">Pickup / Service Date</span>
            <input type="datetime-local" value={form.pickup_date} onChange={(e) => set("pickup_date", e.target.value)}
              className="mt-1 w-full border rounded-xl px-3 py-2.5" />
          </label>

          <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4 bg-amber-50 border border-amber-200 rounded-xl p-4">
            <label className="text-sm">
              <span className="font-semibold">Trigger Window X (mins)</span>
              <input type="number" min={1} max={120} value={form.trigger_window_mins}
                onChange={(e) => set("trigger_window_mins", e.target.value)}
                className="mt-1 w-full border rounded-xl px-3 py-2" />
            </label>
            <label className="text-sm">
              <span className="font-semibold">Extension Y (mins)</span>
              <input type="number" min={1} max={60} value={form.extension_mins}
                onChange={(e) => set("extension_mins", e.target.value)}
                className="mt-1 w-full border rounded-xl px-3 py-2" />
            </label>
            <label className="text-sm">
              <span className="font-semibold">Extension Trigger</span>
              <select value={form.trigger_type} onChange={(e) => set("trigger_type", e.target.value)}
                className="mt-1 w-full border rounded-xl px-3 py-2">
                <option value="BID_RECEIVED">Bid in last X mins</option>
                <option value="ANY_RANK_CHANGE">Any rank change</option>
                <option value="L1_CHANGE">L1 change only</option>
              </select>
            </label>
            <p className="sm:col-span-3 text-xs text-amber-800 flex gap-1.5">
              <Info size={14} className="shrink-0 mt-0.5" />
              Example: close 6:00 PM, X=10 → window 5:50–6:00. A qualifying bid pushes close to 6:05 PM. Capped at forced close.
            </p>
          </div>

          <label className="text-sm">
            <span className="font-semibold">Origin</span>
            <input value={form.origin_port} onChange={(e) => set("origin_port", e.target.value)} className="mt-1 w-full border rounded-xl px-3 py-2.5" />
          </label>
          <label className="text-sm">
            <span className="font-semibold">Destination</span>
            <input value={form.destination_port} onChange={(e) => set("destination_port", e.target.value)} className="mt-1 w-full border rounded-xl px-3 py-2.5" />
          </label>

          {err && <p className="sm:col-span-2 text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{err}</p>}

          <div className="sm:col-span-2 flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-xl border text-sm font-semibold">Cancel</button>
            <button disabled={busy} className="px-5 py-2.5 rounded-xl bg-ink text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50">
              {busy ? "Creating…" : "Create RFQ"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
