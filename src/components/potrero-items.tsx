import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Card, IconBadge, Text, type IconName } from '@/components/ui';
import type { PotreroResumen } from '@/db/potreros';
import { formatDate } from '@/lib/domain';
import { ESTADO_POTRERO_LABEL, formatHa, formatUgg, textoEstado, type EstadoPotrero } from '@/lib/potreros';
import { Fonts, Radius, Spacing, useTheme } from '@/theme';

/** Color e ícono de cada estado (siempre acompañados de texto, nunca solo color). */
export function useEstiloEstado(e: EstadoPotrero): { color: string; soft: string; texto: string; icon: IconName } {
  const { colors, modulos } = useTheme();
  switch (e.estado) {
    case 'ocupado':
      return e.excedido
        ? { color: colors.accent, soft: colors.accentSoft, texto: colors.onAccentSoft, icon: 'warning' }
        : { color: modulos.potreros.color, soft: modulos.potreros.soft, texto: modulos.potreros.color, icon: 'paw' };
    case 'listo':
      return { color: colors.success, soft: colors.successSoft, texto: colors.success, icon: 'checkmark-circle' };
    case 'descanso':
      return { color: colors.textMuted, soft: colors.surfaceAlt, texto: colors.textMuted, icon: 'hourglass' };
    case 'libre':
      return { color: colors.textMuted, soft: colors.surfaceAlt, texto: colors.textMuted, icon: 'ellipse-outline' };
  }
}

export function EstadoPotreroBadge({ estado }: { estado: EstadoPotrero }) {
  const s = useEstiloEstado(estado);
  const label = estado.estado === 'ocupado' && estado.excedido ? 'Sacar ganado' : ESTADO_POTRERO_LABEL[estado.estado];
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: s.soft,
        paddingHorizontal: Spacing.sm,
        paddingVertical: 4,
        borderRadius: Radius.pill,
      }}>
      <Ionicons name={s.icon} size={14} color={s.color} />
      <Text variant="caption" color={s.texto} style={{ fontFamily: Fonts.bold }}>
        {label}
      </Text>
    </View>
  );
}

function abrir(p: PotreroResumen) {
  if (p.id) router.push({ pathname: '/potreros/[id]', params: { id: p.id } });
  else router.push({ pathname: '/potreros/editar', params: { nombre: p.nombre } });
}

/** Tarjeta de un potrero en la lista. */
export function PotreroCard({ potrero: p }: { potrero: PotreroResumen }) {
  const { colors } = useTheme();
  const s = useEstiloEstado(p.estado);
  const detalle = [
    p.animales > 0 ? `${p.animales} ${p.animales === 1 ? 'animal' : 'animales'}` : null,
    p.area_ha ? formatHa(p.area_ha) : null,
    p.animales > 0 && p.area_ha ? `carga ${formatUgg(p.ugg / p.area_ha)} por ha` : null,
    p.forraje,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Card onPress={() => abrir(p)} style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md }}>
      <IconBadge name="map" color={s.color} background={s.soft} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, flexWrap: 'wrap' }}>
          <Text variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>
            {p.nombre}
          </Text>
          <EstadoPotreroBadge estado={p.estado} />
        </View>
        <Text variant="caption" muted numberOfLines={1}>
          {p.id ? textoEstado(p.estado) : 'Sin ficha · toca para completarla'}
        </Text>
        {detalle ? (
          <Text variant="caption" muted numberOfLines={1}>
            {detalle}
          </Text>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
    </Card>
  );
}

/** Alerta: un potrero lleva más días ocupado que lo planeado. Sugiere potreros listos. */
export function AlertaPotreroItem({ potrero: p, listos }: { potrero: PotreroResumen; listos: string[] }) {
  const { colors } = useTheme();
  if (p.estado.estado !== 'ocupado') return null;
  const e = p.estado;
  return (
    <Pressable
      onPress={() => abrir(p)}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.md,
        padding: Spacing.md,
        borderRadius: Radius.md,
        borderWidth: 1.5,
        borderColor: colors.accent,
        backgroundColor: pressed ? colors.surfaceAlt : colors.accentSoft,
      })}>
      <IconBadge name="map" color={colors.onAccent} background={colors.accent} size={40} />
      <View style={{ flex: 1 }}>
        <Text variant="label">Sacar el ganado de {p.nombre}</Text>
        <Text variant="caption">
          Lleva {e.dias} días{p.dias_ocupacion ? ` (meta: ${p.dias_ocupacion})` : ''}
          {e.sacarEl ? ` · tocaba el ${formatDate(e.sacarEl)}` : ''}
        </Text>
        {listos.length > 0 && (
          <Text variant="caption" muted>
            Listos: {listos.slice(0, 3).join(', ')}
          </Text>
        )}
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
    </Pressable>
  );
}
