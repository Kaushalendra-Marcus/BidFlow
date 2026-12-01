import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import {
  ArrowLeft, Trophy, Clock, ShieldAlert, Settings2,
  History, Medal, Truck,
} from "lucide-react";
import { api, fmtMoney, fmtDate, TRIGGER_LABELS } from "../api/client";
import { StatusBadge, Ticker } from "../components/badges";
import BidForm from "../components/BidForm";

function rankBadge(rank) {
  if (rank === 1) return "bg-amber-400 text-ink";
  if (rank === 2) return "bg-slate-200 text-slate-700";
  if (rank === 3) return "bg-orange-200 text-orange-900";
  return "bg-slate-100 text-slate-500";
}

export default function DetailsPage() {
  const { id } = useParams();
  const [rfq, setRfq] = useState(null);
  const [toast, setToast] = useState("");

  async function load() {
    const d = await api.getRfq(id);
    setRfq(d);
  }

  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [id]);

  if (!rfq) return <p className="max-w-7xl mx-auto px-5 py-10 text-sm text-slate-500">Loading RFQ…</p>;
  const closed = rfq.status === "Closed" || rfq.status === "Force Closed";

  return (
    <div className="max-w-7xl mx-auto px-5 py-6">
      <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-black">
        <ArrowLeft size={16} /> All auctions
      </Link>

      {toast && (
        <div className="mt-3 bg-emerald-600 text-white text-sm font-medium rounded-xl px-4 py-3 shadow-lg">
          {toast}
        </div>
      )}

      {/* header */}
      <div className="mt-3 bg-white border rounded-2xl shadow-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold tracking-widest text-blue-600">{rfq.reference_id} • {rfq.container_type}</p>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight mt-1">{rfq.title}</h1>
            <p className="text-sm text-slate-500">{rfq.origin_port} → {rfq.destination_port} • pickup {fmtDate(rfq.pickup_date)}</p>
          </div>
          <StatusBadge status={rfq.status} />
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5 text-sm">
          <div className="rounded-xl bg-slate-50 border p-3">
            <p className="text-[11px] font-bold uppercase text-slate-500 flex items-center gap-1"><Clock size={12} /> Current close</p>
            <p className="font-bold">{fmtDate(rfq.bid_close)}</p>
            <p className="text-xs text-slate-500">orig {fmtDate(rfq.bid_close_original)} • in <Ticker target={rfq.bid_close} /></p>
          </div>
          <div className="rounded-xl bg-red-50 border border-red-100 p-3">
            <p className="text-[11px] font-bold uppercase text-red-600 flex items-center gap-1"><ShieldAlert size={12} /> Forced close</p>
            <p className="font-bold">{fmtDate(rfq.forced_close)}</p>
            <p className="text-xs text-red-500">never extends beyond this</p>
          </div>
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
            <p className="text-[11px] font-bold uppercase text-amber-800 flex items-center gap-1"><Settings2 size={12} /> Config</p>
            <p className="font-bold">X={rfq.trigger_window_mins}m • Y={rfq.extension_mins}m</p>
            <p className="text-xs text-amber-800">{TRIGGER_LABELS[rfq.trigger_type]}</p>
          </div>
          <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-3">
            <p className="text-[11px] font-bold uppercase text-emerald-700 flex items-center gap-1"><Trophy size={12} /> Leading</p>
            <p className="font-extrabold text-lg">{rfq.bids.length ? `${rfq.bids[0].carrier_name} • ${fmtMoney(rfq.bids[0].total_amount)}` : "No bids yet"}</p>
            <p className="text-xs text-slate-500">{rfq.bids.length} bids • {rfq.events.filter((e) => e.event_type === "EXTENDED").length} extensions</p>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-[1fr_360px] gap-4 mt-4 items-start">
        <div className="space-y-4">
          {/* bids */}
          <div className="bg-white border rounded-2xl shadow-card overflow-hidden">
            <div className="px-5 py-4 border-b flex items-center justify-between">
              <h2 className="font-bold flex items-center gap-2"><Medal size={18} className="text-amber-500" /> Supplier bids — ranked</h2>
              <span className="text-xs text-slate-500">sorted by total price</span>
            </div>
            {rfq.bids.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">No quotes yet. Be the first supplier to bid.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[640px]">
                  <thead>
                    <tr className="text-left text-[11px] uppercase tracking-wider text-slate-500 border-b bg-slate-50">
                      <th className="px-5 py-3">Rank</th>
                      <th className="px-3 py-3">Carrier</th>
                      <th className="px-3 py-3">Freight / Origin / Dest</th>
                      <th className="px-3 py-3">Total</th>
                      <th className="px-3 py-3">Transit • Validity</th>
                      <th className="px-3 py-3">Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rfq.bids.map((b) => (
                      <tr key={b.id} className={`border-b last:border-0 ${b.is_l1 ? "bg-emerald-50/60" : ""}`}>
                        <td className="px-5 py-3">
                          <span className={`text-xs font-extrabold px-2 py-1 rounded-full ${rankBadge(b.rank)}`}>
                            {b.is_l1 ? "★ L1" : `L${b.rank}`}
                          </span>
                        </td>
                        <td className="px-3 py-3 font-bold">{b.carrier_name}</td>
                        <td className="px-3 py-3 text-slate-600 text-xs">
                          ${b.freight_charges.toLocaleString()} / ${b.origin_charges.toLocaleString()} / ${b.destination_charges.toLocaleString()}
                          {b.remarks && <span className="block text-slate-400 italic">{b.remarks}</span>}
                        </td>
                        <td className="px-3 py-3 font-extrabold">{fmtMoney(b.total_amount)}</td>
                        <td className="px-3 py-3 text-xs text-slate-600 flex items-center gap-1">
                          <Truck size={13} /> {b.transit_days}d • {b.validity_days}d valid
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-500">{fmtDate(b.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* activity log */}
          <div className="bg-white border rounded-2xl shadow-card p-5">
            <h2 className="font-bold flex items-center gap-2"><History size={18} className="text-blue-600" /> Activity log</h2>
            <div className="mt-4 space-y-0 max-h-[420px] overflow-auto nice-scroll pr-1">
              {[...rfq.events].reverse().map((e) => (
                <div key={e.id} className="flex gap-3 pb-4 last:pb-0 relative">
                  <div className="flex flex-col items-center">
                    <span className={`w-3 h-3 rounded-full mt-1 shrink-0 ${
                      e.event_type === "EXTENDED" ? "bg-amber-400" :
                      e.event_type === "BID_PLACED" ? "bg-blue-500" : "bg-slate-300"
                    }`} />
                    <span className="w-px flex-1 bg-slate-200" />
                  </div>
                  <div className="text-sm pb-1">
                    <p className="font-semibold leading-snug">{e.message}</p>
                    {e.reason && <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-2 py-1 mt-1 inline-block">{e.reason}</p>}
                    <p className="text-[11px] text-slate-400 mt-1">{fmtDate(e.created_at)} • {e.event_type}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-4 lg:sticky lg:top-20">
          <BidForm
            disabled={closed}
            onSubmit={async (payload) => {
              const res = await api.placeBid(rfq.id, payload);
              setToast(res.extended
                ? `Bid placed — auction EXTENDED to ${fmtDate(res.new_close)} 🎉`
                : `Bid placed — ${res.message}`);
              await load();
              setTimeout(() => setToast(""), 5000);
            }}
          />
          <div className="bg-ink text-slate-200 rounded-2xl p-5 text-xs leading-relaxed">
            <p className="font-bold text-white text-sm mb-1">How this auction works</p>
            <ul className="list-disc ml-4 space-y-1">
              <li>Window: last <b>X={rfq.trigger_window_mins}m</b> before close is monitored.</li>
              <li>Trigger: <b>{TRIGGER_LABELS[rfq.trigger_type]}</b>.</li>
              <li>On trigger: close <b>+Y={rfq.extension_mins}m</b>, capped at forced close.</li>
              <li>Rank = lowest total (freight+origin+destination).</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
