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
import { Appearance, Platform } from 'react-native';

import { migrate } from '@/db/migrations';
import { Fonts, useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync();

// Diálogos, calendario y teclado también en claro, aunque el celular esté en modo oscuro.
if (Platform.OS !== 'web') Appearance.setColorScheme('light');

export default function RootLayout() {
  const { colors, isDark } = useTheme();
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  // Fondo de la ventana: evita destellos blancos al cambiar de pantalla o abrir el teclado.
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.background).catch(() => {});
  }, [colors.background]);

  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync();
  }, [fontsLoaded]);

  if (!fontsLoaded) return null;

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
    <SQLiteProvider databaseName="ganaderia.db" onInit={migrate}>
      <ThemeProvider value={navTheme}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.background },
            headerShadowVisible: false,
            headerTintColor: colors.text,
            headerTitleStyle: { fontFamily: Fonts.bold, fontSize: 18 },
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
          <Stack.Screen name="reproduccion/registrar" options={{ title: 'Registrar evento' }} />
        </Stack>
      </ThemeProvider>
    </SQLiteProvider>
  );
}
