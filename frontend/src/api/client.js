import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('rm_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const csrf = localStorage.getItem('rm_csrf');
  if (csrf) {
    config.headers['X-CSRF-Token'] = csrf;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const message =
      error?.response?.data?.detail ||
      error?.response?.data?.message ||
      error?.message ||
      'Something went wrong. Please try again.';
    return Promise.reject({ ...error, userMessage: message });
  }
);

export function getApiError(err, fallback = 'Request failed. Please try again.') {
  if (!err) return fallback;
  if (typeof err === 'string') return err;
  if (err.userMessage) {
    if (Array.isArray(err.userMessage)) {
      return err.userMessage.map((e) => e.msg || JSON.stringify(e)).join(', ');
    }
    return String(err.userMessage);
  }
  return err?.response?.data?.detail || err?.message || fallback;
}

export default api;
