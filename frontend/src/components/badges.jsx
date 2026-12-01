import { useEffect, useState } from "react";
import { countdown } from "../api/client";

export function StatusBadge({ status }) {
  const map = {
    Active: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Upcoming: "bg-sky-50 text-sky-700 border-sky-200",
    Closed: "bg-slate-100 text-slate-600 border-slate-200",
    "Force Closed": "bg-red-50 text-red-700 border-red-200",
  };
  const dot = status === "Active" ? "bg-emerald-500" : status === "Force Closed" ? "bg-red-500" : "bg-slate-400";
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${map[status] || map.Closed}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${dot} ${status === "Active" ? "relative live-dot" : ""}`} />
      {status}
    </span>
  );
}

export function Ticker({ target }) {
  const [t, setT] = useState(() => countdown(target));
  useEffect(() => {
    const id = setInterval(() => setT(countdown(target)), 1000);
    return () => clearInterval(id);
  }, [target]);
  return <span className="font-mono font-bold tabular-nums">{t}</span>;
}
