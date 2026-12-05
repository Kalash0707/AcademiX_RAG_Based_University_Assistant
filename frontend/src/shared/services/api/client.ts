import axios, { AxiosInstance, AxiosError } from 'axios';
import { toast } from 'sonner';
import { useAppStore } from '../../../store/useAppStore';

/**
 * AcademiX Open Access API Client
 */

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:2022/api';

const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60_000,
  withCredentials: true, 
  headers: {
    'Content-Type': 'application/json',
  },
});

// ─── Session ID Helper ────────────────────────────────────────────────────────
export const getSessionId = () => {
  let sid = sessionStorage.getItem('scholarai_session_id');
  if (!sid) {
    sid = 'sess_' + Math.random().toString(36).substring(2, 10) + '_' + Date.now().toString(36);
    sessionStorage.setItem('scholarai_session_id', sid);
  }
  return sid;
};

// ─── Request Interceptor ─────────────────────────────────────────────────────
apiClient.interceptors.request.use((config) => {
  config.headers['X-Session-ID'] = getSessionId();
  const token = localStorage.getItem('scholarai_auth_token');
  if (token) {
    config.headers['Authorization'] = `Bearer ${token}`;
  }
  // Inject selected app language so backend can generate responses in the right language
  try {
    const language = useAppStore.getState().language;
    if (language) {
      config.headers['X-App-Language'] = language;
    }
  } catch {
    // Ignore store access errors during SSR or initialization
  }
  return config;
});

let lastToastTime = 0;
const TOAST_THROTTLE = 3000;

const showThrottledToast = (message: string, type: 'error' | 'warning' = 'error') => {
  const now = Date.now();
  if (now - lastToastTime > TOAST_THROTTLE) {
    if (type === 'error') toast.error(message);
    else toast.warning(message);
    lastToastTime = now;
  }
};

// ─── Response Interceptor ────────────────────────────────────────────────────
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    if (axios.isCancel(error)) {
      return Promise.reject(error);
    }

    const status = error.response?.status;
    const url = error.config?.url || '';
    
    if (status === 401 || status === 403) {
      if (!url.includes('/auth/')) {
        showThrottledToast('Access restricted or session issue detected.');
      }
      return Promise.reject(error);
    }

    if (status === 429) {
      showThrottledToast('Rate limit exceeded. Please wait a moment.');
    }

    if (!status && error.code === 'ERR_NETWORK') {
      showThrottledToast('Cannot connect to server. Please check your connection.');
    }

    return Promise.reject(error);
  },
);

export default apiClient;
