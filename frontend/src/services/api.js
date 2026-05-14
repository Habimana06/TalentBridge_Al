import axios from "axios";

const SESSION_STORAGE_KEY = "talentbridge.session.v1";

function resolveApiBaseUrl() {
  const raw = String(import.meta.env?.VITE_API_BASE_URL || "").trim();
  if (!raw) return "http://localhost:5000/api";

  // Common typo guard: ":5000/api" -> "http://localhost:5000/api"
  if (/^:\d+/.test(raw)) return `http://localhost${raw}`;

  return raw.replace(/\/$/, "");
}

const api = axios.create({
  baseURL: resolveApiBaseUrl()
});

function readBootToken() {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    return session?.token || session?.accessToken || session?.jwt || null;
  } catch {
    return null;
  }
}

const bootToken = typeof window !== "undefined" ? readBootToken() : null;
if (bootToken) {
  api.defaults.headers.common.Authorization = `Bearer ${bootToken}`;
}

api.interceptors.request.use((config) => {
  const token = typeof window !== "undefined" ? readBootToken() : null;
  if (token) {
    config.headers = config.headers || {};
    if (!config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

export function setAuthToken(token) {
  if (token) {
    api.defaults.headers.common.Authorization = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common.Authorization;
  }
}

export default api;
