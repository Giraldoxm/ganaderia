import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { AlertaInsumoItem, InsumoCard } from '@/components/insumo-items';
import { Aparecer, Button, Card, ChipGroup, EmptyState, Grid, SectionHeader, Text } from '@/components/ui';
import { alertasInsumos, listarInsumos, type InsumoResumen } from '@/db/insumos';
import { CATEGORIAS_INSUMO, type CategoriaInsumo } from '@/lib/insumos';
import { formatPesos } from '@/lib/movimientos';
import { Fonts, Radius, Spacing, useTheme } from '@/theme';

export default function InsumosScreen() {
  const db = useSQLiteContext();
  const { colors, modulos } = useTheme();
  const [insumos, setInsumos] = useState<InsumoResumen[]>([]);
  const [categoria, setCategoria] = useState<CategoriaInsumo | null>(null);
  const [listo, setListo] = useState(false);

  useFocusEffect(
    useCallback(() => {
      listarInsumos(db).then((l) => {
        setInsumos(l);
        setListo(true);
      });
    }, [db])
  );

  const { bajos, porVencer } = alertasInsumos(insumos);
  const valor = insumos.reduce((s, i) => s + (i.costoUnitario && i.stock > 0 ? i.costoUnitario * i.stock : 0), 0);
  const usadas = CATEGORIAS_INSUMO.filter((c) => insumos.some((i) => i.categoria === c.value));
  const lista = insumos.filter((i) => !categoria || i.categoria === categoria);

  if (listo && insumos.length === 0) {
    return (
      <ScrollView contentContainerStyle={{ padding: Spacing.lg }}>
        <Card>
          <EmptyState
            icon="cube"
            title="Sin insumos"
            message="Registra vacunas, medicamentos, sal, concentrado, fertilizantes y pajillas. Al aplicar una vacuna o inseminar, se descuentan solos."
            action={<Button title="Nuevo insumo" icon="add" onPress={() => router.push('/insumos/editar')} />}
          />
        </Card>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 40 }}>
      <Aparecer>
        <Grid columns={2} gap={Spacing.sm}>
          <View style={{ padding: Spacing.lg, borderRadius: Radius.lg, backgroundColor: modulos.insumos.color, gap: 2 }}>
            <Text variant="caption" color={colors.onPrimary}>
              Valor en bodega
            </Text>
            <Text style={{ fontFamily: Fonts.extrabold, fontSize: 22 }} color={colors.onPrimary} numberOfLines={1} adjustsFontSizeToFit>
              {valor ? formatPesos(valor) : '—'}
            </Text>
            <Text variant="caption" color={colors.onPrimary}>
              al último precio
            </Text>
          </View>
          <Card style={{ gap: 2 }}>
            <Text variant="caption" muted>
              Por comprar
            </Text>
            <Text style={{ fontFamily: Fonts.extrabold, fontSize: 24 }} color={bajos.length ? colors.danger : colors.text}>
              {bajos.length}
            </Text>
            <Text variant="caption" muted>
              {porVencer.length ? `${porVencer.length} por vencer` : `de ${insumos.length} insumos`}
            </Text>
          </Card>
        </Grid>
      </Aparecer>

      <Button title="Nuevo insumo" icon="add" onPress={() => router.push('/insumos/editar')} />

      {(bajos.length > 0 || porVencer.length > 0) && (
        <>
          <SectionHeader title="Para revisar" />
          <View style={{ gap: Spacing.sm }}>
            {bajos.map((i) => (
              <AlertaInsumoItem key={`b-${i.id}`} insumo={i} motivo="bajo" />
            ))}
            {porVencer.map((i) => (
              <AlertaInsumoItem key={`v-${i.id}`} insumo={i} motivo="vence" />
            ))}
          </View>
        </>
      )}

      <SectionHeader title="Inventario" />
      {usadas.length > 1 && (
        <ChipGroup<CategoriaInsumo>
          scroll
          allowNone
          value={categoria}
          onChange={setCategoria}
          options={usadas.map((c) => ({ value: c.value, label: c.label }))}
        />
      )}
      <View style={{ gap: Spacing.sm }}>
        {lista.map((i, n) => (
          <Aparecer key={i.id} index={n}>
            <InsumoCard insumo={i} />
          </Aparecer>
        ))}
      </View>
    </ScrollView>
  );
}
