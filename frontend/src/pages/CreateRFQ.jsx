import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Info } from "lucide-react";
import { api } from "../api/client";
import { Card, CardHeader, Field, inputCls, useToast } from "../components/ui";
import { localInputToISO, triggerLabel } from "../utils/format";

const TRIGGER_OPTS = [
  { v: "BID_RECEIVED", t: "Any bid received", d: "Every bid inside the window extends the auction." },
  { v: "ANY_RANK_CHANGE", t: "Any rank change", d: "Extends only when the supplier ranking order changes." },
  { v: "L1_CHANGE", t: "Lowest bidder change", d: "Extends only when a new L1 takes the lead." },
];

function nowLocal(offsetMins = 0) {
  const d = new Date(Date.now() + offsetMins * 60000);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function CreateRFQ() {
  const navigate = useNavigate();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: "", origin_port: "Nhava Sheva", destination_port: "Rotterdam", container_type: "40ft Standard",
    bid_start: nowLocal(30), bid_close: nowLocal(30 + 240), forced_close: nowLocal(30 + 480), pickup_date: "",
    trigger_window_mins: "10", extension_mins: "5", trigger_type: "BID_RECEIVED",
  });
  const [errors, setErrors] = useState({});

  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };

  const validate = () => {
    const e = {};
    if (!form.title.trim() || form.title.trim().length < 3) e.title = "Give the RFQ a descriptive name (min 3 characters).";
    if (!form.bid_start) e.bid_start = "Choose when bidding opens.";
    if (!form.bid_close) e.bid_close = "Choose when bidding closes.";
    if (!form.forced_close) e.forced_close = "A forced close is required as a hard stop.";
    const s = form.bid_start && new Date(form.bid_start), c = form.bid_close && new Date(form.bid_close), f = form.forced_close && new Date(form.forced_close);
    if (s && c && !(c > s)) e.bid_close = "Bid Close must be after Bid Start.";
    if (c && f && !(f > c)) e.forced_close = "Forced Bid Close must be greater than Bid Close.";
    if (s && form.pickup_date && new Date(form.pickup_date) < s) e.pickup_date = "Pickup / service date should not be before Bid Start.";
    if (!form.trigger_window_mins || Number(form.trigger_window_mins) < 1) e.trigger_window_mins = "Window X must be at least 1 minute.";
    if (!form.extension_mins || Number(form.extension_mins) < 1) e.extension_mins = "Extension Y must be at least 1 minute.";
    return e;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      const first = document.querySelector("[data-invalid]");
      if (first) first.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setSaving(true);
    try {
      const created = await api.createRfq({
        title: form.title.trim(),
        bid_start: localInputToISO(form.bid_start), bid_close: localInputToISO(form.bid_close),
        forced_close: localInputToISO(form.forced_close),
        pickup_date: form.pickup_date ? localInputToISO(form.pickup_date) : null,
        trigger_window_mins: Number(form.trigger_window_mins), extension_mins: Number(form.extension_mins),
        trigger_type: form.trigger_type,
        origin_port: form.origin_port, destination_port: form.destination_port, container_type: form.container_type,
      });
      toast.success(`RFQ ${created.reference_id} created — auction scheduled.`);
      navigate(`/auctions/${created.id}`);
    } catch (err) { toast.error(err.message); }
    finally { setSaving(false); }
  };

  const section = "px-5 sm:px-6 py-5 border-b border-border last:border-0";

  return (
    <div className="space-y-5 max-w-[860px]">
      <button onClick={() => navigate("/auctions")} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-secondary hover:text-ink"><ArrowLeft size={15} /> Back to auctions</button>
      <div>
        <h1 className="text-[24px] font-bold tracking-tight">Create RFQ</h1>
        <p className="text-[13px] text-secondary mt-1">Set up a new British Auction. Extensions can never push the close past forced close.</p>
      </div>

      <form onSubmit={submit} noValidate>
        <Card className="overflow-hidden">
          <div className={section}>
            <h2 className="text-[16px] font-semibold">1 · Shipment details</h2>
            <p className="text-[13px] text-secondary mt-0.5">What are you moving, and between which ports?</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
              <div className="sm:col-span-2" data-invalid={errors.title ? true : undefined}>
                <Field label="RFQ name" required error={errors.title} hint="A reference ID (e.g. RFQ-XXXXXX) is generated automatically on creation.">
                  <input value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Nhava Sheva → Rotterdam — 40ft × 6" className={inputCls(errors.title)} />
                </Field>
              </div>
              <Field label="Origin port"><input value={form.origin_port} onChange={(e) => set("origin_port", e.target.value)} className={inputCls()} /></Field>
              <Field label="Destination port"><input value={form.destination_port} onChange={(e) => set("destination_port", e.target.value)} className={inputCls()} /></Field>
              <Field label="Container / cargo type">
                <select value={form.container_type} onChange={(e) => set("container_type", e.target.value)} className={inputCls()}>
                  {["20ft Standard", "40ft Standard", "40ft High Cube", "LCL", "Reefer 40ft", "Break Bulk"].map((c) => <option key={c}>{c}</option>)}
                </select>
              </Field>
              <div data-invalid={errors.pickup_date ? true : undefined}>
                <Field label="Pickup / service date" error={errors.pickup_date} hint="Must not be before bid start.">
                  <input type="datetime-local" value={form.pickup_date} onChange={(e) => set("pickup_date", e.target.value)} className={`${inputCls(errors.pickup_date)} tnum`} />
                </Field>
              </div>
            </div>
          </div>

          <div className={section}>
            <h2 className="text-[16px] font-semibold">2 · Bidding schedule</h2>
            <p className="text-[13px] text-secondary mt-0.5">Bid close must be after bid start; forced close is the final hard stop.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
              <div data-invalid={errors.bid_start ? true : undefined}>
                <Field label="Bid start" required error={errors.bid_start}><input type="datetime-local" value={form.bid_start} onChange={(e) => set("bid_start", e.target.value)} className={`${inputCls(errors.bid_start)} tnum`} /></Field>
              </div>
              <div data-invalid={errors.bid_close ? true : undefined}>
                <Field label="Bid close" required error={errors.bid_close}><input type="datetime-local" value={form.bid_close} onChange={(e) => set("bid_close", e.target.value)} className={`${inputCls(errors.bid_close)} tnum`} /></Field>
              </div>
              <div className="sm:col-span-2" data-invalid={errors.forced_close ? true : undefined}>
                <Field label="Forced close (hard stop)" required error={errors.forced_close} hint="Auctions can never extend beyond this time. Must be greater than bid close.">
                  <input type="datetime-local" value={form.forced_close} onChange={(e) => set("forced_close", e.target.value)} className={`${inputCls(errors.forced_close)} tnum`} />
                </Field>
              </div>
            </div>
          </div>

          <div className={section}>
            <h2 className="text-[16px] font-semibold">3 · British auction rules</h2>
            <p className="text-[13px] text-secondary mt-0.5">Bids inside the last <strong>X</strong> minutes extend closing by <strong>Y</strong> minutes.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
              <div data-invalid={errors.trigger_window_mins ? true : undefined}>
                <Field label="Trigger window X (minutes)" required error={errors.trigger_window_mins}><input type="number" min="1" max="120" value={form.trigger_window_mins} onChange={(e) => set("trigger_window_mins", e.target.value)} className={`${inputCls(errors.trigger_window_mins)} tnum`} /></Field>
              </div>
              <div data-invalid={errors.extension_mins ? true : undefined}>
                <Field label="Extension Y (minutes)" required error={errors.extension_mins}><input type="number" min="1" max="60" value={form.extension_mins} onChange={(e) => set("extension_mins", e.target.value)} className={`${inputCls(errors.extension_mins)} tnum`} /></Field>
              </div>
            </div>
            <fieldset className="mt-4">
              <legend className="text-[13px] font-medium">Extension trigger <span className="text-danger">*</span></legend>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-2" role="radiogroup" aria-label="Extension trigger">
                {TRIGGER_OPTS.map((o) => (
                  <label key={o.v} className={`cursor-pointer rounded-[10px] border p-3.5 transition-colors ${form.trigger_type === o.v ? "border-primary bg-blue-50/60" : "border-border hover:border-muted"}`}>
                    <input type="radio" name="trigger" value={o.v} checked={form.trigger_type === o.v} onChange={() => set("trigger_type", o.v)} className="accent-[#2563EB]" />
                    <span className="block mt-1.5 text-[13px] font-semibold">{o.t}</span>
                    <span className="block mt-0.5 text-xs text-secondary leading-snug">{o.d}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="mt-4 flex gap-2.5 rounded-[10px] bg-info-bg border border-sky-200 px-4 py-3 text-[13px] text-sky-900">
              <Info size={15} className="mt-0.5 shrink-0" />
              <p>Example: with X={form.trigger_window_mins || "–"}m and Y={form.extension_mins || "–"}m, a bid in the final stretch ({triggerLabel(form.trigger_type).toLowerCase()}) moves the close forward — capped at forced close.</p>
            </div>
          </div>

          <div className="px-5 sm:px-6 py-5 flex flex-col sm:flex-row justify-end gap-2 bg-canvas/60">
            <button type="button" onClick={() => navigate("/auctions")} className="px-5 py-2.5 rounded-[10px] border border-border bg-white text-[13px] font-semibold hover:bg-canvas">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-[10px] bg-primary hover:bg-primary-hover text-white text-[13px] font-semibold disabled:opacity-60">{saving ? "Creating RFQ…" : "Create RFQ"}</button>
          </div>
        </Card>
      </form>
    </div>
  );
}
