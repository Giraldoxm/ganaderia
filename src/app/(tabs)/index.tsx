import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AvisoActualizacion } from '@/components/actualizaciones';
import { GradientBackground } from '@/components/gradient';
import { Aparecer, BotonChico, Button, Card, EmptyState, Grid, IconBadge, SectionHeader, Text, type IconName } from '@/components/ui';
import { resumenHato, type ResumenHato } from '@/db/animales';
import { resumenMes } from '@/db/finanzas';
import { alertasInsumos, listarInsumos } from '@/db/insumos';
import { litrosDelDia } from '@/db/leche';
import { listarPotreros } from '@/db/potreros';
import { estadoHato } from '@/db/reproduccion';
import { CONFIG_NOMBRE_FINCA, CONFIG_ULTIMO_RESPALDO, DIAS_AVISO_RESPALDO, getConfig } from '@/db/respaldo';
import { proximasDosis, retirosVigentes } from '@/db/sanidad';
import { diasHasta, formatLitros, today, toISODate } from '@/lib/domain';
import { mesActual, nombreMes } from '@/lib/finanzas';
import { formatPesos } from '@/lib/movimientos';
import { reprogramarRecordatorios } from '@/lib/notificaciones';
import { avisosDeHoy, type AvisoHoy } from '@/lib/para-hoy';
import { Fonts, Radius, Spacing, useTheme } from '@/theme';

function saludo() {
  const h = new Date().getHours();
  if (h < 12) return 'Buenos días';
  if (h < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

function fechaLarga() {
  return new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
}

/** Cuántos avisos se muestran en Inicio; el resto, en Alertas. */
const MAX_AVISOS = 4;

type Datos = {
  hato: ResumenHato;
  finca: string | null;
  respaldoAtrasado: boolean;
  lecheHoy: number;
  prenadas: number;
  balance: number | null;
  avisos: AvisoHoy[];
};

export default function InicioScreen() {
  const db = useSQLiteContext();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [d, setD] = useState<Datos | null>(null);

  useFocusEffect(
    useCallback(() => {
      // El encabezado es verde oscuro: barra de estado con íconos claros solo en esta pantalla.
      setStatusBarStyle('light');
      // Al volver a Inicio después de registrar algo, actualizar los recordatorios.
      reprogramarRecordatorios(db).catch(() => {});

      (async () => {
        const hoy = today();
        const [hato, finca, ultimoRespaldo, leche, retiros, dosis, repro, potreros, insumos, mes] = await Promise.all([
          resumenHato(db),
          getConfig(db, CONFIG_NOMBRE_FINCA),
          getConfig(db, CONFIG_ULTIMO_RESPALDO),
          litrosDelDia(db),
          retirosVigentes(db),
          proximasDosis(db, 7),
          estadoHato(db),
          listarPotreros(db),
          listarInsumos(db),
          resumenMes(db, mesActual()),
        ]);
        const ins = alertasInsumos(insumos);
        const vencido = (i: (typeof insumos)[number]) => i.lotesPorVencer.some((l) => l.vencimiento! < hoy);
        setD({
          hato,
          finca,
          respaldoAtrasado: !ultimoRespaldo || -diasHasta(toISODate(new Date(ultimoRespaldo))) >= DIAS_AVISO_RESPALDO,
          lecheHoy: leche,
          prenadas: repro.filter((x) => x.estado.estado === 'prenada').length,
          balance: mes.balance,
          avisos: avisosDeHoy({
            repro: repro.flatMap((x) => x.alertas.map((a) => ({ tipo: a.tipo, atrasado: a.tipo === 'parto' && a.fecha < hoy }))),
            dosis: dosis.map((x) => ({ vencida: !!x.proxima_fecha && x.proxima_fecha < hoy })),
            retirosLeche: new Set(retiros.filter((r) => r.tipo === 'leche').map((r) => r.animal_id)).size,
            potrerosSacar: potreros.filter((p) => p.estado.estado === 'ocupado' && p.estado.excedido).map((p) => p.nombre),
            insumosBajos: ins.bajos.map((i) => i.nombre),
            insumosVencidos: ins.porVencer.filter(vencido).map((i) => i.nombre),
            insumosPorVencer: ins.porVencer.filter((i) => !vencido(i)).map((i) => i.nombre),
          }),
        });
      })();

      return () => setStatusBarStyle(isDark ? 'light' : 'dark');
    }, [db, isDark])
  );

  const total = d?.hato.total ?? 0;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ paddingBottom: 40 }}>
      {/* ---------- Encabezado ---------- */}
      <View
        style={{
          paddingTop: insets.top + Spacing.lg,
          paddingHorizontal: Spacing.lg,
          paddingBottom: Spacing.xl,
          borderBottomLeftRadius: Radius.xl,
          borderBottomRightRadius: Radius.xl,
          overflow: 'hidden',
          gap: Spacing.xs,
        }}>
        <GradientBackground from={isDark ? colors.primaryDeep : colors.primary} to={isDark ? '#0B1220' : colors.primaryDeep} />
        <MaterialCommunityIcons
          name="cow"
          size={200}
          color="#FFFFFF"
          style={{ position: 'absolute', right: -40, bottom: -40, opacity: 0.08, transform: [{ rotate: '-12deg' }] }}
        />
        <Text variant="label" color="#FFFFFF" style={{ textTransform: 'capitalize' }}>
          {fechaLarga()}
        </Text>
        <Text variant="title" color="#FFFFFF">
          {saludo()}
        </Text>
        <Pressable
          onPress={() => router.navigate('/mas')}
          hitSlop={8}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 }}>
          <Ionicons name="location" size={18} color="#FFFFFF" />
          <Text variant="label" color="#FFFFFF">
            {d?.finca || 'Toca aquí para ponerle nombre a tu finca'}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => router.navigate('/animales')}
          accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'baseline', gap: Spacing.sm, marginTop: Spacing.sm }}>
          <Text color="#FFFFFF" style={{ fontFamily: Fonts.extrabold, fontSize: 44, lineHeight: 50 }}>
            {d ? total : '–'}
          </Text>
          <Text variant="body" color="#FFFFFF" style={{ flexShrink: 1 }}>
            {total === 1 ? 'animal' : 'animales'} · {d?.hato.hembras ?? 0} hembras y {d?.hato.machos ?? 0} machos
          </Text>
        </Pressable>
      </View>

      <View style={{ padding: Spacing.lg, gap: Spacing.lg }}>
        <AvisoActualizacion />
        {d && d.respaldoAtrasado && total > 0 && (
          <Card
            onPress={() => router.push('/respaldo')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, backgroundColor: colors.accentSoft }}>
            <IconBadge name="cloud-upload" color={colors.onAccent} background={colors.accent} size={44} />
            <View style={{ flex: 1 }}>
              <Text variant="label" color={colors.onAccentSoft}>Guarda una copia de tus datos</Text>
              <Text variant="caption" color={colors.onAccentSoft}>
                Hace más de {DIAS_AVISO_RESPALDO} días que no la guardas fuera del celular.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={22} color={colors.onAccentSoft} />
          </Card>
        )}

        {d && total === 0 ? (
          <Card>
            <EmptyState
              icon="paw"
              title="Empieza registrando tus animales"
              message="Con el número del arete basta. Después podrás anotar ordeños, vacunas y partos."
              action={<Button title="Registrar el primer animal" icon="add" onPress={() => router.push('/animal/nuevo')} />}
            />
          </Card>
        ) : (
          d && (
            <>
              {/* ---------- Para hoy ---------- */}
              <SectionHeader
                title="Para hoy"
                action={
                  d.avisos.length > MAX_AVISOS ? (
                    <BotonChico title={`Ver todo (${d.avisos.length})`} onPress={() => router.navigate('/alertas')} />
                  ) : undefined
                }
              />
              {d.avisos.length === 0 ? (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: Spacing.md,
                    padding: Spacing.lg,
                    borderRadius: Radius.lg,
                    backgroundColor: colors.successSoft,
                  }}>
                  <Ionicons name="checkmark-circle" size={32} color={colors.success} />
                  <View style={{ flex: 1 }}>
                    <Text variant="heading">Todo al día</Text>
                    <Text>No hay nada pendiente.</Text>
                  </View>
                </View>
              ) : (
                <View style={{ gap: Spacing.sm }}>
                  {d.avisos.slice(0, MAX_AVISOS).map((a, i) => (
                    <Aparecer key={a.clave} index={i}>
                      <FilaAviso aviso={a} />
                    </Aparecer>
                  ))}
                </View>
              )}

              {/* ---------- Anotar ---------- */}
              <SectionHeader title="Anotar" />
              <Grid columns={2} gap={Spacing.sm}>
                <BotonAnotar icon="water" titulo="Ordeño" onPress={() => router.push('/leche/registrar')} />
                <BotonAnotar icon="medkit" titulo="Vacuna o remedio" onPress={() => router.push('/sanidad/registrar')} />
                <BotonAnotar
                  icon="heart"
                  titulo="Parto"
                  onPress={() => router.push({ pathname: '/reproduccion/registrar', params: { tipo: 'parto' } })}
                />
                <BotonAnotar icon="scale" titulo="Pesaje" onPress={() => router.push('/pesajes/registrar')} />
              </Grid>
              <Button title="Otros registros" icon="add-circle-outline" kind="secondary" onPress={() => router.navigate('/registrar')} />

              {/* ---------- Resumen ---------- */}
              <SectionHeader title="Resumen" />
              <Grid columns={2} gap={Spacing.sm}>
                <Cifra
                  titulo="Leche de hoy"
                  valor={d.lecheHoy > 0 ? formatLitros(d.lecheHoy) : 'Sin anotar'}
                  onPress={() => router.push('/leche')}
                />
                <Cifra titulo="Vacas preñadas" valor={String(d.prenadas)} onPress={() => router.push('/reproduccion')} />
              </Grid>
              <Cifra
                titulo={`Plata de ${nombreMes(mesActual(), false)}`}
                valor={d.balance === null ? '—' : `${d.balance < 0 ? '− ' : ''}${formatPesos(Math.abs(d.balance))}`}
                detalle={d.balance === null ? undefined : d.balance < 0 ? 'Van más gastos que ingresos' : 'Ingresos menos gastos'}
                color={d.balance !== null && d.balance < 0 ? colors.danger : undefined}
                onPress={() => router.push('/finanzas')}
              />
            </>
          )
        )}
      </View>
    </ScrollView>
  );
}

function FilaAviso({ aviso: a }: { aviso: AvisoHoy }) {
  const { colors } = useTheme();
  const urgente = a.nivel === 'urgente';
  return (
    <Pressable
      onPress={() => router.navigate(a.ruta)}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.md,
        padding: Spacing.md,
        minHeight: 64,
        borderRadius: Radius.md,
        borderWidth: 1.5,
        borderColor: urgente ? colors.danger : colors.accent,
        backgroundColor: pressed ? colors.surfaceAlt : urgente ? colors.dangerSoft : colors.accentSoft,
      })}>
      <IconBadge
        name={urgente ? 'alert-circle' : a.icon}
        color={urgente ? '#FFFFFF' : colors.onAccent}
        background={urgente ? colors.danger : colors.accent}
        size={40}
      />
      <Text variant="label" style={{ flex: 1 }} color={urgente ? colors.danger : colors.onAccentSoft}>
        {a.texto}
      </Text>
      <Ionicons name="chevron-forward" size={22} color={urgente ? colors.danger : colors.onAccentSoft} />
    </Pressable>
  );
}

function BotonAnotar({ icon, titulo, onPress }: { icon: IconName; titulo: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Card onPress={onPress} style={{ alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, minHeight: 116 }}>
      <IconBadge name={icon} color={colors.onPrimary} background={colors.primary} size={52} />
      <Text variant="label" style={{ textAlign: 'center' }}>
        {titulo}
      </Text>
    </Card>
  );
}

function Cifra({
  titulo,
  valor,
  detalle,
  color,
  onPress,
}: {
  titulo: string;
  valor: string;
  detalle?: string;
  color?: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Card onPress={onPress} style={{ gap: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text variant="label" muted style={{ flexShrink: 1 }}>
          {titulo}
        </Text>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </View>
      <Text style={{ fontFamily: Fonts.extrabold, fontSize: 26, lineHeight: 32 }} color={color} numberOfLines={1} adjustsFontSizeToFit>
        {valor}
      </Text>
      {detalle && <Text variant="caption" muted>{detalle}</Text>}
    </Card>
  );
}
