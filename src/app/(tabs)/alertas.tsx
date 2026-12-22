import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AlertaInsumoItem } from '@/components/insumo-items';
import { AlertaPotreroItem } from '@/components/potrero-items';
import { AlertaReproItem, alertasOrdenadas } from '@/components/repro-items';
import { ProximaDosisItem, RetiroItem } from '@/components/sanidad-items';
import { EmptyState, SectionHeader, Text } from '@/components/ui';
import { alertasInsumos, listarInsumos, type InsumoResumen } from '@/db/insumos';
import { listarPotreros, type PotreroResumen } from '@/db/potreros';
import { estadoHato, type HembraRepro } from '@/db/reproduccion';
import {
  descartarProxima,
  proximasDosis,
  retirosVigentes,
  type EventoResumen,
  type Retiro,
} from '@/db/sanidad';
import { Spacing, useTheme } from '@/theme';

export default function AlertasScreen() {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const [retiros, setRetiros] = useState<Retiro[]>([]);
  const [proximas, setProximas] = useState<EventoResumen[]>([]);
  const [hato, setHato] = useState<HembraRepro[]>([]);
  const [potreros, setPotreros] = useState<PotreroResumen[]>([]);
  const [insumos, setInsumos] = useState<InsumoResumen[]>([]);
  const [listo, setListo] = useState(false);

  const cargar = useCallback(() => {
    Promise.all([retirosVigentes(db), proximasDosis(db, 15), estadoHato(db), listarPotreros(db), listarInsumos(db)]).then(([r, p, h, po, ins]) => {
      setRetiros(r);
      setProximas(p);
      setHato(h);
      setPotreros(po);
      setInsumos(ins);
      setListo(true);
    });
  }, [db]);

  useFocusEffect(cargar);

  const repro = alertasOrdenadas(hato);
  const sacar = potreros.filter((p) => p.estado.estado === 'ocupado' && p.estado.excedido);
  const listos = potreros.filter((p) => p.estado.estado === 'listo').map((p) => p.nombre);
  const { bajos, porVencer } = alertasInsumos(insumos);
  const vacio =
    listo &&
    retiros.length === 0 &&
    proximas.length === 0 &&
    repro.length === 0 &&
    sacar.length === 0 &&
    bajos.length === 0 &&
    porVencer.length === 0;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 40 }}>
        <Text variant="title">Alertas</Text>

        {vacio && (
          <EmptyState
            icon="checkmark-circle"
            title="Todo al día"
            message="No hay partos próximos, dosis pendientes ni animales en retiro."
          />
        )}

        {repro.length > 0 && (
          <>
            <SectionHeader title="Reproducción" />
            <View style={{ gap: Spacing.sm }}>
              {repro.map(({ hembra, alerta }) => (
                <AlertaReproItem key={`${hembra.id}-${alerta.tipo}`} hembra={hembra} alerta={alerta} />
              ))}
            </View>
          </>
        )}

        {proximas.length > 0 && (
          <>
            <SectionHeader title="Dosis pendientes" />
            <View style={{ gap: Spacing.sm }}>
              {proximas.map((e) => (
                <ProximaDosisItem key={e.id} evento={e} onDescartar={() => descartarProxima(db, e.id).then(cargar)} />
              ))}
            </View>
          </>
        )}

        {sacar.length > 0 && (
          <>
            <SectionHeader title="Potreros" />
            <View style={{ gap: Spacing.sm }}>
              {sacar.map((p) => (
                <AlertaPotreroItem key={p.nombre} potrero={p} listos={listos} />
              ))}
            </View>
          </>
        )}

        {(bajos.length > 0 || porVencer.length > 0) && (
          <>
            <SectionHeader title="Insumos" />
            <View style={{ gap: Spacing.sm }}>
              {porVencer.map((i) => (
                <AlertaInsumoItem key={`v-${i.id}`} insumo={i} motivo="vence" />
              ))}
              {bajos.map((i) => (
                <AlertaInsumoItem key={`b-${i.id}`} insumo={i} motivo="bajo" />
              ))}
            </View>
          </>
        )}

        {retiros.length > 0 && (
          <>
            <SectionHeader title="Animales en retiro" />
            <View style={{ gap: Spacing.sm }}>
              {retiros.map((r) => (
                <RetiroItem key={`${r.animal_id}-${r.tipo}`} retiro={r} />
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
