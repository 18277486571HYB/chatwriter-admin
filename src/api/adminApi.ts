import axios from 'axios';

export const adminApi = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  timeout: 15000
});

adminApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('cw_admin_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

adminApi.interceptors.response.use((res) => res.data);
