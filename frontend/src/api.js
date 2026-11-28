const configuredUrl = (import.meta.env.VITE_API_URL || "").trim();

export const API_URL = configuredUrl.replace(/\/+$/, "");

// In development the Vite proxy forwards API calls to the backend, so a
// relative URL keeps things CORS-free. In production VITE_API_URL must point
// at the deployed backend.
const BASE_URL = API_URL || (import.meta.env.DEV ? "" : "http://localhost:8000");

if (!import.meta.env.DEV && !API_URL) {
  console.warn(
    "VITE_API_URL is not set. Falling back to http://localhost:8000, which will not work for a deployed site.",
  );
}

function buildQuery(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "" || value === "All") return;
    query.set(key, value);
  });
  const serialized = query.toString();
  return serialized ? `?${serialized}` : "";
}

function extractMessage(payload, fallback) {
  if (!payload) return fallback;
  const { detail } = payload;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    return (
      detail
        .map((item) => item.msg || item.message)
        .filter(Boolean)
        .join("; ") || fallback
    );
  }
  return fallback;
}

async function request(path, { method = "GET", body, signal } = {}) {
  let response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      signal,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error(
      "Cannot reach the CampusFix server. Check your connection and try again.",
    );
  }

  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(
      extractMessage(payload, `Request failed with status ${response.status}.`),
    );
  }

  if (response.status === 204) return null;
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

export const api = {
  listIssues: (params = {}, signal) => request(`/issues${buildQuery(params)}`, { signal }),
  getIssue: (id, signal) => request(`/issues/${id}`, { signal }),
  createIssue: (issue) => request("/issues", { method: "POST", body: issue }),
  analyzeIssue: (issue) => request("/analyze", { method: "POST", body: issue }),
  resolveIssue: (id) => request(`/issues/${id}/resolve`, { method: "PATCH" }),
  reopenIssue: (id) => request(`/issues/${id}/reopen`, { method: "PATCH" }),
  deleteIssue: (id) => request(`/issues/${id}`, { method: "DELETE" }),
  stats: (signal) => request("/stats", { signal }),
  health: (signal) => request("/health", { signal }),
};
