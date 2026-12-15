import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AvisoActualizacion } from '@/components/actualizaciones';
import { AnimalRow } from '@/components/animal-row';
import { GradientBackground } from '@/components/gradient';
import { Aparecer, Button, Card, EmptyState, Grid, IconBadge, SectionHeader, Text, type IconName } from '@/components/ui';
import { resumenHato, ultimosAnimales, type Animal, type ResumenHato } from '@/db/animales';
import { resumenMes } from '@/db/finanzas';
import { litrosDelDia } from '@/db/leche';
import { animalesConPeso, resumenPesajes } from '@/db/pesajes';
import { estadoHato } from '@/db/reproduccion';
import { CONFIG_NOMBRE_FINCA, CONFIG_ULTIMO_RESPALDO, DIAS_AVISO_RESPALDO, getConfig } from '@/db/respaldo';
import { proximasDosis, retirosVigentes } from '@/db/sanidad';
import { CATEGORIAS, diasHasta, formatLitros, toISODate } from '@/lib/domain';
import { mesActual, nombreMes } from '@/lib/finanzas';
import { formatPesos } from '@/lib/movimientos';
import { reprogramarRecordatorios } from '@/lib/notificaciones';
import { formatGdp } from '@/lib/pesajes';
import { Fonts, Radius, Spacing, useTheme, type Modulo } from '@/theme';

function saludo() {
  const h = new Date().getHours();
  if (h < 12) return 'Buenos días';
  if (h < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

function fechaLarga() {
  return new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
}

type Resumenes = {
  lecheHoy: number;
  retiros: number;
  dosis: number;
  prenadas: number;
  partos: number;
  pendientesRepro: number;
  gdp: number | null;
  pesados: number;
};

const VACIO: Resumenes = { lecheHoy: 0, retiros: 0, dosis: 0, prenadas: 0, partos: 0, pendientesRepro: 0, gdp: null, pesados: 0 };

export default function InicioScreen() {
  const db = useSQLiteContext();
  const { colors, modulos, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [hato, setHato] = useState<ResumenHato | null>(null);
  const [recientes, setRecientes] = useState<Animal[]>([]);
  const [finca, setFinca] = useState<string | null>(null);
  const [respaldoAtrasado, setRespaldoAtrasado] = useState(false);
  const [r, setR] = useState<Resumenes>(VACIO);
  const [balance, setBalance] = useState<{ ingresos: number; egresos: number; balance: number } | null>(null);

  useFocusEffect(
    useCallback(() => {
      // El encabezado es verde oscuro: barra de estado con íconos claros solo en esta pantalla.
      setStatusBarStyle('light');

      resumenHato(db).then(setHato);
      ultimosAnimales(db, 4).then(setRecientes);
      getConfig(db, CONFIG_NOMBRE_FINCA).then(setFinca);
      resumenMes(db, mesActual()).then(setBalance);
      // Al volver a Inicio después de registrar algo, actualizar los recordatorios.
      reprogramarRecordatorios(db).catch(() => {});
      getConfig(db, CONFIG_ULTIMO_RESPALDO).then((u) =>
        setRespaldoAtrasado(!u || -diasHasta(toISODate(new Date(u))) >= DIAS_AVISO_RESPALDO)
      );
      Promise.all([litrosDelDia(db), retirosVigentes(db), proximasDosis(db, 7), estadoHato(db), animalesConPeso(db)]).then(
        ([leche, ret, dos, repro, pesos]) => {
          const p = resumenPesajes(pesos);
          setR({
            lecheHoy: leche,
            retiros: new Set(ret.map((x) => x.animal_id)).size,
            dosis: dos.length,
            prenadas: repro.filter((x) => x.estado.estado === 'prenada').length,
            partos: repro.filter((x) => x.alertas.some((a) => a.tipo === 'parto')).length,
            pendientesRepro: repro.reduce((n, x) => n + x.alertas.filter((a) => a.tipo !== 'parto').length, 0),
            gdp: p.gdpPromedio,
            pesados: p.pesados30,
          });
        }
      );

      return () => setStatusBarStyle(isDark ? 'light' : 'dark');
    }, [db, isDark])
  );

  const alertasSanidad = r.retiros + r.dosis;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ paddingBottom: 40 }}>
      {/* ---------- Encabezado con degradado ---------- */}
      <View
        style={{
          paddingTop: insets.top + Spacing.lg,
          paddingHorizontal: Spacing.lg,
          paddingBottom: 64,
          borderBottomLeftRadius: Radius.xl,
          borderBottomRightRadius: Radius.xl,
          overflow: 'hidden',
        }}>
        <GradientBackground from={isDark ? colors.primaryDeep : colors.primary} to={isDark ? '#0B1220' : colors.primaryDeep} />
        {/* Vaca decorativa (la misma del ícono de la app) */}
        <MaterialCommunityIcons
          name="cow"
          size={230}
          color="#FFFFFF"
          style={{ position: 'absolute', right: -46, bottom: -40, opacity: 0.08, transform: [{ rotate: '-12deg' }] }}
        />

        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="caption" color="#FFFFFF" style={{ opacity: 0.8, textTransform: 'capitalize' }}>
              {fechaLarga()}
            </Text>
            <Text variant="title" color="#FFFFFF">
              {saludo()}
            </Text>
            <Pressable
              onPress={() => router.navigate('/mas')}
              hitSlop={8}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
              <Ionicons name="location" size={14} color="#FFFFFF" style={{ opacity: 0.85 }} />
              <Text variant="label" color="#FFFFFF" style={{ opacity: 0.9 }}>
                {finca || 'Ponle nombre a tu finca'}
              </Text>
            </Pressable>
          </View>
          <Pressable
            onPress={() => router.navigate('/alertas')}
            accessibilityLabel="Alertas"
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: pressed ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.18)',
              alignItems: 'center',
              justifyContent: 'center',
            })}>
            <Ionicons name="notifications" size={22} color="#FFFFFF" />
            {alertasSanidad + r.partos + r.pendientesRepro > 0 && (
              <View
                style={{
                  position: 'absolute',
                  top: 9,
                  right: 10,
                  width: 10,
                  height: 10,
                  borderRadius: 5,
                  backgroundColor: colors.accent,
                  borderWidth: 2,
                  borderColor: colors.primary,
                }}
              />
            )}
          </Pressable>
        </View>

        <View style={{ marginTop: Spacing.xl, flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.lg }}>
          <View style={{ flex: 1 }}>
            <Text variant="label" color="#FFFFFF" style={{ opacity: 0.85 }}>
              Animales activos
            </Text>
            <Text color="#FFFFFF" style={{ fontFamily: Fonts.extrabold, fontSize: 60, lineHeight: 68, letterSpacing: -1 }}>
              {hato?.total ?? '–'}
            </Text>
          </View>
          <View style={{ gap: Spacing.sm, paddingBottom: 8 }}>
            <Pildora icon="female" texto={`${hato?.hembras ?? 0} hembras`} />
            <Pildora icon="male" texto={`${hato?.machos ?? 0} machos`} />
          </View>
        </View>
      </View>

      {/* ---------- Accesos rápidos (flotando sobre el encabezado) ---------- */}
      <View style={{ marginTop: -44, paddingHorizontal: Spacing.lg }}>
        <Aparecer>
          <Card style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: Spacing.lg }}>
            <Acceso modulo="leche" icon="water" label="Ordeño" onPress={() => router.push('/leche/registrar')} />
            <Acceso modulo="pesajes" icon="scale" label="Pesaje" onPress={() => router.push('/pesajes/registrar')} />
            <Acceso modulo="sanidad" icon="medkit" label="Sanidad" onPress={() => router.push('/sanidad/registrar')} />
            <Acceso
              modulo="reproduccion"
              icon="heart"
              label="Reproduc."
              onPress={() => router.push('/reproduccion/registrar')}
            />
          </Card>
        </Aparecer>
      </View>

      <View style={{ padding: Spacing.lg, gap: Spacing.lg }}>
        <AvisoActualizacion />
        {respaldoAtrasado && (hato?.total ?? 0) > 0 && (
          <Aparecer index={1}>
            <Card
              onPress={() => router.push('/respaldo')}
              style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, backgroundColor: colors.accentSoft }}>
              <IconBadge name="cloud-upload" color={colors.onAccent} background={colors.accent} size={40} />
              <View style={{ flex: 1 }}>
                <Text variant="label">Haz una copia de seguridad</Text>
                <Text variant="caption">Hace más de {DIAS_AVISO_RESPALDO} días que no guardas tus datos fuera del celular.</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.onAccent} />
            </Card>
          </Aparecer>
        )}

        {/* ---------- Hoy en la finca ---------- */}
        <Aparecer index={2}>
          <SectionHeader title="Hoy en la finca" />
        </Aparecer>
        <Aparecer index={3}>
          <Grid columns={2}>
            <TarjetaModulo
              modulo="leche"
              icon="water"
              titulo="Leche hoy"
              valor={r.lecheHoy > 0 ? formatLitros(r.lecheHoy) : '—'}
              detalle={r.lecheHoy > 0 ? 'registrado' : 'sin registrar'}
              onPress={() => router.push('/leche')}
            />
            <TarjetaModulo
              modulo="sanidad"
              icon={alertasSanidad > 0 ? 'warning' : 'shield-checkmark'}
              titulo="Sanidad"
              valor={alertasSanidad > 0 ? String(alertasSanidad) : 'Al día'}
              detalle={
                alertasSanidad > 0
                  ? [r.retiros ? `${r.retiros} en retiro` : null, r.dosis ? `${r.dosis} dosis` : null].filter(Boolean).join(' · ')
                  : 'sin pendientes'
              }
              alerta={alertasSanidad > 0}
              onPress={() => router.push('/sanidad')}
            />
            <TarjetaModulo
              modulo="reproduccion"
              icon="heart"
              titulo="Preñadas"
              valor={String(r.prenadas)}
              detalle={r.partos > 0 ? `${r.partos} ${r.partos === 1 ? 'parto' : 'partos'} en 30 días` : 'sin partos próximos'}
              onPress={() => router.push('/reproduccion')}
            />
            <TarjetaModulo
              modulo="pesajes"
              icon="trending-up"
              titulo="Ganancia"
              valor={r.gdp !== null ? formatGdp(r.gdp).replace(' g/día', '') : '—'}
              detalle={r.gdp !== null ? `g/día · ${r.pesados} pesados` : 'sin pesajes recientes'}
              onPress={() => router.push('/pesajes')}
            />
          </Grid>
        </Aparecer>

        {/* ---------- Balance del mes ---------- */}
        <Aparecer index={4}>
          <Card onPress={() => router.push('/finanzas')} style={{ gap: Spacing.md, overflow: 'hidden' }}>
            <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 4, backgroundColor: modulos.finanzas.color }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
              <IconBadge name="wallet" color={modulos.finanzas.color} background={modulos.finanzas.soft} size={40} />
              <View style={{ flex: 1 }}>
                <Text variant="caption" muted style={{ textTransform: 'capitalize' }}>
                  Balance de {nombreMes(mesActual(), false)}
                </Text>
                <Text style={{ fontFamily: Fonts.extrabold, fontSize: 22 }} numberOfLines={1} adjustsFontSizeToFit>
                  {balance ? `${balance.balance < 0 ? '− ' : ''}${formatPesos(Math.abs(balance.balance))}` : '—'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </View>
            <View style={{ flexDirection: 'row', gap: Spacing.lg }}>
              <Text variant="caption" muted>
                Ingresos <Text variant="label">{formatPesos(balance?.ingresos ?? 0)}</Text>
              </Text>
              <Text variant="caption" muted>
                Gastos <Text variant="label">{formatPesos(balance?.egresos ?? 0)}</Text>
              </Text>
            </View>
          </Card>
        </Aparecer>

        <Aparecer index={4}>
          <Grid columns={2}>
            <Card onPress={() => router.push('/tablero')} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
              <IconBadge name="analytics" color={colors.primary} background={colors.primarySoft} size={40} />
              <View style={{ flex: 1 }}>
                <Text variant="label">Tablero</Text>
                <Text variant="caption" muted numberOfLines={1}>
                  Metas y decisiones
                </Text>
              </View>
            </Card>
            <Card onPress={() => router.push('/reportes')} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
              <IconBadge name="document-text" color={modulos.movimientos.color} background={modulos.movimientos.soft} size={40} />
              <View style={{ flex: 1 }}>
                <Text variant="label">Reportes</Text>
                <Text variant="caption" muted numberOfLines={1}>
                  PDF para compartir
                </Text>
              </View>
            </Card>
          </Grid>
        </Aparecer>

        {/* ---------- Hato por categoría ---------- */}
        <Aparecer index={4}>
          <SectionHeader title="Hato por categoría" />
        </Aparecer>
        <Aparecer index={5}>
          <Grid columns={3} gap={Spacing.sm}>
            {CATEGORIAS.map((c) => (
              <Card
                key={c.value}
                onPress={() => router.navigate({ pathname: '/animales', params: { categoria: c.value } })}
                style={{ flex: 1, padding: Spacing.md, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={{ fontFamily: Fonts.extrabold, fontSize: 26 }}>{hato?.porCategoria[c.value] ?? 0}</Text>
                  <View
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 11,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: c.sexo === 'H' ? `${colors.female}1F` : `${colors.male}1F`,
                    }}>
                    <Ionicons name={c.sexo === 'H' ? 'female' : 'male'} size={12} color={c.sexo === 'H' ? colors.female : colors.male} />
                  </View>
                </View>
                <Text variant="caption" muted numberOfLines={1}>
                  {c.plural}
                </Text>
              </Card>
            ))}
          </Grid>
        </Aparecer>

        {/* ---------- Últimos registrados ---------- */}
        <Aparecer index={6}>
          <SectionHeader
            title="Últimos registrados"
            action={
              recientes.length > 0 ? (
                <Pressable onPress={() => router.navigate('/animales')} hitSlop={12}>
                  <Text variant="label" color={colors.primary}>
                    Ver todos
                  </Text>
                </Pressable>
              ) : undefined
            }
          />
        </Aparecer>
        {recientes.length === 0 ? (
          <Aparecer index={7}>
            <Card>
              <EmptyState
                icon="paw"
                title="Aún no hay animales"
                message="Registra tu primer animal para empezar a llevar el control del hato."
                action={<Button title="Registrar animal" icon="add" onPress={() => router.push('/animal/nuevo')} />}
              />
            </Card>
          </Aparecer>
        ) : (
          recientes.map((a, i) => (
            <Aparecer key={a.id} index={7 + i}>
              <AnimalRow animal={a} onPress={() => router.push({ pathname: '/animal/[id]', params: { id: a.id } })} />
            </Aparecer>
          ))
        )}
      </View>
    </ScrollView>
  );
}

function Pildora({ icon, texto }: { icon: 'female' | 'male'; texto: string }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(255,255,255,0.18)',
        borderRadius: Radius.pill,
        paddingHorizontal: Spacing.md,
        paddingVertical: 6,
      }}>
      <Ionicons name={icon} size={14} color="#FFFFFF" />
      <Text variant="label" color="#FFFFFF">
        {texto}
      </Text>
    </View>
  );
}

function Acceso({ modulo, icon, label, onPress }: { modulo: Modulo; icon: IconName; label: string; onPress: () => void }) {
  const { modulos } = useTheme();
  const m = modulos[modulo];
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({ alignItems: 'center', gap: 6, flex: 1, transform: [{ scale: pressed ? 0.94 : 1 }] })}>
      <View style={{ width: 54, height: 54, borderRadius: 18, backgroundColor: m.soft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={26} color={m.color} />
      </View>
      <Text variant="caption" numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function TarjetaModulo({
  modulo,
  icon,
  titulo,
  valor,
  detalle,
  alerta,
  onPress,
}: {
  modulo: Modulo;
  icon: IconName;
  titulo: string;
  valor: string;
  detalle: string;
  alerta?: boolean;
  onPress: () => void;
}) {
  const { modulos, colors } = useTheme();
  const m = modulos[modulo];
  return (
    <Card onPress={onPress} style={{ flex: 1, gap: Spacing.sm, padding: Spacing.lg, overflow: 'hidden' }}>
      {/* Franja de color del módulo */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 4, backgroundColor: m.color }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <IconBadge
          name={icon}
          color={alerta ? colors.onAccent : m.color}
          background={alerta ? colors.accentSoft : m.soft}
          size={40}
        />
        <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
      </View>
      <Text variant="caption" muted>
        {titulo}
      </Text>
      <Text style={{ fontFamily: Fonts.extrabold, fontSize: 24, lineHeight: 28 }} numberOfLines={1} adjustsFontSizeToFit>
        {valor}
      </Text>
      <Text variant="caption" muted numberOfLines={1}>
        {detalle}
      </Text>
    </Card>
  );
}
