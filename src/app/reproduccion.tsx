import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { AlertaReproItem, alertasOrdenadas, EstadoReproBadge } from '@/components/repro-items';
import { Button, Card, ChipGroup, EmptyState, SectionHeader, Text } from '@/components/ui';
import { estadoHato, indicadoresRepro, type HembraRepro, type IndicadoresRepro } from '@/db/reproduccion';
import { formatDate } from '@/lib/domain';
import { Fonts, Radius, Spacing, useTheme } from '@/theme';

type Filtro = 'todas' | 'prenada' | 'servida' | 'vacia' | 'seca';

const FILTROS: { value: Filtro; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'prenada', label: 'Preñadas' },
  { value: 'servida', label: 'Servidas' },
  { value: 'vacia', label: 'Vacías' },
  { value: 'seca', label: 'Secas' },
];

function cumple(h: HembraRepro, f: Filtro) {
  if (f === 'todas') return true;
  if (f === 'seca') return h.estado.enOrdeno === false;
  if (f === 'vacia') return h.estado.estado === 'vacia' || h.estado.estado === 'sin_datos';
  return h.estado.estado === f;
}

function datoClave(h: HembraRepro): { valor: string; detalle: string } | null {
  const e = h.estado;
  if (e.fpp) return { valor: formatDate(e.fpp), detalle: 'parto probable' };
  if (e.diasPosparto !== null) return { valor: `${e.diasPosparto} días`, detalle: 'posparto' };
  return null;
}

export default function ReproduccionScreen() {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const [hato, setHato] = useState<HembraRepro[]>([]);
  const [ind, setInd] = useState<IndicadoresRepro | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('todas');

  useFocusEffect(
    useCallback(() => {
      estadoHato(db).then(async (h) => {
        setHato(h);
        setInd(await indicadoresRepro(db, h));
      });
    }, [db])
  );

  const contar = (f: Filtro) => hato.filter((h) => cumple(h, f)).length;
  const pendientes = alertasOrdenadas(hato);
  const lista = hato.filter((h) => cumple(h, filtro));

  return (
    <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 40 }}>
      <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
        <Stat label="Preñadas" value={contar('prenada')} highlight onPress={() => setFiltro('prenada')} />
        <Stat label="Servidas" value={contar('servida')} onPress={() => setFiltro('servida')} />
        <Stat label="Vacías" value={contar('vacia')} onPress={() => setFiltro('vacia')} />
      </View>

      <Card style={{ flexDirection: 'row' }}>
        <Indicador label="Días abiertos" value={ind?.diasAbiertos} hint="prom. preñadas" />
        <View style={{ width: 1, backgroundColor: colors.border, marginHorizontal: Spacing.md }} />
        <Indicador label="Entre partos" value={ind?.intervaloPartos} hint="intervalo prom." />
      </Card>

      <Button title="Registrar evento" icon="add" onPress={() => router.push('/reproduccion/registrar')} />

      {pendientes.length > 0 && (
        <>
          <SectionHeader title={`Pendientes (${pendientes.length})`} />
          <View style={{ gap: Spacing.sm }}>
            {pendientes.map(({ hembra, alerta }) => (
              <AlertaReproItem key={`${hembra.id}-${alerta.tipo}`} hembra={hembra} alerta={alerta} />
            ))}
          </View>
        </>
      )}

      <SectionHeader title="Hembras" />
      <ChipGroup<Filtro>
        scroll
        value={filtro}
        onChange={(f) => f && setFiltro(f)}
        options={FILTROS.map((f) => ({ ...f, label: `${f.label} (${contar(f.value)})` }))}
      />

      {hato.length === 0 ? (
        <Card>
          <EmptyState
            icon="heart"
            title="No hay vacas ni novillas"
            message='Registra animales con categoría "Vaca" o "Novilla" para llevar su reproducción.'
          />
        </Card>
      ) : lista.length === 0 ? (
        <Text muted>Ninguna hembra en este grupo.</Text>
      ) : (
        <View style={{ gap: Spacing.sm }}>
          {lista.map((h) => {
            const dato = datoClave(h);
            return (
              <Card
                key={h.id}
                onPress={() => router.push({ pathname: '/animal/[id]', params: { id: h.id } })}
                style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md }}>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text variant="label">
                    <Text style={{ fontFamily: Fonts.extrabold, fontSize: 17 }}>{h.arete}</Text>
                    {h.nombre ? ` · ${h.nombre}` : ''}
                  </Text>
                  <EstadoReproBadge estado={h.estado} />
                </View>
                {dato && (
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text variant="label">{dato.valor}</Text>
                    <Text variant="caption" muted>
                      {dato.detalle}
                    </Text>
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

function Stat({
  label,
  value,
  highlight,
  onPress,
}: {
  label: string;
  value: number;
  highlight?: boolean;
  onPress: () => void;
}) {
  const { colors, modulos } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        padding: Spacing.md,
        borderRadius: Radius.lg,
        backgroundColor: highlight ? modulos.reproduccion.color : pressed ? colors.surfaceAlt : colors.surface,
        borderWidth: highlight ? 0 : 1,
        borderColor: colors.border,
      })}>
      <Text style={{ fontFamily: Fonts.extrabold, fontSize: 28 }} color={highlight ? colors.onPrimary : colors.text}>
        {value}
      </Text>
      <Text variant="caption" color={highlight ? colors.onPrimary : colors.textMuted}>
        {label}
      </Text>
    </Pressable>
  );
}

function Indicador({ label, value, hint }: { label: string; value: number | null | undefined; hint: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text variant="caption" muted>
        {label}
      </Text>
      <Text style={{ fontFamily: Fonts.extrabold, fontSize: 22 }}>{value != null ? `${value} días` : '—'}</Text>
      <Text variant="caption" muted>
        {hint}
      </Text>
    </View>
  );
}
