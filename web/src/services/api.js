import axios from 'axios';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:3000';

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Interceptor para inyectar automáticamente el Token JWT
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('nivia_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const loginUsuario = async (credentials) => {
  const res = await api.post('/api/auth/login', credentials);
  return res.data;
};

export const registrarUsuario = async (datos) => {
  const res = await api.post('/api/auth/register', datos);
  return res.data;
};

export const obtenerDashboard = async (periodo) => {
  const res = await api.get('/api/movimientos/dashboard', { params: periodo });
  return res.data;
};

export const exportarMovimientosCSV = async (filtros) => {
  const res = await api.get('/api/movimientos/exportar.csv', {
    params: filtros,
    responseType: 'blob'
  });
  return res.data;
};

export const obtenerCategorias = async () => {
  const res = await api.get('/api/categorias');
  return res.data;
};

export const obtenerCuentasFinancieras = async () => {
  const res = await api.get('/api/cuentas/financieras');
  return res.data;
};

export const obtenerMiCuenta = async () => {
  const res = await api.get('/api/cuentas/mi-cuenta');
  return res.data;
};

export const actualizarMonedaCuenta = async (currency) => {
  const res = await api.put('/api/cuentas/mi-cuenta/moneda', { currency });
  return res.data;
};

export const invitarPareja = async (emailPareja) => {
  const res = await api.post('/api/cuentas/invitar', { emailPareja });
  return res.data;
};

export const crearCuentaFinanciera = async (datos) => {
  const res = await api.post('/api/cuentas/financieras', datos);
  return res.data;
};

export const actualizarCuentaFinanciera = async (id, datos) => {
  const res = await api.put(`/api/cuentas/financieras/${id}`, datos);
  return res.data;
};

export const eliminarCuentaFinanciera = async (id) => {
  const res = await api.delete(`/api/cuentas/financieras/${id}`);
  return res.data;
};

export const ajustarSaldoCuentaFinanciera = async (id, saldoActual) => {
  const res = await api.put(`/api/cuentas/financieras/${id}/saldo`, { saldoActual });
  return res.data;
};

export const obtenerTransferencias = async (params) => {
  const res = await api.get('/api/cuentas/financieras/transferencias', { params });
  return res.data;
};

export const crearTransferencia = async (datos) => {
  const res = await api.post('/api/cuentas/financieras/transferencias', datos);
  return res.data;
};

export const actualizarTransferencia = async (id, datos) => {
  const res = await api.put(`/api/cuentas/financieras/transferencias/${id}`, datos);
  return res.data;
};

export const eliminarTransferencia = async (id) => {
  const res = await api.delete(`/api/cuentas/financieras/transferencias/${id}`);
  return res.data;
};

export const crearCategoria = async (datos) => {
  const res = await api.post('/api/categorias', datos);
  return res.data;
};

export const actualizarCategoria = async (id, datos) => {
  const res = await api.put(`/api/categorias/${id}`, datos);
  return res.data;
};

export const eliminarCategoria = async (id) => {
  const res = await api.delete(`/api/categorias/${id}`);
  return res.data;
};

export const guardarMovimiento = async (datos) => {
  const res = await api.post('/api/movimientos', datos);
  return res.data;
};

export const obtenerMovimientos = async (params = {}) => {
  const res = await api.get('/api/movimientos', { params });
  return res.data;
};

export const actualizarMovimiento = async (id, datos) => {
  const res = await api.put(`/api/movimientos/${id}`, datos);
  return res.data;
};

export const eliminarMovimiento = async (id) => {
  const res = await api.delete(`/api/movimientos/${id}`);
  return res.data;
};

export const obtenerPresupuestos = async () => {
  const res = await api.get('/api/presupuestos');
  return res.data;
};

export const guardarPresupuesto = async (datos) => {
  const res = await api.post('/api/presupuestos', datos);
  return res.data;
};

export const obtenerPrestamos = async () => {
  const res = await api.get('/api/prestamos');
  return res.data;
};

export const crearPrestamo = async (datos) => {
  const res = await api.post('/api/prestamos', datos);
  return res.data;
};

export const eliminarPrestamo = async (id) => {
  const res = await api.delete(`/api/prestamos/${id}`);
  return res.data;
};

export const actualizarPlanPrestamo = async (id, plan) => {
  const res = await api.put(`/api/prestamos/${id}/plan`, plan);
  return res.data;
};

export const abonarPrestamo = async (id, abonoAmount, paymentDate, financialAccountId) => {
  const res = await api.patch(`/api/prestamos/${id}/abonar`, { abonoAmount, paymentDate, financialAccountId });
  return res.data;
};

export const actualizarPagoPrestamo = async (id, datos) => {
  const res = await api.put(`/api/prestamos/pagos/${id}`, datos);
  return res.data;
};

export const eliminarPagoPrestamo = async (id) => {
  const res = await api.delete(`/api/prestamos/pagos/${id}`);
  return res.data;
};

export default api;