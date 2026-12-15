import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { LineChart } from '@/components/line-chart';
import { Card, SectionHeader, Text } from '@/components/ui';
import { eliminarPesaje, pesajesDeAnimal } from '@/db/pesajes';
import { formatDate } from '@/lib/domain';
import { formatGdp, formatKg, gdp, resumirPesajes, tipoPesajeLabel, type Pesaje } from '@/lib/pesajes';
import { Spacing, useTheme } from '@/theme';

/** Sección de pesajes en la ficha de un animal. */
export function PesajeSection({ animalId }: { animalId: string }) {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const [pesajes, setPesajes] = useState<Pesaje[]>([]);

  const cargar = useCallback(() => {
    pesajesDeAnimal(db, animalId).then(setPesajes);
  }, [db, animalId]);

  useFocusEffect(cargar);

  const r = resumirPesajes(pesajes);

  const opciones = (p: Pesaje) =>
    Alert.alert(`${formatKg(p.peso_kg)} · ${formatDate(p.fecha)}`, tipoPesajeLabel(p.tipo), [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Corregir',
        onPress: () => router.push({ pathname: '/pesajes/registrar', params: { animalId, fecha: p.fecha } }),
      },
      { text: 'Eliminar', style: 'destructive', onPress: () => eliminarPesaje(db, p.id).then(cargar) },
    ]);

  return (
    <>
      <SectionHeader
        title="Peso"
        action={
          <Pressable
            onPress={() => router.push({ pathname: '/pesajes/registrar', params: { animalId } })}
            hitSlop={12}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="add" size={20} color={colors.primary} />
            <Text variant="label" color={colors.primary}>
              Pesar
            </Text>
          </Pressable>
        }
      />

      {pesajes.length === 0 ? (
        <Text muted>Sin pesajes registrados.</Text>
      ) : (
        <>
          <Card style={{ gap: Spacing.md }}>
            <View style={{ flexDirection: 'row' }}>
              <Dato label="Último peso" value={r.ultimo ? formatKg(r.ultimo.peso_kg) : '—'} />
              <Dato label="Ganancia reciente" value={r.gdpUltimo !== null ? formatGdp(r.gdpUltimo) : '—'} />
            </View>
            {r.gdpTotal !== null && pesajes.length > 2 && (
              <Text variant="caption" muted>
                Desde el primer pesaje: {formatGdp(r.gdpTotal)}
              </Text>
            )}
            {pesajes.length > 1 && (
              <LineChart
                data={pesajes.map((p) => ({
                  key: p.id,
                  fecha: p.fecha,
                  value: p.peso_kg,
                  detail: `${formatDate(p.fecha)} · ${tipoPesajeLabel(p.tipo)}`,
                }))}
                formatValue={formatKg}
              />
            )}
          </Card>
          <View style={{ gap: Spacing.xs }}>
            {[...pesajes].reverse().map((p, i, arr) => {
              const prev = arr[i + 1];
              const g = prev ? gdp(prev, p) : null;
              return (
                <Pressable
                  key={p.id}
                  onPress={() => opciones(p)}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: Spacing.md,
                    paddingVertical: Spacing.sm,
                    paddingHorizontal: Spacing.xs,
                    borderRadius: 10,
                    backgroundColor: pressed ? colors.surfaceAlt : 'transparent',
                  })}>
                  <Text variant="label" style={{ width: 92 }}>
                    {formatDate(p.fecha)}
                  </Text>
                  <Text variant="caption" muted style={{ flex: 1 }}>
                    {tipoPesajeLabel(p.tipo)}
                    {g !== null ? ` · ${formatGdp(g)}` : ''}
                  </Text>
                  <Text variant="label">{formatKg(p.peso_kg)}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </>
  );
}

function Dato({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text variant="caption" muted>
        {label}
      </Text>
      <Text variant="heading">{value}</Text>
    </View>
  );
}
