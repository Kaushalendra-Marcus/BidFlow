/** Shared formatting + status helpers. */

/** Parse API datetimes defensively: a naive ISO string from the server is UTC. */
export function toDate(v) {
  if (!v) return null;
  if (v instanceof Date) return v;
  const s = String(v);
  // "2026-12-01T07:09:05.891762" (no zone) -> treat as UTC
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(s);
  return new Date(hasZone ? s : `${s}Z`);
}

export function displayStatus(rfq) {
  if (!rfq) return "-";
  if (rfq.status === "Upcoming") return "Scheduled";
  if (rfq.status === "Active" && (rfq.extension_count || 0) > 0) return "Extended";
  return rfq.status;
}

export function fmtMoney(v) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return "-";
  return "$" + Number(v).toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 0 });
}

export function fmtMoneyExact(v) {
  if (v === null || v === undefined) return "-";
  return "$" + Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function fmtDateTime(iso) {
  if (!iso) return "-";
  const d = toDate(iso);
  return d.toLocaleString("en-GB", {
    day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
    hour12: false,
  });
}

export function fmtDate(iso) {
  if (!iso) return "-";
  return toDate(iso).toLocaleDateString("en-GB", {
    day: "2-digit", month: "short", year: "numeric",
  });
}

export function msRemaining(targetIso, now = Date.now()) {
  if (!targetIso) return 0;
  return toDate(targetIso).getTime() - now;
}

export function fmtCountdown(ms) {
  if (ms <= 0) return "00:00:00";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n) => String(n).padStart(2, "0");
  if (d > 0) return `${d}d ${pad(h)}:${pad(m)}:${pad(sec)}`;
  return `${pad(h)}:${pad(m)}:${pad(sec)}`;
}

export function triggerLabel(t) {
  if (t === "BID_RECEIVED") return "Any bid in window";
  if (t === "ANY_RANK_CHANGE") return "Any rank change";
  if (t === "L1_CHANGE") return "L1 change only";
  return t;
}

export function eventIcon(eventType) {
  switch (eventType) {
    case "RFQ_CREATED": return "created";
    case "BID_PLACED": return "bid";
    case "EXTENDED": return "extended";
    case "CLOSED": return "closed";
    case "FORCE_CLOSED": return "force";
    default: return "info";
  }
}

/** Local datetime-local value -> ISO string */
export function localInputToISO(v) {
  if (!v) return null;
  return new Date(v).toISOString();
}

/** ISO -> datetime-local input value */
export function isoToLocalInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
