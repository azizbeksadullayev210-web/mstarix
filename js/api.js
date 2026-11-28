/**
 * API Client for Telegram Mini App.
 * When hosting frontend on GitHub Pages, set API_BASE_URL to your DuckDNS HTTPS backend URL
 * (e.g. "https://mytestbot.duckdns.org") or pass ?api=https://... in the WebApp URL.
 */
const DEFAULT_API_BASE = "https://italiano-msg-rebound-function.trycloudflare.com";

function resolveApiBase() {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get("api");
  if (fromQuery) {
    localStorage.setItem("milliy_api_base", fromQuery);
    return fromQuery.replace(/\/+$/, "");
  }
  const saved = localStorage.getItem("milliy_api_base");
  if (saved) return saved.replace(/\/+$/, "");
  if (DEFAULT_API_BASE) return DEFAULT_API_BASE.replace(/\/+$/, "");
  return "";
}

const API_BASE = resolveApiBase();

function getInitDataHeader() {
  const tg = window.Telegram && window.Telegram.WebApp;
  return tg && tg.initData ? tg.initData : "";
}

async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const initData = getInitDataHeader();
  if (initData) {
    headers.set("X-Telegram-Init-Data", initData);
  }
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const contentType = res.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await res.json()
    : await res.text();

  if (!res.ok) {
    const msg = (data && data.detail) || (typeof data === "string" ? data : "Server xatosi");
    throw new Error(msg);
  }
  return data;
}

function resolveMediaUrl(url) {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:")) {
    return url;
  }
  return `${API_BASE}${url}`;
}
