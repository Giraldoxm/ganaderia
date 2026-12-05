import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { EstadoReproBadge } from '@/components/repro-items';
import { Card, IconBadge, SectionHeader, Text } from '@/components/ui';
import { eliminarEventoRepro, estadoDeAnimal, eventosDeAnimal } from '@/db/reproduccion';
import { formatDate, formatRelativo } from '@/lib/domain';
import { tipoRepro, type EstadoRepro, type EventoRepro } from '@/lib/reproduccion';
import { Spacing, useTheme } from '@/theme';

type EventoConCria = EventoRepro & { cria_arete: string | null };

function describir(e: EventoConCria): string {
  switch (e.tipo) {
    case 'servicio':
      return [e.metodo === 'ia' ? 'Inseminación' : 'Monta natural', e.toro].filter(Boolean).join(' · ');
    case 'palpacion':
      return e.resultado === 'prenada'
        ? `Preñada${e.dias_gestacion ? ` · ~${Math.round(e.dias_gestacion / 30)} meses` : ''}`
        : 'Vacía';
    case 'parto':
      return e.resultado === 'muerto'
        ? 'Cría muerta'
        : `Cría viva${e.cria_arete ? ` · arete ${e.cria_arete}` : ''}`;
    default:
      return e.notas ?? '';
  }
}

/** Sección de reproducción en la ficha de una hembra. */
export function ReproSection({ animalId }: { animalId: string }) {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const [estado, setEstado] = useState<EstadoRepro | null>(null);
  const [eventos, setEventos] = useState<EventoConCria[]>([]);

  const cargar = useCallback(() => {
    estadoDeAnimal(db, animalId).then((r) => setEstado(r.estado));
    eventosDeAnimal(db, animalId).then(setEventos);
  }, [db, animalId]);

  useFocusEffect(cargar);

  const opciones = (e: EventoConCria) =>
    Alert.alert(
      `${tipoRepro(e.tipo).label} · ${formatDate(e.fecha)}`,
      e.cria_id
        ? 'Si eliminas este parto, la cría seguirá registrada como animal.'
        : '¿Qué quieres hacer con este registro?',
      [
        { text: 'Cancelar', style: 'cancel' },
        ...(e.cria_id
          ? [
              {
                text: 'Ver cría',
                onPress: () => router.push({ pathname: '/animal/[id]', params: { id: e.cria_id! } }),
              },
            ]
          : []),
        {
          text: 'Eliminar',
          style: 'destructive' as const,
          onPress: () => eliminarEventoRepro(db, e.id).then(cargar),
        },
      ]
    );

  return (
    <>
      <SectionHeader
        title="Reproducción"
        action={
          <Pressable
            onPress={() => router.push({ pathname: '/reproduccion/registrar', params: { animalId } })}
            hitSlop={12}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="add" size={20} color={colors.primary} />
            <Text variant="label" color={colors.primary}>
              Registrar
            </Text>
          </Pressable>
        }
      />

      {estado && (
        <Card style={{ gap: Spacing.md }}>
          <EstadoReproBadge estado={estado} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.md }}>
            {estado.fpp && <Dato label="Parto probable" value={formatDate(estado.fpp)} sub={formatRelativo(estado.fpp)} />}
            {estado.fechaSecado && estado.enOrdeno && (
              <Dato label="Secar desde" value={formatDate(estado.fechaSecado)} sub={formatRelativo(estado.fechaSecado)} />
            )}
            {estado.diasDesdeServicio !== null && (
              <Dato label="Servida hace" value={`${estado.diasDesdeServicio} días`} sub={estado.ultimoServicio?.toro ?? undefined} />
            )}
            {estado.diasPosparto !== null && <Dato label="Días posparto" value={`${estado.diasPosparto}`} />}
            {estado.diasAbiertos !== null && <Dato label="Días abiertos" value={`${estado.diasAbiertos}`} />}
            <Dato label="Partos" value={`${estado.partos}`} />
          </View>
        </Card>
      )}

      {eventos.length === 0 ? (
        <Text muted>Sin eventos reproductivos registrados.</Text>
      ) : (
        <View style={{ gap: Spacing.sm }}>
          {eventos.map((e) => {
            const info = tipoRepro(e.tipo);
            return (
              <Card
                key={e.id}
                onPress={() => opciones(e)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md }}>
                <IconBadge name={info.icon} color={colors.primary} background={colors.primarySoft} size={40} />
                <View style={{ flex: 1 }}>
                  <Text variant="label">{info.label}</Text>
                  <Text variant="caption" muted numberOfLines={1}>
                    {[formatDate(e.fecha), describir(e)].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <Ionicons name="ellipsis-vertical" size={18} color={colors.textMuted} />
              </Card>
            );
          })}
        </View>
      )}
    </>
  );
}

function Dato({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <View style={{ width: '50%', gap: 2 }}>
      <Text variant="caption" muted>
        {label}
      </Text>
      <Text variant="heading">{value}</Text>
      {sub && (
        <Text variant="caption" muted numberOfLines={1}>
          {sub}
        </Text>
      )}
    </View>
  );
}
