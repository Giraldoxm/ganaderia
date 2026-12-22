import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { Appearance, Platform, View } from 'react-native';

import { PreferenciasProvider } from '@/components/preferencias';
import { UnaPestana } from '@/components/una-pestana';
import '@/lib/alerta-web';
import { migrate } from '@/db/migrations';
import { Fonts, useEscala, useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync();

// Diálogos, calendario y teclado también en claro, aunque el celular esté en modo oscuro.
if (Platform.OS !== 'web') Appearance.setColorScheme('light');

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync();
  }, [fontsLoaded]);

  if (!fontsLoaded) return null;

  return (
    <UnaPestana>
      <SQLiteProvider databaseName="ganaderia.db" onInit={migrate}>
        <PreferenciasProvider>
          <Navegacion />
        </PreferenciasProvider>
      </SQLiteProvider>
    </UnaPestana>
  );
}

function Navegacion() {
  const { colors, isDark } = useTheme();
  const escala = useEscala();

  // Fondo de la ventana: evita destellos blancos al cambiar de pantalla o abrir el teclado.
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.background).catch(() => {});
  }, [colors.background]);

  const base = isDark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
    },
  };

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {/* En el computador, la app se ve como una columna centrada (no estirada a lo ancho). */}
      <View style={{ flex: 1, backgroundColor: colors.border }}>
        <View style={{ flex: 1, width: '100%', maxWidth: Platform.OS === 'web' ? 900 : undefined, alignSelf: 'center' }}>
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: colors.background },
              headerShadowVisible: false,
              headerTintColor: colors.text,
              headerTitleStyle: { fontFamily: Fonts.bold, fontSize: Math.round(20 * escala) },
              contentStyle: { backgroundColor: colors.background },
            }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="animal/nuevo" options={{ title: 'Nuevo animal' }} />
            <Stack.Screen name="animal/[id]" options={{ title: '' }} />
            <Stack.Screen name="animal/editar/[id]" options={{ title: 'Editar animal' }} />
            <Stack.Screen name="leche" options={{ title: 'Leche' }} />
            <Stack.Screen name="leche/registrar" options={{ title: 'Registrar ordeño' }} />
            <Stack.Screen name="sanidad" options={{ title: 'Sanidad' }} />
            <Stack.Screen name="sanidad/registrar" options={{ title: 'Registrar sanidad' }} />
            <Stack.Screen name="sanidad/[id]" options={{ title: '' }} />
            <Stack.Screen name="reproduccion" options={{ title: 'Reproducción' }} />
            <Stack.Screen name="pesajes" options={{ title: 'Pesajes' }} />
            <Stack.Screen name="pesajes/registrar" options={{ title: 'Registrar pesaje' }} />
            <Stack.Screen name="movimientos" options={{ title: 'Movimientos' }} />
            <Stack.Screen name="movimientos/registrar" options={{ title: 'Registrar movimiento' }} />
            <Stack.Screen name="movimientos/[lote]" options={{ title: '' }} />
            <Stack.Screen name="finanzas" options={{ title: 'Finanzas' }} />
            <Stack.Screen name="finanzas/registrar" options={{ title: 'Registro' }} />
            <Stack.Screen name="finanzas/precio-leche" options={{ title: 'Precio de la leche' }} />
            <Stack.Screen name="tablero" options={{ title: 'Tablero de decisiones' }} />
            <Stack.Screen name="reportes" options={{ title: 'Reportes PDF' }} />
            <Stack.Screen name="respaldo" options={{ title: 'Copia de seguridad' }} />
            <Stack.Screen name="cuenta" options={{ title: 'Cuenta y nube' }} />
            <Stack.Screen name="reproduccion/registrar" options={{ title: 'Registrar evento' }} />
            <Stack.Screen name="potreros" options={{ title: 'Potreros' }} />
            <Stack.Screen name="potreros/[id]" options={{ title: '' }} />
            <Stack.Screen name="potreros/editar" options={{ title: 'Potrero' }} />
            <Stack.Screen name="potreros/labor" options={{ title: 'Labor' }} />
            <Stack.Screen name="insumos" options={{ title: 'Insumos' }} />
            <Stack.Screen name="insumos/[id]" options={{ title: '' }} />
            <Stack.Screen name="insumos/editar" options={{ title: 'Insumo' }} />
            <Stack.Screen name="insumos/movimiento" options={{ title: '' }} />
          </Stack>
        </View>
      </View>
    </ThemeProvider>
  );
}
