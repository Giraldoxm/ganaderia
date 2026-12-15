import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Linking, Pressable, Switch, View } from 'react-native';

import { Card, ChipGroup, IconBadge, Text } from '@/components/ui';
import {
  guardarPreferencias,
  HORAS_NOTIF,
  leerPreferencias,
  notificacionDePrueba,
  pedirPermiso,
  reprogramarRecordatorios,
  type PreferenciasNotif,
} from '@/lib/notificaciones';
import { Spacing, useTheme } from '@/theme';

const etiquetaHora = (h: number) => (h < 12 ? `${h}:00 a. m.` : h === 12 ? '12:00 m.' : `${h - 12}:00 p. m.`);

/** Ajustes de los recordatorios diarios (en Más). */
export function AjustesNotificaciones() {
  const db = useSQLiteContext();
  const { colors, modulos } = useTheme();
  const [pref, setPref] = useState<PreferenciasNotif | null>(null);
  const [programadas, setProgramadas] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      leerPreferencias(db).then(setPref);
    }, [db])
  );

  const aplicar = async (p: PreferenciasNotif) => {
    if (p.activas && !(await pedirPermiso())) {
      Alert.alert(
        'Permiso necesario',
        'Para recibir recordatorios, permite las notificaciones de Ganadería en los ajustes del celular.',
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Abrir ajustes', onPress: () => Linking.openSettings() },
        ]
      );
      return;
    }
    setPref(p);
    await guardarPreferencias(db, p);
    setProgramadas(await reprogramarRecordatorios(db));
  };

  if (!pref) return null;

  return (
    <Card style={{ gap: Spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.lg }}>
        <IconBadge name="notifications" color={modulos.reproduccion.color} background={modulos.reproduccion.soft} />
        <View style={{ flex: 1 }}>
          <Text variant="label" style={{ fontSize: 16 }}>
            Recordatorios diarios
          </Text>
          <Text variant="caption" muted>
            Partos, dosis, secado, palpaciones y fin de retiros. Llegan sin señal.
          </Text>
        </View>
        <Switch
          value={pref.activas}
          onValueChange={(v) => aplicar({ ...pref, activas: v })}
          trackColor={{ true: colors.primary, false: colors.border }}
          thumbColor="#FFFFFF"
          accessibilityLabel="Activar recordatorios"
        />
      </View>

      {pref.activas && (
        <>
          <View style={{ gap: Spacing.sm }}>
            <Text variant="caption" muted>
              Hora del aviso
            </Text>
            <ChipGroup<string>
              scroll
              value={String(pref.hora)}
              onChange={(h) => h && aplicar({ ...pref, hora: Number(h) })}
              options={HORAS_NOTIF.map((h) => ({ value: String(h), label: etiquetaHora(h) }))}
            />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="caption" muted style={{ flex: 1 }}>
              {programadas === null
                ? 'Se reprograman cada vez que abres la app.'
                : programadas === 0
                  ? 'No hay tareas en los próximos 30 días.'
                  : `${programadas} ${programadas === 1 ? 'día con aviso' : 'días con aviso'} en los próximos 30 días.`}
            </Text>
            <Pressable
              onPress={() => notificacionDePrueba()}
              hitSlop={8}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="paper-plane-outline" size={16} color={colors.primary} />
              <Text variant="label" color={colors.primary}>
                Probar
              </Text>
            </Pressable>
          </View>
        </>
      )}
    </Card>
  );
}
