import React, { useEffect, useMemo, useState } from "react";
import { BarChart3 } from "lucide-react";
import { api } from "../api/client";
import { Card, CardHeader, StatCard, Skeleton, ErrorState } from "../components/ui";
import { displayStatus, fmtMoney } from "../utils/format";
import { Gavel, Radio, MousePointerClick, PiggyBank } from "lucide-react";

export default function Analytics() {
  const [stats, setStats] = useState(null);
  const [rfqs, setRfqs] = useState([]);
  const [details, setDetails] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true); setError("");
    try {
      const [s, list] = await Promise.all([api.stats(), api.listRfqs()]);
      setStats(s); setRfqs(list);
      const ds = await Promise.all(list.map((r) => api.getRfq(r.id).catch(() => null)));
      const map = {};
      ds.forEach((d) => { if (d) map[d.id] = d; });
      setDetails(map);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const perAuction = useMemo(() => Object.values(details).map((d) => {
    const totals = (d.bids || []).map((b) => b.total_amount);
    const mx = totals.length ? Math.max(...totals) : 0;
    const mn = totals.length ? Math.min(...totals) : null;
    return { id: d.id, ref: d.reference_id, title: d.title, bids: totals.length, lowest: mn, savings: totals.length >= 2 && mx > 0 ? ((mx - mn) / mx) * 100 : 0, status: displayStatus(d), ext: (d.events || []).filter((e) => e.event_type === "EXTENDED").length };
  }).sort((a, b) => b.bids - a.bids), [details]);

  const maxBids = Math.max(1, ...perAuction.map((p) => p.bids));
  const statusDist = useMemo(() => {
    const m = {};
    rfqs.forEach((r) => { const s = displayStatus(r); m[s] = (m[s] || 0) + 1; });
    const total = Math.max(1, rfqs.length);
    return Object.entries(m).map(([k, v]) => ({ k, v, pct: (v / total) * 100 }));
  }, [rfqs]);

  const distColor = { Scheduled: "bg-slate-300", Active: "bg-info", Extended: "bg-warning", Closed: "bg-slate-400", "Force Closed": "bg-danger" };
  const totalExt = perAuction.reduce((a, p) => a + p.ext, 0);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[24px] font-bold tracking-tight">Analytics</h1>
        <p className="text-[13px] text-secondary mt-1">Competition and savings across your auction portfolio.</p>
      </div>
      {error ? <ErrorState message={error} onRetry={load} /> : loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[118px]" />)}</div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard icon={Gavel} label="Total auctions" value={stats?.total_rfqs ?? 0} tone="blue" />
            <StatCard icon={Radio} label="Active now" value={stats?.active ?? 0} tone="green" />
            <StatCard icon={MousePointerClick} label="Avg bids / auction" value={stats?.avg_bids_per_rfq ?? 0} tone="amber" />
            <StatCard icon={PiggyBank} label="Total extensions" value={totalExt} sub="British auction triggers fired" tone="green" />
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <Card className="overflow-hidden">
              <CardHeader title="Bids per auction" subtitle="Competitive intensity by RFQ" />
              <div className="px-5 pb-5 space-y-3">
                {perAuction.length === 0 && <p className="text-[13px] text-muted">No auctions yet.</p>}
                {perAuction.map((p) => (
                  <div key={p.id}>
                    <div className="flex items-baseline justify-between text-[13px]">
                      <span className="font-semibold tnum truncate mr-3">{p.ref} <span className="font-normal text-muted truncate">· {p.title.slice(0, 40)}</span></span>
                      <span className="tnum font-bold shrink-0">{p.bids} bids</span>
                    </div>
                    <div className="mt-1.5 h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${(p.bids / maxBids) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
            <Card className="overflow-hidden">
              <CardHeader title="Status distribution" subtitle="Share of auctions by lifecycle state" />
              <div className="px-5 pb-5 space-y-3">
                {statusDist.map((s) => (
                  <div key={s.k}>
                    <div className="flex items-baseline justify-between text-[13px]">
                      <span className="font-medium">{s.k}</span>
                      <span className="tnum font-bold">{s.v} · {s.pct.toFixed(0)}%</span>
                    </div>
                    <div className="mt-1.5 h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className={`h-full rounded-full ${distColor[s.k] || "bg-slate-400"}`} style={{ width: `${s.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
          <Card className="overflow-hidden">
            <CardHeader title="Savings leaderboard" subtitle="Spread between highest and lowest quote per auction" />
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] min-w-[640px]">
                <thead><tr className="text-left text-xs text-muted border-y border-border bg-canvas/60">
                  <th className="font-medium px-5 py-2.5">RFQ</th><th className="font-medium px-3 py-2.5 text-center">Bids</th>
                  <th className="font-medium px-3 py-2.5 text-right">Lowest</th><th className="font-medium px-3 py-2.5 text-right">Savings</th>
                  <th className="font-medium px-3 py-2.5 text-center">Extensions</th>
                </tr></thead>
                <tbody>
                  {[...perAuction].sort((a, b) => b.savings - a.savings).map((p) => (
                    <tr key={p.id} className="border-b border-border last:border-0 hover:bg-canvas/60">
                      <td className="px-5 py-3 font-semibold tnum">{p.ref}</td>
                      <td className="px-3 py-3 text-center tnum">{p.bids}</td>
                      <td className="px-3 py-3 text-right tnum font-bold text-success">{p.lowest == null ? "-" : fmtMoney(p.lowest)}</td>
                      <td className="px-3 py-3 text-right tnum font-bold">{p.bids >= 2 ? `${p.savings.toFixed(1)}%` : "-"}</td>
                      <td className="px-3 py-3 text-center tnum">{p.ext}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

// re-export icons to keep tree-shaken imports simple
export { BarChart3 };
