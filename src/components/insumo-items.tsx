import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Card, IconBadge, Text, type IconName } from '@/components/ui';
import type { InsumoResumen } from '@/db/insumos';
import { formatDate, formatRelativo, today } from '@/lib/domain';
import { categoriaInsumo, formatCantidad, type NivelStock } from '@/lib/insumos';
import { Fonts, Radius, Spacing, useTheme } from '@/theme';

function Pastilla({ icon, label, color, soft }: { icon: IconName; label: string; color: string; soft: string }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: soft,
        paddingHorizontal: Spacing.sm,
        paddingVertical: 3,
        borderRadius: Radius.pill,
      }}>
      <Ionicons name={icon} size={13} color={color} />
      <Text variant="caption" color={color} style={{ fontFamily: Fonts.bold, fontSize: 12 }}>
        {label}
      </Text>
    </View>
  );
}

export function NivelBadge({ nivel }: { nivel: NivelStock }) {
  const { colors } = useTheme();
  if (nivel === 'ok') return null;
  return nivel === 'agotado' ? (
    <Pastilla icon="close-circle" label="Agotado" color={colors.danger} soft={colors.dangerSoft} />
  ) : (
    <Pastilla icon="arrow-down-circle" label="Stock bajo" color={colors.onAccent} soft={colors.accentSoft} />
  );
}

export function VenceBadge({ vencimiento }: { vencimiento: string }) {
  const { colors } = useTheme();
  const vencido = vencimiento < today();
  return vencido ? (
    <Pastilla icon="alert-circle" label="Vencido" color={colors.danger} soft={colors.dangerSoft} />
  ) : (
    <Pastilla icon="time" label={`Vence ${formatRelativo(vencimiento)}`} color={colors.onAccent} soft={colors.accentSoft} />
  );
}

/** Tarjeta de un insumo en la lista. */
export function InsumoCard({ insumo: i }: { insumo: InsumoResumen }) {
  const { colors, modulos } = useTheme();
  const cat = categoriaInsumo(i.categoria);
  const vence = i.lotesPorVencer[0]?.vencimiento;
  return (
    <Card
      onPress={() => router.push({ pathname: '/insumos/[id]', params: { id: i.id } })}
      style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md }}>
      <IconBadge name={cat.icon} color={modulos.insumos.color} background={modulos.insumos.soft} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text variant="heading" numberOfLines={1}>
          {i.nombre}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <NivelBadge nivel={i.nivel} />
          {vence && <VenceBadge vencimiento={vence} />}
          {i.nivel === 'ok' && !vence && (
            <Text variant="caption" muted>
              {cat.label}
              {i.stock_minimo !== null ? ` · mínimo ${formatCantidad(i.stock_minimo, i.unidad)}` : ''}
            </Text>
          )}
        </View>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ fontFamily: Fonts.extrabold, fontSize: 20 }} color={i.stock <= 0 ? colors.danger : colors.text}>
          {i.stock.toLocaleString('es-CO', { maximumFractionDigits: 2 })}
        </Text>
        <Text variant="caption" muted>
          {formatCantidad(i.stock, i.unidad).split(' ').slice(1).join(' ')}
        </Text>
      </View>
    </Card>
  );
}

/** Alerta de insumo: por comprar o por vencer. */
export function AlertaInsumoItem({ insumo: i, motivo }: { insumo: InsumoResumen; motivo: 'bajo' | 'vence' }) {
  const { colors } = useTheme();
  const lote = i.lotesPorVencer[0];
  const vencido = motivo === 'vence' && lote?.vencimiento && lote.vencimiento < today();
  const titulo =
    motivo === 'bajo'
      ? `${i.nivel === 'agotado' ? 'Se acabó' : 'Queda poco'}: ${i.nombre}`
      : `${vencido ? 'Vencido' : 'Por vencer'}: ${i.nombre}`;
  const detalle =
    motivo === 'bajo'
      ? `Quedan ${formatCantidad(i.stock, i.unidad)} · mínimo ${formatCantidad(i.stock_minimo ?? 0, i.unidad)}`
      : `${formatCantidad(lote.restante, i.unidad)} · ${vencido ? 'venció' : 'vence'} el ${formatDate(lote.vencimiento)}`;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/insumos/[id]', params: { id: i.id } })}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.md,
        padding: Spacing.md,
        borderRadius: Radius.md,
        borderWidth: 1.5,
        borderColor: vencido ? colors.danger : colors.accent,
        backgroundColor: pressed ? colors.surfaceAlt : vencido ? colors.dangerSoft : colors.accentSoft,
      })}>
      <IconBadge
        name={motivo === 'bajo' ? 'cart' : 'time'}
        color={vencido ? colors.onPrimary : colors.onAccent}
        background={vencido ? colors.danger : colors.accent}
        size={40}
      />
      <View style={{ flex: 1 }}>
        <Text variant="label">{titulo}</Text>
        <Text variant="caption">{detalle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
    </Pressable>
  );
}
