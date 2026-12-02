import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Activity as ActivityIcon, Search } from "lucide-react";
import { api } from "../api/client";
import { Card, TableSkeleton, EmptyState, ErrorState } from "../components/ui";
import { fmtDateTime, toDate } from "../utils/format";

const TYPE_STYLE = {
  RFQ_CREATED: "bg-success-bg text-success border-emerald-200",
  BID_PLACED: "bg-blue-50 text-primary border-blue-200",
  EXTENDED: "bg-warning-bg text-warning border-amber-200",
  CLOSED: "bg-slate-100 text-secondary border-slate-200",
  FORCE_CLOSED: "bg-danger-bg text-danger border-red-200",
};

export default function ActivityLog() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("All");
  const [q, setQ] = useState("");

  const load = async () => {
    setLoading(true); setError("");
    try {
      const list = await api.listRfqs();
      const ds = await Promise.all(list.map((r) => api.getRfq(r.id).catch(() => null)));
      const all = [];
      ds.forEach((d) => { if (d) (d.events || []).forEach((e) => all.push({ ...e, ref: d.reference_id, rfqId: d.id, title: d.title })); });
      all.sort((a, b) => toDate(b.created_at) - toDate(a.created_at));
      setEvents(all);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const types = useMemo(() => ["All", ...Array.from(new Set(events.map((e) => e.event_type)))], [events]);
  const filtered = events.filter((e) =>
    (filter === "All" || e.event_type === filter) &&
    (!q || e.message.toLowerCase().includes(q.toLowerCase()) || e.ref.toLowerCase().includes(q.toLowerCase()))
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[24px] font-bold tracking-tight">Activity Log</h1>
        <p className="text-[13px] text-secondary mt-1">Append-only audit trail — bids, extensions, closes across every auction.</p>
      </div>
      <Card className="p-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search events or RFQ ID…" aria-label="Search activity"
              className="w-full bg-canvas border border-border rounded-[10px] pl-9 pr-3 py-2.5 text-[13px] placeholder:text-muted focus:border-primary focus:bg-white outline-none" />
          </div>
          <div className="flex gap-2 flex-wrap">
            {types.map((t) => (
              <button key={t} onClick={() => setFilter(t)} aria-pressed={filter === t}
                className={`px-3 py-2 rounded-[10px] border text-[12.5px] font-semibold ${filter === t ? "bg-ink text-white border-ink" : "bg-white text-secondary border-border hover:border-muted"}`}>
                {t.replace(/_/g, " ")}
              </button>
            ))}
          </div>
        </div>
      </Card>
      {error ? <ErrorState message={error} onRetry={load} /> : loading ? (
        <Card><div className="p-5 space-y-2.5"><TableSkeleton rows={7} cols={3} /></div></Card>
      ) : filtered.length === 0 ? (
        <Card><EmptyState icon={ActivityIcon} title="No matching events" hint="Try a different search or event type." /></Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-border">
            {filtered.map((e) => (
              <li key={e.id} className="flex items-start gap-3 px-5 py-3.5 text-[13px]">
                <span className={`mt-0.5 shrink-0 inline-flex rounded-md border px-2 py-0.5 text-[11px] font-bold ${TYPE_STYLE[e.event_type] || "bg-slate-100 text-secondary border-slate-200"}`}>
                  {e.event_type.replace(/_/g, " ")}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="leading-snug">{e.message}</p>
                  {e.reason && <p className="mt-1 text-secondary leading-snug">{e.reason}</p>}
                  <p className="mt-1 text-xs"><Link to={`/auctions/${e.rfqId}`} className="text-primary font-semibold hover:underline tnum">{e.ref}</Link><span className="text-muted"> · {e.title}</span></p>
                </div>
                <span className="text-xs text-muted tnum shrink-0 whitespace-nowrap">{fmtDateTime(e.created_at)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
