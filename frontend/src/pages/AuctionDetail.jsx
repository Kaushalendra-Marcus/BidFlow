import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Gavel, Timer, OctagonX, Settings2, Plus, History, ListOrdered, ReceiptText, Flag } from "lucide-react";
import { api } from "../api/client";
import { Card, CardHeader, StatusBadge, RankBadge, Countdown, Skeleton, EmptyState, ErrorState, Modal, ConfirmDialog, Field, inputCls, useToast, useNow } from "../components/ui";
import { displayStatus, fmtMoney, fmtMoneyExact, fmtDateTime, fmtCountdown, msRemaining, triggerLabel } from "../utils/format";

function DetailSkeleton() {
  return <div className="space-y-4"><Skeleton className="h-[120px]" /><div className="grid grid-cols-3 gap-4"><Skeleton className="h-[110px]" /><Skeleton className="h-[110px]" /><Skeleton className="h-[110px]" /></div><Skeleton className="h-[280px]" /></div>;
}

export default function AuctionDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [bidOpen, setBidOpen] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [form, setForm] = useState({ carrier_name: "", freight_charges: "", origin_charges: "0", destination_charges: "0", transit_days: "14", validity_days: "14", remarks: "" });
  const [formErr, setFormErr] = useState({});
  const [confirmBid, setConfirmBid] = useState(false);

  const load = async (silent) => {
    if (!silent) setLoading(true);
    setError("");
    try { setData(await api.getRfq(id)); }
    catch (e) { setError(e.message); }
    finally { if (!silent) setLoading(false); }
  };
  useEffect(() => { load(); }, [id]);
  useEffect(() => {
    const st = data && displayStatus(data);
    if (st !== "Active" && st !== "Extended" && st !== "Scheduled") return;
    const t = setInterval(() => load(true), 5000);
    return () => clearInterval(t);
  }, [data?.bid_close, data?.status]);

  const extensions = useMemo(() => (data?.events || []).filter((e) => e.event_type === "EXTENDED"), [data]);
  const bids = data?.bids || [];
  const now = useNow();
  const live = data && ["Active", "Extended"].includes(displayStatus(data));
  const total = ["freight_charges", "origin_charges", "destination_charges"].reduce((a, k) => a + (parseFloat(form[k]) || 0), 0);

  const validateBid = () => {
    const e = {};
    if (!form.carrier_name.trim() || form.carrier_name.trim().length < 2) e.carrier_name = "Enter the supplier / carrier name.";
    if (form.freight_charges === "" || Number(form.freight_charges) < 0) e.freight_charges = "Freight must be 0 or more.";
    ["origin_charges", "destination_charges"].forEach((k) => { if (form[k] !== "" && Number(form[k]) < 0) e[k] = "Must be 0 or more."; });
    if (!form.transit_days || Number(form.transit_days) < 1) e.transit_days = "Min 1 day.";
    return e;
  };

  const submitBid = async (ev) => {
    ev?.preventDefault?.();
    const e = validateBid();
    setFormErr(e);
    if (Object.keys(e).length) return;
    // Critical-action guard: confirm when the bid does not beat the current L1
    if (!confirmBid && l1 && total >= l1.total_amount) {
      setConfirmBid(true);
      return;
    }
    setConfirmBid(false);
    setPlacing(true);
    try {
      const res = await api.placeBid(id, {
        carrier_name: form.carrier_name.trim(),
        freight_charges: Number(form.freight_charges), origin_charges: Number(form.origin_charges) || 0,
        destination_charges: Number(form.destination_charges) || 0,
        transit_days: Number(form.transit_days), validity_days: Number(form.validity_days) || 14,
        remarks: form.remarks,
      });
      setBidOpen(false);
      setForm({ carrier_name: "", freight_charges: "", origin_charges: "0", destination_charges: "0", transit_days: "14", validity_days: "14", remarks: "" });
      await load(true);
      toast.success(res.message);
    } catch (err) { toast.error(err.message); }
    finally { setPlacing(false); }
  };

  if (loading) return <div><button onClick={() => navigate("/auctions")} className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-secondary hover:text-ink"><ArrowLeft size={15} /> Back to auctions</button><DetailSkeleton /></div>;
  if (error || !data) return <div><button onClick={() => navigate("/auctions")} className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-secondary hover:text-ink"><ArrowLeft size={15} /> Back to auctions</button><ErrorState message={error} onRetry={() => load()} /></div>;

  const st = displayStatus(data);
  const extended = (data.extension_count || extensions.length) > 0;
  const l1 = bids[0];

  return (
    <div className="space-y-5">
      <button onClick={() => navigate("/auctions")} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-secondary hover:text-ink"><ArrowLeft size={15} /> Back to auctions</button>

      {/* Header */}
      <Card className={`p-5 sm:p-6 ${extended && live ? "border-amber-300" : ""}`}>
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-[13px] font-bold text-muted tnum">{data.reference_id}</span>
              <StatusBadge rfq={data} />
              {extended && <span className="inline-flex items-center gap-1 rounded-full bg-warning-bg text-warning border border-amber-200 px-2.5 py-1 text-xs font-semibold"><History size={12} /> Extended {extensions.length}×</span>}
            </div>
            <h1 className="mt-2 text-[22px] sm:text-[26px] font-bold tracking-tight leading-tight">{data.title}</h1>
            <p className="mt-1 text-[13px] text-secondary">{data.origin_port} → {data.destination_port} · {data.container_type} · Trigger: {triggerLabel(data.trigger_type)} (X={data.trigger_window_mins}m, Y={data.extension_mins}m)</p>
          </div>
          {live && <button onClick={() => setBidOpen(true)} className="inline-flex items-center gap-2 bg-primary hover:bg-primary-hover text-white text-[13px] font-semibold rounded-[10px] px-4 py-2.5"><Plus size={15} /> Place bid</button>}
        </div>
        {extended && (
          <div className="mt-4 rounded-[10px] bg-warning-bg border border-amber-200 px-4 py-3 text-[13px] text-amber-900">
            <span className="font-semibold">Auction extended.</span> Current close moved from {fmtDateTime(data.bid_close_original)} to <span className="font-semibold tnum">{fmtDateTime(data.bid_close)}</span>. Extensions never exceed the forced close.
          </div>
        )}
      </Card>

      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-5 border-l-4 !border-l-success">
          <p className="text-[13px] font-medium text-secondary flex items-center gap-1.5"><Gavel size={14} /> Lowest bid {l1 ? `· ${l1.carrier_name}` : ""}</p>
          <p className="mt-1.5 text-[28px] font-extrabold tracking-tight tnum text-success">{l1 ? fmtMoney(l1.total_amount) : "-"}</p>
          {l1 && <p className="mt-1 text-xs text-muted tnum">Freight {fmtMoneyExact(l1.freight_charges)} + Origin {fmtMoneyExact(l1.origin_charges)} + Dest {fmtMoneyExact(l1.destination_charges)}</p>}
        </Card>
        <Card className="p-5">
          <p className="text-[13px] font-medium text-secondary flex items-center gap-1.5"><Timer size={14} /> {live ? "Closes in" : "Bid close"}</p>
          {live ? <><p className="mt-1.5 text-[28px] font-extrabold tracking-tight tnum">{fmtCountdown(msRemaining(data.bid_close, now))}</p>
            <p className="mt-1 text-xs text-muted tnum">Current close {fmtDateTime(data.bid_close)}</p></>
            : <><p className="mt-1.5 text-[20px] font-bold tnum">{fmtDateTime(data.bid_close)}</p><p className="mt-1 text-xs text-muted">Bidding {st === "Scheduled" ? "has not started" : "has ended"}</p></>}
        </Card>
        <Card className="p-5">
          <p className="text-[13px] font-medium text-secondary flex items-center gap-1.5"><OctagonX size={14} /> Forced close</p>
          <p className="mt-1.5 text-[20px] font-bold tracking-tight tnum">{fmtDateTime(data.forced_close)}</p>
          <p className="mt-1 text-xs text-muted">Hard stop - no extensions beyond this time.</p>
        </Card>
      </div>

      {/* Config */}
      <Card className="overflow-hidden">
        <CardHeader title="Auction configuration" subtitle="British auction rules for this RFQ" />
        <dl className="grid grid-cols-2 md:grid-cols-4 gap-px bg-border border-t border-border">
          {[["Bid start", fmtDateTime(data.bid_start)], ["Original close", fmtDateTime(data.bid_close_original)], ["Pickup / service", data.pickup_date ? fmtDateTime(data.pickup_date) : "-"], ["Extensions", String(extensions.length)]] .map(([k, v]) => (
            <div key={k} className="bg-white px-5 py-3.5"><dt className="text-xs text-muted font-medium">{k}</dt><dd className="mt-0.5 text-[13px] font-semibold tnum">{v}</dd></div>
          ))}
          {[["Trigger window (X)", `${data.trigger_window_mins} mins`], ["Extension (Y)", `${data.extension_mins} mins`], ["Trigger rule", triggerLabel(data.trigger_type)], ["Total bids", String(bids.length)]].map(([k, v]) => (
            <div key={k} className="bg-white px-5 py-3.5"><dt className="text-xs text-muted font-medium">{k}</dt><dd className="mt-0.5 text-[13px] font-semibold">{v}</dd></div>
          ))}
        </dl>
      </Card>

      {/* Ranking */}
      <Card className="overflow-hidden">
        <CardHeader title="Supplier ranking" subtitle="Ranked by total quote value · earliest bid breaks ties" action={live && <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-success"><span className="w-1.5 h-1.5 rounded-full bg-success urgent-dot" /> Live</span>} />
        {bids.length === 0 ? <EmptyState icon={ListOrdered} title="No bids yet" hint="Supplier quotes will appear here ranked L1, L2, L3…" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] min-w-[720px]">
              <thead><tr className="text-left text-xs text-muted border-y border-border bg-canvas/60">
                <th className="font-medium px-5 py-2.5">Rank</th><th className="font-medium px-3 py-2.5">Supplier</th><th className="font-medium px-3 py-2.5 text-right">Total quote</th><th className="font-medium px-3 py-2.5 text-right">Freight</th><th className="font-medium px-3 py-2.5 text-right">Origin</th><th className="font-medium px-3 py-2.5 text-right">Dest</th><th className="font-medium px-3 py-2.5 text-center">Transit</th><th className="font-medium px-3 py-2.5">Bid time</th>
              </tr></thead>
              <tbody>
                {bids.map((b) => (
                  <tr key={b.id} className={`border-b border-border last:border-0 ${b.rank === 1 ? "bg-emerald-50/60" : "hover:bg-canvas/60"}`}>
                    <td className="px-5 py-3"><RankBadge rank={b.rank} /></td>
                    <td className="px-3 py-3 font-semibold">{b.carrier_name}</td>
                    <td className={`px-3 py-3 text-right tnum font-extrabold ${b.rank === 1 ? "text-success text-[15px]" : ""}`}>{fmtMoneyExact(b.total_amount)}</td>
                    <td className="px-3 py-3 text-right tnum text-secondary">{fmtMoneyExact(b.freight_charges)}</td>
                    <td className="px-3 py-3 text-right tnum text-secondary">{fmtMoneyExact(b.origin_charges)}</td>
                    <td className="px-3 py-3 text-right tnum text-secondary">{fmtMoneyExact(b.destination_charges)}</td>
                    <td className="px-3 py-3 text-center tnum">{b.transit_days}d</td>
                    <td className="px-3 py-3 text-secondary tnum whitespace-nowrap">{fmtDateTime(b.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Bid history / quote breakdown */}
        <Card className="overflow-hidden">
          <CardHeader title="Quote breakdown" subtitle="Every supplier bid with charge split" />
          {bids.length === 0 ? <EmptyState icon={ReceiptText} title="No quotes yet" /> : (
            <ul className="divide-y divide-border max-h-[420px] overflow-y-auto">
              {[...bids].reverse().map((b) => (
                <li key={b.id} className="px-5 py-3.5">
                  <div className="flex items-center gap-2"><RankBadge rank={b.rank} /><span className="font-semibold">{b.carrier_name}</span><span className="ml-auto font-bold tnum">{fmtMoneyExact(b.total_amount)}</span></div>
                  <p className="mt-1 text-xs text-secondary tnum">Freight {fmtMoneyExact(b.freight_charges)} · Origin {fmtMoneyExact(b.origin_charges)} · Dest {fmtMoneyExact(b.destination_charges)} · Transit {b.transit_days}d · Validity {b.validity_days}d</p>
                  <p className="text-xs text-muted tnum mt-0.5">{fmtDateTime(b.created_at)}{b.remarks ? ` · “${b.remarks}”` : ""}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Activity timeline + extensions */}
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <CardHeader title={`Extension history (${extensions.length})`} subtitle="Each trigger with reason - capped at forced close" />
            {extensions.length === 0 ? <p className="px-5 pb-5 text-[13px] text-muted">No extensions yet. Bids inside the trigger window will extend the close automatically.</p> : (
              <ul className="divide-y divide-border max-h-[240px] overflow-y-auto">
                {[...extensions].reverse().map((e) => (
                  <li key={e.id} className="px-5 py-3 text-[13px]">
                    <p className="font-medium flex items-center gap-1.5"><Flag size={13} className="text-warning" /> {e.old_close ? `${fmtDateTime(e.old_close)} → ${fmtDateTime(e.new_close)}` : e.message}</p>
                    {e.reason && <p className="mt-1 text-secondary leading-snug">{e.reason}</p>}
                    <p className="text-xs text-muted tnum mt-1">{fmtDateTime(e.created_at)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="overflow-hidden">
            <CardHeader title="Activity timeline" subtitle="Full audit trail for this auction" />
            <ul className="divide-y divide-border max-h-[300px] overflow-y-auto">
              {[...(data.events || [])].reverse().map((e) => (
                <li key={e.id} className="flex gap-3 px-5 py-3 text-[13px]">
                  <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${e.event_type === "EXTENDED" ? "bg-warning" : e.event_type === "BID_PLACED" ? "bg-primary" : e.event_type === "RFQ_CREATED" ? "bg-success" : "bg-muted"}`} />
                  <div className="min-w-0"><p className="leading-snug">{e.message}</p><p className="text-xs text-muted tnum mt-0.5">{fmtDateTime(e.created_at)}</p></div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      {/* Above-L1 confirmation */}
      <ConfirmDialog open={confirmBid} title="Bid is above the lowest quote"
        body={`Your total of ${fmtMoneyExact(total)} does not beat the current L1 (${l1 ? l1.carrier_name : "-"} at ${l1 ? fmtMoneyExact(l1.total_amount) : "-"}). Place it anyway? It can still trigger an extension inside the window.`}
        confirmLabel="Place bid anyway" onConfirm={() => submitBid()} onCancel={() => setConfirmBid(false)} />

      {/* Place bid modal */}
      <Modal open={bidOpen} onClose={() => setBidOpen(false)} title="Place a bid" subtitle={`${data.reference_id} · current L1 ${l1 ? fmtMoneyExact(l1.total_amount) : "-"}`}>
        <form onSubmit={submitBid} className="space-y-4" noValidate>
          <Field label="Supplier / carrier" required error={formErr.carrier_name}>
            <input autoFocus value={form.carrier_name} onChange={(e) => setForm({ ...form, carrier_name: e.target.value })} placeholder="e.g. Maersk" className={inputCls(formErr.carrier_name)} />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Freight ($)" required error={formErr.freight_charges}>
              <input type="number" min="0" step="0.01" value={form.freight_charges} onChange={(e) => setForm({ ...form, freight_charges: e.target.value })} placeholder="0.00" className={`${inputCls(formErr.freight_charges)} tnum`} />
            </Field>
            <Field label="Origin ($)" error={formErr.origin_charges}>
              <input type="number" min="0" step="0.01" value={form.origin_charges} onChange={(e) => setForm({ ...form, origin_charges: e.target.value })} className={`${inputCls(formErr.origin_charges)} tnum`} />
            </Field>
            <Field label="Destination ($)" error={formErr.destination_charges}>
              <input type="number" min="0" step="0.01" value={form.destination_charges} onChange={(e) => setForm({ ...form, destination_charges: e.target.value })} className={`${inputCls(formErr.destination_charges)} tnum`} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Transit (days)" error={formErr.transit_days}>
              <input type="number" min="1" value={form.transit_days} onChange={(e) => setForm({ ...form, transit_days: e.target.value })} className={`${inputCls(formErr.transit_days)} tnum`} />
            </Field>
            <Field label="Validity (days)">
              <input type="number" min="1" value={form.validity_days} onChange={(e) => setForm({ ...form, validity_days: e.target.value })} className={`${inputCls()} tnum`} />
            </Field>
          </div>
          <Field label="Remarks">
            <input value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} placeholder="Optional note" className={inputCls()} />
          </Field>
          <div className="flex items-center justify-between rounded-[10px] bg-canvas border border-border px-4 py-3">
            <span className="text-[13px] font-medium text-secondary">Total quote</span>
            <span className="text-[18px] font-extrabold tnum">{fmtMoneyExact(total)}</span>
          </div>
          <p className="text-xs text-muted leading-relaxed">Bids inside the last {data.trigger_window_mins} minutes may extend closing by {data.extension_mins} minutes (rule: {triggerLabel(data.trigger_type)}).</p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setBidOpen(false)} className="px-4 py-2.5 rounded-[10px] border border-border text-[13px] font-semibold hover:bg-canvas">Cancel</button>
            <button type="submit" disabled={placing} className="px-4 py-2.5 rounded-[10px] bg-primary hover:bg-primary-hover text-white text-[13px] font-semibold disabled:opacity-60">{placing ? "Placing…" : "Place bid"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
