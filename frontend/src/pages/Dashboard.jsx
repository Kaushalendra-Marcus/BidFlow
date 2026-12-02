import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Gavel, Radio, MousePointerClick, PiggyBank, ArrowRight, Inbox, Clock3 } from "lucide-react";
import { api } from "../api/client";
import { Card, CardHeader, StatCard, TableSkeleton, Skeleton, StatusBadge, Countdown, EmptyState, ErrorState } from "../components/ui";
import { displayStatus, fmtDateTime, fmtMoney, toDate } from "../utils/format";

function savingsOf(rfq) {
  return null; // computed from detail bids where available
}

export default function Dashboard() {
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
      // fetch details for savings + activity (demo scale: few RFQs)
      const ds = await Promise.all(list.slice(0, 8).map((r) => api.getRfq(r.id).catch(() => null)));
      const map = {};
      ds.forEach((d) => { if (d) map[d.id] = d; });
      setDetails(map);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const active = useMemo(() => rfqs.filter((r) => ["Active", "Upcoming"].includes(r.status) || displayStatus(r) === "Extended"), [rfqs]);
  const endingSoon = useMemo(() =>
    [...rfqs].filter((r) => ["Active", "Upcoming"].includes(r.status))
      .sort((a, b) => toDate(a.bid_close) - toDate(b.bid_close)).slice(0, 5), [rfqs]);

  const avgSavings = useMemo(() => {
    const vals = Object.values(details)
      .filter((d) => d.bids && d.bids.length >= 2)
      .map((d) => {
        const totals = d.bids.map((b) => b.total_amount);
        const mx = Math.max(...totals), mn = Math.min(...totals);
        return mx > 0 ? ((mx - mn) / mx) * 100 : 0;
      });
    if (!vals.length) return 0;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  }, [details]);

  const recentEvents = useMemo(() => {
    const all = [];
    Object.values(details).forEach((d) => (d.events || []).forEach((e) => all.push({ ...e, rfq: d })));
    return all.sort((a, b) => toDate(b.created_at) - toDate(a.created_at)).slice(0, 6);
  }, [details]);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight">Dashboard</h1>
          <p className="text-[13px] text-secondary mt-1">Live overview of auctions, bids and savings across your lanes.</p>
        </div>
        <Link to="/auctions/new" className="hidden sm:inline-flex items-center gap-2 bg-primary hover:bg-primary-hover text-white text-[13px] font-semibold rounded-[10px] px-4 py-2.5">New RFQ <ArrowRight size={15} /></Link>
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {loading ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[118px]" />) : (
              <>
                <StatCard icon={Gavel} label="Total Auctions" value={stats?.total_rfqs ?? 0} sub={`${rfqs.length} RFQs in workspace`} tone="blue" />
                <StatCard icon={Radio} label="Active Auctions" value={stats?.active ?? 0} sub="Bidding open right now" tone="green" />
                <StatCard icon={MousePointerClick} label="Total Bids" value={stats?.total_bids ?? 0} sub={`${stats?.avg_bids_per_rfq ?? 0} avg bids / auction`} tone="amber" />
                <StatCard icon={PiggyBank} label="Average Savings" value={`${avgSavings.toFixed(1)}%`} sub="Max vs lowest bid spread" tone="green" />
              </>
            )}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            <Card className="xl:col-span-2 overflow-hidden">
              <CardHeader title="Active auctions" subtitle="Auctions currently accepting supplier bids"
                action={<Link to="/auctions" className="text-[13px] font-semibold text-primary hover:underline inline-flex items-center gap-1">View all <ArrowRight size={14} /></Link>} />
              {loading ? <TableSkeleton rows={4} cols={4} /> : active.length === 0 ? (
                <EmptyState icon={Inbox} title="No active auctions" hint="Create an RFQ to start collecting competitive supplier bids." action={<Link to="/auctions/new" className="px-4 py-2 rounded-[10px] bg-primary text-white text-[13px] font-semibold">Create RFQ</Link>} />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-[13px]">
                    <thead><tr className="text-left text-xs text-muted border-y border-border bg-canvas/60">
                      <th className="font-medium px-5 py-2.5">RFQ</th><th className="font-medium px-3 py-2.5">Lowest bid</th><th className="font-medium px-3 py-2.5">Closes in</th><th className="font-medium px-3 py-2.5">Status</th>
                    </tr></thead>
                    <tbody>
                      {active.slice(0, 5).map((r) => (
                        <tr key={r.id} className="border-b border-border last:border-0 hover:bg-canvas/60">
                          <td className="px-5 py-3">
                            <Link to={`/auctions/${r.id}`} className="font-semibold hover:text-primary hover:underline">{r.reference_id}</Link>
                            <p className="text-secondary truncate max-w-[280px]">{r.title}</p>
                          </td>
                          <td className="px-3 py-3 font-bold tnum">{fmtMoney(r.lowest_bid)}</td>
                          <td className="px-3 py-3"><Countdown target={r.bid_close} /></td>
                          <td className="px-3 py-3"><StatusBadge rfq={r} size="sm" /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card className="overflow-hidden">
              <CardHeader title="Ending soon" subtitle="Closing order by current bid-close" />
              {loading ? <div className="px-5 pb-5 space-y-2.5"><Skeleton className="h-12" /><Skeleton className="h-12" /><Skeleton className="h-12" /></div> : endingSoon.length === 0 ? (
                <EmptyState icon={Clock3} title="Nothing ending soon" hint="Active auctions will appear here." />
              ) : (
                <ul className="px-3 pb-4 space-y-1">
                  {endingSoon.map((r) => (
                    <li key={r.id}>
                      <Link to={`/auctions/${r.id}`} className="flex items-center gap-3 px-2 py-2.5 rounded-[10px] hover:bg-canvas">
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13px] font-semibold truncate">{r.reference_id}</span>
                          <span className="block text-xs text-muted truncate">{r.title}</span>
                        </span>
                        <Countdown target={r.bid_close} className="text-xs" showIcon={false} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card className="overflow-hidden">
            <CardHeader title="Recent auction activity" subtitle="Bids, extensions and closes across all RFQs"
              action={<Link to="/activity" className="text-[13px] font-semibold text-primary hover:underline inline-flex items-center gap-1">Activity log <ArrowRight size={14} /></Link>} />
            {loading ? <div className="px-5 pb-5 space-y-2.5"><Skeleton className="h-10" /><Skeleton className="h-10" /><Skeleton className="h-10" /></div> : recentEvents.length === 0 ? (
              <EmptyState icon={Inbox} title="No activity yet" hint="Bids and extensions will show up here in real time." />
            ) : (
              <ul className="divide-y divide-border">
                {recentEvents.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 px-5 py-3 text-[13px]">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${e.event_type === "EXTENDED" ? "bg-warning" : e.event_type === "BID_PLACED" ? "bg-primary" : e.event_type === "RFQ_CREATED" ? "bg-success" : "bg-muted"}`} />
                    <p className="flex-1 min-w-0 truncate">{e.message} <span className="text-muted">· {e.rfq.reference_id}</span></p>
                    <span className="text-xs text-muted tnum shrink-0">{fmtDateTime(e.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
