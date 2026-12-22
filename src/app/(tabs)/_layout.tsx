import Ionicons from '@expo/vector-icons/Ionicons';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';
import { AppState, Platform, Pressable, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text, type IconName } from '@/components/ui';
import { estadoNube, sincronizarAhora } from '@/lib/nube';
import { reprogramarRecordatorios } from '@/lib/notificaciones';
import { respaldoAutomaticoDiario } from '@/lib/respaldo-archivos';
import { Fonts, useEscala, useTheme } from '@/theme';

/** En el navegador no hay barra del sistema: un poco más de alto para que "Anotar" no quede cortado. */
const EXTRA_WEB = Platform.OS === 'web' ? 12 : 0;

function tabIcon(active: IconName, inactive: IconName) {
  function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    const { colors } = useTheme();
    // La pestaña activa se resalta con una "píldora" de color detrás del ícono.
    return (
      <View
        style={{
          width: 60,
          height: 34,
          borderRadius: 17,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: focused ? colors.primarySoft : 'transparent',
        }}>
        <Ionicons name={focused ? active : inactive} size={26} color={color as string} />
      </View>
    );
  }
  return TabIcon;
}

export default function TabsLayout() {
  const { colors, isDark } = useTheme();
  const escala = useEscala();
  const insets = useSafeAreaInsets();
  const db = useSQLiteContext();

  // Copia automática diaria dentro del celular (silenciosa; si falla no interrumpe).
  useEffect(() => {
    respaldoAutomaticoDiario(db).catch((e) => console.warn('Respaldo automático falló', e));
  }, [db]);

  // Recordatorios: reprogramar al abrir la app y cada vez que vuelve a primer plano.
  useEffect(() => {
    const reprogramar = () => reprogramarRecordatorios(db).catch((e) => console.warn('Recordatorios', e));
    reprogramar();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && reprogramar());
    // Tocar una notificación abre Alertas.
    const toque =
      Platform.OS === 'web' ? null : Notifications.addNotificationResponseReceivedListener(() => router.navigate('/alertas'));
    return () => {
      sub.remove();
      toque?.remove();
    };
  }, [db]);

  // Sincronización con la nube: al abrir, al volver a la app y cada 2 minutos mientras está abierta.
  // Si no hay cuenta o finca vinculada, no hace nada.
  useEffect(() => {
    const sincronizar = async () => {
      const antes = estadoNube().cambio;
      await sincronizarAhora(db);
      if (estadoNube().cambio !== antes) reprogramarRecordatorios(db).catch(() => {});
    };
    sincronizar();
    const reloj = setInterval(() => AppState.currentState === 'active' && sincronizar(), 2 * 60_000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && sincronizar());
    return () => {
      clearInterval(reloj);
      sub.remove();
    };
  }, [db]);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontFamily: Fonts.semibold, fontSize: Math.round(14 * escala), marginTop: 2 },
        tabBarAllowFontScaling: false,
        // En pantallas anchas (computador) la etiqueta iría al lado del ícono; siempre debajo.
        tabBarLabelPosition: 'below-icon',
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopWidth: isDark ? 1 : 0,
          borderTopColor: colors.border,
          height: Math.round(78 * Math.min(escala, 1.1)) + insets.bottom + EXTRA_WEB,
          paddingTop: 10,
          paddingBottom: 8 + insets.bottom + EXTRA_WEB,
          // Sombra hacia arriba en lugar de línea
          shadowColor: '#0F2A27',
          shadowOpacity: isDark ? 0 : 0.08,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: -4 },
          elevation: isDark ? 0 : 12,
        },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Inicio', tabBarIcon: tabIcon('home', 'home-outline') }} />
      <Tabs.Screen name="animales" options={{ title: 'Animales', tabBarIcon: tabIcon('paw', 'paw-outline') }} />
      <Tabs.Screen
        name="registrar"
        options={{
          title: 'Anotar',
          tabBarLabel: () => null,
          // Botón central destacado, con la palabra "Anotar" (un "+" solo no se entiende).
          tabBarButton: ({ onPress, accessibilityState }) => (
            <Pressable
              onPress={onPress}
              accessibilityRole="button"
              accessibilityLabel="Anotar"
              accessibilityState={accessibilityState}
              style={{ flex: 1, alignItems: 'center' }}>
              {({ pressed }) => (
                <>
                  <View
                    style={{
                      top: -18,
                      width: 64,
                      height: 64,
                      borderRadius: 32,
                      backgroundColor: pressed ? colors.primaryPressed : colors.primary,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderWidth: 4,
                      borderColor: colors.surface,
                      elevation: 6,
                      shadowColor: '#000',
                      shadowOpacity: 0.2,
                      shadowRadius: 8,
                      shadowOffset: { width: 0, height: 4 },
                    }}>
                    <Ionicons name="add" size={34} color={colors.onPrimary} />
                  </View>
                  <Text
                    allowFontScaling={false}
                    style={{ marginTop: -14, fontFamily: Fonts.bold, fontSize: Math.round(14 * escala) }}
                    color={colors.primary}>
                    Anotar
                  </Text>
                </>
              )}
            </Pressable>
          ),
        }}
      />
      <Tabs.Screen
        name="alertas"
        options={{
          title: 'Alertas',
          tabBarIcon: tabIcon('notifications', 'notifications-outline'),
        }}
      />
      <Tabs.Screen name="mas" options={{ title: 'Más', tabBarIcon: tabIcon('menu', 'menu-outline') }} />
    </Tabs>
  );
}
