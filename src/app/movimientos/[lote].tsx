import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import { AreteBadge } from '@/components/animal-row';
import { Button, Card, EmptyState, IconBadge, SectionHeader, Text } from '@/components/ui';
import { eliminarLote, obtenerLote, type MovimientoDetalle } from '@/db/movimientos';
import { categoriaLabel, formatDate } from '@/lib/domain';
import { formatPesos, tipoMovimiento } from '@/lib/movimientos';
import { formatKg } from '@/lib/pesajes';
import { Spacing, useTheme } from '@/theme';

export default function LoteScreen() {
  const { lote } = useLocalSearchParams<{ lote: string }>();
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const [movs, setMovs] = useState<MovimientoDetalle[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      obtenerLote(db, lote).then(setMovs);
    }, [db, lote])
  );

  if (movs === null) return null;
  if (movs.length === 0) return <EmptyState icon="alert-circle" title="Movimiento no encontrado" />;

  const m = movs[0];
  const info = tipoMovimiento(m.tipo);
  const total = movs.reduce((s, x) => s + (x.precio ?? 0), 0);
  const kg = movs.reduce((s, x) => s + (x.peso_kg ?? 0), 0);

  const efecto = {
    venta: 'Los animales volverán a quedar activos.',
    muerte: 'El animal volverá a quedar activo.',
    traslado: 'Los animales volverán a su potrero anterior.',
    compra: 'Los animales comprados NO se borran; si hace falta, elimínalos desde su ficha.',
  }[m.tipo];

  const confirmarEliminar = () =>
    Alert.alert('Eliminar movimiento', `${efecto}\n\n¿Continuar?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          await eliminarLote(db, lote);
          router.back();
        },
      },
    ]);

  return (
    <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 40 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.lg }}>
        <IconBadge
          name={info.icon}
          color={m.tipo === 'muerte' ? colors.danger : colors.onPrimary}
          background={m.tipo === 'muerte' ? colors.dangerSoft : colors.primary}
          size={64}
        />
        <View style={{ flex: 1 }}>
          <Text variant="caption" muted>
            {formatDate(m.fecha)}
          </Text>
          <Text variant="title">{info.label}</Text>
        </View>
      </View>

      <Card style={{ gap: Spacing.md }}>
        <Fila label="Animales" value={String(movs.length)} />
        {m.contraparte && <Fila label={m.tipo === 'venta' ? 'Comprador' : 'Vendedor'} value={m.contraparte} />}
        {kg > 0 && <Fila label="Peso total" value={formatKg(kg)} />}
        {total > 0 && <Fila label="Valor total" value={formatPesos(total)} />}
        {total > 0 && kg > 0 && <Fila label="Precio promedio" value={`${formatPesos(total / kg)} / kg`} />}
        {m.causa && <Fila label="Causa" value={m.causa} />}
        {m.tipo === 'traslado' && <Fila label="Destino" value={m.potrero_destino ?? '—'} />}
        {m.notas && <Fila label="Notas" value={m.notas} />}
      </Card>

      <SectionHeader title="Detalle por animal" />
      <View style={{ gap: Spacing.sm }}>
        {movs.map((x) => (
          <Card
            key={x.id}
            onPress={() => router.push({ pathname: '/animal/[id]', params: { id: x.animal_id } })}
            style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md }}>
            <AreteBadge arete={x.arete} sexo={x.sexo} />
            <View style={{ flex: 1 }}>
              <Text variant="label">{x.nombre ?? categoriaLabel(x.categoria)}</Text>
              <Text variant="caption" muted>
                {m.tipo === 'traslado'
                  ? `${x.potrero_origen ?? 'Sin potrero'} → ${x.potrero_destino}`
                  : x.peso_kg
                    ? formatKg(x.peso_kg)
                    : ''}
              </Text>
            </View>
            {x.precio !== null && <Text variant="label">{formatPesos(x.precio)}</Text>}
          </Card>
        ))}
      </View>

      <Button title="Eliminar movimiento" icon="trash-outline" kind="danger" onPress={confirmarEliminar} />
    </ScrollView>
  );
}

function Fila({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.lg }}>
      <Text muted>{label}</Text>
      <Text variant="label" style={{ flexShrink: 1, textAlign: 'right', fontSize: 15 }}>
        {value}
      </Text>
    </View>
  );
}
