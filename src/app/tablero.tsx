import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { EstadoReproBadge } from '@/components/repro-items';
import { Aparecer, Button, Card, Field, Input, SectionHeader, Text } from '@/components/ui';
import { comparativo, datosVacas, guardarMetas, indicadores, leerMetas, type Indicadores, type Periodo } from '@/db/tablero';
import { parseNumero } from '@/lib/domain';
import { formatPesos } from '@/lib/movimientos';
import { formatGdp } from '@/lib/pesajes';
import {
  mejoresVacas,
  METAS_DEFECTO,
  motivosDescarte,
  REGLAS_DESCARTE,
  semaforo,
  variacion,
  type DatosVaca,
  type Metas,
  type Semaforo,
} from '@/lib/tablero';
import { Fonts, Radius, Spacing, useTheme } from '@/theme';

export default function TableroScreen() {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const [metas, setMetas] = useState<Metas>(METAS_DEFECTO);
  const [ind, setInd] = useState<Indicadores | null>(null);
  const [comp, setComp] = useState<{ actual: Periodo; anterior: Periodo } | null>(null);
  const [vacas, setVacas] = useState<DatosVaca[]>([]);
  const [promedio, setPromedio] = useState<number | null>(null);
  const [editando, setEditando] = useState(false);

  useFocusEffect(
    useCallback(() => {
      leerMetas(db).then(setMetas);
      indicadores(db).then(setInd);
      comparativo(db).then(setComp);
      datosVacas(db).then((d) => {
        setVacas(d.vacas);
        setPromedio(d.promedioHato);
      });
    }, [db])
  );

  const descarte = vacas
    .map((v) => ({ vaca: v, motivos: motivosDescarte(v, promedio) }))
    .filter((x) => x.motivos.length > 0)
    .sort((a, b) => b.motivos.length - a.motivos.length);
  const mejores = mejoresVacas(vacas, promedio);

  return (
    <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Text muted>Analiza lo que ya registras y te dice qué está bien, qué mejorar y qué vacas revisar.</Text>

      {/* ---------- Metas ---------- */}
      <Aparecer>
        <SectionHeader
          title="Metas"
          action={
            <Pressable onPress={() => setEditando((e) => !e)} hitSlop={10}>
              <Text variant="label" color={colors.primary}>
                {editando ? 'Cerrar' : 'Ajustar metas'}
              </Text>
            </Pressable>
          }
        />
      </Aparecer>
      {editando ? (
        <EditorMetas
          metas={metas}
          onGuardar={async (m) => {
            await guardarMetas(db, m);
            setMetas(m);
            setEditando(false);
          }}
        />
      ) : (
        <Aparecer index={1}>
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            <FilaMeta
              titulo="Litros por vaca al día"
              valor={ind?.litrosVaca != null ? `${ind.litrosVaca} L` : '—'}
              meta={`meta ${metas.litrosVaca} L`}
              estado={semaforo(ind?.litrosVaca ?? null, metas.litrosVaca, true)}
              detalle={ind ? `${ind.vacasEnOrdeno} vacas en ordeño · últimos 30 días` : undefined}
            />
            <FilaMeta
              titulo="Intervalo entre partos"
              valor={ind?.iep != null ? `${ind.iep} días` : '—'}
              meta={`meta ${metas.iep} días`}
              estado={semaforo(ind?.iep ?? null, metas.iep, false)}
            />
            <FilaMeta
              titulo="Días abiertos"
              valor={ind?.diasAbiertos != null ? `${ind.diasAbiertos} días` : '—'}
              meta={`meta ${metas.diasAbiertos} días`}
              estado={semaforo(ind?.diasAbiertos ?? null, metas.diasAbiertos, false)}
              detalle="Del parto a la nueva preñez"
            />
            <FilaMeta
              titulo="Ganancia de peso"
              valor={ind?.gdp != null ? formatGdp(ind.gdp) : '—'}
              meta={`meta ${metas.gdp} g/día`}
              estado={semaforo(ind?.gdp ?? null, metas.gdp, true)}
            />
            <FilaMeta
              titulo="Margen por litro"
              valor={ind?.margenLitro != null ? `${ind.margenLitro < 0 ? '− ' : ''}${formatPesos(Math.abs(ind.margenLitro))}` : '—'}
              meta="precio − costo"
              estado={semaforo(ind?.margenLitro ?? null, 0, true, 0)}
              detalle={ind?.margenLitro == null ? 'Necesita precio de la leche y gastos del mes' : undefined}
              ultima
            />
          </Card>
        </Aparecer>
      )}

      {/* ---------- Comparativo ---------- */}
      {comp && (
        <Aparecer index={2}>
          <SectionHeader title="Últimos 30 días vs. los 30 anteriores" />
          <Card style={{ gap: Spacing.md, marginTop: Spacing.sm }}>
            <FilaComparativa titulo="Leche por día" actual={comp.actual.lecheDiaria} anterior={comp.anterior.lecheDiaria} formato={(n) => `${n} L`} subirEsBueno />
            <FilaComparativa titulo="Partos" actual={comp.actual.partos} anterior={comp.anterior.partos} formato={String} subirEsBueno />
            <FilaComparativa titulo="Gastos" actual={comp.actual.gastos} anterior={comp.anterior.gastos} formato={formatPesos} subirEsBueno={false} />
            <FilaComparativa titulo="Ventas de animales" actual={comp.actual.ventas} anterior={comp.anterior.ventas} formato={formatPesos} subirEsBueno />
          </Card>
        </Aparecer>
      )}

      {/* ---------- Descarte ---------- */}
      <Aparecer index={3}>
        <SectionHeader title={`Vacas para revisar (${descarte.length})`} />
      </Aparecer>
      {descarte.length === 0 ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
          <Ionicons name="checkmark-circle" size={26} color={colors.success} />
          <Text style={{ flex: 1 }}>Ninguna vaca cumple los criterios de descarte.</Text>
        </Card>
      ) : (
        descarte.map(({ vaca, motivos }, i) => (
          <Aparecer key={vaca.id} index={4 + i}>
            <Card
              onPress={() => router.push({ pathname: '/animal/[id]', params: { id: vaca.id } })}
              style={{ gap: Spacing.sm, borderLeftWidth: 4, borderLeftColor: colors.danger }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text variant="label">
                  <Text style={{ fontFamily: Fonts.extrabold, fontSize: 17 }}>{vaca.arete}</Text>
                  {vaca.nombre ? ` · ${vaca.nombre}` : ''}
                </Text>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </View>
              {motivos.map((m) => (
                <View key={m} style={{ flexDirection: 'row', gap: 6 }}>
                  <Ionicons name="alert-circle" size={16} color={colors.danger} style={{ marginTop: 1 }} />
                  <Text variant="caption" style={{ flex: 1 }}>
                    {m}
                  </Text>
                </View>
              ))}
            </Card>
          </Aparecer>
        ))
      )}

      {/* ---------- Mejores ---------- */}
      {mejores.length > 0 && (
        <>
          <SectionHeader title="Mejores vacas" />
          <Text variant="caption" muted style={{ marginTop: -Spacing.sm }}>
            Mayor producción y sin motivos de descarte: buenas madres para guardar sus crías.
          </Text>
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            {mejores.map((v, i) => (
              <Pressable
                key={v.id}
                onPress={() => router.push({ pathname: '/animal/[id]', params: { id: v.id } })}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: Spacing.md,
                  padding: Spacing.lg,
                  backgroundColor: pressed ? colors.surfaceAlt : 'transparent',
                  borderBottomWidth: i < mejores.length - 1 ? 1 : 0,
                  borderBottomColor: colors.border,
                })}>
                <View
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    backgroundColor: i === 0 ? colors.accent : colors.surfaceAlt,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Text variant="label" color={i === 0 ? colors.onAccent : colors.text}>
                    {i + 1}
                  </Text>
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text variant="label">
                    <Text style={{ fontFamily: Fonts.extrabold }}>{v.arete}</Text>
                    {v.nombre ? ` · ${v.nombre}` : ''}
                  </Text>
                  <EstadoReproBadge estado={v.estado} />
                </View>
                <Text variant="heading">{v.promedioLitros!.toFixed(1)} L</Text>
              </Pressable>
            ))}
          </Card>
        </>
      )}

      <Card style={{ backgroundColor: colors.surfaceAlt, gap: 4 }}>
        <Text variant="label">Criterios para revisar una vaca</Text>
        <Text variant="caption" muted>
          Produce menos de la mitad del promedio · más de {REGLAS_DESCARTE.diasVaciaPosparto} días vacía después del parto ·{' '}
          {REGLAS_DESCARTE.serviciosSinPrenez} o más servicios sin preñez · {REGLAS_DESCARTE.abortos} o más abortos ·{' '}
          {REGLAS_DESCARTE.tratamientosAnio} o más tratamientos en un año · {REGLAS_DESCARTE.edadAnios} años o más.
        </Text>
      </Card>
    </ScrollView>
  );
}

const SEMAFORO_TEXTO: Record<Semaforo, string> = { verde: 'Cumple', amarillo: 'Cerca', rojo: 'Lejos', sin_datos: 'Sin datos' };

function FilaMeta({
  titulo,
  valor,
  meta,
  estado,
  detalle,
  ultima,
}: {
  titulo: string;
  valor: string;
  meta: string;
  estado: Semaforo;
  detalle?: string;
  ultima?: boolean;
}) {
  const { colors } = useTheme();
  const tono = {
    verde: { bg: '#DCFCE7', fg: '#166534', icon: 'checkmark-circle' as const },
    amarillo: { bg: colors.accentSoft, fg: colors.onAccent, icon: 'remove-circle' as const },
    rojo: { bg: colors.dangerSoft, fg: colors.danger, icon: 'close-circle' as const },
    sin_datos: { bg: colors.surfaceAlt, fg: colors.textMuted, icon: 'ellipse-outline' as const },
  }[estado];
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.md,
        padding: Spacing.lg,
        borderBottomWidth: ultima ? 0 : 1,
        borderBottomColor: colors.border,
      }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="label">{titulo}</Text>
        <Text variant="caption" muted>
          {meta}
          {detalle ? ` · ${detalle}` : ''}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        <Text variant="heading">{valor}</Text>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            backgroundColor: tono.bg,
            borderRadius: Radius.pill,
            paddingHorizontal: 8,
            paddingVertical: 2,
          }}>
          <Ionicons name={tono.icon} size={12} color={tono.fg} />
          <Text variant="caption" color={tono.fg} style={{ fontSize: 12 }}>
            {SEMAFORO_TEXTO[estado]}
          </Text>
        </View>
      </View>
    </View>
  );
}

function FilaComparativa({
  titulo,
  actual,
  anterior,
  formato,
  subirEsBueno,
}: {
  titulo: string;
  actual: number;
  anterior: number;
  formato: (n: number) => string;
  subirEsBueno: boolean;
}) {
  const { colors } = useTheme();
  const v = variacion(actual, anterior);
  const bueno = v === null || v === 0 ? null : v > 0 === subirEsBueno;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
      <View style={{ flex: 1 }}>
        <Text variant="label">{titulo}</Text>
        <Text variant="caption" muted>
          antes: {formato(anterior)}
        </Text>
      </View>
      <Text variant="heading">{formato(actual)}</Text>
      <View style={{ width: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 2 }}>
        {v !== null && v !== 0 && (
          <Ionicons name={v > 0 ? 'arrow-up' : 'arrow-down'} size={14} color={bueno ? colors.success : colors.danger} />
        )}
        <Text variant="caption" muted>
          {v === null ? '—' : `${v > 0 ? '+' : ''}${v}%`}
        </Text>
      </View>
    </View>
  );
}

function EditorMetas({ metas, onGuardar }: { metas: Metas; onGuardar: (m: Metas) => void }) {
  const [m, setM] = useState({
    litrosVaca: String(metas.litrosVaca),
    iep: String(metas.iep),
    diasAbiertos: String(metas.diasAbiertos),
    gdp: String(metas.gdp),
  });
  const campo = (k: keyof typeof m, label: string, hint: string) => (
    <Field label={label} hint={hint}>
      <Input value={m[k]} onChangeText={(t) => setM((s) => ({ ...s, [k]: t }))} keyboardType="decimal-pad" />
    </Field>
  );
  const num = (s: string, def: number) => {
    const n = parseNumero(s);
    return n !== null && !Number.isNaN(n) && n > 0 ? n : def;
  };
  return (
    <Card style={{ gap: Spacing.lg }}>
      {campo('litrosVaca', 'Litros por vaca al día', 'En doble propósito suele estar entre 5 y 10 L')}
      {campo('iep', 'Intervalo entre partos (días)', 'Lo ideal es cerca de 400 días')}
      {campo('diasAbiertos', 'Días abiertos', 'Lo ideal es menos de 120 días')}
      {campo('gdp', 'Ganancia de peso (g/día)', 'Terneros y levante: 500–800 g/día')}
      <Button
        title="Guardar metas"
        icon="checkmark"
        onPress={() =>
          onGuardar({
            litrosVaca: num(m.litrosVaca, METAS_DEFECTO.litrosVaca),
            iep: num(m.iep, METAS_DEFECTO.iep),
            diasAbiertos: num(m.diasAbiertos, METAS_DEFECTO.diasAbiertos),
            gdp: num(m.gdp, METAS_DEFECTO.gdp),
          })
        }
      />
    </Card>
  );
}
