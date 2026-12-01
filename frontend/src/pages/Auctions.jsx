import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search, ArrowUpDown, Inbox, Plus } from "lucide-react";
import { api } from "../api/client";
import { Card, StatusBadge, Countdown, TableSkeleton, EmptyState, ErrorState } from "../components/ui";
import { displayStatus, fmtMoney, fmtDateTime } from "../utils/format";

const STATUS_FILTERS = ["All", "Scheduled", "Active", "Extended", "Closed", "Force Closed"];

export default function Auctions() {
  const [params, setParams] = useSearchParams();
  const [rfqs, setRfqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const q = params.get("q") || "";
  const status = params.get("status") || "All";
  const date = params.get("date") || "";
  const sort = params.get("sort") || "close_asc";

  const load = async () => {
    setLoading(true); setError("");
    try { setRfqs(await api.listRfqs()); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);
  // refresh countdowns / statuses periodically
  useEffect(() => { const t = setInterval(async () => { try { setRfqs(await api.listRfqs()); } catch {} }, 15000); return () => clearInterval(t); }, []);

  const set = (k, v) => {
    const next = new URLSearchParams(params);
    if (!v || v === "All" && k === "status") next.delete(k); else next.set(k, v);
    if (k !== "q") { /* keep */ }
    setParams(next, { replace: true });
  };

  const filtered = useMemo(() => {
    let out = [...rfqs];
    if (q) {
      const s = q.toLowerCase();
      out = out.filter((r) => r.title.toLowerCase().includes(s) || r.reference_id.toLowerCase().includes(s));
    }
    if (status !== "All") out = out.filter((r) => displayStatus(r) === status);
    if (date) out = out.filter((r) => new Date(r.bid_close).toISOString().slice(0, 10) === date);
    switch (sort) {
      case "lowest_asc": out.sort((a, b) => (a.lowest_bid ?? Infinity) - (b.lowest_bid ?? Infinity)); break;
      case "lowest_desc": out.sort((a, b) => (b.lowest_bid ?? -Infinity) - (a.lowest_bid ?? -Infinity)); break;
      case "close_desc": out.sort((a, b) => new Date(b.bid_close) - new Date(a.bid_close)); break;
      default: out.sort((a, b) => new Date(a.bid_close) - new Date(b.bid_close));
    }
    return out;
  }, [rfqs, q, status, date, sort]);

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight">Auctions</h1>
          <p className="text-[13px] text-secondary mt-1">{loading ? "Loading…" : `${filtered.length} of ${rfqs.length} RFQs`}</p>
        </div>
        <Link to="/auctions/new" className="inline-flex items-center gap-2 bg-primary hover:bg-primary-hover text-white text-[13px] font-semibold rounded-[10px] px-4 py-2.5"><Plus size={15} /> Create RFQ</Link>
      </div>

      <Card className="p-4">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input value={q} onChange={(e) => set("q", e.target.value)} placeholder="Search by RFQ name or ID…"
              aria-label="Search by RFQ name or ID"
              className="w-full bg-canvas border border-border rounded-[10px] pl-9 pr-3 py-2.5 text-[13px] placeholder:text-muted focus:border-primary focus:bg-white outline-none" />
          </div>
          <input type="date" value={date} onChange={(e) => set("date", e.target.value)} aria-label="Filter by closing date"
            className="bg-white border border-border rounded-[10px] px-3 py-2.5 text-[13px] text-secondary outline-none focus:border-primary" />
          <label className="inline-flex items-center gap-2 bg-white border border-border rounded-[10px] px-3 py-2.5 text-[13px]">
            <ArrowUpDown size={14} className="text-muted" />
            <select value={sort} onChange={(e) => set("sort", e.target.value)} aria-label="Sort auctions" className="outline-none bg-transparent font-medium">
              <option value="close_asc">Closing: soonest</option>
              <option value="close_desc">Closing: latest</option>
              <option value="lowest_asc">Lowest bid: low → high</option>
              <option value="lowest_desc">Lowest bid: high → low</option>
            </select>
          </label>
        </div>
        <div className="flex gap-2 mt-3 flex-wrap" role="tablist" aria-label="Filter by status">
          {STATUS_FILTERS.map((s) => (
            <button key={s} role="tab" aria-selected={status === s} onClick={() => set("status", s === "All" ? "" : s)}
              className={`px-3 py-1.5 rounded-full border text-[12.5px] font-semibold transition-colors ${status === s || (s === "All" && status === "All") ? "bg-ink text-white border-ink" : "bg-white text-secondary border-border hover:border-muted"}`}>
              {s}
            </button>
          ))}
          {date && <button onClick={() => set("date", "")} className="px-3 py-1.5 rounded-full border text-[12.5px] font-semibold bg-warning-bg text-warning border-amber-200">Close date: {date} ✕</button>}
        </div>
      </Card>

      {error ? <ErrorState message={error} onRetry={load} /> : loading ? (
        <Card><div className="pt-4"><TableSkeleton rows={6} cols={6} /></div></Card>
      ) : filtered.length === 0 ? (
        <Card><EmptyState icon={Inbox} title="No auctions match your filters" hint="Try clearing the search or choosing a different status." action={<button onClick={() => setParams({})} className="px-4 py-2 rounded-[10px] border border-border text-[13px] font-semibold hover:bg-canvas">Clear filters</button>} /></Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] min-w-[900px]">
              <thead><tr className="text-left text-xs text-muted border-b border-border bg-canvas/60">
                <th className="font-medium px-5 py-3">RFQ ID</th>
                <th className="font-medium px-3 py-3">RFQ Name</th>
                <th className="font-medium px-3 py-3 text-right">Lowest Bid</th>
                <th className="font-medium px-3 py-3 text-center">Bids</th>
                <th className="font-medium px-3 py-3">Bid Close</th>
                <th className="font-medium px-3 py-3">Forced Close</th>
                <th className="font-medium px-3 py-3">Status</th>
              </tr></thead>
              <tbody>
                {filtered.map((r) => {
                  const st = displayStatus(r);
                  const live = st === "Active" || st === "Extended";
                  return (
                    <tr key={r.id} className="border-b border-border last:border-0 hover:bg-canvas/60">
                      <td className="px-5 py-3.5"><Link to={`/auctions/${r.id}`} className="font-semibold text-primary hover:underline tnum whitespace-nowrap">{r.reference_id}</Link>
                        {r.extension_count > 0 && <span className="ml-2 text-[11px] font-semibold text-warning bg-warning-bg rounded-full px-1.5 py-0.5 tnum">+{r.extension_count} ext</span>}
                      </td>
                      <td className="px-3 py-3.5 max-w-[300px]"><Link to={`/auctions/${r.id}`} className="font-medium hover:text-primary hover:underline line-clamp-1">{r.title}</Link>
                        <span className="block text-xs text-muted truncate">{r.origin_port} → {r.destination_port}</span></td>
                      <td className="px-3 py-3.5 text-right font-bold tnum whitespace-nowrap">{fmtMoney(r.lowest_bid)}</td>
                      <td className="px-3 py-3.5 text-center tnum">{r.bid_count}</td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <span className="block tnum">{fmtDateTime(r.bid_close)}</span>
                        {live && <Countdown target={r.bid_close} className="text-xs mt-0.5" />}
                      </td>
                      <td className="px-3 py-3.5 tnum whitespace-nowrap text-secondary">{fmtDateTime(r.forced_close)}</td>
                      <td className="px-3 py-3.5"><StatusBadge rfq={r} size="sm" /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
