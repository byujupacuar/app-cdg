import React, { useCallback, useEffect, useState } from 'react';
import {
  obtenerCategorias,
  obtenerCuentasFinancieras,
  obtenerDashboard,
  guardarMovimiento,
  obtenerMovimientos,
  actualizarMovimiento,
  eliminarMovimiento,
  obtenerTransferencias,
  crearTransferencia,
  actualizarTransferencia,
  eliminarTransferencia
} from '../services/api';
import { currencySymbol, formatCurrency } from '../currency';

const fechaActualLocal = () => {
  const hoy = new Date();
  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
};

const mostrarFechaMovimiento = (value) => {
  if (!value) return '';
  const [year, month, day] = String(value).slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString();
};

export default function Registro({ onGuardado, onNavigate, abrirMovimiento = 0, currencyCode = 'USD' }) {
  const currency = (amount) => formatCurrency(amount, currencyCode);
  const [tipo, setTipo] = useState('GASTO');
  const [monto, setMonto] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [fechaMovimiento, setFechaMovimiento] = useState(fechaActualLocal);
  const [categorias, setCategorias] = useState([]);
  const [cuentas, setCuentas] = useState([]);
  const [cuentaFinancieraId, setCuentaFinancieraId] = useState('');
  const [categoriaSel, setCategoriaSel] = useState('');
  const [modoTransferencia, setModoTransferencia] = useState(false);
  const [cuentaOrigenId, setCuentaOrigenId] = useState('');
  const [cuentaDestinoId, setCuentaDestinoId] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [movimientos, setMovimientos] = useState([]);
  const [resumenMes, setResumenMes] = useState(null);
  const [transferencias, setTransferencias] = useState([]);
  const [cargandoMovimientos, setCargandoMovimientos] = useState(true);
  const [editandoId, setEditandoId] = useState(null);
  const [eliminandoId, setEliminandoId] = useState(null);
  const [eliminandoTransferenciaId, setEliminandoTransferenciaId] = useState(null);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [filtroTipo, setFiltroTipo] = useState('TODOS');
  const [fechaInicio, setFechaInicio] = useState('');
  const [fechaFin, setFechaFin] = useState('');
  const [paginaMovimientos, setPaginaMovimientos] = useState(1);
  const [hayMasMovimientos, setHayMasMovimientos] = useState(false);
  const [cargandoMasMovimientos, setCargandoMasMovimientos] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editandoTransferenciaId, setEditandoTransferenciaId] = useState(null);
  const editando = Boolean(editandoId || editandoTransferenciaId);

  const cargarResumenMes = useCallback(async (activo = () => true) => {
    const hoy = fechaActualLocal();
    try {
      const res = await obtenerDashboard({
        fechaInicio: `${hoy.slice(0, 7)}-01`,
        fechaFin: hoy,
        incluirTodos: true
      });
      if (!res.exito) throw new Error(res.error || 'No se pudo cargar el balance mensual.');
      if (activo()) setResumenMes(res.resumen || null);
    } catch (err) {
      if (activo()) setError(err.response?.data?.error || err.message || 'No se pudo cargar el balance mensual.');
    }
  }, []);

  const cargarMovimientos = useCallback(async (activo = () => true, pagina = 1) => {
    setCargandoMovimientos(true);
    try {
      const res = await obtenerMovimientos({
        page: pagina,
        limit: 50,
        type: filtroTipo,
        search: busqueda,
        dateFrom: fechaInicio,
        dateTo: fechaFin
      });
      if (activo()) {
        setMovimientos(pagina === 1 ? (res.movimientos || []) : (actuales) => [...actuales, ...(res.movimientos || [])]);
        setPaginaMovimientos(pagina);
        setHayMasMovimientos(Boolean(res.paginacion?.hasNext));
      }
    } catch (err) {
      if (activo()) setError(err.response?.data?.error || 'No se pudieron cargar los movimientos.');
    } finally {
      if (activo()) setCargandoMovimientos(false);
    }
  }, [filtroTipo, busqueda, fechaInicio, fechaFin]);

  useEffect(() => {
    let activo = true;
    setCargandoMovimientos(true);
    const cargarCategorias = async () => {
      setCargando(true);
      try {
        const res = await obtenerCategorias();
        if (activo) setCategorias(res.categorias || []);
      } catch (err) {
        if (activo) setError(err.response?.data?.error || 'No se pudieron cargar las categorías.');
      } finally {
        if (activo) setCargando(false);
      }
    };
    const cargarCuentas = async () => {
      try {
        const res = await obtenerCuentasFinancieras();
        if (activo) {
          const cuentasDisponibles = res.cuentas || [];
          const cuentasTransferibles = cuentasDisponibles.filter((cuenta) => cuenta.type !== 'DEBITO');
          const origenInicial = cuentasTransferibles[0]?.id || '';
          setCuentas(cuentasDisponibles);
          setCuentaFinancieraId((actual) => cuentasDisponibles.some((cuenta) => cuenta.id === actual)
            ? actual
            : cuentasDisponibles[0]?.id || '');
          setCuentaOrigenId(origenInicial);
          setCuentaDestinoId((actual) => cuentasTransferibles.some((cuenta) => cuenta.id === actual && cuenta.id !== origenInicial)
            ? actual
            : cuentasTransferibles.find((cuenta) => cuenta.id !== origenInicial)?.id || '');
        }
      } catch (err) {
        if (activo) setError(err.response?.data?.error || 'No se pudieron cargar las cuentas.');
      }
    };
    const cargarTransferencias = async () => {
      try {
        const res = await obtenerTransferencias({ completo: true });
        if (activo) setTransferencias(res.transferencias || []);
      } catch (err) {
        if (activo) setError(err.response?.data?.error || 'No se pudieron cargar las transferencias para exportar.');
      }
    };
    cargarCategorias();
    cargarCuentas();
    cargarTransferencias();
    cargarResumenMes(() => activo);
    return () => { activo = false; };
  }, [cargarResumenMes]);

  useEffect(() => {
    const temporizador = window.setTimeout(() => {
      cargarMovimientos(() => true, 1);
    }, busqueda ? 300 : 0);
    return () => window.clearTimeout(temporizador);
  }, [busqueda, filtroTipo, fechaInicio, fechaFin, cargarMovimientos]);

  useEffect(() => {
    if (abrirMovimiento > 0) {
      setModoTransferencia(false);
      setEditandoId(null);
      setEditandoTransferenciaId(null);
      setMonto('');
      setDescripcion('');
      setFechaMovimiento(fechaActualLocal());
      setModalVisible(true);
    }
  }, [abrirMovimiento]);

  const catsFiltradas = categorias.filter((categoria) => categoria.type === tipo);
  const cuentasTransferibles = cuentas.filter((cuenta) => cuenta.type !== 'DEBITO');

  useEffect(() => {
    const categoriasTipo = categorias.filter((categoria) => categoria.type === tipo);
    if (!categoriasTipo.some((categoria) => categoria.name === categoriaSel)) {
      setCategoriaSel(categoriasTipo[0]?.name || '');
    }
  }, [tipo, categorias, categoriaSel]);

  const cargarMasMovimientos = async () => {
    if (!hayMasMovimientos || cargandoMasMovimientos) return;
    setCargandoMasMovimientos(true);
    try {
      const res = await obtenerMovimientos({
        page: paginaMovimientos + 1,
        limit: 50,
        type: filtroTipo,
        search: busqueda,
        dateFrom: fechaInicio,
        dateTo: fechaFin
      });
      setMovimientos((actuales) => [...actuales, ...(res.movimientos || [])]);
      setPaginaMovimientos((actual) => actual + 1);
      setHayMasMovimientos(Boolean(res.paginacion?.hasNext));
    } catch (err) {
      setError(err.response?.data?.error || 'No se pudieron cargar más movimientos.');
    } finally {
      setCargandoMasMovimientos(false);
    }
  };

  const handleGuardar = async (event) => {
    event.preventDefault();
    setError('');
    setMensaje('');
    if (!Number.isFinite(Number(monto)) || Number(monto) <= 0) {
      setError('Ingresa un monto mayor a cero.');
      return;
    }
    if (!categoriaSel) {
      setError(`Crea primero una categoría de ${tipo === 'GASTO' ? 'gasto' : 'ingreso'}.`);
      return;
    }
    if (!cuentaFinancieraId) {
      setError('Añade una cuenta antes de registrar un movimiento.');
      return;
    }
    setGuardando(true);
    try {
      const datosMovimiento = {
        amount: Number(monto),
        type: tipo,
        categoryName: categoriaSel,
        financialAccountId: cuentaFinancieraId,
        description: descripcion.trim() || 'Sin detalle',
        date: fechaMovimiento
      };
      if (editandoId) {
        await actualizarMovimiento(editandoId, datosMovimiento);
      } else {
        await guardarMovimiento(datosMovimiento);
      }
      setMensaje(editandoId ? 'Movimiento actualizado. Tu resumen ya está actualizado.' : 'Movimiento registrado. Tu resumen ya está actualizado.');
      limpiarFormulario();
      setModalVisible(false);
      await cargarMovimientos();
      await cargarResumenMes();
      onGuardado?.();
    } catch (err) {
      setError(err.response?.data?.error || 'No se pudo guardar el movimiento. Inténtalo de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  const handleGuardarTransferencia = async (event) => {
    event.preventDefault();
    setError('');
    setMensaje('');
    if (!Number.isFinite(Number(monto)) || Number(monto) <= 0) {
      setError('Ingresa un monto mayor que cero.');
      return;
    }
    if (!cuentaOrigenId || !cuentaDestinoId || cuentaOrigenId === cuentaDestinoId) {
      setError('Selecciona cuentas de origen y destino diferentes.');
      return;
    }

    setGuardando(true);
    try {
      const datosTransferencia = {
        amount: Number(monto),
        fromFinancialAccountId: cuentaOrigenId,
        toFinancialAccountId: cuentaDestinoId,
        description: descripcion.trim(),
        date: fechaMovimiento
      };
      const response = editandoTransferenciaId
        ? await actualizarTransferencia(editandoTransferenciaId, datosTransferencia)
        : await crearTransferencia(datosTransferencia);
      setTransferencias((actuales) => [
        response.transferencia,
        ...actuales.filter((item) => item.id !== response.transferencia.id)
      ]);
      setMensaje(editandoTransferenciaId ? 'Transferencia actualizada.' : 'Transferencia registrada.');
      limpiarFormulario();
      setModalVisible(false);
      onGuardado?.();
    } catch (err) {
      setError(err.response?.data?.error || 'No se pudo registrar la transferencia.');
    } finally {
      setGuardando(false);
    }
  };

  const limpiarFormulario = () => {
    setMonto('');
    setDescripcion('');
    setFechaMovimiento(fechaActualLocal());
    setEditandoId(null);
    setEditandoTransferenciaId(null);
    setModoTransferencia(false);
  };

  const handleEditar = (movimiento) => {
    setModalVisible(true);
    setModoTransferencia(false);
    setEditandoId(movimiento.id);
    setEditandoTransferenciaId(null);
    setTipo(movimiento.type);
    setMonto(String(movimiento.amount));
    setDescripcion(movimiento.description === 'Sin detalle' ? '' : movimiento.description || '');
    setFechaMovimiento(String(movimiento.date || '').slice(0, 10) || fechaActualLocal());
    setCategoriaSel(movimiento.category?.name || '');
    setCuentaFinancieraId(movimiento.financialAccountId || '');
    setError('');
    setMensaje('');
    document.getElementById('movement-amount')?.focus();
  };

  const handleEditarTransferencia = (transferencia) => {
    setModalVisible(true);
    setModoTransferencia(true);
    setEditandoId(null);
    setEditandoTransferenciaId(transferencia.id);
    setMonto(String(transferencia.amount));
    setDescripcion(transferencia.description || '');
    setFechaMovimiento(String(transferencia.date || '').slice(0, 10) || fechaActualLocal());
    setCuentaOrigenId(transferencia.fromFinancialAccountId || '');
    setCuentaDestinoId(transferencia.toFinancialAccountId || '');
    setError('');
    setMensaje('');
    document.getElementById('movement-amount')?.focus();
  };

  const handleEliminar = async (movimiento) => {
    const categoria = movimiento.category?.name || 'este movimiento';
    if (!window.confirm(`¿Deseas eliminar el registro de ${categoria}? Esta acción no se puede deshacer.`)) {
      return;
    }

    setError('');
    setMensaje('');
    setEliminandoId(movimiento.id);
    try {
      await eliminarMovimiento(movimiento.id);
      setMovimientos((actuales) => actuales.filter((item) => item.id !== movimiento.id));
      await cargarResumenMes();
      if (editandoId === movimiento.id) limpiarFormulario();
      setMensaje('Movimiento eliminado.');
      onGuardado?.();
    } catch (err) {
      setError(err.response?.data?.error || 'No se pudo eliminar el movimiento.');
    } finally {
      setEliminandoId(null);
    }
  };

  const handleEliminarTransferencia = async (transferencia) => {
    const origen = transferencia.fromFinancialAccount?.name || 'Origen';
    const destino = transferencia.toFinancialAccount?.name || 'Destino';
    if (!window.confirm(
      `¿Eliminar la transferencia de ${currency(transferencia.amount)} entre ${origen} y ${destino}? ` +
      'Los saldos de ambas cuentas se recalcularán. Esta acción no se puede deshacer.'
    )) {
      return;
    }

    setError('');
    setMensaje('');
    setEliminandoTransferenciaId(transferencia.id);
    try {
      await eliminarTransferencia(transferencia.id);
      setTransferencias((actuales) => actuales.filter((item) => item.id !== transferencia.id));
      if (editandoTransferenciaId === transferencia.id) {
        limpiarFormulario();
        setModalVisible(false);
      }
      setMensaje('Transferencia eliminada y saldos de las cuentas actualizados.');
      onGuardado?.();
    } catch (err) {
      setError(err.response?.data?.error || 'No se pudo eliminar la transferencia.');
    } finally {
      setEliminandoTransferenciaId(null);
    }
  };

  const movimientosFiltrados = movimientos.filter((movimiento) => {
    const fecha = String(movimiento.date || '').slice(0, 10);
    const consulta = busqueda.trim().toLocaleLowerCase();
    const texto = [
      movimiento.description,
      movimiento.category?.name,
      movimiento.financialAccount?.name
    ].filter(Boolean).join(' ').toLocaleLowerCase();
    return (filtroTipo === 'TODOS' || movimiento.type === filtroTipo) &&
      (!fechaInicio || fecha >= fechaInicio) &&
      (!fechaFin || fecha <= fechaFin) &&
      (!consulta || texto.includes(consulta));
  });
  const transferenciasFiltradas = transferencias.filter((transferencia) => {
    const fecha = String(transferencia.date || '').slice(0, 10);
    const consulta = busqueda.trim().toLocaleLowerCase();
    const texto = [
      transferencia.description,
      transferencia.fromFinancialAccount?.name,
      transferencia.toFinancialAccount?.name,
      'transferencia'
    ].filter(Boolean).join(' ').toLocaleLowerCase();
    return filtroTipo === 'TODOS' &&
      (!fechaInicio || fecha >= fechaInicio) &&
      (!fechaFin || fecha <= fechaFin) &&
      (!consulta || texto.includes(consulta));
  });
  const historialOrdenado = [
    ...movimientosFiltrados.map((movimiento) => ({ tipo: 'movimiento', registro: movimiento })),
    ...transferenciasFiltradas.map((transferencia) => ({ tipo: 'transferencia', registro: transferencia }))
  ].sort((a, b) => {
    const fechaOrden = String(b.registro.date || '').localeCompare(String(a.registro.date || ''));
    if (fechaOrden !== 0) return fechaOrden;
    return String(b.registro.createdAt || '').localeCompare(String(a.registro.createdAt || ''));
  });
  const ingresosMes = Number(resumenMes?.totalIngresos) || 0;
  const gastosMes = Number(resumenMes?.totalGastos) || 0;
  const balanceMes = Number(resumenMes?.balanceTotal) || ingresosMes - gastosMes;
  const nombreMes = new Date().toLocaleDateString('es', { month: 'long' });

  const exportarCSV = () => {
    const valorCSV = (value) => {
      const texto = String(value ?? '');
      const seguro = /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
      return `"${seguro.replace(/"/g, '""')}"`;
    };
    const rowsData = [
      ...movimientosFiltrados.map((movimiento) => [
        String(movimiento.date || '').slice(0, 10),
        movimiento.type === 'INGRESO' ? 'Ingreso' : 'Gasto',
        movimiento.category?.name || 'General',
        movimiento.description || 'Sin detalle',
        movimiento.financialAccount?.name || '',
        '',
        '',
        Number(movimiento.amount) || 0
      ]),
      ...transferenciasFiltradas.map((transferencia) => [
        String(transferencia.date || '').slice(0, 10),
        'Transferencia',
        '',
        transferencia.description || 'Sin detalle',
        '',
        transferencia.fromFinancialAccount?.name || '',
        transferencia.toFinancialAccount?.name || '',
        Number(transferencia.amount) || 0
      ])
    ].sort((a, b) => b[0].localeCompare(a[0]));
    const rows = [
      ['Fecha', 'Tipo', 'Categoría', 'Detalle', 'Cuenta', 'Cuenta de origen', 'Cuenta de destino', 'Monto'],
      ...rowsData
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(valorCSV).join(',')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `movimientos${fechaInicio ? `-${fechaInicio}` : ''}${fechaFin ? `-${fechaFin}` : ''}.csv`;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="transactions-page">
      <section className="categories-intro">
        <div>
          <span className="panel-kicker">REGISTRO FINANCIERO</span>
          <h2>Registra un movimiento</h2>
          <p>Agrega tus ingresos y gastos para tener una visión clara de tu dinero.</p>
        </div>
        <button
          type="button"
          className="button-primary"
          onClick={() => {
            limpiarFormulario();
            setModalVisible(true);
          }}
        >
          ＋ Nuevo movimiento
        </button>
      </section>

      <section className="transaction-summary" aria-label={`Totales de ${nombreMes}`}>
        <article className="panel-card transaction-total-card">
          <span className="panel-kicker">INGRESOS DEL MES</span>
          <strong className="amount-positive">{resumenMes ? currency(ingresosMes) : '—'}</strong>
        </article>
        <article className="panel-card transaction-total-card">
          <span className="panel-kicker">GASTOS DEL MES</span>
          <strong className="amount-negative">{resumenMes ? currency(gastosMes) : '—'}</strong>
        </article>
        <article className="panel-card transaction-total-card">
          <span className="panel-kicker">BALANCE DE {nombreMes}</span>
          <strong className={balanceMes >= 0 ? 'amount-positive' : 'amount-negative'}>
            {resumenMes ? currency(balanceMes) : '—'}
          </strong>
        </article>
      </section>

      <div className="transaction-layout">
        {modalVisible && (
          <button
            type="button"
            className="movement-modal-backdrop"
            aria-label="Cerrar registro de movimiento"
            onClick={() => {
              limpiarFormulario();
              setModalVisible(false);
            }}
          />
        )}
        <section className={`panel-card transaction-form-card ${modalVisible ? 'is-modal' : ''}`}>
          <div className="panel-heading">
            <div>
              <span className="panel-kicker">{editandoTransferenciaId ? 'EDITAR TRANSFERENCIA' : editandoId ? 'EDITAR MOVIMIENTO' : modoTransferencia ? 'NUEVA TRANSFERENCIA' : 'NUEVO MOVIMIENTO'}</span>
              <h2>{editando ? 'Actualiza los detalles' : modoTransferencia ? 'Mueve dinero entre tus cuentas' : 'Completa los detalles'}</h2>
            </div>
            <button
              type="button"
              className="movement-modal-close"
              aria-label="Cerrar"
              onClick={() => {
                limpiarFormulario();
                setModalVisible(false);
              }}
            >
              ×
            </button>
          </div>

          {error && <div className="inline-error" role="alert">{error}</div>}
          {mensaje && <div className="inline-success" role="status">{mensaje}</div>}

          <div className="transaction-type-switch" aria-label="Tipo de movimiento">
            <button
              type="button"
              className={!modoTransferencia && tipo === 'GASTO' ? 'selected-expense' : ''}
              onClick={() => { setModoTransferencia(false); setTipo('GASTO'); setError(''); }}
              aria-pressed={!modoTransferencia && tipo === 'GASTO'}
              disabled={editando}
            >
              <span>↘</span> Es un gasto
            </button>
            <button
              type="button"
              className={!modoTransferencia && tipo === 'INGRESO' ? 'selected-income' : ''}
              onClick={() => { setModoTransferencia(false); setTipo('INGRESO'); setError(''); }}
              aria-pressed={!modoTransferencia && tipo === 'INGRESO'}
              disabled={editando}
            >
              <span>↗</span> Es un ingreso
            </button>
            <button
              type="button"
              className={modoTransferencia ? 'selected-transfer' : ''}
              onClick={() => { setModoTransferencia(true); setError(''); }}
              aria-pressed={modoTransferencia}
              disabled={editando}
            >
              <span>⇄</span> Transferir
            </button>
          </div>

          <form onSubmit={modoTransferencia ? handleGuardarTransferencia : handleGuardar}>
            <label htmlFor="movement-amount">¿Cuánto?</label>
            <div className="amount-field">
              <span>{currencySymbol(currencyCode)}</span>
              <input
                id="movement-amount"
                type="number"
                min="0.01"
                step="0.01"
                placeholder="0.00"
                value={monto}
                onChange={(event) => setMonto(event.target.value)}
                required
              />
            </div>

            <label htmlFor="movement-date">Fecha</label>
            <input
              id="movement-date"
              className="form-text-input"
              type="date"
              value={fechaMovimiento}
              onChange={(event) => setFechaMovimiento(event.target.value)}
              required
            />

            {modoTransferencia ? (
              <>
                <div className="form-label-row">
                  <label htmlFor="transfer-account-from">Cuenta de origen</label>
                  <button className="text-button" type="button" onClick={() => onNavigate('cuentas')}>Administrar →</button>
                </div>
                <select
                  id="transfer-account-from"
                  className="form-text-input"
                  value={cuentaOrigenId}
                  onChange={(event) => {
                    const id = event.target.value;
                    setCuentaOrigenId(id);
                    if (id === cuentaDestinoId) setCuentaDestinoId(cuentasTransferibles.find((cuenta) => cuenta.id !== id)?.id || '');
                  }}
                  disabled={cuentasTransferibles.length < 2}
                  required
                >
                  {cuentasTransferibles.map((cuenta) => <option key={cuenta.id} value={cuenta.id}>{cuenta.name}</option>)}
                </select>
                <div className="form-label-row">
                  <label htmlFor="transfer-account-to">Cuenta de destino</label>
                </div>
                <select
                  id="transfer-account-to"
                  className="form-text-input"
                  value={cuentaDestinoId}
                  onChange={(event) => setCuentaDestinoId(event.target.value)}
                  disabled={cuentasTransferibles.length < 2}
                  required
                >
                  {cuentasTransferibles.filter((cuenta) => cuenta.id !== cuentaOrigenId).map((cuenta) => (
                    <option key={cuenta.id} value={cuenta.id}>{cuenta.name}</option>
                  ))}
                </select>
                {cuentasTransferibles.length < 2 && (
                  <p className="form-hint">Necesitas al menos dos cuentas transferibles para mover dinero.</p>
                )}
              </>
            ) : (
              <>
                <div className="form-label-row">
                  <label htmlFor="movement-account">Cuenta</label>
                  <button className="text-button" type="button" onClick={() => onNavigate('cuentas')}>
                    Administrar <span aria-hidden="true">→</span>
                  </button>
                </div>
                {cuentas.length ? (
                  <select
                    id="movement-account"
                    className="form-text-input movement-account-select"
                    value={cuentaFinancieraId}
                    onChange={(event) => setCuentaFinancieraId(event.target.value)}
                    required
                  >
                    {cuentas.map((cuenta) => (
                      <option key={cuenta.id} value={cuenta.id}>
                        {cuenta.name} · {cuenta.type === 'CREDITO' ? 'Deuda' : cuenta.type === 'EFECTIVO' ? 'Efectivo' : cuenta.type === 'BANCO' ? 'Banco' : cuenta.type === 'DEBITO' ? 'Débito' : cuenta.type}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="no-categories">
                    <p>No hay cuentas disponibles.</p>
                    <button className="text-button" type="button" onClick={() => onNavigate('cuentas')}>
                      Añadir cuenta <span aria-hidden="true">→</span>
                    </button>
                  </div>
                )}

                <div className="form-label-row">
                  <label>Categoría</label>
                  <button className="text-button" type="button" onClick={() => onNavigate('categorias')}>
                    Administrar <span aria-hidden="true">→</span>
                  </button>
                </div>
                {cargando ? (
                  <div className="form-loading"><span className="loader" />Cargando categorías...</div>
                ) : catsFiltradas.length ? (
                  <div className="transaction-category-grid">
                    {catsFiltradas.map((categoria) => (
                      <button
                        key={categoria.id}
                        type="button"
                        className={`transaction-category ${categoriaSel === categoria.name ? 'is-selected' : ''}`}
                        onClick={() => setCategoriaSel(categoria.name)}
                        aria-pressed={categoriaSel === categoria.name}
                      >
                        <span>{categoria.icon || '🏷️'}</span>
                        <small>{categoria.name}</small>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="no-categories">
                    <span>◇</span>
                    <p>No hay categorías de {tipo === 'GASTO' ? 'gasto' : 'ingreso'} disponibles.</p>
                    <button className="text-button" type="button" onClick={() => onNavigate('categorias')}>
                      Crear categoría <span aria-hidden="true">→</span>
                    </button>
                  </div>
                )}
              </>
            )}

            <label htmlFor="movement-description">Detalle <span>(opcional)</span></label>
            <input
              id="movement-description"
              className="form-text-input"
              type="text"
              placeholder="Ej. Supermercado, salario, transporte..."
              maxLength={120}
              value={descripcion}
              onChange={(event) => setDescripcion(event.target.value)}
            />

            <button type="submit" className="button-primary form-submit" disabled={guardando || (!modoTransferencia && (cargando || !cuentas.length)) || (modoTransferencia && cuentasTransferibles.length < 2)}>
              {guardando
                ? <><span className="button-spinner" /> Guardando...</>
                : <><span aria-hidden="true">{editando ? '✓' : modoTransferencia ? '⇄' : '＋'}</span> {editando ? 'Guardar cambios' : modoTransferencia ? 'Registrar transferencia' : 'Guardar movimiento'}</>}
            </button>
            {editando && (
              <button type="button" className="button-secondary form-cancel-edit" onClick={() => { limpiarFormulario(); setModalVisible(false); }} disabled={guardando}>
                Cancelar edición
              </button>
            )}
          </form>
        </section>

        <aside className="transaction-tip">
          <div className="tip-icon">✦</div>
          <span className="panel-kicker">UN CONSEJO</span>
          <h3>Pequeños registros, grandes decisiones.</h3>
          <p>Agregar un detalle te ayuda a recordar en qué se fue el dinero cuando revises tu resumen.</p>
          <div className="tip-decoration">Nivia</div>
        </aside>
      </div>

      <section className="panel-card transaction-history">
        <div className="panel-heading">
          <div>
            <span className="panel-kicker">HISTORIAL · {movimientosFiltrados.length + transferenciasFiltradas.length} REGISTROS</span>
            <h2>Movimientos registrados</h2>
          </div>
          <button
            className="button-secondary"
            type="button"
            onClick={exportarCSV}
            disabled={!movimientosFiltrados.length && !transferenciasFiltradas.length}
          >
            ↓ Exportar CSV
          </button>
        </div>
        <div className="transaction-filters">
          <label className="transaction-search">
            <span>Buscar</span>
            <input
              type="search"
              value={busqueda}
              onChange={(event) => setBusqueda(event.target.value)}
              placeholder="Descripción, categoría o cuenta"
            />
          </label>
          <label>
            <span>Tipo</span>
            <select value={filtroTipo} onChange={(event) => setFiltroTipo(event.target.value)}>
              <option value="TODOS">Todos</option>
              <option value="INGRESO">Ingresos</option>
              <option value="GASTO">Gastos</option>
            </select>
          </label>
          <label>
            <span>Desde</span>
            <input type="date" value={fechaInicio} max={fechaFin || undefined} onChange={(event) => setFechaInicio(event.target.value)} />
          </label>
          <label>
            <span>Hasta</span>
            <input type="date" value={fechaFin} min={fechaInicio || undefined} onChange={(event) => setFechaFin(event.target.value)} />
          </label>
        </div>
        {cargandoMovimientos ? (
          <div className="form-loading"><span className="loader" />Cargando movimientos...</div>
        ) : movimientosFiltrados.length === 0 && transferenciasFiltradas.length === 0 ? (
          <div className="panel-empty"><span>↕</span><p>{movimientos.length ? 'No hay movimientos que coincidan con estos filtros.' : 'Aún no tienes movimientos registrados.'}</p></div>
        ) : (
          <div className="transaction-history-list">
            {historialOrdenado.map(({ tipo: tipoRegistro, registro }) => tipoRegistro === 'transferencia' ? (
              <article className="transaction-history-item transaction-transfer-item" key={`transfer-${registro.id}`}>
                <span className="transaction-history-icon transaction-transfer-icon" aria-hidden="true">⇄</span>
                <div className="transaction-history-details">
                  <strong>Transferencia</strong>
                  <span>{registro.fromFinancialAccount?.name || 'Origen'} → {registro.toFinancialAccount?.name || 'Destino'}</span>
                  <small>{registro.description || 'Sin detalle'}</small>
                  <small>{mostrarFechaMovimiento(registro.date)}</small>
                </div>
                <div className="transaction-history-actions">
                  <strong className="transaction-transfer-amount">{currency(registro.amount)}</strong>
                  <div>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => handleEditarTransferencia(registro)}
                      aria-label="Editar transferencia"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      className="text-button history-delete-button"
                      onClick={() => handleEliminarTransferencia(registro)}
                      disabled={eliminandoTransferenciaId === registro.id}
                      aria-label="Eliminar transferencia"
                    >
                      {eliminandoTransferenciaId === registro.id ? 'Eliminando...' : 'Eliminar'}
                    </button>
                  </div>
                </div>
              </article>
            ) : (
              <article className="transaction-history-item" key={registro.id}>
                <span className={`transaction-history-icon ${registro.type === 'INGRESO' ? 'history-income' : 'history-expense'}`}>
                  {registro.category?.icon || '🏷️'}
                </span>
                <div className="transaction-history-details">
                  <strong>{registro.category?.name || 'General'}</strong>
                  <span>{registro.description || 'Sin detalle'}</span>
                  {registro.financialAccount?.name && <small>{registro.financialAccount.name}</small>}
                  <small>{mostrarFechaMovimiento(registro.date)}</small>
                </div>
                <div className="transaction-history-actions">
                  <strong className={registro.type === 'INGRESO' ? 'amount-positive' : 'amount-negative'}>
                    {registro.type === 'INGRESO' ? '+' : '-'}{currency(registro.amount)}
                  </strong>
                  <div>
                    <button type="button" className="text-button" onClick={() => handleEditar(registro)} aria-label={`Editar movimiento ${registro.category?.name || ''}`}>
                      Editar
                    </button>
                    <button
                      type="button"
                      className="text-button history-delete-button"
                      onClick={() => handleEliminar(registro)}
                      disabled={eliminandoId === registro.id}
                      aria-label={`Eliminar movimiento ${registro.category?.name || ''}`}
                    >
                      {eliminandoId === registro.id ? 'Eliminando...' : 'Eliminar'}
                    </button>
                  </div>
                </div>
              </article>
            ))}
            {hayMasMovimientos && (
              <button
                type="button"
                className="button-secondary"
                onClick={cargarMasMovimientos}
                disabled={cargandoMasMovimientos}
                style={{ width: '100%', marginTop: 12 }}
              >
                {cargandoMasMovimientos ? 'Cargando...' : 'Cargar más movimientos'}
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
