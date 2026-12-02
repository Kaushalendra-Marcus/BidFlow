import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Gavel, Users, Activity, BarChart3, Settings,
  Search, Bell, Plus, ChevronRight, Clock, CheckCircle2, AlertTriangle,
  X, Info, Trophy, TrendingDown, Menu,
} from "lucide-react";
import { displayStatus, fmtCountdown, msRemaining } from "../utils/format";

/* ---------------- Toast ---------------- */
const ToastCtx = createContext(null);
export function useToast() {
  return useContext(ToastCtx);
}
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const push = useCallback((message, type = "success") => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);
  const value = useMemo(() => ({ push, success: (m) => push(m, "success"), error: (m) => push(m, "error"), info: (m) => push(m, "info") }), [push]);
  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 w-[340px]" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="flex items-start gap-2.5 bg-ink text-white rounded-[12px] px-4 py-3 shadow-pop text-[13px]">
            {t.type === "success" ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-400" />
              : t.type === "error" ? <AlertTriangle size={16} className="mt-0.5 shrink-0 text-red-400" />
              : <Info size={16} className="mt-0.5 shrink-0 text-sky-400" />}
            <span className="flex-1 leading-snug">{t.message}</span>
            <button onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} aria-label="Dismiss" className="text-white/60 hover:text-white"><X size={14} /></button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------------- Status badge ---------------- */
const STATUS_STYLE = {
  Scheduled: "bg-slate-100 text-slate-600 border-slate-200",
  Active: "bg-info-bg text-info border-sky-200",
  Extended: "bg-warning-bg text-warning border-amber-200",
  Closed: "bg-slate-100 text-secondary border-slate-200",
  "Force Closed": "bg-danger-bg text-danger border-red-200",
};
export function StatusBadge({ rfq, status, size = "md" }) {
  const s = status || displayStatus(rfq);
  const cls = STATUS_STYLE[s] || STATUS_STYLE.Active;
  const pad = size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border font-semibold ${pad} ${cls}`}>
      {(s === "Active" || s === "Extended") && (
        <span className={`w-1.5 h-1.5 rounded-full ${s === "Extended" ? "bg-warning urgent-dot" : "bg-info"}`} />
      )}
      {s}
    </span>
  );
}

export function RankBadge({ rank }) {
  if (rank === 1)
    return <span className="inline-flex items-center gap-1 rounded-md bg-success-bg text-success border border-emerald-200 px-2 py-0.5 text-xs font-bold"><Trophy size={12} />L1</span>;
  if (rank === 2)
    return <span className="inline-flex items-center rounded-md bg-slate-100 text-secondary border border-slate-200 px-2 py-0.5 text-xs font-bold">L2</span>;
  if (rank === 3)
    return <span className="inline-flex items-center rounded-md bg-slate-100 text-secondary border border-slate-200 px-2 py-0.5 text-xs font-bold">L3</span>;
  return <span className="inline-flex items-center rounded-md bg-slate-50 text-muted border border-slate-200 px-2 py-0.5 text-xs font-semibold">L{rank}</span>;
}

/* ---------------- Countdown ---------------- */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function Countdown({ target, className = "", showIcon = true }) {
  const now = useNow();
  const ms = msRemaining(target, now);
  const ended = ms <= 0;
  const urgent = !ended && ms < 10 * 60 * 1000;
  return (
    <span className={`inline-flex items-center gap-1.5 font-semibold tnum ${urgent ? "text-danger" : ended ? "text-muted" : "text-ink"} ${className}`}>
      {showIcon && <Clock size={14} className={urgent ? "urgent-dot" : ""} />}
      {ended ? "Ended" : fmtCountdown(ms)}
    </span>
  );
}

/* ---------------- Sidebar ---------------- */
const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/auctions", label: "Auctions", icon: Gavel },
  { to: "/suppliers", label: "Suppliers", icon: Users },
  { to: "/activity", label: "Activity Log", icon: Activity },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/settings", label: "Settings", icon: Settings },
];

export function Sidebar({ mobileOpen, onClose }) {
  return (
    <>
      {mobileOpen && <div className="fixed inset-0 bg-ink/30 z-30 lg:hidden" onClick={onClose} />}
      <aside className={`fixed top-0 left-0 h-full w-[240px] bg-surface border-r border-border z-40 flex flex-col transition-transform lg:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <Link to="/" className="flex items-center gap-2.5 px-5 h-16 border-b border-border" onClick={onClose} aria-label="BidFlow home">
          <img src="/bidflow-mark.svg" alt="" width={28} height={22} className="shrink-0" />
          <span className="font-extrabold text-[17px] tracking-tight">
            <span className="text-ink">Bid</span><span className="text-[#B45309]">Flow</span>
          </span>
        </Link>
        <div className="px-3 pt-4">
          <Link to="/auctions/new" onClick={onClose} className="flex items-center justify-center gap-2 w-full bg-primary hover:bg-primary-hover text-white font-semibold text-[13px] rounded-[10px] px-3 py-2.5 transition-colors">
            <Plus size={16} /> New RFQ
          </Link>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} onClick={onClose}
              className={({ isActive }) => `flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-[13.5px] font-medium transition-colors ${isActive ? "bg-blue-50 text-primary" : "text-secondary hover:bg-slate-100 hover:text-ink"}`}>
              <n.icon size={17} />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="p-4 border-t border-border">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-full bg-slate-200 flex items-center justify-center font-bold text-secondary text-[13px]">AR</span>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold truncate">Aarav Rao</p>
              <p className="text-xs text-muted truncate">Procurement Manager</p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}

/* ---------------- Header ---------------- */
const CRUMBS = {
  "/": ["Dashboard"],
  "/auctions": ["Auctions"],
  "/auctions/new": ["Auctions", "Create RFQ"],
  "/suppliers": ["Suppliers"],
  "/activity": ["Activity Log"],
  "/analytics": ["Analytics"],
  "/settings": ["Settings"],
};

export function Header({ onMenu }) {
  const loc = useLocation();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [showNotif, setShowNotif] = useState(false);
  const crumbs = CRUMBS[loc.pathname] || (loc.pathname.startsWith("/auctions/") ? ["Auctions", "Auction Details"] : ["BidFlow"]);

  return (
    <header className="sticky top-0 z-20 h-16 bg-surface/90 backdrop-blur border-b border-border flex items-center gap-3 px-4 sm:px-6">
      <button className="lg:hidden p-2 -ml-2 text-secondary" onClick={onMenu} aria-label="Open menu"><Menu size={20} /></button>
      <nav className="flex items-center gap-1.5 text-[13px] min-w-0" aria-label="Breadcrumb">
        {crumbs.map((c, i) => (
          <React.Fragment key={c}>
            {i > 0 && <ChevronRight size={14} className="text-muted shrink-0" />}
            <span className={i === crumbs.length - 1 ? "font-semibold text-ink truncate" : "text-muted truncate"}>{c}</span>
          </React.Fragment>
        ))}
      </nav>
      <div className="flex-1" />
      <form className="hidden md:flex items-center relative" onSubmit={(e) => { e.preventDefault(); navigate(`/auctions?q=${encodeURIComponent(q)}`); }}>
        <Search size={15} className="absolute left-3 text-muted" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search RFQ name or ID…  ( / )"
          className="w-[260px] bg-canvas border border-border rounded-[10px] pl-9 pr-3 py-2 text-[13px] placeholder:text-muted focus:border-primary focus:bg-white outline-none" />
      </form>
      <div className="relative">
        <button onClick={() => setShowNotif((v) => !v)} aria-label="Notifications" className="relative p-2 rounded-[10px] border border-border text-secondary hover:text-ink hover:bg-canvas">
          <Bell size={17} />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-danger border border-white" />
        </button>
        {showNotif && (
          <>
            <div className="fixed inset-0 z-30" onClick={() => setShowNotif(false)} />
            <div className="absolute right-0 mt-2 w-[320px] bg-surface border border-border rounded-[12px] shadow-pop z-40 p-2">
              <p className="px-3 py-2 text-xs font-semibold text-muted uppercase tracking-wide">Notifications</p>
              {[["Auction extended - bid received in trigger window", "2 min ago"], ["New lowest bid on Mundra → Jebel Ali", "18 min ago"], ["Forced close approaching in 2 hours", "1 hr ago"]].map(([t, ts], i) => (
                <div key={i} className="px-3 py-2.5 rounded-[10px] hover:bg-canvas flex gap-2.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                  <div><p className="text-[13px] font-medium leading-snug">{t}</p><p className="text-xs text-muted mt-0.5 tnum">{ts}</p></div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      <span className="w-8 h-8 rounded-full bg-primary text-white flex items-center justify-center font-bold text-xs">AR</span>
    </header>
  );
}

/* ---------------- Cards / misc ---------------- */
export function Card({ className = "", children, ...rest }) {
  return <section className={`bg-surface border border-border rounded-[12px] shadow-card ${className}`} {...rest}>{children}</section>;
}

export function CardHeader({ title, subtitle, action }) {
  return (
    <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
      <div>
        <h2 className="text-[16px] font-semibold tracking-tight">{title}</h2>
        {subtitle && <p className="text-[13px] text-secondary mt-0.5">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function StatCard({ icon: Icon, label, value, sub, tone = "blue" }) {
  const tones = {
    blue: "bg-blue-50 text-primary",
    green: "bg-success-bg text-success",
    amber: "bg-warning-bg text-warning",
    red: "bg-danger-bg text-danger",
  };
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-medium text-secondary">{label}</p>
        <span className={`w-8 h-8 rounded-[10px] flex items-center justify-center ${tones[tone]}`}><Icon size={16} /></span>
      </div>
      <p className="mt-2 text-[26px] font-bold tracking-tight tnum">{value}</p>
      {sub && <p className="mt-1 text-xs text-muted flex items-center gap-1">{sub}</p>}
    </Card>
  );
}

export function Skeleton({ className = "" }) {
  return <div className={`skeleton ${className}`} />;
}

export function TableSkeleton({ rows = 5, cols = 6 }) {
  return (
    <div className="px-5 pb-5 space-y-2.5" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex gap-3">
          {Array.from({ length: cols }).map((_, j) => <Skeleton key={j} className="h-9 flex-1" />)}
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon = Info, title, hint, action }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6">
      <span className="w-12 h-12 rounded-[12px] bg-slate-100 flex items-center justify-center text-muted"><Icon size={22} /></span>
      <p className="mt-4 font-semibold text-[15px]">{title}</p>
      {hint && <p className="mt-1 text-[13px] text-secondary max-w-[360px]">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <Card className="p-10 flex flex-col items-center text-center">
      <span className="w-12 h-12 rounded-[12px] bg-danger-bg flex items-center justify-center text-danger"><AlertTriangle size={22} /></span>
      <p className="mt-4 font-semibold">Something went wrong</p>
      <p className="mt-1 text-[13px] text-secondary">{message || "Could not load data. Check that the API is running."}</p>
      <p className="mt-1 text-xs text-muted">First visit in a while? The free-tier API sleeps after 15 minutes and takes up to a minute to wake.</p>
      {onRetry && <button onClick={onRetry} className="mt-4 px-4 py-2 rounded-[10px] bg-primary text-white text-[13px] font-semibold hover:bg-primary-hover">Retry</button>}
    </Card>
  );
}

export function ConfirmDialog({ open, title, body, confirmLabel = "Confirm", danger = false, onConfirm, onCancel }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") onCancel?.(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ink/40" onClick={onCancel} />
      <div className="relative bg-surface rounded-[14px] shadow-pop w-full max-w-[420px] p-6" role="alertdialog" aria-modal="true" aria-label={title}>
        <h3 className="font-semibold text-[16px]">{title}</h3>
        <p className="mt-2 text-[13px] text-secondary leading-relaxed">{body}</p>
        <div className="mt-6 flex justify-end gap-2">
          <button onClick={onCancel} className="px-4 py-2 rounded-[10px] border border-border text-[13px] font-semibold hover:bg-canvas">Cancel</button>
          <button onClick={onConfirm} className={`px-4 py-2 rounded-[10px] text-[13px] font-semibold text-white ${danger ? "bg-danger hover:bg-red-700" : "bg-primary hover:bg-primary-hover"}`}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

export function Modal({ open, title, subtitle, onClose, children, wide }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") onClose?.(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} />
      <div className={`relative bg-surface rounded-[14px] shadow-pop w-full ${wide ? "max-w-[640px]" : "max-w-[480px]"} p-6 max-h-[90vh] overflow-y-auto`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="flex items-start justify-between gap-3">
          <div><h3 className="font-semibold text-[16px]">{title}</h3>{subtitle && <p className="text-[13px] text-secondary mt-0.5">{subtitle}</p>}</div>
          <button onClick={onClose} aria-label="Close dialog" className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-canvas"><X size={17} /></button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

export function Field({ label, hint, error, children, required }) {
  return (
    <label className="block">
      <span className="text-[13px] font-medium">{label} {required && <span className="text-danger">*</span>}</span>
      <div className="mt-1.5">{children}</div>
      {error ? <span className="block mt-1 text-xs text-danger font-medium">{error}</span>
        : hint ? <span className="block mt-1 text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export const inputCls = (bad) =>
  `w-full bg-white border rounded-[10px] px-3 py-2.5 text-[13.5px] outline-none transition-colors placeholder:text-muted ${bad ? "border-danger focus:border-danger" : "border-border focus:border-primary"}`;

export function SavingsBadge({ pct }) {
  if (pct === null || pct === undefined) return <span className="text-muted">-</span>;
  return (
    <span className="inline-flex items-center gap-1 text-success font-semibold text-[13px] tnum">
      <TrendingDown size={14} /> {pct.toFixed(1)}%
    </span>
  );
}
