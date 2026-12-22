import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';

import { NivelBadge, VenceBadge } from '@/components/insumo-items';
import { Button, Card, EmptyState, IconBadge, SectionHeader, Text } from '@/components/ui';
import {
  eliminarMovimientoInsumo,
  movimientosDeInsumo,
  resumenInsumo,
  type InsumoResumen,
  type MovimientoDetalle,
} from '@/db/insumos';
import { formatDate, today } from '@/lib/domain';
import { categoriaInsumo, formatCantidad, porVencer } from '@/lib/insumos';
import { formatPesos } from '@/lib/movimientos';
import { Fonts, Radius, Spacing, useTheme } from '@/theme';

export default function InsumoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { colors, modulos } = useTheme();
  const [insumo, setInsumo] = useState<InsumoResumen | null | undefined>(undefined);
  const [movs, setMovs] = useState<MovimientoDetalle[]>([]);

  const cargar = useCallback(() => {
    resumenInsumo(db, id).then(setInsumo);
    movimientosDeInsumo(db, id).then(setMovs);
  }, [db, id]);
  useFocusEffect(cargar);

  if (insumo === undefined) return null;
  if (insumo === null) return <EmptyState icon="cube" title="Insumo no encontrado" message="Puede que se haya eliminado." />;

  const i = insumo;
  const cat = categoriaInsumo(i.categoria);
  const ir = (tipo: 'entrada' | 'salida' | 'ajuste') =>
    router.push({ pathname: '/insumos/movimiento', params: { insumoId: i.id, tipo } });

  const tocarMov = (m: MovimientoDetalle) => {
    if (m.origen === 'sanidad' && m.origen_id) {
      router.push({ pathname: '/sanidad/[id]', params: { id: m.origen_id } });
      return;
    }
    if (m.origen !== 'manual') return;
    Alert.alert(
      'Eliminar movimiento',
      m.finanza_id ? 'Se elimina este movimiento y su gasto en Finanzas.' : '¿Eliminar este movimiento del inventario?',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Eliminar', style: 'destructive', onPress: () => eliminarMovimientoInsumo(db, m.id).then(cargar) },
      ]
    );
  };

  return (
    <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 40 }}>
      <Stack.Screen
        options={{
          title: '',
          headerRight: () => (
            <Pressable
              onPress={() => router.push({ pathname: '/insumos/editar', params: { id: i.id } })}
              hitSlop={12}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, padding: 8 }}>
              <Ionicons name="create-outline" size={22} color={colors.primary} />
              <Text variant="label" color={colors.primary}>
                Editar
              </Text>
            </Pressable>
          ),
        }}
      />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.lg }}>
        <IconBadge name={cat.icon} color={colors.onPrimary} background={modulos.insumos.color} size={64} />
        <View style={{ flex: 1 }}>
          <Text variant="caption" muted>
            {cat.label}
          </Text>
          <Text variant="title">{i.nombre}</Text>
        </View>
      </View>

      {/* Existencias */}
      <Card style={{ gap: Spacing.sm }}>
        <Text variant="caption" muted>
          En inventario
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, flexWrap: 'wrap' }}>
          <Text style={{ fontFamily: Fonts.extrabold, fontSize: 32 }} color={i.stock <= 0 ? colors.danger : colors.text}>
            {formatCantidad(i.stock, i.unidad)}
          </Text>
          <NivelBadge nivel={i.nivel} />
        </View>
        <Text variant="caption" muted>
          {[
            i.stock_minimo !== null ? `Mínimo ${formatCantidad(i.stock_minimo, i.unidad)}` : 'Sin stock mínimo',
            i.costoUnitario ? `${formatPesos(i.costoUnitario)} por ${i.unidad}` : null,
            i.costoUnitario && i.stock > 0 ? `valor ${formatPesos(i.costoUnitario * i.stock)}` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </Card>

      <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
        <Button title="Compra" icon="add" onPress={() => ir('entrada')} style={{ flex: 1, paddingHorizontal: Spacing.sm }} />
        <Button title="Uso" icon="remove" kind="secondary" onPress={() => ir('salida')} style={{ flex: 1, paddingHorizontal: Spacing.sm }} />
        <Button title="Conteo" icon="clipboard-outline" kind="secondary" onPress={() => ir('ajuste')} style={{ flex: 1, paddingHorizontal: Spacing.sm }} />
      </View>

      {/* Lotes con vencimiento */}
      {i.lotes.some((l) => l.vencimiento) && (
        <>
          <SectionHeader title="Lotes" />
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            {i.lotes.map((l, n) => (
              <View
                key={l.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: Spacing.md,
                  padding: Spacing.md,
                  borderBottomWidth: n === i.lotes.length - 1 ? 0 : 1,
                  borderBottomColor: colors.border,
                }}>
                <View style={{ flex: 1 }}>
                  <Text variant="label">{formatCantidad(l.restante, i.unidad)}</Text>
                  <Text variant="caption" muted>
                    {l.vencimiento ? `Vence el ${formatDate(l.vencimiento)}` : 'Sin vencimiento'} · entró el {formatDate(l.fecha)}
                  </Text>
                </View>
                {l.vencimiento && porVencer(l.vencimiento, today()) && (
                  <VenceBadge vencimiento={l.vencimiento} />
                )}
              </View>
            ))}
          </Card>
          <Text variant="caption" muted>
            Lo que se usa se descuenta primero del lote que vence antes.
          </Text>
        </>
      )}

      {/* Historial */}
      <SectionHeader title="Movimientos" />
      {movs.length === 0 ? (
        <Card>
          <Text muted style={{ textAlign: 'center' }}>
            Aún no hay movimientos. Registra una compra para empezar.
          </Text>
        </Card>
      ) : (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {movs.map((m, n) => (
            <MovFila key={m.id} mov={m} unidad={i.unidad} ultima={n === movs.length - 1} onPress={() => tocarMov(m)} />
          ))}
        </Card>
      )}

      {i.notas && (
        <>
          <SectionHeader title="Notas" />
          <Card>
            <Text>{i.notas}</Text>
          </Card>
        </>
      )}
    </ScrollView>
  );
}

function MovFila({
  mov: m,
  unidad,
  ultima,
  onPress,
}: {
  mov: MovimientoDetalle;
  unidad: string;
  ultima: boolean;
  onPress: () => void;
}) {
  const { colors, modulos } = useTheme();
  const suma = m.tipo === 'entrada' || (m.tipo === 'ajuste' && m.cantidad > 0);
  const titulo =
    m.tipo === 'entrada'
      ? 'Compra'
      : m.tipo === 'ajuste'
        ? 'Conteo'
        : m.origen === 'sanidad'
          ? 'Sanidad'
          : m.origen === 'reproduccion'
            ? 'Inseminación'
            : 'Uso';
  const detalle = [
    formatDate(m.fecha),
    m.detalle_origen,
    m.costo ? formatPesos(m.costo) : null,
    m.vencimiento ? `vence ${formatDate(m.vencimiento)}` : null,
    m.notas,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.md,
        padding: Spacing.md,
        backgroundColor: pressed ? colors.surfaceAlt : 'transparent',
        borderBottomWidth: ultima ? 0 : 1,
        borderBottomColor: colors.border,
      })}>
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: Radius.sm,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: suma ? modulos.insumos.soft : colors.surfaceAlt,
        }}>
        <Ionicons name={suma ? 'arrow-down' : 'arrow-up'} size={18} color={suma ? modulos.insumos.color : colors.textMuted} />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="label">{titulo}</Text>
        <Text variant="caption" muted numberOfLines={2}>
          {detalle}
        </Text>
      </View>
      <Text variant="label" color={suma ? modulos.insumos.color : colors.text}>
        {suma ? '+' : '−'}
        {formatCantidad(Math.abs(m.cantidad), unidad)}
      </Text>
      {/* Qué pasa al tocar: se ve, no hay que adivinarlo */}
      {m.origen === 'manual' ? (
        <Ionicons name="trash-outline" size={22} color={colors.danger} accessibilityLabel="Eliminar" />
      ) : m.origen === 'sanidad' ? (
        <Ionicons name="chevron-forward" size={22} color={colors.textMuted} />
      ) : null}
    </Pressable>
  );
}
