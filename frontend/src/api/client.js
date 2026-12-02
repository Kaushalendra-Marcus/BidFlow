// Production (Vercel) talks to the Render API directly; local dev uses the Vite proxy.
// Override any time with VITE_API_URL.
const BASE =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? "https://bidflow-api.onrender.com" : "");

async function request(path, options = {}, attempt = 0) {
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
  } catch {
    // Network-level failure: Render's free tier may be waking up. Retry briefly.
    if (attempt < 2) {
      await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
      return request(path, options, attempt + 1);
    }
    throw new Error("Can't reach the API — it may be waking up (free tier). Try again in a few seconds.");
  }
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { detail: text };
  }
  if (!res.ok) {
    const msg =
      (data && (data.detail || data.message)) ||
      `Request failed (${res.status})`;
    throw new Error(Array.isArray(msg) ? msg.map((m) => m.msg || m).join("; ") : msg);
  }
  return data;
}

export const api = {
  health: () => request("/api/health"),
  stats: () => request("/api/stats"),
  listRfqs: () => request("/api/rfqs"),
  getRfq: (id) => request(`/api/rfqs/${id}`),
  createRfq: (payload) =>
    request("/api/rfqs", { method: "POST", body: JSON.stringify(payload) }),
  placeBid: (rfqId, payload) =>
    request(`/api/rfqs/${rfqId}/bids`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
