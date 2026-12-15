import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { EventoItem, ProximaDosisItem, RetiroItem } from '@/components/sanidad-items';
import { Button, Card, EmptyState, SectionHeader } from '@/components/ui';
import {
  descartarProxima,
  listarEventos,
  proximasDosis,
  retirosVigentes,
  type EventoResumen,
  type Retiro,
} from '@/db/sanidad';
import { Spacing } from '@/theme';

export default function SanidadScreen() {
  const db = useSQLiteContext();
  const [retiros, setRetiros] = useState<Retiro[]>([]);
  const [proximas, setProximas] = useState<EventoResumen[]>([]);
  const [eventos, setEventos] = useState<EventoResumen[]>([]);

  const cargar = useCallback(() => {
    retirosVigentes(db).then(setRetiros);
    proximasDosis(db, 15).then(setProximas);
    listarEventos(db, 50).then(setEventos);
  }, [db]);

  useFocusEffect(cargar);

  return (
    <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 40 }}>
      <Button title="Registrar aplicación" icon="add" onPress={() => router.push('/sanidad/registrar')} />

      {retiros.length > 0 && (
        <>
          <SectionHeader title={`En retiro (${retiros.length})`} />
          <View style={{ gap: Spacing.sm }}>
            {retiros.map((r) => (
              <RetiroItem key={`${r.animal_id}-${r.tipo}`} retiro={r} />
            ))}
          </View>
        </>
      )}

      {proximas.length > 0 && (
        <>
          <SectionHeader title="Próximas dosis" />
          <View style={{ gap: Spacing.sm }}>
            {proximas.map((e) => (
              <ProximaDosisItem
                key={e.id}
                evento={e}
                onDescartar={() => descartarProxima(db, e.id).then(cargar)}
              />
            ))}
          </View>
        </>
      )}

      <SectionHeader title="Historial" />
      {eventos.length === 0 ? (
        <Card>
          <EmptyState
            icon="medkit"
            title="Sin registros de sanidad"
            message="Registra vacunas, purgas y tratamientos. Puedes aplicar uno a varios animales a la vez."
          />
        </Card>
      ) : (
        <View style={{ gap: Spacing.sm }}>
          {eventos.map((e) => (
            <EventoItem
              key={e.id}
              evento={e}
              subtitle={e.animales === 1 ? `Arete ${e.primer_arete}` : `${e.animales} animales`}
            />
          ))}
        </View>
      )}
    </ScrollView>
  );
}
