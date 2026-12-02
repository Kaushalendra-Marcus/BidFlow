import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Users, Trophy } from "lucide-react";
import { api } from "../api/client";
import { Card, CardHeader, RankBadge, TableSkeleton, EmptyState, ErrorState } from "../components/ui";
import { fmtMoney, toDate } from "../utils/format";

export default function Suppliers() {
  const [rfqs, setRfqs] = useState([]);
  const [details, setDetails] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true); setError("");
    try {
      const list = await api.listRfqs();
      setRfqs(list);
      const ds = await Promise.all(list.map((r) => api.getRfq(r.id).catch(() => null)));
      const map = {};
      ds.forEach((d) => { if (d) map[d.id] = d; });
      setDetails(map);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const suppliers = useMemo(() => {
    const m = {};
    Object.values(details).forEach((d) => {
      (d.bids || []).forEach((b) => {
        const k = b.carrier_name.trim().toLowerCase();
        if (!m[k]) m[k] = { name: b.carrier_name.trim(), bids: 0, wins: 0, totalVolume: 0, best: Infinity, rfqs: new Set(), lastBid: null };
        const s = m[k];
        s.bids += 1; s.totalVolume += b.total_amount;
        s.best = Math.min(s.best, b.total_amount);
        s.rfqs.add(d.reference_id);
        if (b.rank === 1) s.wins += 1;
        if (!s.lastBid || toDate(b.created_at) > toDate(s.lastBid)) s.lastBid = b.created_at;
      });
    });
    return Object.values(m)
      .map((s) => ({ ...s, rfqCount: s.rfqs.size, avg: s.totalVolume / s.bids }))
      .sort((a, b) => b.wins - a.wins || b.bids - a.bids);
  }, [details]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[24px] font-bold tracking-tight">Suppliers</h1>
        <p className="text-[13px] text-secondary mt-1">Carriers competing across your auctions, ranked by L1 wins.</p>
      </div>
      {error ? <ErrorState message={error} onRetry={load} /> : loading ? (
        <Card><div className="pt-4"><TableSkeleton rows={5} cols={5} /></div></Card>
      ) : suppliers.length === 0 ? (
        <Card><EmptyState icon={Users} title="No suppliers yet" hint="Suppliers appear here once bids are placed on any auction." /></Card>
      ) : (
        <Card className="overflow-hidden">
          <CardHeader title={`${suppliers.length} suppliers`} subtitle="Aggregated across all RFQs" />
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] min-w-[760px]">
              <thead><tr className="text-left text-xs text-muted border-y border-border bg-canvas/60">
                <th className="font-medium px-5 py-3">Supplier</th><th className="font-medium px-3 py-3 text-center">Bids</th>
                <th className="font-medium px-3 py-3 text-center">L1 wins</th><th className="font-medium px-3 py-3 text-right">Best quote</th>
                <th className="font-medium px-3 py-3 text-right">Avg quote</th><th className="font-medium px-3 py-3 text-center">Auctions</th>
              </tr></thead>
              <tbody>
                {suppliers.map((s, i) => (
                  <tr key={s.name} className="border-b border-border last:border-0 hover:bg-canvas/60">
                    <td className="px-5 py-3.5">
                      <span className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center font-bold text-[11px] text-secondary">{s.name.slice(0, 2).toUpperCase()}</span>
                        <span className="font-semibold">{s.name}</span>
                        {i === 0 && s.wins > 0 && <span className="inline-flex items-center gap-1 text-[11px] font-bold text-success bg-success-bg rounded-full px-2 py-0.5"><Trophy size={11} /> Top bidder</span>}
                      </span>
                    </td>
                    <td className="px-3 py-3.5 text-center tnum">{s.bids}</td>
                    <td className="px-3 py-3.5 text-center"><RankBadge rank={1} /> <span className="tnum font-bold ml-1">× {s.wins}</span></td>
                    <td className="px-3 py-3.5 text-right tnum font-bold text-success">{fmtMoney(s.best)}</td>
                    <td className="px-3 py-3.5 text-right tnum text-secondary">{fmtMoney(s.avg)}</td>
                    <td className="px-3 py-3.5 text-center tnum">{s.rfqCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {!loading && !error && (
        <p className="text-xs text-muted">Rank changes are tracked per auction - open an <Link to="/auctions" className="text-primary font-medium hover:underline">auction</Link> to see live L1 / L2 / L3 movement.</p>
      )}
    </div>
  );
}
