import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { BarChart } from '@/components/bar-chart';
import { Button, Card, EmptyState, SectionHeader, Text } from '@/components/ui';
import {
  lechePorDia,
  rankingVacas,
  ultimosOrdenos,
  type LecheDia,
  type OrdenoDia,
  type ProduccionVaca,
} from '@/db/leche';
import { formatDate, formatLitros, formatShortDate, TURNOS } from '@/lib/domain';
import { Fonts, Radius, Spacing, useTheme } from '@/theme';

export default function LecheScreen() {
  const db = useSQLiteContext();
  const { colors, modulos } = useTheme();
  const [dias, setDias] = useState<LecheDia[]>([]);
  const [ranking, setRanking] = useState<ProduccionVaca[]>([]);
  const [ordenos, setOrdenos] = useState<OrdenoDia[]>([]);

  useFocusEffect(
    useCallback(() => {
      lechePorDia(db, 14).then(setDias);
      rankingVacas(db, 7).then(setRanking);
      ultimosOrdenos(db, 10).then(setOrdenos);
    }, [db])
  );

  const hoy = dias[dias.length - 1];
  const ultimos7 = dias.slice(-7).filter((d) => d.litros > 0);
  const promedio7 = ultimos7.length ? ultimos7.reduce((a, d) => a + d.litros, 0) / ultimos7.length : 0;
  const hayDatos = dias.some((d) => d.litros > 0);

  return (
    <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 40 }}>
      <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
        <Stat label="Hoy" value={formatLitros(hoy?.litros ?? 0)} sub={hoy?.vacas ? `${hoy.vacas} vacas` : undefined} highlight />
        <Stat label="Promedio 7 días" value={formatLitros(promedio7)} sub="por día" />
      </View>

      <Button title="Registrar ordeño" icon="add" onPress={() => router.push('/leche/registrar')} />

      {hayDatos ? (
        <Card style={{ gap: Spacing.sm }}>
          <Text variant="label" muted>
            Litros por día · últimos 14 días
          </Text>
          <BarChart
            data={dias.map((d) => ({
              key: d.fecha,
              value: d.litros,
              label: formatShortDate(d.fecha),
              detail: `${formatDate(d.fecha)}${d.vacas ? ` · ${d.vacas} vacas` : ''}`,
            }))}
            formatValue={formatLitros}
          />
        </Card>
      ) : (
        <Card>
          <EmptyState
            icon="water"
            title="Sin registros de leche"
            message="Registra el primer ordeño para ver aquí la producción diaria."
          />
        </Card>
      )}

      {ranking.length > 0 && (
        <>
          <SectionHeader title="Producción por vaca" />
          <Text variant="caption" muted style={{ marginTop: -Spacing.sm }}>
            Promedio diario de los últimos 7 días
          </Text>
          <Card style={{ gap: Spacing.md }}>
            {ranking.map((v, i) => {
              const max = ranking[0].promedio || 1;
              return (
                <Pressable
                  key={v.id}
                  onPress={() => router.push({ pathname: '/animal/[id]', params: { id: v.id } })}
                  style={{ gap: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: Spacing.sm }}>
                    <Text variant="caption" muted style={{ width: 20 }}>
                      {i + 1}
                    </Text>
                    <Text style={{ fontFamily: Fonts.extrabold, fontSize: 16 }}>{v.arete}</Text>
                    <Text variant="caption" muted numberOfLines={1} style={{ flex: 1 }}>
                      {v.nombre ?? ''}
                    </Text>
                    <Text variant="label">{formatLitros(v.promedio)}</Text>
                  </View>
                  <View style={{ marginLeft: 28, height: 8, borderRadius: 4, backgroundColor: colors.surfaceAlt }}>
                    <View
                      style={{
                        width: `${(v.promedio / max) * 100}%`,
                        height: 8,
                        borderRadius: 4,
                        backgroundColor: modulos.leche.color,
                      }}
                    />
                  </View>
                </Pressable>
              );
            })}
          </Card>
        </>
      )}

      {ordenos.length > 0 && (
        <>
          <SectionHeader title="Últimos ordeños" />
          <View style={{ gap: Spacing.sm }}>
            {ordenos.map((o) => (
              <Card
                key={`${o.fecha}-${o.turno}`}
                onPress={() => router.push({ pathname: '/leche/registrar', params: { fecha: o.fecha, turno: o.turno } })}
                style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md }}>
                <View style={{ flex: 1 }}>
                  <Text variant="label">
                    {formatDate(o.fecha)} · {TURNOS.find((t) => t.value === o.turno)?.label}
                  </Text>
                  <Text variant="caption" muted>
                    {o.por_vaca ? `${o.vacas} vacas` : 'Total del hato'}
                  </Text>
                </View>
                <Text variant="heading">{formatLitros(o.litros)}</Text>
                <Ionicons name="create-outline" size={20} color={colors.textMuted} />
              </Card>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

function Stat({ label, value, sub, highlight }: { label: string; value: string; sub?: string; highlight?: boolean }) {
  const { colors, modulos } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        padding: Spacing.lg,
        borderRadius: Radius.lg,
        backgroundColor: highlight ? modulos.leche.color : colors.surface,
        borderWidth: highlight ? 0 : 1,
        borderColor: colors.border,
        gap: 2,
      }}>
      <Text variant="caption" color={highlight ? colors.onPrimary : colors.textMuted}>
        {label}
      </Text>
      <Text style={{ fontFamily: Fonts.extrabold, fontSize: 28 }} color={highlight ? colors.onPrimary : colors.text}>
        {value}
      </Text>
      {sub && (
        <Text variant="caption" color={highlight ? colors.onPrimary : colors.textMuted}>
          {sub}
        </Text>
      )}
    </View>
  );
}
