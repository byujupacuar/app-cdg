import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity, 
  Modal, 
  Alert, 
  ActivityIndicator, 
  RefreshControl 
} from 'react-native';
import {
  actualizarCategoria,
  crearCategoria,
  eliminarCategoria,
  obtenerPresupuestos,
  obtenerCategorias,
  guardarPresupuesto
} from '../api';
import { useTheme } from '../theme';
import { formatCurrency } from '../currency';
import FormTextInput from '../components/FormTextInput';

export default function PresupuestosScreen({ token, currencyCode = 'USD' }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const moneda = (valor) => formatCurrency(valor, currencyCode);
  const [presupuestos, setPresupuestos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [categorias, setCategorias] = useState([]);
  const [loadingCategorias, setLoadingCategorias] = useState(false);
  const [tipoCategoria, setTipoCategoria] = useState('GASTO');
  const [modalCategoriaVisible, setModalCategoriaVisible] = useState(false);
  const [categoriaEditandoId, setCategoriaEditandoId] = useState(null);
  const [nombreCategoria, setNombreCategoria] = useState('');
  const [iconoCategoria, setIconoCategoria] = useState('🏷️');
  const [guardandoCategoria, setGuardandoCategoria] = useState(false);

  // Formulario de Presupuesto
  const [categoryId, setCategoryId] = useState(null);
  const [limitAmount, setLimitAmount] = useState('');
  const [period] = useState('MENSUAL');

  const cargarPresupuestos = useCallback(async () => {
    const res = await obtenerPresupuestos(token);
    if (res.exito) {
      setPresupuestos(res.presupuestos);
    } else {
      Alert.alert("Atención", res.mensaje || "No se pudieron cargar los presupuestos.");
    }
    setLoading(false);
    setRefreshing(false);
  }, [token]);

  useEffect(() => {
    Promise.resolve().then(cargarPresupuestos);
  }, [cargarPresupuestos]);

  const cargarCategorias = useCallback(async () => {
    setLoadingCategorias(true);
    const res = await obtenerCategorias(token);
    if (res.exito) {
      setCategorias(res.categorias || []);
    } else {
      Alert.alert('Error', res.mensaje || 'No se pudieron cargar las categorías.');
    }
    setLoadingCategorias(false);
  }, [token]);

  useEffect(() => {
    Promise.resolve().then(cargarCategorias);
  }, [cargarCategorias]);

  const abrirModalPresupuesto = async () => {
    setModalVisible(true);
    setCategoryId(null);
    await cargarCategorias();
  };

  const handleCrearPresupuesto = async () => {
    if (!categoryId || !limitAmount || parseFloat(limitAmount) <= 0) {
      Alert.alert("Datos incompletos", "Por favor selecciona una categoría de gasto e ingresa un monto límite mayor a cero.");
      return;
    }

    setGuardando(true);

    const res = await guardarPresupuesto({
      categoryId,
      limitAmount: parseFloat(limitAmount),
      period
    }, token);

    setGuardando(false);

    if (res.exito) {
      Alert.alert("¡Éxito! 🚀", "Presupuesto configurado.");
      setCategoryId(null);
      setLimitAmount('');
      setModalVisible(false);
      cargarPresupuestos();
    } else {
      Alert.alert("Error", res.mensaje);
    }
  };

  const categoriasGasto = categorias.filter((categoria) => categoria.type === 'GASTO');
  const categoriasPorTipo = categorias.filter((categoria) => categoria.type === tipoCategoria);

  const abrirModalCategoria = (categoria = null) => {
    setCategoriaEditandoId(categoria?.id || null);
    setNombreCategoria(categoria?.name || '');
    setIconoCategoria(categoria?.icon || '🏷️');
    setTipoCategoria(categoria?.type || tipoCategoria);
    setModalCategoriaVisible(true);
  };

  const cerrarModalCategoria = () => {
    setModalCategoriaVisible(false);
    setCategoriaEditandoId(null);
    setNombreCategoria('');
    setIconoCategoria('🏷️');
  };

  const guardarCategoria = async () => {
    if (!nombreCategoria.trim()) {
      Alert.alert('Campo incompleto', 'Escribe un nombre para la categoría.');
      return;
    }

    setGuardandoCategoria(true);
    const datos = {
      name: nombreCategoria.trim(),
      icon: iconoCategoria.trim() || '🏷️',
      type: tipoCategoria
    };
    const res = categoriaEditandoId
      ? await actualizarCategoria(categoriaEditandoId, datos, token)
      : await crearCategoria(datos, token);
    setGuardandoCategoria(false);

    if (!res.exito) {
      Alert.alert('Error', res.mensaje || 'No se pudo guardar la categoría.');
      return;
    }

    setCategorias((actuales) => categoriaEditandoId
      ? actuales.map((categoria) => categoria.id === categoriaEditandoId ? res.categoria : categoria)
      : [...actuales, res.categoria]);
    cerrarModalCategoria();
    Alert.alert('Guardado', categoriaEditandoId ? 'Categoría actualizada.' : 'Categoría creada.');
  };

  const confirmarEliminarCategoria = (categoria) => {
    Alert.alert(
      'Eliminar categoría',
      `¿Deseas eliminar "${categoria.name}"?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            const res = await eliminarCategoria(categoria.id, token);
            if (!res.exito) {
              Alert.alert('No se pudo eliminar', res.mensaje || 'Inténtalo de nuevo.');
              return;
            }
            setCategorias((actuales) => actuales.filter((item) => item.id !== categoria.id));
            Alert.alert('Eliminada', 'La categoría se eliminó correctamente.');
          }
        }
      ]
    );
  };

  const getSemaforoColor = (estado) => {
    switch (estado) {
      case 'ROJO': return colors.red;
      case 'AMARILLO': return colors.amber;
      case 'VERDE': default: return colors.green700;
    }
  };

  if (loading && !refreshing) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={colors.green700} />
        <Text style={styles.cargandoTexto}>Calculando consumo semafórico...</Text>
      </View>
    );
  }

  return (
    <View style={styles.mainContainer}>
      <ScrollView 
        style={styles.container}
        refreshControl={
          <RefreshControl 
            refreshing={refreshing} 
            onRefresh={() => { setRefreshing(true); cargarPresupuestos(); }} 
            colors={[colors.green700]}
          />
        }
      >
        <View style={styles.header}>
          <Text style={styles.titulo}>Presupuestos</Text>
          <Text style={styles.subtitulo}>Controla tus límites de gasto</Text>
        </View>

        <TouchableOpacity
          accessibilityRole="button"
          style={styles.addBudgetButton}
          onPress={abrirModalPresupuesto}
        >
          <Text style={styles.addBudgetButtonText}>Añadir presupuesto</Text>
        </TouchableOpacity>

        {presupuestos.length === 0 ? (
          <View style={styles.vacioCard}>
            <Text style={styles.vacioTexto}>No has configurado límites de gasto.</Text>
            <Text style={styles.vacioSubtexto}>Usa “Añadir presupuesto” para crear el primero.</Text>
          </View>
        ) : (
          presupuestos.map((item) => {
            const colorSemaforo = getSemaforoColor(item.estadoSemaforo);
            return (
              <View key={item.id} style={styles.cardPresupuesto}>
                <View style={styles.cardHeader}>
                  <Text style={styles.categoriaNombre}>{item.icono} {item.categoria}</Text>
                  <View style={[styles.badgeSemaforo, { backgroundColor: colorSemaforo }]}>
                    <Text style={styles.badgeTexto}>
                      {item.estadoSemaforo === 'ROJO' ? 'EXCEDIDO' : item.estadoSemaforo === 'AMARILLO' ? 'ALERTA' : 'OK'}
                    </Text>
                  </View>
                </View>

                {/* Barra de Progreso Semafórica */}
                <View style={styles.trackBar}>
                  <View style={[styles.fillBar, { width: `${Math.min(100, Number(item.percentage) || 0)}%`, backgroundColor: colorSemaforo }]} />
                </View>

                <View style={styles.cardFooter}>
                  <Text style={styles.montoDetalle}>
                    Gastado: <Text style={{ fontWeight: 'bold', color: colorSemaforo }}>{moneda(item.spentAmount)}</Text>
                  </Text>
                  <Text style={styles.montoDetalle}>
                    Límite: <Text style={{ fontWeight: 'bold', color: colors.ink }}>{moneda(item.limitAmount)}</Text>
                  </Text>
                </View>
              </View>
            );
          })
        )}

        <View style={styles.categoryManager}>
          <View style={styles.categoryManagerHeader}>
            <View style={styles.categoryManagerHeading}>
              <Text style={styles.categoryManagerTitle}>Categorías</Text>
              <Text style={styles.categoryManagerSubtitle}>Administra ingresos y gastos por separado.</Text>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              style={styles.categoryAddButton}
              onPress={() => abrirModalCategoria()}
            >
              <Text style={styles.categoryAddText}>+ Añadir</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.categoryTabs}>
            {[
              ['GASTO', 'Gastos'],
              ['INGRESO', 'Ingresos']
            ].map(([tipo, label]) => (
              <TouchableOpacity
                key={tipo}
                style={[styles.categoryTab, tipoCategoria === tipo && styles.categoryTabActive]}
                onPress={() => setTipoCategoria(tipo)}
                accessibilityRole="button"
                accessibilityState={{ selected: tipoCategoria === tipo }}
              >
                <Text style={[styles.categoryTabText, tipoCategoria === tipo && styles.categoryTabTextActive]}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {loadingCategorias ? (
            <ActivityIndicator size="small" color={colors.blue700} style={styles.loadingCategorias} />
          ) : categoriasPorTipo.length ? (
            categoriasPorTipo.map((categoria) => (
              <View key={categoria.id} style={styles.categoryManagerRow}>
                <Text style={styles.categoryManagerIcon}>{categoria.icon || '🏷️'}</Text>
                <Text style={styles.categoryManagerName} numberOfLines={1}>{categoria.name}</Text>
                <TouchableOpacity
                  style={styles.categoryAction}
                  onPress={() => abrirModalCategoria(categoria)}
                  accessibilityRole="button"
                  accessibilityLabel={`Editar ${categoria.name}`}
                >
                  <Text style={styles.categoryActionText}>Editar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.categoryAction, styles.categoryDeleteAction]}
                  onPress={() => confirmarEliminarCategoria(categoria)}
                  accessibilityRole="button"
                  accessibilityLabel={`Eliminar ${categoria.name}`}
                >
                  <Text style={[styles.categoryActionText, styles.categoryDeleteText]}>Borrar</Text>
                </TouchableOpacity>
              </View>
            ))
          ) : (
            <Text style={styles.categoriasVacias}>No hay categorías de {tipoCategoria === 'GASTO' ? 'gastos' : 'ingresos'}.</Text>
          )}
        </View>
      </ScrollView>

      {/* Modal Configurar Presupuesto */}
      <Modal visible={modalVisible} animationType="slide" transparent={true}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitulo}>Establecer Presupuesto</Text>

            <Text style={styles.label}>Categoría de gasto:</Text>
            {loadingCategorias ? (
              <ActivityIndicator size="small" color={colors.green700} style={styles.loadingCategorias} />
            ) : categoriasGasto.length === 0 ? (
              <Text style={styles.categoriasVacias}>
                No hay categorías de gasto. Crea una en la sección Categorías antes de establecer un presupuesto.
              </Text>
            ) : (
              <ScrollView style={styles.categoriasList} nestedScrollEnabled>
                {categoriasGasto.map((categoria) => (
                  <TouchableOpacity
                    key={categoria.id}
                    style={[
                      styles.categoriaOption,
                      categoryId === categoria.id && styles.categoriaOptionSeleccionada
                    ]}
                    onPress={() => setCategoryId(categoria.id)}
                  >
                    <Text style={styles.categoriaOptionTexto}>
                      {categoria.icon || '🏷️'} {categoria.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}

            <Text style={styles.label}>Monto Límite ({currencyCode}):</Text>
            <FormTextInput
              style={styles.input} 
              placeholder="0.00" 
              keyboardType="numeric" 
              value={limitAmount} 
              onChangeText={setLimitAmount} 
            />

            <TouchableOpacity 
              style={[styles.btnGuardar, guardando && { backgroundColor: colors.line }]}
              onPress={handleCrearPresupuesto}
              disabled={guardando}
            >
              {guardando ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.btnTexto}>Guardar Presupuesto</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity style={styles.btnCancelar} onPress={() => setModalVisible(false)}>
              <Text style={styles.txtCancelar}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={modalCategoriaVisible} animationType="slide" transparent onRequestClose={cerrarModalCategoria}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitulo}>{categoriaEditandoId ? 'Editar categoría' : 'Crear categoría'}</Text>
            <Text style={styles.label}>Tipo</Text>
            <View style={styles.categoryTabs}>
              {[
                ['GASTO', 'Gasto'],
                ['INGRESO', 'Ingreso']
              ].map(([tipo, label]) => (
                <TouchableOpacity
                  key={tipo}
                  style={[styles.categoryTab, tipoCategoria === tipo && styles.categoryTabActive]}
                  onPress={() => setTipoCategoria(tipo)}
                >
                  <Text style={[styles.categoryTabText, tipoCategoria === tipo && styles.categoryTabTextActive]}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>Nombre</Text>
            <FormTextInput style={styles.input} value={nombreCategoria} onChangeText={setNombreCategoria} placeholder="Ej. Servicios" maxLength={40} />
            <Text style={styles.label}>Ícono</Text>
            <FormTextInput style={styles.input} value={iconoCategoria} onChangeText={setIconoCategoria} placeholder="🏷️" maxLength={8} />
            <TouchableOpacity style={styles.btnGuardar} onPress={guardarCategoria} disabled={guardandoCategoria}>
              {guardandoCategoria
                ? <ActivityIndicator color={colors.white} />
                : <Text style={styles.btnTexto}>{categoriaEditandoId ? 'Guardar cambios' : 'Crear categoría'}</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={styles.btnCancelar} onPress={cerrarModalCategoria} disabled={guardandoCategoria}>
              <Text style={styles.txtCancelar}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (colors) => StyleSheet.create({
  mainContainer: { flex: 1, backgroundColor: colors.canvas },
  container: { flex: 1, paddingHorizontal: 18, paddingTop: 22 },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.canvas },
  cargandoTexto: { marginTop: 10, color: colors.muted, fontSize: 15 },
  header: { marginBottom: 18 },
  titulo: { fontSize: 26, fontWeight: '800', color: colors.ink, letterSpacing: -0.5 },
  subtitulo: { fontSize: 13, color: colors.muted, marginTop: 4 },
  cardPresupuesto: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 17, padding: 17, marginBottom: 12, elevation: 0 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  categoriaNombre: { fontSize: 17, fontWeight: '800', color: colors.ink },
  badgeSemaforo: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  badgeTexto: { color: '#ffffff', fontSize: 12, fontWeight: 'bold' },
  trackBar: { height: 7, backgroundColor: colors.blue50, borderRadius: 6, overflow: 'hidden', marginBottom: 12 },
  fillBar: { height: '100%', borderRadius: 6 },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between' },
  montoDetalle: { fontSize: 12, color: colors.muted },
  vacioCard: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, padding: 22, borderRadius: 14, alignItems: 'center', marginTop: 14 },
  vacioTexto: { color: colors.green950, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  vacioSubtexto: { color: colors.muted, fontSize: 13, textAlign: 'center', marginTop: 5 },
  addBudgetButton: { alignItems: 'center', backgroundColor: colors.blue700, borderRadius: 11, justifyContent: 'center', marginBottom: 14, minHeight: 46, paddingHorizontal: 14 },
  addBudgetButtonText: { color: colors.white, fontSize: 15, fontWeight: '800' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(23,37,84,0.28)', justifyContent: 'center', padding: 18 },
  modalContent: { backgroundColor: colors.white, borderRadius: 17, padding: 22, borderColor: colors.line, borderWidth: 1 },
  modalTitulo: { fontSize: 20, fontWeight: '700', color: colors.green950, marginBottom: 15 },
  label: { fontSize: 13, fontWeight: '700', color: colors.ink, marginBottom: 6 },
  categoriasList: { maxHeight: 150, marginBottom: 12 },
  categoriaOption: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 8, padding: 10, marginBottom: 6 },
  categoriaOptionSeleccionada: { backgroundColor: colors.green100, borderColor: colors.green700 },
  categoriaOptionTexto: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  categoryManager: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 16, marginBottom: 20, padding: 16 },
  categoryManagerHeader: { alignItems: 'flex-start', flexDirection: 'column', marginBottom: 12 },
  categoryManagerHeading: { minWidth: 0, width: '100%' },
  categoryManagerTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  categoryManagerSubtitle: { color: colors.muted, fontSize: 12, marginTop: 3 },
  categoryAddButton: { alignSelf: 'flex-start', backgroundColor: colors.blue50, borderRadius: 8, marginTop: 9, paddingHorizontal: 10, paddingVertical: 8 },
  categoryAddText: { color: colors.blue700, fontSize: 12, fontWeight: '800' },
  categoryTabs: { backgroundColor: colors.canvas, borderRadius: 9, flexDirection: 'row', marginBottom: 10, padding: 4 },
  categoryTab: { alignItems: 'center', borderRadius: 7, flex: 1, justifyContent: 'center', minHeight: 34 },
  categoryTabActive: { backgroundColor: colors.white, elevation: 1 },
  categoryTabText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  categoryTabTextActive: { color: colors.blue700 },
  categoryManagerRow: { alignItems: 'center', borderBottomColor: colors.line, borderBottomWidth: 1, flexDirection: 'row', gap: 7, minHeight: 45, paddingVertical: 5 },
  categoryManagerIcon: { fontSize: 18 },
  categoryManagerName: { color: colors.ink, flex: 1, fontSize: 13, fontWeight: '600' },
  categoryAction: { borderRadius: 7, paddingHorizontal: 8, paddingVertical: 7 },
  categoryActionText: { color: colors.blue700, fontSize: 11, fontWeight: '700' },
  categoryDeleteAction: { backgroundColor: colors.redSoft },
  categoryDeleteText: { color: colors.red },
  categoriasVacias: { backgroundColor: colors.green50, borderRadius: 10, padding: 12, color: colors.muted, marginBottom: 10, fontSize: 13 },
  loadingCategorias: { marginVertical: 15 },
  input: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 9, padding: 12, fontSize: 16, color: colors.ink, marginBottom: 12 },
  btnGuardar: { backgroundColor: colors.green800, padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 8 },
  btnTexto: { color: colors.white, fontWeight: '700', fontSize: 16 },
  btnCancelar: { padding: 10, alignItems: 'center', marginTop: 5 },
  txtCancelar: { color: colors.muted, fontSize: 13, fontWeight: '600' }
});