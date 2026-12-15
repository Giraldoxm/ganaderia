import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { GradientBackground } from '@/components/gradient';
import { Aparecer, Button, Card, EmptyState, IconBadge, SectionHeader, Text } from '@/components/ui';
import {
  historialMeses,
  preciosLeche,
  resumenMes,
  transaccionesMes,
  type PrecioLeche,
  type ResumenMes,
  type Transaccion,
} from '@/db/finanzas';
import { formatDate, formatLitros } from '@/lib/domain';
import { mesActual, mesCorto, mismoMes, moverMes, nombreMes, type Mes } from '@/lib/finanzas';
import { formatPesos } from '@/lib/movimientos';
import { Fonts, Radius, Spacing, useTheme } from '@/theme';

/** "+ $ 1.200.000" / "− $ 350.000" */
const conSigno = (n: number) => `${n < 0 ? '− ' : ''}${formatPesos(Math.abs(n))}`;

export default function FinanzasScreen() {
  const db = useSQLiteContext();
  const { colors, modulos, isDark } = useTheme();
  const verde = modulos.finanzas;
  const [mes, setMes] = useState<Mes>(mesActual());
  const [r, setR] = useState<ResumenMes | null>(null);
  const [historial, setHistorial] = useState<ResumenMes[]>([]);
  const [registros, setRegistros] = useState<Transaccion[]>([]);
  const [precio, setPrecio] = useState<PrecioLeche | null | undefined>(undefined);

  useFocusEffect(
    useCallback(() => {
      resumenMes(db, mes).then(setR);
      historialMeses(db, mes, 6).then(setHistorial);
      transaccionesMes(db, mes).then(setRegistros);
      preciosLeche(db).then((p) => setPrecio(p[0] ?? null));
    }, [db, mes])
  );

  const esActual = mismoMes(mes, mesActual());
  const maxGasto = Math.max(1, ...(r?.gastosPorCategoria.map((g) => g.total) ?? [1]));
  const maxIngreso = Math.max(1, ...(r?.ingresosPorFuente.map((g) => g.total) ?? [1]));
  const maxMes = Math.max(1, ...historial.flatMap((h) => [h.ingresos, h.egresos]));

  return (
    <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 40 }}>
      {/* ---------- Selector de mes ---------- */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <FlechaMes icon="chevron-back" onPress={() => setMes((m) => moverMes(m, -1))} label="Mes anterior" />
        <Text variant="heading" style={{ textTransform: 'capitalize' }}>
          {nombreMes(mes)}
        </Text>
        <FlechaMes icon="chevron-forward" onPress={() => setMes((m) => moverMes(m, 1))} label="Mes siguiente" disabled={esActual} />
      </View>

      {/* ---------- Balance ---------- */}
      <Aparecer>
        <View style={{ borderRadius: Radius.xl, overflow: 'hidden', padding: Spacing.xl, gap: Spacing.lg }}>
          <GradientBackground from={isDark ? '#14532D' : verde.color} to={isDark ? '#0B1220' : '#0F5132'} />
          <Ionicons
            name="cash"
            size={150}
            color="#FFFFFF"
            style={{ position: 'absolute', right: -30, top: -20, opacity: 0.08, transform: [{ rotate: '-15deg' }] }}
          />
          <View>
            <Text variant="label" color="#FFFFFF" style={{ opacity: 0.85 }}>
              Balance del mes
            </Text>
            <Text color="#FFFFFF" style={{ fontFamily: Fonts.extrabold, fontSize: 36, lineHeight: 44 }} numberOfLines={1} adjustsFontSizeToFit>
              {r ? conSigno(r.balance) : '—'}
            </Text>
            <Text variant="caption" color="#FFFFFF" style={{ opacity: 0.85 }}>
              {r && r.balance >= 0 ? 'La finca está dejando ganancia' : 'Los gastos superan los ingresos'}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: Spacing.md }}>
            <CifraBalance icon="arrow-down" label="Ingresos" valor={r?.ingresos ?? 0} />
            <CifraBalance icon="arrow-up" label="Gastos" valor={r?.egresos ?? 0} />
          </View>
        </View>
      </Aparecer>

      <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
        <Button
          title="Gasto"
          icon="remove-circle-outline"
          kind="secondary"
          style={{ flex: 1 }}
          onPress={() => router.push({ pathname: '/finanzas/registrar', params: { tipo: 'gasto' } })}
        />
        <Button
          title="Ingreso"
          icon="add-circle-outline"
          kind="secondary"
          style={{ flex: 1 }}
          onPress={() => router.push({ pathname: '/finanzas/registrar', params: { tipo: 'ingreso' } })}
        />
      </View>

      {/* ---------- Leche ---------- */}
      <Aparecer index={1}>
        {precio === null ? (
          <Card
            onPress={() => router.push('/finanzas/precio-leche')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, backgroundColor: colors.accentSoft }}>
            <IconBadge name="pricetag" color={colors.onAccent} background={colors.accent} size={40} />
            <View style={{ flex: 1 }}>
              <Text variant="label">Fija el precio del litro de leche</Text>
              <Text variant="caption">Así la app calcula sola cuánto te deja la leche cada mes.</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.onAccent} />
          </Card>
        ) : (
          <Card style={{ gap: Spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
              <IconBadge name="water" color={modulos.leche.color} background={modulos.leche.soft} size={40} />
              <View style={{ flex: 1 }}>
                <Text variant="caption" muted>
                  Leche del mes
                </Text>
                <Text variant="heading">{r ? formatPesos(r.leche.valor) : '—'}</Text>
              </View>
              <Pressable
                onPress={() => router.push('/finanzas/precio-leche')}
                hitSlop={8}
                style={{ alignItems: 'flex-end' }}>
                <Text variant="label" color={colors.primary}>
                  {precio ? `${formatPesos(precio.precio)} / L` : ''}
                </Text>
                <Text variant="caption" muted>
                  cambiar precio
                </Text>
              </Pressable>
            </View>
            {r && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.md }}>
                <Dato label="Producidos" valor={formatLitros(r.leche.litros)} />
                <Dato label="En retiro (no vendidos)" valor={formatLitros(r.leche.descartados)} />
                <Dato label="Costo por litro" valor={r.costoPorLitro !== null ? formatPesos(r.costoPorLitro) : '—'} />
                <Dato
                  label="Margen por litro"
                  valor={r.costoPorLitro !== null && precio ? conSigno(precio.precio - r.costoPorLitro) : '—'}
                />
              </View>
            )}
            {r?.leche.sinPrecio && (
              <Text variant="caption" muted>
                Hay días con leche anteriores al primer precio registrado: esos días no suman al ingreso.
              </Text>
            )}
          </Card>
        )}
      </Aparecer>

      {/* ---------- Desglose ---------- */}
      {r && r.ingresosPorFuente.length > 0 && (
        <Aparecer index={2}>
          <SectionHeader title="Ingresos" />
          <Card style={{ gap: Spacing.md, marginTop: Spacing.sm }}>
            {r.ingresosPorFuente.map((g) => (
              <Barra key={g.fuente} label={g.fuente} valor={g.total} max={maxIngreso} color={verde.color} />
            ))}
          </Card>
        </Aparecer>
      )}

      {r && r.gastosPorCategoria.length > 0 && (
        <Aparecer index={3}>
          <SectionHeader title="Gastos por categoría" />
          <Card style={{ gap: Spacing.md, marginTop: Spacing.sm }}>
            {r.gastosPorCategoria.map((g) => (
              <Barra key={g.categoria} label={g.categoria} valor={g.total} max={maxGasto} color={colors.textMuted} />
            ))}
          </Card>
        </Aparecer>
      )}

      {/* ---------- Últimos 6 meses ---------- */}
      {historial.some((h) => h.ingresos || h.egresos) && (
        <Aparecer index={4}>
          <SectionHeader title="Últimos 6 meses" />
          <Card style={{ gap: Spacing.md, marginTop: Spacing.sm }}>
            <View style={{ flexDirection: 'row', gap: Spacing.lg }}>
              <Leyenda color={verde.color} label="Ingresos" />
              <Leyenda color={colors.textMuted} label="Gastos" />
            </View>
            {[...historial].reverse().map((h) => (
              <Pressable key={`${h.mes.anio}-${h.mes.mes}`} onPress={() => setMes(h.mes)} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text variant="label" style={{ textTransform: 'capitalize' }}>
                    {mesCorto(h.mes)} {h.mes.anio !== mes.anio ? h.mes.anio : ''}
                    {mismoMes(h.mes, mes) ? '  •' : ''}
                  </Text>
                  <Text variant="label">{conSigno(h.balance)}</Text>
                </View>
                <View style={{ gap: 2 }}>
                  <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.surfaceAlt }}>
                    <View style={{ width: `${(h.ingresos / maxMes) * 100}%`, height: 6, borderRadius: 3, backgroundColor: verde.color }} />
                  </View>
                  <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.surfaceAlt }}>
                    <View style={{ width: `${(h.egresos / maxMes) * 100}%`, height: 6, borderRadius: 3, backgroundColor: colors.textMuted }} />
                  </View>
                </View>
              </Pressable>
            ))}
          </Card>
        </Aparecer>
      )}

      {/* ---------- Registros del mes ---------- */}
      <Aparecer index={5}>
        <SectionHeader title="Registros del mes" />
      </Aparecer>
      {registros.length === 0 && !r?.ventasAnimales.total && !r?.comprasAnimales.total ? (
        <Card>
          <EmptyState
            icon="wallet"
            title="Sin gastos ni ingresos registrados"
            message="Anota los gastos de la finca (concentrado, jornales, droga…) para conocer el balance real."
          />
        </Card>
      ) : (
        <View style={{ gap: Spacing.sm }}>
          {r && r.ventasAnimales.total > 0 && (
            <FilaAuto icon="cash" texto={`Venta de animales (${r.ventasAnimales.animales})`} valor={r.ventasAnimales.total} ingreso />
          )}
          {r && r.comprasAnimales.total > 0 && (
            <FilaAuto icon="cart" texto={`Compra de animales (${r.comprasAnimales.animales})`} valor={r.comprasAnimales.total} />
          )}
          {registros.map((t) => (
            <Card
              key={t.id}
              onPress={() => router.push({ pathname: '/finanzas/registrar', params: { id: t.id } })}
              style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md }}>
              <IconBadge
                name={t.tipo === 'ingreso' ? 'arrow-down' : 'arrow-up'}
                color={t.tipo === 'ingreso' ? verde.color : colors.textMuted}
                background={t.tipo === 'ingreso' ? verde.soft : colors.surfaceAlt}
                size={40}
              />
              <View style={{ flex: 1 }}>
                <Text variant="label" numberOfLines={1}>
                  {t.descripcion || t.categoria}
                </Text>
                <Text variant="caption" muted numberOfLines={1}>
                  {t.descripcion ? `${t.categoria} · ` : ''}
                  {formatDate(t.fecha)}
                </Text>
              </View>
              <Text variant="label">
                {t.tipo === 'ingreso' ? '+ ' : '− '}
                {formatPesos(t.monto)}
              </Text>
            </Card>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

function FlechaMes({
  icon,
  onPress,
  label,
  disabled,
}: {
  icon: 'chevron-back' | 'chevron-forward';
  onPress: () => void;
  label: string;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? colors.surfaceAlt : colors.surface,
        opacity: disabled ? 0.3 : 1,
      })}>
      <Ionicons name={icon} size={22} color={colors.text} />
    </Pressable>
  );
}

function CifraBalance({ icon, label, valor }: { icon: 'arrow-down' | 'arrow-up'; label: string; valor: number }) {
  return (
    <View style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: Radius.md, padding: Spacing.md, gap: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Ionicons name={icon} size={14} color="#FFFFFF" />
        <Text variant="caption" color="#FFFFFF">
          {label}
        </Text>
      </View>
      <Text color="#FFFFFF" style={{ fontFamily: Fonts.extrabold, fontSize: 17 }} numberOfLines={1} adjustsFontSizeToFit>
        {formatPesos(valor)}
      </Text>
    </View>
  );
}

function Dato({ label, valor }: { label: string; valor: string }) {
  return (
    <View style={{ width: '50%', gap: 2 }}>
      <Text variant="caption" muted>
        {label}
      </Text>
      <Text variant="label" style={{ fontSize: 16 }}>
        {valor}
      </Text>
    </View>
  );
}

/** Barra horizontal de una sola serie; el valor va en texto (nunca solo el color). */
function Barra({ label, valor, max, color }: { label: string; valor: number; max: number; color: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.md }}>
        <Text variant="caption" style={{ flex: 1 }} numberOfLines={1}>
          {label}
        </Text>
        <Text variant="label">{formatPesos(valor)}</Text>
      </View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.surfaceAlt }}>
        <View style={{ width: `${Math.max(2, (valor / max) * 100)}%`, height: 8, borderRadius: 4, backgroundColor: color }} />
      </View>
    </View>
  );
}

function Leyenda({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 12, height: 6, borderRadius: 3, backgroundColor: color }} />
      <Text variant="caption" muted>
        {label}
      </Text>
    </View>
  );
}

function FilaAuto({ icon, texto, valor, ingreso }: { icon: 'cash' | 'cart'; texto: string; valor: number; ingreso?: boolean }) {
  const { colors, modulos } = useTheme();
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md }}>
      <IconBadge name={icon} color={modulos.movimientos.color} background={modulos.movimientos.soft} size={40} />
      <View style={{ flex: 1 }}>
        <Text variant="label">{texto}</Text>
        <Text variant="caption" muted>
          Automático · desde Movimientos
        </Text>
      </View>
      <Text variant="label" color={colors.text}>
        {ingreso ? '+ ' : '− '}
        {formatPesos(valor)}
      </Text>
    </Card>
  );
}
