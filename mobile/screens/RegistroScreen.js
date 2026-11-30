import React, { useMemo, useState, useCallback, useRef } from 'react';
import { 
  View, Text, StyleSheet, TouchableOpacity,
  ScrollView, Alert, ActivityIndicator, KeyboardAvoidingView, Platform, Share, Modal
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import DateTimePicker from '@react-native-community/datetimepicker';
import {
  obtenerCategorias,
  obtenerCuentasFinancieras,
  guardarMovimientoReal,
  obtenerMovimientosReal,
  obtenerAnalisisReal,
  obtenerTransferencias,
  actualizarMovimientoReal,
  eliminarMovimientoReal,
  crearTransferencia
} from '../api';
import { useTheme } from '../theme';
import { formatCurrency } from '../currency';
import FormTextInput from '../components/FormTextInput';

const fechaActualLocal = () => {
  const hoy = new Date();
  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
};

const fechaDesdeIso = (value) => {
  const [year, month, day] = String(value || fechaActualLocal()).slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day);
};

const fechaAFormatoIso = (date) => (
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
);

const mostrarFechaMovimiento = (value, options) => {
  if (!value) return '';
  const [year, month, day] = String(value).slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('es', options);
};

function SelectorFechaMovimiento({ value, onChange }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [visible, setVisible] = useState(false);
  const [fechaTemporal, setFechaTemporal] = useState(() => fechaDesdeIso(value));

  const abrirCalendario = () => {
    setFechaTemporal(fechaDesdeIso(value));
    setVisible(true);
  };
  const cambiarFecha = (event, date) => {
    if (Platform.OS !== 'ios') {
      setVisible(false);
      if (event.type === 'set' && date) onChange(fechaAFormatoIso(date));
      return;
    }
    if (date) setFechaTemporal(date);
  };

  return (
    <>
      <TouchableOpacity
        style={styles.fechaInput}
        onPress={abrirCalendario}
        accessibilityRole="button"
        accessibilityLabel="Fecha del movimiento"
      >
        <Text style={styles.fechaTexto}>{mostrarFechaMovimiento(value)}</Text>
        <Text style={styles.fechaIcono}>▦</Text>
      </TouchableOpacity>
      {Platform.OS === 'ios' ? (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}>
          <View style={styles.fechaModalOverlay}>
            <View style={styles.fechaPickerCard}>
              <DateTimePicker
                value={fechaTemporal}
                mode="date"
                display="spinner"
                onChange={cambiarFecha}
                locale="es"
              />
              <View style={styles.fechaPickerActions}>
                <TouchableOpacity style={styles.fechaCancelar} onPress={() => setVisible(false)}>
                  <Text style={styles.fechaCancelarTexto}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.fechaConfirmar}
                  onPress={() => {
                    onChange(fechaAFormatoIso(fechaTemporal));
                    setVisible(false);
                  }}
                >
                  <Text style={styles.fechaConfirmarTexto}>Aceptar</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      ) : visible ? (
        <DateTimePicker value={fechaTemporal} mode="date" display="default" onChange={cambiarFecha} />
      ) : null}
    </>
  );
}

export default function RegistroScreen({ token, navigation, route, currencyCode = 'USD' }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const moneda = (valor) => formatCurrency(valor, currencyCode);
  const scrollRef = useRef(null);
  const [tipo, setTipo] = useState('GASTO'); // 'GASTO' | 'INGRESO'
  const [modoTransferencia, setModoTransferencia] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [filtroTipo, setFiltroTipo] = useState('TODOS');
  const [filtroCuenta, setFiltroCuenta] = useState(null);
  const [monto, setMonto] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [fechaMovimiento, setFechaMovimiento] = useState(fechaActualLocal);
  const [categoriaSeleccionada, setCategoriaSeleccionada] = useState(null);
  
  const [categorias, setCategorias] = useState([]);
  const [cuentas, setCuentas] = useState([]);
  const [transferencias, setTransferencias] = useState([]);
  const [cuentaFinancieraId, setCuentaFinancieraId] = useState(null);
  const [cuentaOrigenId, setCuentaOrigenId] = useState(null);
  const [cuentaDestinoId, setCuentaDestinoId] = useState(null);
  const [loadingCats, setLoadingCats] = useState(true);
  const [movimientos, setMovimientos] = useState([]);
  const [resumenMes, setResumenMes] = useState(null);
  const [loadingMovimientos, setLoadingMovimientos] = useState(true);
  const [loadingMasMovimientos, setLoadingMasMovimientos] = useState(false);
  const [paginaMovimientos, setPaginaMovimientos] = useState(1);
  const [hayMasMovimientos, setHayMasMovimientos] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [editandoId, setEditandoId] = useState(null);
  const [eliminandoId, setEliminandoId] = useState(null);

  const cargarMovimientos = useCallback(async (activa = () => true) => {
    const res = await obtenerMovimientosReal(token, {
      page: 1,
      limit: 50,
      type: filtroTipo,
      search: busqueda,
      financialAccountId: filtroCuenta
    });
    if (!activa()) return;

    if (res.exito) {
      setMovimientos(res.movimientos);
      setPaginaMovimientos(1);
      setHayMasMovimientos(Boolean(res.paginacion?.hasNext));
    } else {
      Alert.alert("Error", res.mensaje || "No se pudieron cargar los movimientos.");
    }

    setLoadingMovimientos(false);
  }, [token, filtroTipo, busqueda, filtroCuenta]);

  const cargarBalanceMes = useCallback(async (activa = () => true) => {
    const hoy = fechaActualLocal();
    const res = await obtenerAnalisisReal(token, {
      dateFrom: `${hoy.slice(0, 7)}-01`,
      dateTo: hoy
    });
    if (!activa()) return;
    if (res.exito) {
      setResumenMes(res.datos.resumen);
    } else {
      Alert.alert("Error", res.mensaje || "No se pudo consultar el balance del mes.");
    }
  }, [token]);

  const cargarMasMovimientos = useCallback(async () => {
    if (!hayMasMovimientos || loadingMasMovimientos) return;
    setLoadingMasMovimientos(true);
    try {
      const res = await obtenerMovimientosReal(token, {
        page: paginaMovimientos + 1,
        limit: 50,
        type: filtroTipo,
        search: busqueda,
        financialAccountId: filtroCuenta
      });
      if (res.exito) {
        setMovimientos((actuales) => [...actuales, ...(res.movimientos || [])]);
        setPaginaMovimientos((actual) => actual + 1);
        setHayMasMovimientos(Boolean(res.paginacion?.hasNext));
      }
    } finally {
      setLoadingMasMovimientos(false);
    }
  }, [token, filtroTipo, busqueda, filtroCuenta, paginaMovimientos, hayMasMovimientos, loadingMasMovimientos]);

  useFocusEffect(
    useCallback(() => {
      let activa = true;
      if (route?.params?.abrirNuevo) {
        setShowForm(true);
        if (route.params.tipoInicial) setTipo(route.params.tipoInicial);
        navigation.setParams({ abrirNuevo: false, tipoInicial: undefined });
      }
      setLoadingCats(true);
      setLoadingMovimientos(true);

      const cargarCategorias = async () => {
        const res = await obtenerCategorias(token);
        if (!activa) return;

        if (res.exito) {
          setCategorias(res.categorias);
          const categoriasTipo = res.categorias.filter(categoria => categoria.type === tipo);
          setCategoriaSeleccionada(actual =>
            categoriasTipo.some(categoria => categoria.name === actual)
              ? actual
              : categoriasTipo[0]?.name || null
          );
        } else {
          Alert.alert("Error", res.mensaje || "No se pudieron cargar las categorías desde la base de datos.");
        }

        setLoadingCats(false);
      };

      const cargarCuentas = async () => {
        const res = await obtenerCuentasFinancieras(token);
        if (!activa) return;
        if (res.exito) {
          const cuentasDisponibles = res.cuentas || [];
          const transferibles = cuentasDisponibles.filter((cuenta) => cuenta.type !== 'DEBITO');
          const origenInicial = transferibles[0]?.id || null;
          setCuentas(cuentasDisponibles);
          setCuentaFinancieraId((actual) =>
            cuentasDisponibles.some((cuenta) => cuenta.id === actual)
              ? actual
              : cuentasDisponibles[0]?.id || null
          );
          setCuentaOrigenId(origenInicial);
          setCuentaDestinoId((actual) => transferibles.some((cuenta) => cuenta.id === actual && cuenta.id !== origenInicial)
            ? actual
            : transferibles.find((cuenta) => cuenta.id !== origenInicial)?.id || null);
        } else {
          Alert.alert("Error", res.mensaje || "No se pudieron cargar las cuentas.");
        }
      };

      const cargarTransferencias = async () => {
        const res = await obtenerTransferencias(token, { completo: true });
        if (!activa) return;
        if (res.exito) {
          setTransferencias(res.transferencias || []);
        } else {
          Alert.alert("Error", res.mensaje || "No se pudieron cargar las transferencias para exportar.");
        }
      };

      cargarCategorias();
      cargarCuentas();
      cargarTransferencias();
      cargarMovimientos(() => activa);
      cargarBalanceMes(() => activa);
      return () => {
        activa = false;
      };
    }, [token, tipo, route, navigation, cargarMovimientos, cargarBalanceMes])
  );

  const limpiarFormulario = () => {
    setMonto('');
    setDescripcion('');
    setFechaMovimiento(fechaActualLocal());
    setEditandoId(null);
    setModoTransferencia(false);
  };

  const handleEditar = (movimiento) => {
    setShowForm(true);
    setModoTransferencia(false);
    setEditandoId(movimiento.id);
    setMonto(String(movimiento.amount));
    setDescripcion(movimiento.description === 'Sin detalle' ? '' : movimiento.description || '');
    setFechaMovimiento(String(movimiento.date || '').slice(0, 10) || fechaActualLocal());
    setTipo(movimiento.type);
    setCategoriaSeleccionada(movimiento.category?.name || null);
    setCuentaFinancieraId(movimiento.financialAccountId || null);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const handleGuardar = async () => {
    if (modoTransferencia) {
      if (!monto || parseFloat(monto) <= 0) {
        Alert.alert('Monto inválido', 'Ingresa un monto mayor a cero.');
        return;
      }
      if (!cuentaOrigenId || !cuentaDestinoId || cuentaOrigenId === cuentaDestinoId) {
        Alert.alert('Cuentas inválidas', 'Selecciona cuentas de origen y destino diferentes.');
        return;
      }

      setGuardando(true);
      const res = await crearTransferencia({
        amount: Number(monto),
        fromFinancialAccountId: cuentaOrigenId,
        toFinancialAccountId: cuentaDestinoId,
        description: descripcion.trim(),
        date: fechaMovimiento
      }, token);
      setGuardando(false);

      if (!res.exito) {
        Alert.alert('No se pudo transferir', res.mensaje || 'Inténtalo de nuevo.');
        return;
      }
      if (!res.transferencia) {
        Alert.alert('Error', 'La transferencia se guardó, pero no se pudo mostrar en el historial.');
        return;
      }

      setTransferencias((actuales) => [
        res.transferencia,
        ...actuales.filter((item) => item.id !== res.transferencia?.id)
      ]);
      const cuentasActualizadas = await obtenerCuentasFinancieras(token);
      if (cuentasActualizadas.exito) setCuentas(cuentasActualizadas.cuentas || []);
      Alert.alert(
        'Transferencia registrada',
        res.pendiente
          ? 'Se guardó en este dispositivo y se sincronizará cuando vuelva la conexión.'
          : 'El dinero se movió entre tus cuentas.'
      );
      limpiarFormulario();
      setShowForm(false);
      return;
    }

    if (!monto || parseFloat(monto) <= 0) {
      Alert.alert("Monto inválido", "Por favor ingresa un monto mayor a cero.");
      return;
    }

    if (!categoriaSeleccionada) {
      Alert.alert("Selecciona categoría", "Debes elegir o crear una categoría primero.");
      return;
    }
    if (!cuentaFinancieraId) {
      Alert.alert("Selecciona una cuenta", "Añade una cuenta antes de registrar el movimiento.");
      return;
    }
    setGuardando(true);

    const datosMovimiento = {
      amount: parseFloat(monto),
      type: tipo,
      categoryName: categoriaSeleccionada,
      financialAccountId: cuentaFinancieraId,
      description: descripcion || 'Sin detalle',
      date: fechaMovimiento
    };
    const res = editandoId
      ? await actualizarMovimientoReal(editandoId, datosMovimiento, token)
      : await guardarMovimientoReal(datosMovimiento, token);

    setGuardando(false);

    if (res.exito) {
      Alert.alert(
        "¡Éxito! 🚀",
        res.sincronizado
          ? (editandoId ? "Movimiento actualizado." : `${tipo === 'GASTO' ? 'Gasto' : 'Ingreso'} guardado.`)
          : "Movimiento guardado en este dispositivo. Se sincronizará cuando vuelva la conexión."
      );
      limpiarFormulario();
      setShowForm(false);
      cargarMovimientos();
      cargarBalanceMes();
    } else {
      Alert.alert(editandoId ? "Error al actualizar" : "Error al guardar", res.mensaje);
    }
  };

  const confirmarEliminacion = (movimiento) => {
    Alert.alert(
      "Eliminar movimiento",
      "¿Deseas eliminar este registro? Esta acción no se puede deshacer.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Eliminar",
          style: "destructive",
          onPress: async () => {
            setEliminandoId(movimiento.id);
            const res = await eliminarMovimientoReal(movimiento.id, token);
            setEliminandoId(null);

            if (!res.exito) {
              Alert.alert("Error al eliminar", res.mensaje);
              return;
            }

            setMovimientos(actuales => actuales.filter(item => item.id !== movimiento.id));
            cargarBalanceMes();
            if (editandoId === movimiento.id) limpiarFormulario();
            Alert.alert(
              "Eliminado",
              res.sincronizado
                ? "El movimiento ha sido eliminado."
                : "El movimiento se eliminó en este dispositivo y se sincronizará cuando vuelva la conexión."
            );
          }
        }
      ]
    );
  };

  // Filtrar categorías según el tipo seleccionado (GASTO o INGRESO)
  const categoriasFiltradas = categorias.filter(c => c.type === tipo);
  const cuentasTransferibles = cuentas.filter((cuenta) => cuenta.type !== 'DEBITO');
  const movimientosFiltrados = movimientos
    .filter((movimiento) => filtroTipo === 'TODOS' || movimiento.type === filtroTipo)
    .filter((movimiento) => !filtroCuenta || movimiento.financialAccountId === filtroCuenta || movimiento.financialAccount?.id === filtroCuenta)
    .filter((movimiento) => {
      const consulta = busqueda.trim().toLocaleLowerCase();
      if (!consulta) return true;
      return [
        movimiento.description,
        movimiento.category?.name,
        movimiento.financialAccount?.name,
        movimiento.type
      ].some((valor) => String(valor || '').toLocaleLowerCase().includes(consulta));
    });
  const fechaActual = new Date();
  const balancePeriodo = Number(resumenMes?.balanceTotal) || 0;
  const ingresosPeriodo = Number(resumenMes?.totalIngresos) || 0;
  const gastosPeriodo = Number(resumenMes?.totalGastos) || 0;
  const transferenciasFiltradas = transferencias
    .filter((item) => filtroTipo === 'TODOS')
    .filter((item) => !filtroCuenta
      || item.fromFinancialAccount?.id === filtroCuenta
      || item.toFinancialAccount?.id === filtroCuenta)
    .filter((item) => {
      const consulta = busqueda.trim().toLocaleLowerCase();
      if (!consulta) return true;
      return [
        item.description,
        item.fromFinancialAccount?.name,
        item.toFinancialAccount?.name,
        'transferencia'
      ].some((valor) => String(valor || '').toLocaleLowerCase().includes(consulta));
    });
  const itemsHistorico = [
    ...movimientosFiltrados.map((item) => ({ tipo: 'MOVIMIENTO', id: item.id, item })),
    ...transferenciasFiltradas.map((item) => ({ tipo: 'TRANSFERENCIA', id: item.id, item }))
  ].sort((a, b) => new Date(b.item.date || 0).getTime() - new Date(a.item.date || 0).getTime());
  const exportarCsv = async () => {
    const escapar = (valor) => {
      const texto = String(valor ?? '');
      const seguro = /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
      return `"${seguro.replace(/"/g, '""')}"`;
    };
    const filasDatos = [
      ...movimientosFiltrados.map((item) => [
        item.date ? new Date(item.date).toISOString().slice(0, 10) : '',
        item.type,
        item.category?.name,
        item.description,
        item.financialAccount?.name,
        '',
        '',
        Number(item.amount || 0).toFixed(2)
      ]),
      ...transferenciasFiltradas.map((item) => [
          item.date ? new Date(item.date).toISOString().slice(0, 10) : '',
          'Transferencia',
          '',
          item.description || 'Sin detalle',
          '',
          item.fromFinancialAccount?.name || '',
          item.toFinancialAccount?.name || '',
          Number(item.amount || 0).toFixed(2)
        ])
    ].sort((a, b) => b[0].localeCompare(a[0]));
    const filas = [
      ['Fecha', 'Tipo', 'Categoría', 'Detalle', 'Cuenta', 'Cuenta de origen', 'Cuenta de destino', 'Monto'],
      ...filasDatos
    ];
    try {
      await Share.share({
        title: 'Exportar movimientos Nivia',
        message: filas.map((fila) => fila.map(escapar).join(',')).join('\n')
      });
    } catch {
      Alert.alert('No se pudo exportar', 'Intenta compartir el archivo de nuevo.');
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.keyboardContainer}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
    <ScrollView
      ref={scrollRef}
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.listHeader}>
        <View>
          <Text style={styles.titulo}>Movimientos</Text>
          <Text style={styles.subtitulo}>Ingresos, gastos y transferencias</Text>
        </View>
        <TouchableOpacity style={styles.nuevoButton} onPress={() => { limpiarFormulario(); setShowForm(true); }}>
          <Text style={styles.nuevoButtonText}>+ Nuevo</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.periodCard}>
        <Text style={styles.periodLabel}>Balance de {fechaActual.toLocaleDateString('es', { month: 'long' })}</Text>
        <Text style={styles.periodAmount}>
          {resumenMes
            ? `${balancePeriodo < 0 ? '−' : ''}${moneda(Math.abs(balancePeriodo))}`
            : '—'}
        </Text>
        {resumenMes ? (
          <View style={styles.periodTotals}>
            <Text style={styles.periodIncome}>↑ {moneda(ingresosPeriodo)} ingresos</Text>
            <Text style={styles.periodExpense}>↓ {moneda(gastosPeriodo)} gastos</Text>
          </View>
        ) : (
          <Text style={styles.periodIncome}>Balance mensual no disponible</Text>
        )}
      </View>

      <FormTextInput
        style={styles.searchInput}
        value={busqueda}
        onChangeText={setBusqueda}
        placeholder="Buscar por detalle, categoría o cuenta"
        placeholderTextColor={colors.placeholder}
        accessibilityLabel="Buscar movimientos"
      />
      <View style={styles.filtersRow}>
        {['TODOS', 'GASTO', 'INGRESO'].map((item) => (
          <TouchableOpacity key={item} onPress={() => setFiltroTipo(item)} style={[styles.filterChip, filtroTipo === item && styles.filterChipActive]}>
            <Text style={[styles.filterText, filtroTipo === item && styles.filterTextActive]}>{item === 'TODOS' ? 'Todos' : item === 'GASTO' ? 'Gastos' : 'Ingresos'}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity onPress={exportarCsv} style={styles.exportButton}>
          <Text style={styles.exportText}>↓ CSV</Text>
        </TouchableOpacity>
      </View>
      {cuentas.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.accountFilters}>
          <TouchableOpacity onPress={() => setFiltroCuenta(null)} style={[styles.filterChip, !filtroCuenta && styles.filterChipActive]}>
            <Text style={[styles.filterText, !filtroCuenta && styles.filterTextActive]}>Todas las cuentas</Text>
          </TouchableOpacity>
          {cuentas.map((cuenta) => (
            <TouchableOpacity key={cuenta.id} onPress={() => setFiltroCuenta(cuenta.id)} style={[styles.filterChip, filtroCuenta === cuenta.id && styles.filterChipActive]}>
              <Text style={[styles.filterText, filtroCuenta === cuenta.id && styles.filterTextActive]}>{cuenta.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {showForm && (
      <Modal visible transparent animationType="fade" onRequestClose={() => { limpiarFormulario(); setShowForm(false); }}>
        <KeyboardAvoidingView style={styles.formModalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView
            style={styles.formCard}
            contentContainerStyle={styles.formCardContent}
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
            showsVerticalScrollIndicator
          >
      <View>
        <Text style={styles.formTitle}>{editandoId ? 'Editar movimiento' : modoTransferencia ? 'Nueva transferencia' : 'Nuevo movimiento'}</Text>
        <TouchableOpacity onPress={() => { limpiarFormulario(); setShowForm(false); }}><Text style={styles.linkCuenta}>Cerrar</Text></TouchableOpacity>
      </View>
      {/* Selector de movimiento o transferencia */}
      <View style={styles.tipoRow}>
        <TouchableOpacity 
          style={[styles.btnTipo, !modoTransferencia && tipo === 'GASTO' && styles.btnGastoActivo]}
          onPress={() => { setModoTransferencia(false); setTipo('GASTO'); }}
          disabled={Boolean(editandoId)}
        >
          <Text style={[styles.txtTipo, !modoTransferencia && tipo === 'GASTO' && styles.txtActivo]}>Gasto</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={[styles.btnTipo, !modoTransferencia && tipo === 'INGRESO' && styles.btnIngresoActivo]}
          onPress={() => { setModoTransferencia(false); setTipo('INGRESO'); }}
          disabled={Boolean(editandoId)}
        >
          <Text style={[styles.txtTipo, !modoTransferencia && tipo === 'INGRESO' && styles.txtActivo]}>Ingreso</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.btnTipo, modoTransferencia && styles.btnTransferenciaActivo]}
          onPress={() => setModoTransferencia(true)}
          disabled={Boolean(editandoId)}
        >
          <Text style={[styles.txtTipo, modoTransferencia && styles.txtActivo]}>Transferir</Text>
        </TouchableOpacity>
      </View>

      {/* Input de Monto */}
      <Text style={styles.label}>Monto ({currencyCode}):</Text>
      <FormTextInput
        style={styles.inputMonto} 
        placeholder="0.00" 
        keyboardType="numeric" 
        value={monto} 
        onChangeText={setMonto} 
      />

      <Text style={styles.label}>Fecha</Text>
      <SelectorFechaMovimiento value={fechaMovimiento} onChange={setFechaMovimiento} />

      {modoTransferencia ? (
        cuentasTransferibles.length < 2 ? (
          <View style={styles.vacioBox}>
            <Text style={styles.vacioTxt}>Necesitas al menos dos cuentas que permitan transferencias.</Text>
          </View>
        ) : (
          <>
            <Text style={styles.label}>Cuenta de origen</Text>
            <ScrollView horizontal style={styles.categoriasScroll} contentContainerStyle={styles.categoriasRow} showsHorizontalScrollIndicator={false}>
              {cuentasTransferibles.map((cuenta) => (
                <TouchableOpacity
                  key={cuenta.id}
                  style={[styles.catCard, cuentaOrigenId === cuenta.id && styles.catCardSeleccionada]}
                  onPress={() => {
                    setCuentaOrigenId(cuenta.id);
                    if (cuentaDestinoId === cuenta.id) {
                      setCuentaDestinoId(cuentasTransferibles.find((item) => item.id !== cuenta.id)?.id || null);
                    }
                  }}
                >
                  <Text style={[styles.catName, cuentaOrigenId === cuenta.id && styles.txtBlanco]}>{cuenta.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={styles.label}>Cuenta de destino</Text>
            <ScrollView horizontal style={styles.categoriasScroll} contentContainerStyle={styles.categoriasRow} showsHorizontalScrollIndicator={false}>
              {cuentasTransferibles.filter((cuenta) => cuenta.id !== cuentaOrigenId).map((cuenta) => (
                <TouchableOpacity
                  key={cuenta.id}
                  style={[styles.catCard, cuentaDestinoId === cuenta.id && styles.catCardSeleccionada]}
                  onPress={() => setCuentaDestinoId(cuenta.id)}
                >
                  <Text style={[styles.catName, cuentaDestinoId === cuenta.id && styles.txtBlanco]}>{cuenta.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </>
        )
      ) : (
      <>
      <View style={styles.etiquetaCuenta}>
        <Text style={styles.label}>Cuenta</Text>
        <TouchableOpacity onPress={() => { setShowForm(false); navigation.navigate('Ajustes'); }}>
          <Text style={styles.linkCuenta}>Añadir</Text>
        </TouchableOpacity>
      </View>
      {cuentas.length === 0 ? (
        <TouchableOpacity style={styles.vacioBox} onPress={() => { setShowForm(false); navigation.navigate('Ajustes'); }}>
          <Text style={styles.vacioTxt}>Añade una cuenta para registrar de dónde viene o a dónde va el dinero.</Text>
        </TouchableOpacity>
      ) : (
        <ScrollView
          horizontal
          style={styles.categoriasScroll}
          contentContainerStyle={styles.categoriasRow}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {cuentas.map((cuenta) => (
            <TouchableOpacity
              key={cuenta.id}
              style={[styles.catCard, cuentaFinancieraId === cuenta.id && styles.catCardSeleccionada]}
              onPress={() => setCuentaFinancieraId(cuenta.id)}
            >
              <Text style={[styles.catName, cuentaFinancieraId === cuenta.id && styles.txtBlanco]}>{cuenta.name}</Text>
              <Text style={[styles.tipoCuenta, cuentaFinancieraId === cuenta.id && styles.txtBlanco]}>
                {cuenta.type === 'CREDITO' ? 'Crédito' : cuenta.type === 'EFECTIVO' ? 'Efectivo' : cuenta.type === 'BANCO' ? 'Banco' : cuenta.type === 'DEBITO' ? 'Débito' : cuenta.type}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {/* Selector de Categorías Dinámicas */}
      <Text style={styles.label}>Categoría</Text>
      {loadingCats ? (
        <ActivityIndicator size="small" color={colors.green700} style={{ marginVertical: 15 }} />
      ) : categoriasFiltradas.length === 0 ? (
        <View style={styles.vacioBox}>
          <Text style={styles.vacioTxt}>
            No hay categorías de {tipo.toLowerCase()} creadas. Ve a la sección Categorías para agregar una.
          </Text>
        </View>
      ) : (
        <ScrollView
          horizontal
          style={styles.categoriasScroll}
          contentContainerStyle={styles.categoriasRow}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {categoriasFiltradas.map((cat) => {
            const esSeleccionada = categoriaSeleccionada === cat.name;
            return (
              <TouchableOpacity 
                key={cat.id} 
                style={[styles.catCard, esSeleccionada && styles.catCardSeleccionada]} 
                onPress={() => setCategoriaSeleccionada(cat.name)}
              >
                <Text style={styles.catIcon}>{cat.icon}</Text>
                <Text style={[styles.catName, esSeleccionada && styles.txtBlanco]}>{cat.name}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}
      </>
      )}

      {/* Detalle / Descripción */}
      <Text style={styles.label}>Detalle <Text style={styles.labelOptional}>(opcional)</Text></Text>
      <FormTextInput
        style={styles.inputDetalle} 
        placeholder="Ej. Almuerzo trabajo, Pago sueldo..." 
        value={descripcion} 
        onChangeText={setDescripcion} 
      />

      {/* Botón Guardar */}
      <TouchableOpacity 
        style={[styles.btnGuardar, guardando && { backgroundColor: colors.line }]}
        onPress={handleGuardar}
        disabled={guardando || (modoTransferencia && cuentasTransferibles.length < 2)}
      >
        {guardando ? (
          <ActivityIndicator color="#ffffff" />
        ) : (
          <Text style={styles.btnTexto}>
            {editandoId ? 'Guardar Cambios' : modoTransferencia ? 'Registrar Transferencia' : 'Guardar Movimiento'}
          </Text>
        )}
      </TouchableOpacity>

      {editandoId && (
        <TouchableOpacity style={styles.btnCancelarEdicion} onPress={limpiarFormulario}>
          <Text style={styles.btnCancelarTexto}>Cancelar edición</Text>
        </TouchableOpacity>
      )}
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
      )}

      <View style={styles.historial}>
        <Text style={styles.tituloHistorial}>Historial · {itemsHistorico.length}</Text>
        {loadingMovimientos ? (
          <ActivityIndicator size="small" color={colors.green700} style={{ marginVertical: 15 }} />
        ) : movimientos.length === 0 && transferenciasFiltradas.length === 0 ? (
          <Text style={styles.vacioTxt}>Todavía no tienes movimientos registrados.</Text>
        ) : itemsHistorico.length === 0 ? (
          <Text style={styles.vacioTxt}>No hay movimientos que coincidan con estos filtros.</Text>
        ) : (
          itemsHistorico.map((entrada, index) => {
            const { item } = entrada;
            const fechaGrupo = item.date
              ? mostrarFechaMovimiento(item.date, { weekday: 'long', day: 'numeric', month: 'long' })
              : 'Sin fecha';
            const fechaAnterior = index > 0 && itemsHistorico[index - 1].item.date
              ? mostrarFechaMovimiento(itemsHistorico[index - 1].item.date, { weekday: 'long', day: 'numeric', month: 'long' })
              : null;
            return (
            <React.Fragment key={`${entrada.tipo}-${entrada.id}`}>
            {fechaGrupo !== fechaAnterior && <Text style={styles.dateHeading}>{fechaGrupo}</Text>}
            {entrada.tipo === 'TRANSFERENCIA' ? (
              <View style={styles.movimientoCard}>
                <View style={styles.movimientoDetalle}>
                  <Text style={styles.movimientoCategoria}>⇄ Transferencia</Text>
                  <Text style={styles.movimientoDescripcion}>
                    {item.fromFinancialAccount?.name || 'Origen'} → {item.toFinancialAccount?.name || 'Destino'}
                  </Text>
                  <Text style={styles.movimientoFecha}>
                    {item.description || 'Sin detalle'} · {mostrarFechaMovimiento(item.date)}
                  </Text>
                </View>
                <Text style={[styles.movimientoMonto, styles.transferenciaMonto]}>{moneda(item.amount)}</Text>
              </View>
            ) : (
            <View style={styles.movimientoCard}>
              <View style={styles.movimientoDetalle}>
                <Text style={styles.movimientoCategoria}>
                  {item.category?.icon || '🏷️'} {item.category?.name || 'General'}
                </Text>
                <Text style={styles.movimientoDescripcion}>
                  {item.description || 'Sin detalle'}
                </Text>
                <Text style={styles.movimientoFecha}>
                  {item.financialAccount?.name ? `${item.financialAccount.name} · ` : ''}
                  {mostrarFechaMovimiento(item.date)}
                </Text>
              </View>
              <View style={styles.movimientoAcciones}>
                <Text style={[
                  styles.movimientoMonto,
                  { color: item.type === 'INGRESO' ? colors.green700 : colors.red }
                ]}>
                  {item.type === 'INGRESO' ? '+' : '-'}{moneda(item.amount)}
                </Text>
                <View style={styles.botonesMovimiento}>
                  <TouchableOpacity
                    style={styles.btnEditar}
                    onPress={() => handleEditar(item)}
                    accessibilityRole="button"
                    accessibilityLabel={`Editar movimiento de ${item.category?.name || 'categoría general'}`}
                  >
                    <Text style={styles.btnEditarTexto}>Editar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.btnEliminar}
                    onPress={() => confirmarEliminacion(item)}
                    disabled={eliminandoId === item.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Eliminar movimiento de ${item.category?.name || 'categoría general'}`}
                  >
                    {eliminandoId === item.id
                      ? <ActivityIndicator size="small" color={colors.red} />
                      : <Text style={styles.btnEliminarTexto}>Eliminar</Text>}
                  </TouchableOpacity>
                </View>
              </View>
            </View>
            )}
            </React.Fragment>
          )})
        )}
        {hayMasMovimientos && (
          <TouchableOpacity
            style={styles.loadMoreButton}
            onPress={cargarMasMovimientos}
            disabled={loadingMasMovimientos}
          >
            {loadingMasMovimientos
              ? <ActivityIndicator size="small" color={colors.green700} />
              : <Text style={styles.loadMoreText}>Cargar más movimientos</Text>}
          </TouchableOpacity>
        )}
      </View>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors) => StyleSheet.create({
  keyboardContainer: { flex: 1, backgroundColor: colors.canvas },
  container: { flex: 1 },
  content: { padding: 18, paddingTop: 22, paddingBottom: 32 },
  listHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 17 },
  titulo: { fontSize: 26, fontWeight: '800', color: colors.ink, letterSpacing: -0.5 },
  subtitulo: { color: colors.muted, fontSize: 12, marginTop: 4 },
  nuevoButton: { borderRadius: 11, backgroundColor: colors.blue700, paddingHorizontal: 13, paddingVertical: 10 },
  nuevoButtonText: { color: colors.white, fontSize: 12, fontWeight: '800' },
  periodCard: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 17, padding: 16, marginBottom: 14 },
  periodLabel: { color: colors.muted, fontSize: 12 },
  periodAmount: { color: colors.ink, fontSize: 29, fontWeight: '800', marginTop: 5 },
  periodTotals: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  periodIncome: { color: colors.emerald700, fontSize: 12, fontWeight: '700' },
  periodExpense: { color: colors.red, fontSize: 12, fontWeight: '700' },
  searchInput: { height: 44, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 13, color: colors.ink, fontSize: 13, marginBottom: 10 },
  filtersRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 9 },
  filterChip: { paddingVertical: 8, paddingHorizontal: 11, borderRadius: 10, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, marginRight: 6 },
  filterChipActive: { backgroundColor: colors.blue50, borderColor: colors.blue100 },
  filterText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  filterTextActive: { color: colors.blue700 },
  exportButton: { marginLeft: 'auto', paddingVertical: 8, paddingHorizontal: 10 },
  exportText: { color: colors.blue700, fontSize: 12, fontWeight: '800' },
  accountFilters: { flexGrow: 0, marginBottom: 12 },
  formModalOverlay: { flex: 1, justifyContent: 'center', backgroundColor: 'rgba(15,23,42,0.42)', padding: 12 },
  formCard: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 18, maxHeight: '92%', width: '100%', alignSelf: 'center' },
  formCardContent: { padding: 15, paddingBottom: 24 },
  formHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  formTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  tipoRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 18, backgroundColor: colors.green50, borderRadius: 11, padding: 4 },
  btnTipo: { flex: 1, padding: 11, borderRadius: 8, backgroundColor: 'transparent', alignItems: 'center', marginHorizontal: 2 },
  btnGastoActivo: { backgroundColor: colors.white, elevation: 1 },
  btnIngresoActivo: { backgroundColor: colors.white, elevation: 1 },
  btnTransferenciaActivo: { backgroundColor: colors.blue50, elevation: 1 },
  txtTipo: { fontSize: 15, fontWeight: '700', color: colors.muted },
  txtActivo: { color: colors.blue700 },
  label: { fontSize: 13, fontWeight: '700', color: colors.ink, marginBottom: 7, marginTop: 10 },
  fechaInput: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.white, borderColor: colors.inputBorder, borderWidth: 1, borderRadius: 10, paddingHorizontal: 13, marginBottom: 8 },
  fechaTexto: { color: colors.ink, fontSize: 16 },
  fechaIcono: { color: colors.blue700, fontSize: 19 },
  fechaModalOverlay: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: 'rgba(0,0,0,0.35)' },
  fechaPickerCard: { backgroundColor: colors.white, borderRadius: 16, padding: 12 },
  fechaPickerActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 8 },
  fechaCancelar: { paddingVertical: 11, paddingHorizontal: 14 },
  fechaCancelarTexto: { color: colors.muted, fontWeight: '700' },
  fechaConfirmar: { backgroundColor: colors.blue700, paddingVertical: 11, paddingHorizontal: 18, borderRadius: 9 },
  fechaConfirmarTexto: { color: colors.white, fontWeight: '700' },
  etiquetaCuenta: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  linkCuenta: { color: colors.green800, fontSize: 12, fontWeight: '700', marginBottom: 7 },
  tipoCuenta: { color: colors.muted, fontSize: 12, marginTop: 3 },
  labelOptional: { color: colors.muted, fontWeight: '400' },
  inputMonto: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 26, fontWeight: '700', color: colors.ink },
  categoriasScroll: { flexGrow: 0, marginVertical: 3 },
  categoriasRow: { paddingVertical: 4 },
  catCard: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, alignItems: 'center', marginRight: 8 },
  catCardSeleccionada: { backgroundColor: colors.blue50, borderColor: colors.blue600 },
  catIcon: { fontSize: 19, marginBottom: 2 },
  catName: { fontSize: 12, fontWeight: '700', color: colors.ink },
  vacioBox: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, padding: 14, borderRadius: 10, marginVertical: 8, alignItems: 'center' },
  vacioTxt: { color: colors.muted, fontSize: 13, textAlign: 'center' },
  inputDetalle: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 10, padding: 13, fontSize: 16, color: colors.ink, marginBottom: 17 },
  btnGuardar: { backgroundColor: colors.blue700, padding: 15, borderRadius: 10, alignItems: 'center', marginBottom: 20 },
  btnTexto: { color: colors.white, fontSize: 16, fontWeight: '700' },
  btnCancelarEdicion: { alignItems: 'center', padding: 12, marginTop: -14, marginBottom: 16 },
  btnCancelarTexto: { color: colors.muted, fontSize: 15, fontWeight: '600' },
  historial: { marginTop: 8 },
  tituloHistorial: { fontSize: 18, fontWeight: '800', color: colors.ink, marginBottom: 12 },
  loadMoreButton: { alignItems: 'center', borderColor: colors.line, borderRadius: 10, borderWidth: 1, justifyContent: 'center', marginTop: 4, minHeight: 43, backgroundColor: colors.white },
  loadMoreText: { color: colors.green700, fontSize: 13, fontWeight: '800' },
  dateHeading: { color: colors.muted, fontSize: 12, fontWeight: '800', textTransform: 'capitalize', marginTop: 9, marginBottom: 8 },
  movimientoCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 12, padding: 13, marginBottom: 9 },
  movimientoDetalle: { flex: 1, marginRight: 8 },
  movimientoCategoria: { fontSize: 15, fontWeight: '700', color: colors.ink },
  movimientoDescripcion: { fontSize: 12, color: colors.muted, marginTop: 3 },
  movimientoFecha: { fontSize: 12, color: colors.muted, marginTop: 4 },
  movimientoAcciones: { alignItems: 'flex-end', flexShrink: 1, maxWidth: '42%' },
  movimientoMonto: { fontSize: 15, fontWeight: '700', marginBottom: 7, textAlign: 'right', flexWrap: 'wrap' },
  transferenciaMonto: { color: colors.blue700, alignSelf: 'center', marginBottom: 0 },
  botonesMovimiento: { flexDirection: 'row', alignItems: 'center' },
  btnEditar: { paddingHorizontal: 9, paddingVertical: 6, backgroundColor: colors.blue50, borderRadius: 7, marginRight: 6 },
  btnEditarTexto: { color: colors.blue700, fontSize: 12, fontWeight: '700' },
  btnEliminar: { minWidth: 54, alignItems: 'center', paddingHorizontal: 7, paddingVertical: 6, backgroundColor: colors.redSoft, borderRadius: 7 },
  btnEliminarTexto: { color: colors.red, fontSize: 12, fontWeight: '700' }
});