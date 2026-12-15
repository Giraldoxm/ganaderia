import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Card, IconBadge, SectionHeader, Text } from '@/components/ui';
import { movimientosDeAnimal, type Movimiento } from '@/db/movimientos';
import { formatDate } from '@/lib/domain';
import { formatPesos, tipoMovimiento } from '@/lib/movimientos';
import { formatKg } from '@/lib/pesajes';
import { Spacing, useTheme } from '@/theme';

function detalle(m: Movimiento) {
  switch (m.tipo) {
    case 'venta':
    case 'compra':
      return [m.contraparte, m.peso_kg ? formatKg(m.peso_kg) : null, m.precio !== null ? formatPesos(m.precio) : null]
        .filter(Boolean)
        .join(' · ');
    case 'muerte':
      return m.causa ?? '';
    case 'traslado':
      return `${m.potrero_origen ?? 'Sin potrero'} → ${m.potrero_destino}`;
  }
}

/** Historial de movimientos en la ficha del animal. */
export function MovimientosSection({ animalId, activo }: { animalId: string; activo: boolean }) {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const [movs, setMovs] = useState<Movimiento[]>([]);

  useFocusEffect(
    useCallback(() => {
      movimientosDeAnimal(db, animalId).then(setMovs);
    }, [db, animalId])
  );

  if (!activo && movs.length === 0) return null;

  return (
    <>
      <SectionHeader
        title="Movimientos"
        action={
          activo ? (
            <Pressable
              onPress={() => router.push({ pathname: '/movimientos/registrar', params: { animalId } })}
              hitSlop={12}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="add" size={20} color={colors.primary} />
              <Text variant="label" color={colors.primary}>
                Vender / trasladar
              </Text>
            </Pressable>
          ) : undefined
        }
      />
      {movs.length === 0 ? (
        <Text muted>Sin movimientos registrados.</Text>
      ) : (
        <View style={{ gap: Spacing.sm }}>
          {movs.map((m) => {
            const info = tipoMovimiento(m.tipo);
            return (
              <Card
                key={m.id}
                onPress={() => router.push({ pathname: '/movimientos/[lote]', params: { lote: m.lote_id } })}
                style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md }}>
                <IconBadge
                  name={info.icon}
                  color={m.tipo === 'muerte' ? colors.danger : colors.primary}
                  background={m.tipo === 'muerte' ? colors.dangerSoft : colors.primarySoft}
                  size={40}
                />
                <View style={{ flex: 1 }}>
                  <Text variant="label">
                    {info.label} · {formatDate(m.fecha)}
                  </Text>
                  <Text variant="caption" muted numberOfLines={1}>
                    {detalle(m)}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
              </Card>
            );
          })}
        </View>
      )}
    </>
  );
}
