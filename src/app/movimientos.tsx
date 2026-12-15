import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Button, Card, ChipGroup, EmptyState, IconBadge, SectionHeader, Text } from '@/components/ui';
import { listarLotes, resumenAnio, type LoteResumen, type ResumenAnio } from '@/db/movimientos';
import { formatDate } from '@/lib/domain';
import { formatPesos, tipoMovimiento, TIPOS_MOVIMIENTO, type TipoMovimiento } from '@/lib/movimientos';
import { formatKg } from '@/lib/pesajes';
import { Fonts, Radius, Spacing, useTheme } from '@/theme';

function describirLote(l: LoteResumen) {
  const quien = l.animales === 1 ? `Arete ${l.primer_arete}` : `${l.animales} animales`;
  switch (l.tipo) {
    case 'venta':
    case 'compra':
      return [quien, l.contraparte, l.peso_total ? formatKg(l.peso_total) : null].filter(Boolean).join(' · ');
    case 'muerte':
      return [quien, l.causa].filter(Boolean).join(' · ');
    case 'traslado':
      return `${quien} → ${l.potrero_destino}`;
  }
}

export default function MovimientosScreen() {
  const db = useSQLiteContext();
  const { colors, modulos } = useTheme();
  const anio = new Date().getFullYear();
  const [resumen, setResumen] = useState<ResumenAnio | null>(null);
  const [lotes, setLotes] = useState<LoteResumen[]>([]);
  const [filtro, setFiltro] = useState<TipoMovimiento | null>(null);

  useFocusEffect(
    useCallback(() => {
      resumenAnio(db, anio).then(setResumen);
      listarLotes(db, { tipo: filtro }).then(setLotes);
    }, [db, anio, filtro])
  );

  const balance = (resumen?.ventas.total ?? 0) - (resumen?.compras.total ?? 0);

  return (
    <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 40 }}>
      <View style={{ padding: Spacing.lg, borderRadius: Radius.lg, backgroundColor: modulos.movimientos.color, gap: Spacing.md }}>
        <Text variant="label" color={colors.onPrimary}>
          Año {anio}
        </Text>
        <View style={{ flexDirection: 'row', gap: Spacing.md }}>
          <Cifra
            label={`Ventas · ${resumen?.ventas.animales ?? 0}`}
            value={formatPesos(resumen?.ventas.total ?? 0)}
          />
          <Cifra
            label={`Compras · ${resumen?.compras.animales ?? 0}`}
            value={formatPesos(resumen?.compras.total ?? 0)}
          />
        </View>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            paddingTop: Spacing.md,
            borderTopWidth: 1,
            borderTopColor: 'rgba(255,255,255,0.25)',
          }}>
          <Text variant="label" color={colors.onPrimary}>
            Ventas − compras
          </Text>
          <Text variant="label" color={colors.onPrimary}>
            {balance < 0 ? '− ' : ''}
            {formatPesos(Math.abs(balance))}
          </Text>
        </View>
        {(resumen?.muertes ?? 0) > 0 && (
          <Text variant="caption" color={colors.onPrimary}>
            {resumen!.muertes} {resumen!.muertes === 1 ? 'muerte' : 'muertes'} en el año
          </Text>
        )}
      </View>

      <Button title="Registrar movimiento" icon="add" onPress={() => router.push('/movimientos/registrar')} />

      <SectionHeader title="Historial" />
      <ChipGroup<TipoMovimiento>
        scroll
        allowNone
        value={filtro}
        onChange={setFiltro}
        options={TIPOS_MOVIMIENTO.map((t) => ({ value: t.value, label: t.label, icon: t.icon }))}
      />

      {lotes.length === 0 ? (
        <Card>
          <EmptyState
            icon="swap-horizontal"
            title="Sin movimientos"
            message="Registra ventas, compras, muertes y traslados entre potreros."
          />
        </Card>
      ) : (
        <View style={{ gap: Spacing.sm }}>
          {lotes.map((l) => {
            const info = tipoMovimiento(l.tipo);
            return (
              <Card
                key={l.lote_id}
                onPress={() => router.push({ pathname: '/movimientos/[lote]', params: { lote: l.lote_id } })}
                style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md }}>
                <IconBadge
                  name={info.icon}
                  color={l.tipo === 'muerte' ? colors.danger : colors.primary}
                  background={l.tipo === 'muerte' ? colors.dangerSoft : colors.primarySoft}
                  size={40}
                />
                <View style={{ flex: 1 }}>
                  <Text variant="label">
                    {info.label} · {formatDate(l.fecha)}
                  </Text>
                  <Text variant="caption" muted numberOfLines={1}>
                    {describirLote(l)}
                  </Text>
                </View>
                {l.total ? <Text variant="label">{formatPesos(l.total)}</Text> : null}
                <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
              </Card>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

function Cifra({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text variant="caption" color={colors.onPrimary}>
        {label}
      </Text>
      <Text style={{ fontFamily: Fonts.extrabold, fontSize: 20 }} color={colors.onPrimary} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}
