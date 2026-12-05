import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import { AreteBadge } from '@/components/animal-row';
import { Button, Card, EmptyState, IconBadge, SectionHeader, Text } from '@/components/ui';
import { animalesDelEvento, eliminarEvento, obtenerEvento, type EventoSanidad } from '@/db/sanidad';
import { addDays, categoriaLabel, formatDate, tipoSanidad } from '@/lib/domain';
import { Spacing, useTheme } from '@/theme';

type AnimalEvento = Awaited<ReturnType<typeof animalesDelEvento>>[number];

export default function EventoSanidadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const [evento, setEvento] = useState<EventoSanidad | null | undefined>(undefined);
  const [animales, setAnimales] = useState<AnimalEvento[]>([]);

  useFocusEffect(
    useCallback(() => {
      obtenerEvento(db, id).then(setEvento);
      animalesDelEvento(db, id).then(setAnimales);
    }, [db, id])
  );

  if (evento === undefined) return null;
  if (evento === null) return <EmptyState icon="alert-circle" title="Registro no encontrado" />;

  const info = tipoSanidad(evento.tipo);

  const confirmarEliminar = () =>
    Alert.alert('Eliminar registro', `¿Eliminar "${evento.producto}" de ${animales.length} animal(es)?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          await eliminarEvento(db, evento.id);
          router.back();
        },
      },
    ]);

  return (
    <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 40 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.lg }}>
        <IconBadge name={info.icon} color={colors.onPrimary} background={colors.primary} size={64} />
        <View style={{ flex: 1 }}>
          <Text variant="caption" muted>
            {info.label}
          </Text>
          <Text variant="title">{evento.producto}</Text>
        </View>
      </View>

      <Card style={{ gap: Spacing.md }}>
        <Fila label="Fecha" value={formatDate(evento.fecha)} />
        {evento.dosis && <Fila label="Dosis" value={evento.dosis} />}
        {evento.motivo && <Fila label="Motivo" value={evento.motivo} />}
        <Fila
          label="Retiro de leche"
          value={
            evento.retiro_leche_dias
              ? `${evento.retiro_leche_dias} días · apta desde ${formatDate(addDays(evento.fecha, evento.retiro_leche_dias))}`
              : 'Sin retiro'
          }
        />
        <Fila
          label="Retiro de carne"
          value={
            evento.retiro_carne_dias
              ? `${evento.retiro_carne_dias} días · apta desde ${formatDate(addDays(evento.fecha, evento.retiro_carne_dias))}`
              : 'Sin retiro'
          }
        />
        <Fila
          label="Próxima dosis"
          value={
            evento.proxima_fecha
              ? `${formatDate(evento.proxima_fecha)}${evento.proxima_atendida ? ' (atendida)' : ''}`
              : '—'
          }
        />
      </Card>

      {evento.notas && (
        <Card style={{ gap: Spacing.sm }}>
          <Text variant="label" muted>
            Notas
          </Text>
          <Text>{evento.notas}</Text>
        </Card>
      )}

      <SectionHeader title={`Animales (${animales.length})`} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md }}>
        {animales.map((a) => (
          <Card
            key={a.id}
            onPress={() => router.push({ pathname: '/animal/[id]', params: { id: a.id } })}
            style={{ alignItems: 'center', gap: Spacing.sm, padding: Spacing.md, minWidth: 96 }}>
            <AreteBadge arete={a.arete} sexo={a.sexo} />
            <Text variant="caption" muted numberOfLines={1}>
              {a.nombre ?? categoriaLabel(a.categoria)}
            </Text>
          </Card>
        ))}
      </View>

      <Button title="Eliminar registro" icon="trash-outline" kind="danger" onPress={confirmarEliminar} />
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
