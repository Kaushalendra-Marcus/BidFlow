import React, { useState } from "react";
import { Card, Field, inputCls, useToast } from "../components/ui";

export default function Settings() {
  const toast = useToast();
  const [profile, setProfile] = useState({ name: "Aarav Rao", email: "aarav@bidflow.io", company: "GoComet Logistics", role: "Procurement Manager" });
  const [prefs, setPrefs] = useState({ notifyBid: true, notifyExtend: true, notifyClose: true, digest: "daily" });
  const [defaults, setDefaults] = useState({ x: "10", y: "5", trigger: "BID_RECEIVED" });

  const save = (what) => (e) => {
    e.preventDefault();
    toast.success(`${what} saved.`);
  };

  const toggle = (k) => setPrefs((p) => ({ ...p, [k]: !p[k] }));

  return (
    <div className="space-y-5 max-w-[860px]">
      <div>
        <h1 className="text-[24px] font-bold tracking-tight">Settings</h1>
        <p className="text-[13px] text-secondary mt-1">Workspace preferences for your procurement team.</p>
      </div>

      <Card className="p-5 sm:p-6">
        <h2 className="text-[16px] font-semibold">Profile</h2>
        <p className="text-[13px] text-secondary mt-0.5">How you appear on bids and activity.</p>
        <form onSubmit={save("Profile")} className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
          <Field label="Full name"><input value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} className={inputCls()} /></Field>
          <Field label="Work email"><input type="email" value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} className={inputCls()} /></Field>
          <Field label="Company"><input value={profile.company} onChange={(e) => setProfile({ ...profile, company: e.target.value })} className={inputCls()} /></Field>
          <Field label="Role"><input value={profile.role} onChange={(e) => setProfile({ ...profile, role: e.target.value })} className={inputCls()} /></Field>
          <div className="sm:col-span-2 flex justify-end"><button className="px-5 py-2.5 rounded-[10px] bg-primary hover:bg-primary-hover text-white text-[13px] font-semibold">Save profile</button></div>
        </form>
      </Card>

      <Card className="p-5 sm:p-6">
        <h2 className="text-[16px] font-semibold">Notifications</h2>
        <p className="text-[13px] text-secondary mt-0.5">Choose which auction events notify you.</p>
        <div className="mt-4 space-y-1">
          {[["notifyBid", "New bids", "Alert when a supplier places a bid on your auctions."],
            ["notifyExtend", "Extensions", "Alert when an auction extends past its original close."],
            ["notifyClose", "Closes & force closes", "Alert when bidding ends or hits the forced close."]].map(([k, t, d]) => (
            <button key={k} onClick={() => toggle(k)} role="switch" aria-checked={prefs[k]} className="w-full flex items-center gap-3 px-2 py-3 rounded-[10px] hover:bg-canvas text-left">
              <span className={`w-10 h-6 rounded-full p-1 transition-colors shrink-0 ${prefs[k] ? "bg-primary" : "bg-slate-200"}`}>
                <span className={`block w-4 h-4 rounded-full bg-white transition-transform ${prefs[k] ? "translate-x-4" : ""}`} />
              </span>
              <span><span className="block text-[13.5px] font-semibold">{t}</span><span className="block text-xs text-secondary">{d}</span></span>
            </button>
          ))}
        </div>
        <form onSubmit={save("Notification preferences")} className="mt-3">
          <Field label="Email digest">
            <select value={prefs.digest} onChange={(e) => setPrefs({ ...prefs, digest: e.target.value })} className={inputCls()}>
              <option value="off">Off</option><option value="daily">Daily summary</option><option value="weekly">Weekly summary</option>
            </select>
          </Field>
          <div className="flex justify-end mt-4"><button className="px-5 py-2.5 rounded-[10px] bg-primary hover:bg-primary-hover text-white text-[13px] font-semibold">Save preferences</button></div>
        </form>
      </Card>

      <Card className="p-5 sm:p-6">
        <h2 className="text-[16px] font-semibold">Auction defaults</h2>
        <p className="text-[13px] text-secondary mt-0.5">Pre-fill X, Y and the trigger on every new RFQ.</p>
        <form onSubmit={save("Auction defaults")} className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
          <Field label="Default window X (mins)"><input type="number" min="1" value={defaults.x} onChange={(e) => setDefaults({ ...defaults, x: e.target.value })} className={`${inputCls()} tnum`} /></Field>
          <Field label="Default extension Y (mins)"><input type="number" min="1" value={defaults.y} onChange={(e) => setDefaults({ ...defaults, y: e.target.value })} className={`${inputCls()} tnum`} /></Field>
          <Field label="Default trigger">
            <select value={defaults.trigger} onChange={(e) => setDefaults({ ...defaults, trigger: e.target.value })} className={inputCls()}>
              <option value="BID_RECEIVED">Any bid received</option>
              <option value="ANY_RANK_CHANGE">Any rank change</option>
              <option value="L1_CHANGE">L1 change only</option>
            </select>
          </Field>
          <div className="sm:col-span-3 flex justify-end"><button className="px-5 py-2.5 rounded-[10px] bg-primary hover:bg-primary-hover text-white text-[13px] font-semibold">Save defaults</button></div>
        </form>
      </Card>
    </div>
  );
}
