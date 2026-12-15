import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Button, Card, ChipGroup, EmptyState, SectionHeader, Text } from '@/components/ui';
import { animalesConPeso, resumenPesajes, type AnimalPeso } from '@/db/pesajes';
import { CATEGORIAS, categoriaLabel, formatShortDate, type Categoria } from '@/lib/domain';
import { formatGdp, formatKg } from '@/lib/pesajes';
import { Fonts, Radius, Spacing, useTheme } from '@/theme';

export default function PesajesScreen() {
  const db = useSQLiteContext();
  const { colors, modulos } = useTheme();
  const [animales, setAnimales] = useState<AnimalPeso[]>([]);
  const [categoria, setCategoria] = useState<Categoria | null>(null);

  useFocusEffect(
    useCallback(() => {
      animalesConPeso(db).then(setAnimales);
    }, [db])
  );

  const resumen = resumenPesajes(animales);
  const lista = animales.filter((a) => !categoria || a.categoria === categoria);
  // Primero los que tienen pesajes, luego el resto.
  const ordenada = [...lista.filter((a) => a.resumen.ultimo), ...lista.filter((a) => !a.resumen.ultimo)];

  return (
    <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 40 }}>
      <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
        <View
          style={{ flex: 1, padding: Spacing.lg, borderRadius: Radius.lg, backgroundColor: modulos.pesajes.color, gap: 2 }}>
          <Text variant="caption" color={colors.onPrimary}>
            Ganancia promedio
          </Text>
          <Text style={{ fontFamily: Fonts.extrabold, fontSize: 24 }} color={colors.onPrimary}>
            {resumen.gdpPromedio !== null ? formatGdp(resumen.gdpPromedio) : '—'}
          </Text>
          <Text variant="caption" color={colors.onPrimary}>
            último periodo
          </Text>
        </View>
        <Card style={{ flex: 1, gap: 2 }}>
          <Text variant="caption" muted>
            Pesados
          </Text>
          <Text style={{ fontFamily: Fonts.extrabold, fontSize: 24 }}>{resumen.pesados30}</Text>
          <Text variant="caption" muted>
            últimos 30 días
          </Text>
        </Card>
      </View>

      <Button title="Registrar pesaje" icon="add" onPress={() => router.push('/pesajes/registrar')} />

      <SectionHeader title="Animales" />
      <ChipGroup<Categoria>
        scroll
        allowNone
        value={categoria}
        onChange={setCategoria}
        options={CATEGORIAS.map((c) => ({ value: c.value, label: c.plural }))}
      />

      {ordenada.length === 0 ? (
        <Card>
          <EmptyState icon="scale" title="Sin animales" message="No hay animales activos en esta categoría." />
        </Card>
      ) : (
        <View style={{ gap: Spacing.sm }}>
          {ordenada.map((a) => {
            const r = a.resumen;
            return (
              <Card
                key={a.id}
                onPress={() => router.push({ pathname: '/animal/[id]', params: { id: a.id } })}
                style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md }}>
                <View style={{ flex: 1 }}>
                  <Text variant="label">
                    <Text style={{ fontFamily: Fonts.extrabold, fontSize: 17 }}>{a.arete}</Text>
                    {` · ${a.nombre ?? categoriaLabel(a.categoria)}`}
                  </Text>
                  <Text variant="caption" muted>
                    {r.ultimo ? `${formatShortDate(r.ultimo.fecha)} · ${r.pesajes} pesajes` : 'Sin pesajes'}
                  </Text>
                </View>
                {r.ultimo && (
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text variant="heading">{formatKg(r.ultimo.peso_kg)}</Text>
                    {r.gdpUltimo !== null && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Ionicons
                          name={r.gdpUltimo >= 0 ? 'trending-up' : 'trending-down'}
                          size={14}
                          color={r.gdpUltimo >= 0 ? colors.success : colors.danger}
                        />
                        <Text variant="caption" color={r.gdpUltimo >= 0 ? colors.textMuted : colors.danger}>
                          {formatGdp(r.gdpUltimo)}
                        </Text>
                      </View>
                    )}
                  </View>
                )}
                <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
              </Card>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}
