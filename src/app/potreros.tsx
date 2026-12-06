import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { PotreroCard } from '@/components/potrero-items';
import { Aparecer, Button, Card, EmptyState, Grid, SectionHeader, Text } from '@/components/ui';
import { listarPotreros, type PotreroResumen } from '@/db/potreros';
import { formatHa, formatUgg } from '@/lib/potreros';
import { Fonts, Radius, Spacing, useTheme } from '@/theme';

function Cifra({ label, valor, sub, destacada }: { label: string; valor: string; sub?: string; destacada?: boolean }) {
  const { colors, modulos } = useTheme();
  if (destacada) {
    return (
      <View style={{ padding: Spacing.lg, borderRadius: Radius.lg, backgroundColor: modulos.potreros.color, gap: 2 }}>
        <Text variant="caption" color={colors.onPrimary}>
          {label}
        </Text>
        <Text style={{ fontFamily: Fonts.extrabold, fontSize: 24 }} color={colors.onPrimary}>
          {valor}
        </Text>
        {sub && (
          <Text variant="caption" color={colors.onPrimary}>
            {sub}
          </Text>
        )}
      </View>
    );
  }
  return (
    <Card style={{ gap: 2 }}>
      <Text variant="caption" muted>
        {label}
      </Text>
      <Text style={{ fontFamily: Fonts.extrabold, fontSize: 24 }}>{valor}</Text>
      {sub && (
        <Text variant="caption" muted>
          {sub}
        </Text>
      )}
    </Card>
  );
}

export default function PotrerosScreen() {
  const db = useSQLiteContext();
  const [potreros, setPotreros] = useState<PotreroResumen[]>([]);
  const [listo, setListo] = useState(false);

  useFocusEffect(
    useCallback(() => {
      listarPotreros(db).then((p) => {
        setPotreros(p);
        setListo(true);
      });
    }, [db])
  );

  const ocupados = potreros.filter((p) => p.estado.estado === 'ocupado').length;
  const listos = potreros.filter((p) => p.estado.estado === 'listo').length;
  const area = potreros.reduce((s, p) => s + (p.area_ha ?? 0), 0);
  // Carga global: solo animales en potreros con área conocida.
  const conArea = potreros.filter((p) => p.area_ha);
  const uggConArea = conArea.reduce((s, p) => s + p.ugg, 0);

  return (
    <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 40 }}>
      {listo && potreros.length === 0 ? (
        <Card>
          <EmptyState
            icon="map"
            title="Sin potreros"
            message="Crea tus potreros con su área y los días de descanso y ocupación. La rotación se calcula con los traslados."
            action={<Button title="Nuevo potrero" icon="add" onPress={() => router.push('/potreros/editar')} />}
          />
        </Card>
      ) : (
        <>
          <Aparecer>
            <Grid columns={2} gap={Spacing.sm}>
              <Cifra destacada label="Ocupados" valor={String(ocupados)} sub={`de ${potreros.length} potreros`} />
              <Cifra label="Listos para entrar" valor={String(listos)} sub="descanso cumplido" />
              <Cifra label="Área registrada" valor={area ? formatHa(area) : '—'} />
              <Cifra
                label="Carga por hectárea"
                valor={area ? formatUgg(uggConArea / area) : '—'}
                sub={area ? 'animales adultos por ha' : 'falta el área'}
              />
            </Grid>
          </Aparecer>

          <Button title="Nuevo potrero" icon="add" onPress={() => router.push('/potreros/editar')} />

          <SectionHeader title="Potreros" />
          <View style={{ gap: Spacing.sm }}>
            {potreros.map((p, i) => (
              <Aparecer key={p.id ?? p.nombre} index={i}>
                <PotreroCard potrero={p} />
              </Aparecer>
            ))}
          </View>
          <Text variant="caption" muted style={{ textAlign: 'center' }}>
            La ocupación y el descanso se calculan con los traslados en Movimientos. La carga cuenta cada 450 kg de animal como un adulto (UGG): un ternero cuenta menos y un toro, más.
          </Text>
        </>
      )}
    </ScrollView>
  );
}
