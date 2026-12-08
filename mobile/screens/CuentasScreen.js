import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  ajustarSaldoCuentaFinanciera,
  actualizarCuentaFinanciera,
  actualizarTransferencia,
  crearCuentaFinanciera,
  crearTransferencia,
  eliminarCuentaFinanciera,
  eliminarTransferencia,
  obtenerCuentasFinancieras,
  obtenerTransferencias
} from '../api';
import { useTheme } from '../theme';
import FormTextInput from '../components/FormTextInput';
import { formatCurrency } from '../currency';

const tipos = [
  { value: 'EFECTIVO', label: 'Efectivo' },
  { value: 'BANCO', label: 'Banco' },
  { value: 'DIGITAL', label: 'Billetera digital' },
  { value: 'DEBITO', label: 'Débito' },
  { value: 'CREDITO', label: 'Crédito' },
  { value: 'OTRO', label: 'Otro' }
];

const etiquetaTipo = (tipo) => tipos.find((item) => item.value === tipo)?.label || tipo;

export default function CuentasScreen({ token, currencyCode = 'USD' }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const moneda = (monto) => formatCurrency(monto, currencyCode);
  const [cuentas, setCuentas] = useState([]);
  const [transferencias, setTransferencias] = useState([]);
  const [totalDisponible, setTotalDisponible] = useState(0);
  const [tipo, setTipo] = useState('EFECTIVO');
  const [tipoPersonalizado, setTipoPersonalizado] = useState('');
  const [bancoVinculadoId, setBancoVinculadoId] = useState('');
  const [nombre, setNombre] = useState('');
  const [saldoInicial, setSaldoInicial] = useState('0');
  const [cuentaAjustando, setCuentaAjustando] = useState('');
  const [saldoAjustado, setSaldoAjustado] = useState('');
  const [cuentaEditando, setCuentaEditando] = useState('');
  const [nombreEditado, setNombreEditado] = useState('');
  const [tipoEditado, setTipoEditado] = useState('');
  const [origen, setOrigen] = useState('');
  const [destino, setDestino] = useState('');
  const [montoTransferencia, setMontoTransferencia] = useState('');
  const [detalleTransferencia, setDetalleTransferencia] = useState('');
  const [transferenciaEditando, setTransferenciaEditando] = useState('');
  const [origenEditado, setOrigenEditado] = useState('');
  const [destinoEditado, setDestinoEditado] = useState('');
  const [montoEditado, setMontoEditado] = useState('');
  const [detalleEditado, setDetalleEditado] = useState('');
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);

  const cargarDatos = useCallback(async () => {
    try {
      const [resumenResponse, historialResponse] = await Promise.all([
        obtenerCuentasFinancieras(token),
        obtenerTransferencias(token)
      ]);
      const resumen = resumenResponse || {};
      const historial = historialResponse || {};

      if (!resumen.exito) {
        Alert.alert('Error', resumen.mensaje || 'No se pudieron cargar las cuentas.');
        return;
      }

      setCuentas(resumen.cuentas || []);
      setTotalDisponible(resumen.totalDisponible || 0);

      if (!historial.exito) {
        Alert.alert('Error', historial.mensaje || 'No se pudieron cargar las transferencias.');
      } else {
        setTransferencias(historial.transferencias || []);
      }

      setBancoVinculadoId(resumen.cuentas?.find((cuenta) => cuenta.type === 'BANCO')?.id || '');
      const transferibles = (resumen.cuentas || []).filter((cuenta) => cuenta.type !== 'DEBITO');
      setOrigen(transferibles[0]?.id || '');
      setDestino(transferibles[1]?.id || '');
    } catch (error) {
      console.error('Error al cargar cuentas y transferencias:', error);
      Alert.alert('Error', 'No se pudieron cargar tus cuentas. Intenta nuevamente.');
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      let activa = true;
      setCargando(true);

      const cargarPantalla = async () => {
        try {
          await cargarDatos();
        } catch (error) {
          console.error('Error al refrescar la pantalla de cuentas:', error);
        } finally {
          if (activa) setCargando(false);
        }
      };

      cargarPantalla();
      return () => { activa = false; };
    }, [cargarDatos])
  );

  const handleCrearCuenta = async () => {
    try {
      const tipoCuenta = tipo === 'OTRO' ? tipoPersonalizado.trim() : tipo;
      if (!nombre.trim() || !tipoCuenta || !Number.isFinite(Number(saldoInicial)) || Number(saldoInicial) < 0) {
        Alert.alert('Datos inválidos', 'Ingresa el nombre, tipo y un saldo inicial válido.');
        return;
      }
      if (tipo === 'DEBITO' && !bancoVinculadoId) {
        Alert.alert('Cuenta bancaria requerida', 'Añade primero una cuenta bancaria para vincular la tarjeta de débito.');
        return;
      }

      setGuardando(true);
      const res = await crearCuentaFinanciera({
        name: nombre.trim(),
        type: tipoCuenta,
        initialBalance: tipo === 'DEBITO' ? 0 : Number(saldoInicial),
        ...(tipo === 'DEBITO' && { linkedFinancialAccountId: bancoVinculadoId })
      }, token);

      if (!res.exito) {
        Alert.alert('Error', res.mensaje);
        return;
      }

      setNombre('');
      setSaldoInicial('0');
      setTipoPersonalizado('');
      Alert.alert('Cuenta agregada', 'Ya puedes asociarla a tus movimientos.');
      await cargarDatos();
    } catch (error) {
      console.error('Error al crear la cuenta:', error);
      Alert.alert('Error', 'No se pudo guardar la cuenta. Intenta de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  const handleTransferencia = async () => {
    try {
      if (
        !origen
        || !destino
        || origen === destino
        || !Number.isFinite(Number(montoTransferencia))
        || Number(montoTransferencia) <= 0
      ) {
        Alert.alert('Datos inválidos', 'Elige dos cuentas distintas e ingresa un monto mayor a cero.');
        return;
      }

      setGuardando(true);
      const res = await crearTransferencia({
        fromFinancialAccountId: origen,
        toFinancialAccountId: destino,
        amount: Number(montoTransferencia),
        description: detalleTransferencia.trim()
      }, token);

      if (!res.exito) {
        Alert.alert('Error', res.mensaje);
        return;
      }

      setMontoTransferencia('');
      setDetalleTransferencia('');
      Alert.alert(
        res.pendiente ? 'Transferencia guardada offline' : 'Transferencia registrada',
        res.pendiente
          ? 'Los saldos se actualizaron en este dispositivo. Se sincronizará al recuperar la conexión.'
          : 'Se actualizaron los saldos sin cambiar los ingresos o gastos.'
      );
      await cargarDatos();
    } catch (error) {
      console.error('Error al registrar la transferencia:', error);
      Alert.alert('Error', 'No se pudo registrar la transferencia. Intenta de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  const iniciarEdicionTransferencia = (transferencia) => {
    setTransferenciaEditando(transferencia.id);
    setOrigenEditado(transferencia.fromFinancialAccountId);
    setDestinoEditado(transferencia.toFinancialAccountId);
    setMontoEditado(String(transferencia.amount));
    setDetalleEditado(transferencia.description || '');
  };

  const handleActualizarTransferencia = async () => {
    if (!origenEditado || !destinoEditado || origenEditado === destinoEditado || Number(montoEditado) <= 0) {
      Alert.alert('Datos inválidos', 'Elige dos cuentas distintas e ingresa un monto mayor a cero.');
      return;
    }
    setGuardando(true);
    const transferencia = transferencias.find((item) => item.id === transferenciaEditando);
    const res = await actualizarTransferencia(transferenciaEditando, {
      fromFinancialAccountId: origenEditado,
      toFinancialAccountId: destinoEditado,
      amount: Number(montoEditado),
      description: detalleEditado.trim(),
      date: transferencia?.date
    }, token);
    setGuardando(false);
    if (!res.exito) {
      Alert.alert('Error', res.mensaje);
      return;
    }
    setTransferenciaEditando('');
    Alert.alert(res.pendiente ? 'Transferencia actualizada offline' : 'Transferencia actualizada');
    await cargarDatos();
  };

  const handleEliminarTransferencia = async (transferencia) => {
    Alert.alert(
      'Eliminar transferencia',
      `¿Eliminar esta transferencia de ${moneda(transferencia.amount)}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            setGuardando(true);
            const res = await eliminarTransferencia(transferencia.id, token);
            setGuardando(false);
            if (!res.exito) {
              Alert.alert('Error', res.mensaje);
              return;
            }
            setTransferenciaEditando('');
            await cargarDatos();
            Alert.alert('Transferencia eliminada');
          }
        }
      ]
    );
  };

  const handleAjustarSaldo = async (cuenta) => {
    try {
      if (!Number.isFinite(Number(saldoAjustado)) || Number(saldoAjustado) < 0) {
        Alert.alert('Saldo inválido', 'Ingresa un monto válido igual o mayor a cero.');
        return;
      }

      setGuardando(true);
      const res = await ajustarSaldoCuentaFinanciera(cuenta.id, Number(saldoAjustado), token);

      if (!res.exito) {
        Alert.alert('Error', res.mensaje);
        return;
      }

      setCuentaAjustando('');
      setSaldoAjustado('');
      await cargarDatos();
    } catch (error) {
      console.error('Error al ajustar el saldo:', error);
      Alert.alert('Error', 'No se pudo ajustar el saldo. Intenta nuevamente.');
    } finally {
      setGuardando(false);
    }
  };

  const iniciarEdicion = (cuenta) => {
    setCuentaEditando(cuenta.id);
    setNombreEditado(cuenta.name);
    setTipoEditado(cuenta.type);
    setCuentaAjustando('');
  };

  const handleActualizarCuenta = async (cuenta) => {
    try {
      if (!nombreEditado.trim()) {
        Alert.alert('Nombre requerido', 'Ingresa un nombre para la cuenta.');
        return;
      }

      setGuardando(true);
      const res = await actualizarCuentaFinanciera(
        cuenta.id,
        { name: nombreEditado.trim(), type: tipoEditado },
        token
      );

      if (!res.exito) {
        Alert.alert('No se pudo actualizar', res.mensaje);
        return;
      }

      setCuentaEditando('');
      await cargarDatos();
    } catch (error) {
      console.error('Error al actualizar la cuenta:', error);
      Alert.alert('Error', 'No se pudo actualizar la cuenta. Intenta nuevamente.');
    } finally {
      setGuardando(false);
    }
  };

  const confirmarEliminacionCuenta = (cuenta) => {
    Alert.alert(
      'Eliminar cuenta',
      `¿Eliminar "${cuenta.name}"? Esta acción no se puede deshacer.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              setGuardando(true);
              const res = await eliminarCuentaFinanciera(cuenta.id, token);

              if (!res.exito) {
                Alert.alert('No se pudo eliminar', res.mensaje);
                return;
              }

              if (cuentaEditando === cuenta.id) setCuentaEditando('');
              await cargarDatos();
            } catch (error) {
              console.error('Error al eliminar la cuenta:', error);
              Alert.alert('Error', 'No se pudo eliminar la cuenta. Intenta nuevamente.');
            } finally {
              setGuardando(false);
            }
          }
        }
      ]
    );
  };

  const renderAccountChoices = (seleccionada, onSelect, excluida, soloBancos = false) => (
    <View style={styles.opcionesCuentas}>
      {cuentas.filter((cuenta) => cuenta.id !== excluida && cuenta.type !== 'DEBITO' && (!soloBancos || cuenta.type === 'BANCO')).map((cuenta) => (
        <TouchableOpacity
          key={cuenta.id}
          style={[styles.opcionCuenta, seleccionada === cuenta.id && styles.opcionCuentaActiva]}
          onPress={() => onSelect(cuenta.id)}
        >
          <Text style={[styles.opcionCuentaTexto, seleccionada === cuenta.id && styles.opcionCuentaTextoActivo]}>
            {cuenta.name}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={styles.keyboardContainer}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
    <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.titulo}>Cuentas</Text>
      <Text style={styles.intro}>Consulta tu patrimonio y administra tus fuentes de dinero.</Text>

      <View style={styles.netWorthCard}>
        <View style={styles.netWorthCopy}>
          <Text style={styles.netWorthLabel}>Patrimonio neto</Text>
          <Text style={styles.netWorthAmount}>{moneda(totalDisponible)}</Text>
        </View>
        <View style={styles.netWorthMeta}>
          <Text style={styles.netWorthSecondary}>Liquidez</Text>
          <Text style={styles.netWorthSecondaryValue}>{moneda(totalDisponible)}</Text>
        </View>
        <Text style={styles.netWorthIcon}>▣</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.tituloSeccion}>Mis cuentas</Text>
        {cargando ? (
          <ActivityIndicator color={colors.green700} />
        ) : cuentas.length === 0 ? (
          <Text style={styles.textoAyuda}>Todavía no has añadido ninguna cuenta.</Text>
        ) : cuentas.map((cuenta) => (
          <View key={cuenta.id}>
            <View style={styles.cuentaItem}>
              <View style={styles.encabezadoCuenta}>
                <View style={styles.infoCuenta}>
                  <Text style={styles.nombreCuenta}>{cuenta.name}</Text>
                  <Text style={styles.tipoCuenta}>
                    {cuenta.esDebitoVinculado ? `Débito · vinculada a ${cuenta.cuentaVinculada}` : etiquetaTipo(cuenta.type)}
                  </Text>
                </View>
                <Text style={[styles.saldoCuenta, cuenta.esCredito && styles.deuda]}>
                  {moneda(cuenta.esCredito ? cuenta.deuda : cuenta.saldo)}
                  {cuenta.esCredito ? ' deuda' : ''}
                </Text>
              </View>
              <View style={styles.accionesCuenta}>
                {!cuenta.esDebitoVinculado && (
                  <TouchableOpacity
                    style={styles.ajustarBoton}
                    onPress={() => {
                      setCuentaAjustando(cuenta.id);
                      setSaldoAjustado(String(cuenta.esCredito ? cuenta.deuda : cuenta.saldo));
                    }}
                  >
                    <Text style={styles.ajustarTexto}>Ajustar</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity style={styles.ajustarBoton} onPress={() => iniciarEdicion(cuenta)}>
                  <Text style={styles.ajustarTexto}>Editar</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.ajustarBoton} onPress={() => confirmarEliminacionCuenta(cuenta)}>
                  <Text style={styles.eliminarTexto}>Eliminar</Text>
                </TouchableOpacity>
              </View>
            </View>
            {cuentaEditando === cuenta.id && (
              <View style={styles.ajusteSaldo}>
                <Text style={styles.label}>Nombre</Text>
                <FormTextInput style={styles.input} value={nombreEditado} onChangeText={setNombreEditado} maxLength={60} />
                <Text style={styles.label}>Tipo</Text>
                {cuenta.type === 'DEBITO' ? (
                  <Text style={styles.textoAyuda}>El tipo de una tarjeta de débito vinculada no se puede cambiar.</Text>
                ) : (
                  <View style={styles.opcionesCuentas}>
                    {[...tipos.filter((item) => item.value !== 'DEBITO'), ...(tipos.some((item) => item.value === cuenta.type) ? [] : [{ value: cuenta.type, label: etiquetaTipo(cuenta.type) }])].map((item) => (
                      <TouchableOpacity
                        key={item.value}
                        style={[styles.opcionCuenta, tipoEditado === item.value && styles.opcionCuentaActiva]}
                        onPress={() => setTipoEditado(item.value)}
                      >
                        <Text style={[styles.opcionCuentaTexto, tipoEditado === item.value && styles.opcionCuentaTextoActivo]}>{item.label}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
                <View style={styles.botonesAjuste}>
                  <TouchableOpacity style={styles.boton} onPress={() => handleActualizarCuenta(cuenta)} disabled={guardando}>
                    <Text style={styles.botonTexto}>Guardar cambios</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setCuentaEditando('')}>
                    <Text style={styles.ajustarTexto}>Cancelar</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
            {cuentaAjustando === cuenta.id && (
              <View style={styles.ajusteSaldo}>
                <Text style={styles.label}>{cuenta.esCredito ? 'Deuda actual' : 'Saldo actual'} ({currencyCode})</Text>
                <Text style={styles.textoAyuda}>El ajuste no modifica tus movimientos anteriores.</Text>
                <FormTextInput style={styles.input} value={saldoAjustado} onChangeText={setSaldoAjustado} keyboardType="decimal-pad" />
                <View style={styles.botonesAjuste}>
                  <TouchableOpacity style={styles.boton} onPress={() => handleAjustarSaldo(cuenta)} disabled={guardando}>
                    <Text style={styles.botonTexto}>Guardar saldo</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setCuentaAjustando('')}>
                    <Text style={styles.ajustarTexto}>Cancelar</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.tituloSeccion}>Añadir cuenta</Text>
        <Text style={styles.label}>Nombre</Text>
        <FormTextInput style={styles.input} value={nombre} onChangeText={setNombre} placeholder="Ej. Banco principal" maxLength={60} />
        <Text style={styles.label}>Tipo</Text>
        <View style={styles.opcionesCuentas}>
          {tipos.map((item) => (
            <TouchableOpacity
              key={item.value}
              style={[styles.opcionCuenta, tipo === item.value && styles.opcionCuentaActiva]}
              onPress={() => setTipo(item.value)}
            >
              <Text style={[styles.opcionCuentaTexto, tipo === item.value && styles.opcionCuentaTextoActivo]}>{item.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {tipo === 'OTRO' && (
          <>
            <Text style={styles.label}>Tipo personalizado</Text>
            <FormTextInput style={styles.input} value={tipoPersonalizado} onChangeText={setTipoPersonalizado} placeholder="Ej. Billetera digital" maxLength={30} />
            <Text style={styles.textoAyuda}>Puedes añadir billeteras digitales u otras cuentas.</Text>
          </>
        )}
        {tipo === 'DEBITO' ? (
          cuentas.some((cuenta) => cuenta.type === 'BANCO') ? (
            <>
              <Text style={styles.label}>Cuenta bancaria vinculada</Text>
              {renderAccountChoices(bancoVinculadoId, setBancoVinculadoId, null, true)}
              <Text style={styles.textoAyuda}>La tarjeta usa el saldo del banco y no se suma dos veces.</Text>
            </>
          ) : <Text style={styles.textoAyuda}>Primero añade una cuenta bancaria para vincular la tarjeta.</Text>
        ) : (
          <>
            <Text style={styles.label}>{tipo === 'CREDITO' ? 'Deuda actual al añadirla' : 'Saldo actual al añadirla'} ({currencyCode})</Text>
            <FormTextInput style={styles.input} value={saldoInicial} onChangeText={setSaldoInicial} keyboardType="decimal-pad" />
            <Text style={styles.textoAyuda}>
              {tipo === 'CREDITO'
                ? 'Escribe cuánto debes hoy. Las compras aumentan la deuda y los pagos la reducen.'
                : 'Escribe cuánto dinero tienes hoy en esta cuenta.'}
            </Text>
          </>
        )}
        <TouchableOpacity style={styles.boton} onPress={handleCrearCuenta} disabled={guardando || (tipo === 'DEBITO' && !bancoVinculadoId)}>
          {guardando ? <ActivityIndicator color={colors.white} /> : <Text style={styles.botonTexto}>Añadir cuenta</Text>}
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.tituloSeccion}>Transferir entre cuentas</Text>
        {cuentas.filter((cuenta) => cuenta.type !== 'DEBITO').length < 2 ? (
          <Text style={styles.textoAyuda}>Añade al menos dos cuentas para transferir dinero.</Text>
        ) : (
          <>
            <Text style={styles.label}>Desde</Text>
            {renderAccountChoices(origen, (id) => {
              setOrigen(id);
              if (id === destino) setDestino(cuentas.find((cuenta) => cuenta.id !== id && cuenta.type !== 'DEBITO')?.id || '');
            })}
            <Text style={styles.label}>Hacia</Text>
            {renderAccountChoices(destino, setDestino, origen)}
            <Text style={styles.label}>Monto</Text>
            <FormTextInput style={styles.input} value={montoTransferencia} onChangeText={setMontoTransferencia} keyboardType="decimal-pad" placeholder="0.00" />
            <Text style={styles.label}>Detalle (opcional)</Text>
            <FormTextInput style={styles.input} value={detalleTransferencia} onChangeText={setDetalleTransferencia} maxLength={120} placeholder="Ej. Retiro de efectivo" />
            <Text style={styles.textoAyuda}>No se contará como ingreso ni gasto.</Text>
            <TouchableOpacity style={styles.boton} onPress={handleTransferencia} disabled={guardando}>
              {guardando ? <ActivityIndicator color={colors.white} /> : <Text style={styles.botonTexto}>Registrar transferencia</Text>}
            </TouchableOpacity>
          </>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.tituloSeccion}>Transferencias recientes</Text>
        {transferencias.length === 0 ? (
          <Text style={styles.textoAyuda}>Todavía no hay transferencias.</Text>
        ) : transferencias.map((transferencia) => (
          <View key={transferencia.id} style={styles.filaCuenta}>
            <View style={styles.infoCuenta}>
              <Text style={styles.nombreCuenta}>{transferencia.fromFinancialAccount.name} → {transferencia.toFinancialAccount.name}</Text>
              <Text style={styles.tipoCuenta}>
                {transferencia.pending
                  ? `Pendiente de sincronización · ${transferencia.description || new Date(transferencia.date).toLocaleDateString()}`
                  : transferencia.description || new Date(transferencia.date).toLocaleDateString()}
              </Text>
            </View>
            <View>
              <Text style={styles.saldoTransferencia}>{moneda(transferencia.amount)}</Text>
              <View style={styles.opcionesCuentas}>
                <TouchableOpacity style={styles.botonEditarCuenta} onPress={() => iniciarEdicionTransferencia(transferencia)}>
                  <Text style={styles.textoAyuda}>Editar</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.botonEliminarCuenta} onPress={() => handleEliminarTransferencia(transferencia)}>
                  <Text style={styles.botonEliminarTexto}>Eliminar</Text>
                </TouchableOpacity>
              </View>
            </View>
            {transferenciaEditando === transferencia.id && (
              <View style={styles.transferenciaEditForm}>
                <Text style={styles.label}>Desde</Text>
                {renderAccountChoices(origenEditado, setOrigenEditado, destinoEditado)}
                <Text style={styles.label}>Hacia</Text>
                {renderAccountChoices(destinoEditado, setDestinoEditado, origenEditado)}
                <Text style={styles.label}>Monto</Text>
                <FormTextInput style={styles.input} value={montoEditado} onChangeText={setMontoEditado} keyboardType="decimal-pad" />
                <Text style={styles.label}>Detalle</Text>
                <FormTextInput style={styles.input} value={detalleEditado} onChangeText={setDetalleEditado} maxLength={120} />
                <TouchableOpacity style={styles.boton} onPress={handleActualizarTransferencia} disabled={guardando}>
                  <Text style={styles.botonTexto}>{guardando ? 'Guardando...' : 'Guardar cambios'}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setTransferenciaEditando('')}>
                  <Text style={styles.textoAyuda}>Cancelar</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        ))}
      </View>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors) => StyleSheet.create({
  keyboardContainer: { flex: 1 },
  container: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: 18, paddingTop: 22, paddingBottom: 32 },
  titulo: { color: colors.ink, fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  intro: { color: colors.ink, fontSize: 14, lineHeight: 20, marginTop: 5, marginBottom: 15 },
  resumenRow: { flexDirection: 'row', gap: 9, marginBottom: 12 },
  resumenCard: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 15, flex: 1, padding: 14 },
  resumenLabel: { color: colors.ink, fontSize: 12, fontWeight: '600' },
  resumenMonto: { color: colors.blue700, fontSize: 19, fontWeight: '800', marginTop: 5 },
  netWorthCard: { backgroundColor: colors.blue700, borderRadius: 17, padding: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  netWorthCopy: { flex: 1 },
  netWorthLabel: { color: colors.blue100, fontSize: 12, fontWeight: '600' },
  netWorthAmount: { color: colors.white, fontSize: 26, fontWeight: '800', marginTop: 5 },
  netWorthMeta: { alignItems: 'flex-end', marginLeft: 12 },
  netWorthSecondary: { color: colors.blue100, fontSize: 11, fontWeight: '600' },
  netWorthSecondaryValue: { color: colors.white, fontSize: 14, fontWeight: '700', marginTop: 2 },
  netWorthIcon: { color: 'rgba(255,255,255,0.8)', fontSize: 31, marginLeft: 10 },
  deuda: { color: colors.red },
  card: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 17, marginBottom: 12, padding: 16 },
  tituloSeccion: { color: colors.ink, fontSize: 18, fontWeight: '800', marginBottom: 10 },
  filaCuenta: { alignItems: 'center', borderBottomColor: colors.line, borderBottomWidth: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingVertical: 10 },
  cuentaItem: { backgroundColor: colors.canvas, borderColor: colors.line, borderRadius: 12, borderWidth: 1, marginBottom: 9, padding: 12 },
  encabezadoCuenta: { alignItems: 'flex-start', flexDirection: 'row', gap: 8 },
  accionesCuenta: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-start', marginTop: 10 },
  infoCuenta: { flex: 1 },
  nombreCuenta: { color: colors.ink, flexShrink: 1, fontSize: 15, fontWeight: '700', lineHeight: 20 },
  tipoCuenta: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 3 },
  saldoCuenta: { color: colors.blue700, flexShrink: 1, fontSize: 14, fontWeight: '700', maxWidth: '48%', textAlign: 'right' },
  saldoTransferencia: { color: colors.blue700, fontSize: 14, fontWeight: '700' },
  ajustarBoton: { backgroundColor: colors.white, borderColor: colors.line, borderRadius: 8, borderWidth: 1, minHeight: 34, justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 6 },
  ajustarTexto: { color: colors.blue700, fontSize: 12, fontWeight: '700' },
  eliminarTexto: { color: colors.red, fontSize: 12, fontWeight: '700' },
  ajusteSaldo: { borderBottomColor: colors.line, borderBottomWidth: 1, paddingBottom: 11 },
  botonesAjuste: { alignItems: 'center', flexDirection: 'row', gap: 14 },
  label: { color: colors.ink, fontSize: 13, fontWeight: '700', marginBottom: 6, marginTop: 7 },
  input: { backgroundColor: colors.white, borderColor: colors.line, borderRadius: 9, borderWidth: 1, color: colors.ink, fontSize: 15, marginBottom: 7, paddingHorizontal: 11, paddingVertical: 10 },
  textoAyuda: { color: colors.muted, fontSize: 12, lineHeight: 18, marginBottom: 8 },
  opcionesCuentas: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 5 },
  opcionCuenta: { backgroundColor: colors.canvas, borderColor: colors.line, borderRadius: 8, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 8 },
  opcionCuentaActiva: { backgroundColor: colors.blue50, borderColor: colors.blue700 },
  opcionCuentaTexto: { color: colors.ink, fontSize: 12, fontWeight: '600' },
  opcionCuentaTextoActivo: { color: colors.blue700 },
  boton: { alignItems: 'center', backgroundColor: colors.blue700, borderRadius: 11, marginTop: 7, padding: 12 },
  botonTexto: { color: colors.white, fontSize: 13, fontWeight: '700' },
  botonEditarCuenta: { backgroundColor: colors.white, borderColor: colors.line, borderRadius: 8, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 5 },
  botonEliminarCuenta: { backgroundColor: colors.white, borderColor: colors.red, borderRadius: 8, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 5 },
  botonEliminarTexto: { color: colors.red, fontSize: 12, fontWeight: '700' },
  transferenciaEditForm: { borderTopColor: colors.line, borderTopWidth: 1, marginTop: 8, paddingTop: 8, width: '100%' }
});
