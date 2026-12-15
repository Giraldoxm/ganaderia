import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { IconBadge, Text, type IconName } from '@/components/ui';
import type { HembraRepro } from '@/db/reproduccion';
import { diasHasta, formatDate, formatRelativo } from '@/lib/domain';
import { ESTADO_LABEL, type AlertaRepro, type EstadoRepro, type TipoRepro } from '@/lib/reproduccion';
import { Fonts, Radius, Spacing, useTheme } from '@/theme';

/** Insignia de estado reproductivo (siempre con texto, el color solo acompaña). */
export function EstadoReproBadge({ estado }: { estado: EstadoRepro }) {
  const { colors } = useTheme();
  const tone =
    estado.estado === 'prenada'
      ? { bg: colors.primarySoft, fg: colors.primary, icon: 'heart' as const }
      : estado.estado === 'servida'
        ? { bg: colors.surfaceAlt, fg: colors.text, icon: 'heart-half' as const }
        : { bg: colors.surfaceAlt, fg: colors.textMuted, icon: 'ellipse-outline' as const };
  return (
    <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 4,
          paddingHorizontal: Spacing.sm,
          paddingVertical: 3,
          borderRadius: Radius.pill,
          backgroundColor: tone.bg,
        }}>
        <Ionicons name={tone.icon} size={12} color={tone.fg} />
        <Text variant="caption" color={tone.fg}>
          {ESTADO_LABEL[estado.estado]}
        </Text>
      </View>
      {estado.enOrdeno !== null && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            paddingHorizontal: Spacing.sm,
            paddingVertical: 3,
            borderRadius: Radius.pill,
            backgroundColor: colors.surfaceAlt,
          }}>
          <Ionicons name={estado.enOrdeno ? 'water' : 'pause-circle-outline'} size={12} color={colors.textMuted} />
          <Text variant="caption" muted>
            {estado.enOrdeno ? 'En ordeño' : 'Seca'}
          </Text>
        </View>
      )}
    </View>
  );
}

const ALERTA_UI: Record<AlertaRepro['tipo'], { icon: IconName; accion: string; tipo: TipoRepro }> = {
  parto: { icon: 'happy', accion: 'Registrar parto', tipo: 'parto' },
  secar: { icon: 'pause-circle', accion: 'Registrar secado', tipo: 'secado' },
  palpar: { icon: 'hand-left', accion: 'Registrar palpación', tipo: 'palpacion' },
  celo: { icon: 'flame', accion: 'Registrar celo', tipo: 'celo' },
};

export function AlertaReproItem({ hembra, alerta }: { hembra: HembraRepro; alerta: AlertaRepro }) {
  const { colors } = useTheme();
  const ui = ALERTA_UI[alerta.tipo];
  const atrasada = diasHasta(alerta.fecha) < 0 && alerta.tipo === 'parto';
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: Radius.lg,
        borderWidth: 1,
        borderColor: atrasada ? colors.danger : colors.border,
        padding: Spacing.md,
        gap: Spacing.md,
      }}>
      <Pressable
        onPress={() => router.push({ pathname: '/animal/[id]', params: { id: hembra.id } })}
        style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
        <IconBadge
          name={ui.icon}
          color={atrasada ? colors.danger : colors.primary}
          background={atrasada ? colors.dangerSoft : colors.primarySoft}
          size={40}
        />
        <View style={{ flex: 1 }}>
          <Text variant="label">
            <Text style={{ fontFamily: Fonts.extrabold }}>{hembra.arete}</Text>
            {hembra.nombre ? ` · ${hembra.nombre}` : ''}
          </Text>
          <Text variant="caption" muted>
            {alerta.texto}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            {atrasada && <Ionicons name="alert-circle" size={14} color={colors.danger} />}
            <Text variant="label" color={atrasada ? colors.danger : colors.text}>
              {formatRelativo(alerta.fecha)}
            </Text>
          </View>
          <Text variant="caption" muted>
            {formatDate(alerta.fecha)}
          </Text>
        </View>
      </Pressable>
      <Pressable
        onPress={() =>
          router.push({ pathname: '/reproduccion/registrar', params: { animalId: hembra.id, tipo: ui.tipo } })
        }
        style={({ pressed }) => ({
          minHeight: 44,
          borderRadius: Radius.md,
          backgroundColor: pressed ? colors.primaryPressed : colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
        })}>
        <Text variant="label" color={colors.onPrimary}>
          {ui.accion}
        </Text>
      </Pressable>
    </View>
  );
}

/** Orden de prioridad para listar alertas. */
export const ALERTA_ORDEN: AlertaRepro['tipo'][] = ['parto', 'secar', 'palpar', 'celo'];

export function alertasOrdenadas(hato: HembraRepro[]) {
  return hato
    .flatMap((h) => h.alertas.map((a) => ({ hembra: h, alerta: a })))
    .sort(
      (x, y) =>
        ALERTA_ORDEN.indexOf(x.alerta.tipo) - ALERTA_ORDEN.indexOf(y.alerta.tipo) ||
        x.alerta.fecha.localeCompare(y.alerta.fecha)
    );
}
