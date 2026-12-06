import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { AnimalRow } from '@/components/animal-row';
import { useEstiloEstado } from '@/components/potrero-items';
import { Button, Card, EmptyState, Grid, IconBadge, SectionHeader, Text, type IconName } from '@/components/ui';
import type { Animal } from '@/db/animales';
import {
  animalesEnPotrero,
  historialPotrero,
  laboresDePotrero,
  obtenerPotrero,
  resumenPotrero,
  type Labor,
  type Potrero,
  type PotreroResumen,
  type TrasladoPotrero,
} from '@/db/potreros';
import { formatDate, formatRelativo } from '@/lib/domain';
import { formatPesos } from '@/lib/movimientos';
import { ESTADO_POTRERO_LABEL, formatHa, formatUgg, textoEstado, tipoLabor } from '@/lib/potreros';
import { Fonts, Radius, Spacing, useTheme } from '@/theme';

type Datos = {
  potrero: Potrero;
  resumen: PotreroResumen | null;
  animales: Animal[];
  labores: Labor[];
  historial: TrasladoPotrero[];
};

export default function PotreroScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const [datos, setDatos] = useState<Datos | null>(null);
  const [noExiste, setNoExiste] = useState(false);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const potrero = await obtenerPotrero(db, id);
        if (!potrero) return setNoExiste(true);
        const [resumen, animales, labores, historial] = await Promise.all([
          resumenPotrero(db, potrero.nombre),
          animalesEnPotrero(db, potrero.nombre),
          laboresDePotrero(db, potrero.id),
          historialPotrero(db, potrero.nombre),
        ]);
        setDatos({ potrero, resumen, animales, labores, historial });
      })();
    }, [db, id])
  );

  if (noExiste) {
    return <EmptyState icon="map" title="Potrero no encontrado" message="Puede que se haya eliminado." />;
  }
  if (!datos) return null;
  const { potrero: p, resumen, animales, labores, historial } = datos;

  const meter = () =>
    router.push({ pathname: '/movimientos/registrar', params: { tipo: 'traslado', destino: p.nombre } });
  const sacar = () =>
    router.push({
      pathname: '/movimientos/registrar',
      params: { tipo: 'traslado', animalIds: animales.map((a) => a.id).join(',') },
    });

  return (
    <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 40 }}>
      <Stack.Screen
        options={{
          title: p.nombre,
          headerRight: () => (
            <Pressable
              onPress={() => router.push({ pathname: '/potreros/editar', params: { id: p.id } })}
              hitSlop={12}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, padding: 8 }}>
              <Ionicons name="create-outline" size={22} color={colors.primary} />
              <Text variant="label" color={colors.primary}>
                Editar
              </Text>
            </Pressable>
          ),
        }}
      />

      {resumen && <EstadoHero resumen={resumen} />}

      <Grid columns={2} gap={Spacing.sm}>
        <Dato icon="resize" label="Área" value={p.area_ha ? formatHa(p.area_ha) : '—'} />
        <Dato icon="paw" label="Animales" value={String(animales.length)} />
        <Dato
          icon="speedometer"
          label={p.area_ha ? 'Carga (UGG/ha)' : 'Carga (UGG)'}
          value={resumen && animales.length ? formatUgg(p.area_ha ? resumen.ugg / p.area_ha : resumen.ugg) : '—'}
        />
        <Dato icon="leaf" label="Pasto" value={p.forraje ?? '—'} />
      </Grid>
      <Text variant="caption" muted>
        Meta: {p.dias_ocupacion ?? '—'} días de ocupación y {p.dias_descanso ?? '—'} de descanso.
      </Text>

      <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
        <Button title="Meter animales" icon="enter-outline" onPress={meter} style={{ flex: 1, paddingHorizontal: Spacing.md }} />
        {animales.length > 0 && (
          <Button
            title="Sacar todos"
            icon="exit-outline"
            kind="secondary"
            onPress={sacar}
            style={{ flex: 1, paddingHorizontal: Spacing.md }}
          />
        )}
      </View>

      {/* ---------- Animales ---------- */}
      <SectionHeader title={`Animales (${animales.length})`} />
      {animales.length === 0 ? (
        <Card>
          <Text muted style={{ textAlign: 'center' }}>
            No hay animales en este potrero.
          </Text>
        </Card>
      ) : (
        <View style={{ gap: Spacing.sm }}>
          {animales.map((a) => (
            <AnimalRow key={a.id} animal={a} onPress={() => router.push({ pathname: '/animal/[id]', params: { id: a.id } })} />
          ))}
        </View>
      )}

      {/* ---------- Labores ---------- */}
      <SectionHeader
        title="Labores"
        action={
          <Pressable
            onPress={() => router.push({ pathname: '/potreros/labor', params: { potreroId: p.id } })}
            hitSlop={12}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="add" size={20} color={colors.primary} />
            <Text variant="label" color={colors.primary}>
              Registrar
            </Text>
          </Pressable>
        }
      />
      {labores.length === 0 ? (
        <Card>
          <Text muted style={{ textAlign: 'center' }}>
            Fertilizaciones, fumigaciones, guadañas, resiembras y cercas.
          </Text>
        </Card>
      ) : (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {labores.map((l, i) => (
            <LaborFila key={l.id} labor={l} ultima={i === labores.length - 1} />
          ))}
        </Card>
      )}

      {/* ---------- Historial ---------- */}
      {historial.length > 0 && (
        <>
          <SectionHeader title="Rotación" />
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            {historial.map((h, i) => (
              <HistorialFila key={h.lote_id} item={h} ultima={i === historial.length - 1} />
            ))}
          </Card>
        </>
      )}

      {p.notas && (
        <>
          <SectionHeader title="Notas" />
          <Card>
            <Text>{p.notas}</Text>
          </Card>
        </>
      )}
    </ScrollView>
  );
}

function EstadoHero({ resumen: r }: { resumen: PotreroResumen }) {
  const { colors } = useTheme();
  const s = useEstiloEstado(r.estado);
  const e = r.estado;
  const titulo = e.estado === 'ocupado' && e.excedido ? 'Hay que sacar el ganado' : ESTADO_POTRERO_LABEL[e.estado];
  let detalle: string | null = null;
  if (e.estado === 'ocupado') {
    detalle = e.dias === null ? 'Sin traslado registrado: no se sabe desde cuándo.' : `Desde el ${formatDate(r.entrada)}`;
    if (e.sacarEl) detalle += ` · salida prevista ${formatRelativo(e.sacarEl)}`;
  } else if (e.estado === 'descanso') {
    detalle = `Sin ganado desde el ${formatDate(r.salida)}${e.listoEl ? ` · listo ${formatRelativo(e.listoEl)}` : ''}`;
  } else if (e.estado === 'listo') {
    detalle = `Sin ganado desde el ${formatDate(r.salida)}`;
  } else {
    detalle = 'No hay traslados registrados en este potrero.';
  }

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.md,
        padding: Spacing.lg,
        borderRadius: Radius.lg,
        backgroundColor: s.soft,
        borderWidth: 1.5,
        borderColor: s.color,
      }}>
      <Ionicons name={s.icon} size={32} color={s.color} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="heading">{titulo}</Text>
        {e.estado !== 'libre' && (
          <Text variant="label" style={{ fontFamily: Fonts.bold }}>
            {textoEstado(e)}
          </Text>
        )}
        <Text variant="caption" color={colors.textMuted}>
          {detalle}
        </Text>
      </View>
    </View>
  );
}

function Dato({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <Card style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name={icon} size={16} color={colors.textMuted} />
        <Text variant="caption" muted>
          {label}
        </Text>
      </View>
      <Text variant="heading" numberOfLines={1}>
        {value}
      </Text>
    </Card>
  );
}

function LaborFila({ labor: l, ultima }: { labor: Labor; ultima: boolean }) {
  const { colors, modulos } = useTheme();
  const t = tipoLabor(l.tipo);
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/potreros/labor', params: { id: l.id } })}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.md,
        padding: Spacing.md,
        backgroundColor: pressed ? colors.surfaceAlt : 'transparent',
        borderBottomWidth: ultima ? 0 : 1,
        borderBottomColor: colors.border,
      })}>
      <IconBadge name={t.icon} color={modulos.potreros.color} background={modulos.potreros.soft} size={40} />
      <View style={{ flex: 1 }}>
        <Text variant="label">{t.label}</Text>
        <Text variant="caption" muted numberOfLines={1}>
          {[formatDate(l.fecha), l.descripcion].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {l.costo ? <Text variant="label">{formatPesos(l.costo)}</Text> : null}
    </Pressable>
  );
}

function HistorialFila({ item: h, ultima }: { item: TrasladoPotrero; ultima: boolean }) {
  const { colors, modulos } = useTheme();
  const entra = h.entran > 0;
  const n = entra ? h.entran : h.salen;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/movimientos/[lote]', params: { lote: h.lote_id } })}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.md,
        padding: Spacing.md,
        backgroundColor: pressed ? colors.surfaceAlt : 'transparent',
        borderBottomWidth: ultima ? 0 : 1,
        borderBottomColor: colors.border,
      })}>
      <IconBadge
        name={entra ? 'enter-outline' : 'exit-outline'}
        color={entra ? modulos.potreros.color : colors.textMuted}
        background={entra ? modulos.potreros.soft : colors.surfaceAlt}
        size={40}
      />
      <View style={{ flex: 1 }}>
        <Text variant="label">
          {entra ? 'Entraron' : 'Salieron'} {n} {n === 1 ? 'animal' : 'animales'}
        </Text>
        <Text variant="caption" muted numberOfLines={1}>
          {entra ? `desde ${h.otro ?? 'sin potrero'}` : `hacia ${h.otro ?? '—'}`}
        </Text>
      </View>
      <Text variant="caption" muted>
        {formatDate(h.fecha)}
      </Text>
    </Pressable>
  );
}
