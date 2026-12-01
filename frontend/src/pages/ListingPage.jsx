import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Plus, Search, Trophy, Timer, ShieldAlert, Gavel,
  ArrowRight, Package, TrendingDown, Layers,
} from "lucide-react";
import { api, fmtMoney, fmtDate, TRIGGER_LABELS } from "../api/client";
import { StatusBadge, Ticker } from "../components/badges";
import CreateRFQModal from "../components/CreateRFQModal";

export default function ListingPage() {
  const [rfqs, setRfqs] = useState([]);
  const [stats, setStats] = useState(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("All");
  const [modal, setModal] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load() {
    try {
      const [list, s] = await Promise.all([api.listRfqs(), api.stats()]);
      setRfqs(list);
      setStats(s);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const id = setInterval(load, 5000); // live polling — close times move
    return () => clearInterval(id);
  }, []);

  const filtered = rfqs.filter((r) => {
    const okQ = (r.title + r.reference_id).toLowerCase().includes(q.toLowerCase());
    const okF = filter === "All" || r.status === filter;
    return okQ && okF;
  });

  return (
    <div className="max-w-7xl mx-auto px-5 py-6">
      {/* hero */}
      <div className="rounded-2xl bg-ink text-white p-6 sm:p-8 flex flex-col md:flex-row md:items-center gap-6 shadow-card overflow-hidden relative">
        <div className="absolute -right-16 -top-16 w-72 h-72 rounded-full bg-blue-600/20 blur-3xl" />
        <div className="absolute right-24 bottom-0 w-52 h-52 rounded-full bg-amber-500/10 blur-3xl" />
        <div className="flex-1 relative">
          <p className="text-xs tracking-widest uppercase text-amber-400 font-bold">GoComet • Assignment</p>
          <h1 className="text-2xl sm:text-3xl font-extrabold mt-1 tracking-tight">
            British Auctions for every RFQ
          </h1>
          <p className="text-slate-300 text-sm mt-2 max-w-xl">
            Suppliers bid openly and undercut each other. Bids in the last{" "}
            <b className="text-white">X minutes</b> extend the close by{" "}
            <b className="text-white">Y minutes</b> — never past forced close. No sniping, fair pricing.
          </p>
          <div className="flex flex-wrap gap-2 mt-4 text-xs">
            {["X = trigger window", "Y = extension", "Forced close caps all"].map((t) => (
              <span key={t} className="px-2.5 py-1 rounded-full bg-white/10 border border-white/10">{t}</span>
            ))}
          </div>
        </div>
        <button
          onClick={() => setModal(true)}
          className="relative shrink-0 inline-flex items-center gap-2 bg-amber-400 hover:bg-amber-300 text-ink font-bold px-5 py-3 rounded-xl text-sm"
        >
          <Plus size={18} /> Create RFQ
        </button>
      </div>

      {/* stats — success metrics from the brief */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
        {[
          { icon: <Layers size={18} />, label: "Total RFQs", value: stats?.total_rfqs ?? "—" },
          { icon: <Gavel size={18} />, label: "Total bids", value: stats?.total_bids ?? "—" },
          { icon: <TrendingDown size={18} />, label: "Avg bids / RFQ", value: stats?.avg_bids_per_rfq ?? "—" },
          { icon: <Package size={18} />, label: "Active now", value: stats?.active ?? "—" },
        ].map((s) => (
          <div key={s.label} className="bg-white rounded-2xl border p-4 shadow-card">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-amber-400 grid place-items-center">{s.icon}</div>
            <div className="text-2xl font-extrabold mt-2">{s.value}</div>
            <div className="text-xs text-slate-500 font-medium">{s.label}</div>
          </div>
        ))}
      </div>

      {/* toolbar */}
      <div className="flex flex-col sm:flex-row gap-3 mt-6">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-3.5 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search RFQ name or ID…"
            className="w-full border rounded-xl pl-9 pr-3 py-2.5 text-sm bg-white outline-none focus:ring-2 ring-blue-500" />
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {["All", "Active", "Upcoming", "Closed", "Force Closed"].map((f) => (
            <button key={f} onClick={() => setFilter(f)}
              className={`px-3 py-2 rounded-xl text-xs font-bold border ${filter === f ? "bg-ink text-white border-ink" : "bg-white text-slate-600"}`}>
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* listing */}
      {loading ? (
        <p className="text-sm text-slate-500 mt-8">Loading auctions…</p>
      ) : filtered.length === 0 ? (
        <div className="mt-8 bg-white border rounded-2xl p-10 text-center">
          <p className="font-bold">No auctions match</p>
          <p className="text-sm text-slate-500">Try a different search or create a new RFQ.</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4 mt-4">
          {filtered.map((r) => (
            <Link key={r.id} to={`/rfq/${r.id}`}
              className="bg-white rounded-2xl border shadow-card p-5 hover:shadow-xl hover:-translate-y-0.5 transition group">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold tracking-widest text-blue-600">{r.reference_id}</p>
                  <h3 className="font-bold leading-snug mt-0.5 group-hover:text-blue-700">{r.title}</h3>
                  <p className="text-xs text-slate-500 mt-1">{r.origin_port} → {r.destination_port}</p>
                </div>
                <StatusBadge status={r.status} />
              </div>

              <div className="grid grid-cols-2 gap-3 mt-4 text-sm">
                <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-3">
                  <p className="text-[11px] font-bold text-emerald-700 uppercase flex items-center gap-1"><Trophy size={12} /> Lowest</p>
                  <p className="font-extrabold text-lg">{fmtMoney(r.lowest_bid)}</p>
                  <p className="text-[11px] text-slate-500">{r.bid_count} bids • {r.extension_count} extensions</p>
                </div>
                <div className="bg-slate-50 border rounded-xl p-3">
                  <p className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1"><Timer size={12} /> Closes in</p>
                  <p className="font-extrabold text-lg"><Ticker target={r.bid_close} /></p>
                  <p className="text-[11px] text-slate-500">closes {fmtDate(r.bid_close)}</p>
                </div>
              </div>

              <div className="flex items-center justify-between mt-4 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <ShieldAlert size={13} className="text-red-500" /> forced {fmtDate(r.forced_close)}
                </span>
                <span className="px-2 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-semibold">
                  X={r.trigger_window_mins}m Y={r.extension_mins}m • {TRIGGER_LABELS[r.trigger_type]}
                </span>
              </div>

              <div className="mt-3 pt-3 border-t flex items-center justify-between text-sm font-semibold text-blue-700">
                View bids & activity <ArrowRight size={16} className="group-hover:translate-x-1 transition" />
              </div>
            </Link>
          ))}
        </div>
      )}

      <CreateRFQModal open={modal} onClose={() => setModal(false)}
        onSubmit={async (p) => { await api.createRfq(p); await load(); }} />
    </div>
  );
}
