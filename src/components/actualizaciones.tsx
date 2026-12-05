import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, View } from 'react-native';

import { Card, IconBadge, Text } from '@/components/ui';
import { formatDate, toISODate } from '@/lib/domain';
import { Spacing, useTheme } from '@/theme';

/**
 * Actualizaciones por internet (EAS Update): las mejoras de pantallas y lógica llegan sin reinstalar.
 * La app SIEMPRE abre con la versión que ya tiene (no espera señal); si hay internet, descarga la nueva
 * en segundo plano y la aplica la próxima vez que se abra (o al tocar "Aplicar").
 */

function versionInstalada() {
  const v = Constants.expoConfig?.version ?? '1.0.0';
  if (!Updates.isEnabled || Updates.isEmbeddedLaunch || !Updates.createdAt) return `Versión ${v}`;
  return `Versión ${v} · actualizada el ${formatDate(toISODate(Updates.createdAt))}`;
}

/** Ajustes en Más: versión instalada y botón para buscar. */
export function AjustesActualizaciones() {
  const { colors, modulos } = useTheme();
  const [estado, setEstado] = useState<'libre' | 'buscando' | 'descargando'>('libre');

  const buscar = async () => {
    if (!Updates.isEnabled) {
      Alert.alert('No disponible', 'Las actualizaciones funcionan solo en la app instalada (APK), no en modo de desarrollo.');
      return;
    }
    try {
      setEstado('buscando');
      const r = await Updates.checkForUpdateAsync();
      if (!r.isAvailable) {
        Alert.alert('Todo al día', 'Ya tienes la última versión.');
        return;
      }
      setEstado('descargando');
      await Updates.fetchUpdateAsync();
      Alert.alert('Actualización lista', 'Se descargó una versión nueva. ¿Reiniciar la app para aplicarla?', [
        { text: 'Más tarde', style: 'cancel' },
        { text: 'Reiniciar', onPress: () => Updates.reloadAsync() },
      ]);
    } catch {
      Alert.alert('Sin conexión', 'No se pudo buscar la actualización. Inténtalo cuando haya señal.');
    } finally {
      setEstado('libre');
    }
  };

  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.lg }}>
      <IconBadge name="cloud-download" color={modulos.leche.color} background={modulos.leche.soft} />
      <View style={{ flex: 1 }}>
        <Text variant="label" style={{ fontSize: 16 }}>
          Actualizaciones
        </Text>
        <Text variant="caption" muted>
          {versionInstalada()}
        </Text>
      </View>
      <Pressable onPress={buscar} disabled={estado !== 'libre'} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {estado === 'libre' ? (
          <Ionicons name="refresh" size={16} color={colors.primary} />
        ) : (
          <ActivityIndicator size="small" color={colors.primary} />
        )}
        <Text variant="label" color={colors.primary}>
          {estado === 'buscando' ? 'Buscando…' : estado === 'descargando' ? 'Descargando…' : 'Buscar'}
        </Text>
      </Pressable>
    </Card>
  );
}

/** Aviso en Inicio cuando ya se descargó una versión nueva en segundo plano. */
export function AvisoActualizacion() {
  if (!Updates.isEnabled) return null;
  return <AvisoActualizacionActivo />;
}

function AvisoActualizacionActivo() {
  const { colors, modulos } = useTheme();
  const { isUpdatePending } = Updates.useUpdates();
  if (!isUpdatePending) return null;
  return (
    <Card
      onPress={() => Updates.reloadAsync()}
      style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, backgroundColor: modulos.leche.soft }}>
      <IconBadge name="sparkles" color="#FFFFFF" background={modulos.leche.color} size={40} />
      <View style={{ flex: 1 }}>
        <Text variant="label">Hay una versión nueva lista</Text>
        <Text variant="caption">Toca para aplicarla ahora (tarda un segundo).</Text>
      </View>
      <Ionicons name="refresh" size={20} color={colors.text} />
    </Card>
  );
}
