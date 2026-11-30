import React, { useEffect, useState } from 'react';
import { createNavigationContainerRef, DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { ActivityIndicator, Alert, Image, Modal, Text, TouchableOpacity, useColorScheme, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import NetInfo from '@react-native-community/netinfo';
import { darkColors, ThemeContext, colors as lightColors, useTheme } from './theme';
import { clearSession, getPendingMutationCount, loadSession, saveSession } from './database/offlineStore';
import { actualizarMonedaCuenta, obtenerMiCuenta, prepararDatosOffline, sincronizarPendientes } from './api';

// Importación de Pantallas
import AuthScreen from './screens/AuthScreen';
import DashboardScreen from './screens/DashboardScreen';
import RegistroScreen from './screens/RegistroScreen';
import AnalysisScreen from './screens/AnalysisScreen';
import PresupuestosScreen from './screens/PresupuestosScreen';
import PrestamosScreen from './screens/PrestamosScreen';
import ParejaScreen from './screens/ParejaScreen';
import CategoriasScreen from './screens/CategoriasScreen';
import CuentasScreen from './screens/CuentasScreen';
import PerfilScreen from './screens/PerfilScreen';

const Tab = createBottomTabNavigator();
const navigationRef = createNavigationContainerRef();
const THEME_PREFERENCE_KEY = 'nivia_theme_preference';

function ThemeProvider({ children }) {
  const systemTheme = useColorScheme();
  const [themePreference, setThemePreference] = useState('system');

  useEffect(() => {
    let active = true;
    SecureStore.getItemAsync(THEME_PREFERENCE_KEY)
      .then((preference) => {
        if (active && ['system', 'light', 'dark'].includes(preference)) {
          setThemePreference(preference);
        }
      })
      .catch((error) => console.error('No se pudo cargar la preferencia del tema:', error));
    return () => { active = false; };
  }, []);

  const onThemePreferenceChange = async (preference) => {
    try {
      await SecureStore.setItemAsync(THEME_PREFERENCE_KEY, preference);
      setThemePreference(preference);
      return { exito: true };
    } catch (error) {
      console.error('No se pudo guardar la preferencia del tema:', error);
      return { exito: false, mensaje: 'No se pudo guardar el tema seleccionado.' };
    }
  };

  const isDark = themePreference === 'dark' || (themePreference === 'system' && systemTheme === 'dark');
  return (
    <ThemeContext.Provider value={{
      colors: isDark ? darkColors : lightColors,
      isDark,
      themePreference,
      onThemePreferenceChange
    }}>
      {children}
    </ThemeContext.Provider>
  );
}

function AppContent() {
  const { colors, isDark, themePreference, onThemePreferenceChange } = useTheme();
  const insets = useSafeAreaInsets();
  const [token, setToken] = useState(null);
  const [usuario, setUsuario] = useState(null);
  const [restaurandoSesion, setRestaurandoSesion] = useState(true);
  const [conexionDisponible, setConexionDisponible] = useState(null);
  const [cambiosPendientes, setCambiosPendientes] = useState(0);
  const [menuVisible, setMenuVisible] = useState(false);
  const [pantallaExtra, setPantallaExtra] = useState(null);
  const [currencyCode, setCurrencyCode] = useState('USD');

  useEffect(() => {
    if (!token) return undefined;
    let activa = true;
    obtenerMiCuenta(token).then((res) => {
      if (activa && res.exito) setCurrencyCode(res.datos?.currency || 'USD');
    });
    return () => { activa = false; };
  }, [token]);

  const guardarMoneda = async (currency) => {
    const res = await actualizarMonedaCuenta(currency, token);
    if (!res.exito) return res;
    setCurrencyCode(res.currency);
    return res;
  };

  useEffect(() => {
    let activa = true;
    loadSession()
      .then((sesion) => {
        if (!activa || !sesion) return;
        setToken(sesion.token);
        setUsuario(sesion.user);
      })
      .catch((error) => {
        console.error('No se pudo restaurar la sesión local:', error);
      })
      .finally(() => {
        if (activa) setRestaurandoSesion(false);
      });
    return () => { activa = false; };
  }, []);

  useEffect(() => {
    if (!token) return undefined;
    let activa = true;
    const actualizarPendientes = async () => {
      try {
        const pendientes = await getPendingMutationCount();
        if (activa) setCambiosPendientes(pendientes);
      } catch (error) {
        console.error('No se pudo consultar la cola offline:', error);
      }
    };
    const sincronizarYActualizar = async () => {
      try {
        await sincronizarPendientes(token);
        await prepararDatosOffline(token);
        await actualizarPendientes();
      } catch (error) {
        console.error('No se pudo completar la sincronización offline:', error);
      }
    };
    actualizarPendientes();
    const quitarListener = NetInfo.addEventListener((estado) => {
      const disponible = estado.isConnected === true && estado.isInternetReachable !== false;
      setConexionDisponible(disponible);
      if (disponible) sincronizarYActualizar();
    });
    const intervaloEstado = setInterval(actualizarPendientes, 5000);
    const intervaloSincronizacion = setInterval(async () => {
      try {
        if (await getPendingMutationCount() === 0) return;
        const estado = await NetInfo.fetch();
        if (estado.isConnected === true && estado.isInternetReachable !== false) {
          await sincronizarYActualizar();
        }
      } catch (error) {
        console.error('No se pudo reintentar la sincronización offline:', error);
      }
    }, 30000);
    return () => {
      activa = false;
      clearInterval(intervaloEstado);
      clearInterval(intervaloSincronizacion);
      quitarListener();
    };
  }, [token]);

  const handleLoginSuccess = async (newToken, user) => {
    try {
      await saveSession(newToken, user);
    } catch (error) {
      console.error('No se pudo persistir la sesión para uso offline:', error);
      Alert.alert(
        'Modo offline no disponible',
        'La sesión inició, pero no pudo guardarse de forma segura en este dispositivo.'
      );
    }
    setMenuVisible(false);
    setPantallaExtra(null);
    setToken(newToken);
    setUsuario(user);
  };

  // Función para cerrar sesión
  const handleLogout = async () => {
    try {
      await clearSession();
    } catch (error) {
      console.error('No se pudo borrar la sesión local:', error);
    }
    setToken(null);
    setUsuario(null);
    setCurrencyCode('USD');
    setCambiosPendientes(0);
    setMenuVisible(false);
    setPantallaExtra(null);
  };

  if (restaurandoSesion) {
    return (
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.canvas }}>
        <ActivityIndicator color={colors.green700} />
        <Text style={{ color: colors.muted, marginTop: 10 }}>Abriendo tus datos guardados...</Text>
      </SafeAreaView>
    );
  }

  if (!token) {
    return (
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: colors.canvas }}>
        <AuthScreen onLoginSuccess={handleLoginSuccess} />
      </SafeAreaView>
    );
  }

  const navigationTheme = {
    ...(isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(isDark ? DarkTheme.colors : DefaultTheme.colors),
      primary: colors.blue700,
      background: colors.canvas,
      card: colors.white,
      text: colors.ink,
      border: colors.line,
      notification: colors.blue700
    }
  };

  return (
    <NavigationContainer ref={navigationRef} theme={navigationTheme}>
      <StatusBar style={isDark ? 'light' : 'dark'} backgroundColor={colors.white} />
      <View style={{ flex: 1, backgroundColor: colors.white }}>
        <SafeAreaView edges={['top']} style={{ backgroundColor: colors.white }}>
        {conexionDisponible === false && (
          <Text style={{
            backgroundColor: colors.green950,
            color: colors.white,
            fontSize: 12,
            fontWeight: '600',
            paddingHorizontal: 12,
            paddingVertical: 7,
            textAlign: 'center'
          }}>
            Sin conexión · {cambiosPendientes
              ? `${cambiosPendientes} cambio(s) guardado(s) para sincronizar`
              : 'mostrando los últimos datos guardados'}
          </Text>
        )}
        {conexionDisponible === true && cambiosPendientes > 0 && (
          <Text style={{
            backgroundColor: colors.green100,
            color: colors.green800,
            fontSize: 12,
            fontWeight: '600',
            paddingHorizontal: 12,
            paddingVertical: 7,
            textAlign: 'center'
          }}>
            {cambiosPendientes} cambio(s) esperando sincronización
          </Text>
        )}
          <View style={{
            height: 58,
            backgroundColor: colors.white,
            borderBottomWidth: 1,
            borderBottomColor: colors.line,
            paddingHorizontal: 17,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Image
                source={require('./assets/icon.png')}
                accessibilityLabel="Logo de Nivia"
                style={{ width: 36, height: 36, marginRight: 7 }}
                resizeMode="contain"
              />
              <Text style={{ color: colors.ink, fontSize: 18, fontWeight: '900', letterSpacing: 1.2 }}>NIVIA</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Estado de sincronización"
                onPress={() => Alert.alert(
                  conexionDisponible === false ? 'Sin conexión' : 'Sincronización',
                  cambiosPendientes
                    ? `${cambiosPendientes} cambio(s) guardado(s) para sincronizar.`
                    : conexionDisponible === false
                      ? 'Tus datos guardados siguen disponibles en este dispositivo.'
                      : 'Tus datos están al día.'
                )}
                style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: colors.blue50, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ fontSize: 17 }}>🔔</Text>
                {(cambiosPendientes > 0 || conexionDisponible === false) && <View style={{ position: 'absolute', width: 7, height: 7, right: 5, top: 5, borderRadius: 4, backgroundColor: colors.emerald700 }} />}
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Abrir perfil y más secciones"
                onPress={() => setMenuVisible(true)}
                style={{ width: 35, height: 35, borderRadius: 18, backgroundColor: colors.emerald100, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ color: colors.emerald700, fontSize: 15, fontWeight: '800' }}>{usuario?.name?.trim()?.[0]?.toUpperCase() || 'U'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </SafeAreaView>
        <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarHideOnKeyboard: true,
          tabBarIcon: ({ color, size }) => {
            const icons = {
              Inicio: '⌂',
              Movimientos: '↕',
              Presupuestos: '◔',
              Reportes: '▥',
              Préstamos: '↗',
              Ajustes: '⚙'
            };
            return (
              <View style={{
                alignItems: 'center',
                justifyContent: 'center',
                width: 30,
                height: 26
              }}>
                <Text style={{ color, fontSize: size, fontWeight: '600' }}>
                  {icons[route.name]}
                </Text>
              </View>
            );
          },
          tabBarActiveTintColor: colors.blue700,
          tabBarInactiveTintColor: colors.muted,
          tabBarLabelStyle: {
            fontSize: 12,
            fontWeight: '700',
            lineHeight: 12,
            marginBottom: 4
          },
          tabBarStyle: {
            backgroundColor: colors.white,
            borderTopColor: colors.line,
            borderTopWidth: 1,
            width: '100%',
            height: 65 + insets.bottom,
            paddingTop: 5,
            paddingBottom: insets.bottom,
            paddingHorizontal: 0,
            elevation: 0
          },
          tabBarItemStyle: {
            borderRadius: 10,
            flex: 1,
            minWidth: 0,
            marginHorizontal: 0,
            marginVertical: 4,
            paddingHorizontal: 0,
            justifyContent: 'center',
            alignItems: 'center'
          }
        })}
        >
          <Tab.Screen name="Inicio" options={{ tabBarLabel: 'Inicio' }}>
            {(props) => <DashboardScreen {...props} token={token} usuario={usuario} currencyCode={currencyCode} />}
          </Tab.Screen>
          <Tab.Screen name="Movimientos" options={{ tabBarLabel: 'Movim.' }}>
            {(props) => <RegistroScreen {...props} token={token} currencyCode={currencyCode} />}
          </Tab.Screen>
          <Tab.Screen name="Presupuestos">
            {(props) => <PresupuestosScreen {...props} token={token} currencyCode={currencyCode} />}
          </Tab.Screen>
          <Tab.Screen name="Reportes" options={{ tabBarLabel: 'Reportes' }}>
            {(props) => <AnalysisScreen {...props} token={token} currencyCode={currencyCode} />}
          </Tab.Screen>
          <Tab.Screen name="Préstamos">
            {(props) => <PrestamosScreen {...props} token={token} currencyCode={currencyCode} />}
          </Tab.Screen>
          <Tab.Screen name="Ajustes" options={{ tabBarLabel: 'Ajustes' }}>
            {(props) => <PerfilScreen {...props} usuario={usuario} currencyCode={currencyCode} onCurrencyChange={guardarMoneda} themePreference={themePreference} onThemePreferenceChange={onThemePreferenceChange} onLogout={handleLogout} />}
          </Tab.Screen>
        </Tab.Navigator>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Añadir movimiento"
          onPress={() => navigationRef.navigate('Movimientos', { abrirNuevo: true })}
          style={{
            position: 'absolute',
            bottom: 75 + insets.bottom,
            alignSelf: 'center',
            width: 54,
            height: 54,
            borderRadius: 20,
            backgroundColor: colors.blue700,
            alignItems: 'center',
            justifyContent: 'center',
            elevation: 6,
            shadowColor: colors.blue950,
            shadowOpacity: 0.2,
            shadowRadius: 8,
            shadowOffset: { width: 0, height: 3 }
          }}
        >
          <Text style={{ color: colors.white, fontSize: 32, lineHeight: 36, fontWeight: '400' }}>+</Text>
        </TouchableOpacity>
      </View>
        <Modal transparent visible={menuVisible} animationType="fade" onRequestClose={() => setMenuVisible(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(23,32,51,0.28)', justifyContent: 'flex-end' }}>
          <TouchableOpacity activeOpacity={1} onPress={() => setMenuVisible(false)} style={{ flex: 1 }} />
          <View style={{
            backgroundColor: colors.white,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            padding: 22,
            paddingBottom: Math.max(insets.bottom, 16) + 14
          }}>
            <Text style={{ color: colors.ink, fontSize: 20, fontWeight: '800', marginBottom: 5 }}>Más de Nivia</Text>
            <Text style={{ color: colors.muted, fontSize: 13, marginBottom: 14 }}>{usuario?.name || usuario?.email || 'Tu cuenta'}</Text>
            {[
              ['Cuenta compartida', '♡', 'Cuenta'],
              ['Mi perfil', '○', 'Perfil']
            ].map(([label, icon, destination]) => (
              <TouchableOpacity
                key={destination}
                onPress={() => {
                  setMenuVisible(false);
                  setPantallaExtra(destination);
                }}
                style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 13, borderTopWidth: 1, borderTopColor: colors.line }}
              >
                <Text style={{ color: colors.blue700, fontSize: 20, width: 33 }}>{icon}</Text>
                <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '700' }}>{label}</Text>
                <Text style={{ color: colors.muted, marginLeft: 'auto' }}>›</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
        </Modal>
        <Modal
          visible={pantallaExtra !== null}
          animationType="slide"
          onRequestClose={() => setPantallaExtra(null)}
        >
          <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: colors.canvas }}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Volver a la aplicación"
              onPress={() => setPantallaExtra(null)}
              style={{ paddingHorizontal: 18, paddingVertical: 12, backgroundColor: colors.white }}
            >
              <Text style={{ color: colors.blue700, fontSize: 16, fontWeight: '700' }}>‹ Más de Nivia</Text>
            </TouchableOpacity>
            {pantallaExtra === 'Cuenta' && (
              <ParejaScreen token={token} onLogout={handleLogout} />
            )}
            {pantallaExtra === 'Perfil' && (
              <PerfilScreen usuario={usuario} currencyCode={currencyCode} onCurrencyChange={guardarMoneda} themePreference={themePreference} onThemePreferenceChange={onThemePreferenceChange} onLogout={handleLogout} />
            )}
          </SafeAreaView>
        </Modal>
      </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AppContent />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
