import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AjustesActualizaciones } from '@/components/actualizaciones';
import { AjustesNotificaciones } from '@/components/ajustes-notificaciones';
import { GradientBackground } from '@/components/gradient';
import { AjusteLetra } from '@/components/preferencias';
import { Aparecer, Card, IconBadge, SectionHeader, Text, type IconName } from '@/components/ui';
import { CONFIG_NOMBRE_FINCA, getConfig, setConfig } from '@/db/respaldo';
import { Fonts, Radius, Spacing, useTheme, type Modulo } from '@/theme';

const EN_WEB = Platform.OS === 'web';

type Ruta =
  | '/leche'
  | '/sanidad'
  | '/reproduccion'
  | '/respaldo'
  | '/cuenta'
  | '/pesajes'
  | '/movimientos'
  | '/finanzas'
  | '/tablero'
  | '/reportes'
  | '/potreros'
  | '/insumos';

function Opcion({
  icon,
  title,
  subtitle,
  href,
  modulo,
  ultima,
}: {
  icon: IconName;
  title: string;
  subtitle: string;
  href?: Ruta;
  modulo?: Modulo;
  ultima?: boolean;
}) {
  const { colors, modulos } = useTheme();
  const m = modulo ? modulos[modulo] : { color: colors.textMuted, soft: colors.surfaceAlt };
  return (
    <Pressable
      onPress={href ? () => router.push(href) : undefined}
      disabled={!href}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.lg,
        paddingVertical: Spacing.md,
        paddingHorizontal: Spacing.lg,
        opacity: href ? 1 : 0.55,
        backgroundColor: pressed ? colors.surfaceAlt : 'transparent',
        borderBottomWidth: ultima ? 0 : 1,
        borderBottomColor: colors.border,
      })}>
      <IconBadge name={icon} color={m.color} background={m.soft} />
      <View style={{ flex: 1 }}>
        <Text variant="label" style={{ fontSize: 16 }}>
          {title}
        </Text>
        <Text variant="caption" muted>
          {subtitle}
        </Text>
      </View>
      {href ? (
        <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
      ) : (
        <View style={{ backgroundColor: colors.surfaceAlt, borderRadius: Radius.pill, paddingHorizontal: 8, paddingVertical: 2 }}>
          <Text variant="caption" muted>
            Pronto
          </Text>
        </View>
      )}
    </Pressable>
  );
}

export default function MasScreen() {
  const db = useSQLiteContext();
  const { colors, isDark } = useTheme();
  const [finca, setFinca] = useState('');
  const [editando, setEditando] = useState(false);
  const [borrador, setBorrador] = useState('');

  useFocusEffect(
    useCallback(() => {
      getConfig(db, CONFIG_NOMBRE_FINCA).then((v) => setFinca(v ?? ''));
    }, [db])
  );

  const guardarNombre = async () => {
    const v = borrador.trim();
    await setConfig(db, CONFIG_NOMBRE_FINCA, v);
    setFinca(v);
    setEditando(false);
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <Aparecer>
          <Text variant="title">Más</Text>
        </Aparecer>

        {/* ---------- Mi finca ---------- */}
        <Aparecer index={1}>
          <View style={{ borderRadius: Radius.xl, overflow: 'hidden', padding: Spacing.xl, gap: Spacing.md }}>
            <GradientBackground from={isDark ? colors.primaryDeep : colors.primary} to={isDark ? '#0B1220' : colors.primaryDeep} />
            <Ionicons
              name="leaf"
              size={140}
              color="#FFFFFF"
              style={{ position: 'absolute', right: -24, bottom: -30, opacity: 0.08, transform: [{ rotate: '20deg' }] }}
            />
            <Text variant="caption" color="#FFFFFF">
              Mi finca
            </Text>
            {editando ? (
              <View style={{ flexDirection: 'row', gap: Spacing.sm, alignItems: 'center' }}>
                <TextInput
                  value={borrador}
                  onChangeText={setBorrador}
                  autoFocus
                  placeholder="Nombre de la finca"
                  placeholderTextColor="rgba(255,255,255,0.6)"
                  autoCapitalize="words"
                  returnKeyType="done"
                  onSubmitEditing={guardarNombre}
                  style={{
                    flex: 1,
                    minHeight: 48,
                    borderRadius: Radius.md,
                    backgroundColor: 'rgba(255,255,255,0.18)',
                    color: '#FFFFFF',
                    paddingHorizontal: Spacing.md,
                    fontFamily: Fonts.bold,
                    fontSize: 20,
                  }}
                />
                <Pressable
                  onPress={guardarNombre}
                  accessibilityLabel="Guardar nombre"
                  style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="checkmark" size={26} color={colors.primary} />
                </Pressable>
              </View>
            ) : (
              <Pressable
                onPress={() => {
                  setBorrador(finca);
                  setEditando(true);
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
                <Text color="#FFFFFF" style={{ fontFamily: Fonts.extrabold, fontSize: 26, flexShrink: 1 }} numberOfLines={2}>
                  {finca || 'Ponle nombre a tu finca'}
                </Text>
                <Ionicons name="create-outline" size={20} color="#FFFFFF" />
              </Pressable>
            )}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name={EN_WEB ? 'cloud' : 'cloud-offline'} size={14} color="#FFFFFF" />
              <Text variant="caption" color="#FFFFFF">
                {EN_WEB ? 'En el computador · se sincroniza con el celular' : 'Funciona sin internet · datos guardados en este celular'}
              </Text>
            </View>
          </View>
        </Aparecer>

        {/* ---------- Letra ---------- */}
        <Aparecer index={2}>
          <AjusteLetra />
        </Aparecer>

        {/* ---------- Módulos ---------- */}
        <Aparecer index={2}>
          <SectionHeader title="Módulos" />
        </Aparecer>
        <Aparecer index={3}>
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            <Opcion icon="analytics" modulo="animales" title="Tablero de decisiones" subtitle="Metas, vacas para revisar y mejores vacas" href="/tablero" />
            <Opcion icon="wallet" modulo="finanzas" title="Finanzas" subtitle="Balance, gastos, ingresos y precio de la leche" href="/finanzas" />
            <Opcion icon="water" modulo="leche" title="Leche" subtitle="Producción y ordeños" href="/leche" />
            <Opcion icon="heart" modulo="reproduccion" title="Reproducción" subtitle="Servicios, preñez, partos y secado" href="/reproduccion" />
            <Opcion icon="medkit" modulo="sanidad" title="Sanidad" subtitle="Vacunas, purgas, tratamientos y retiros" href="/sanidad" />
            <Opcion icon="scale" modulo="pesajes" title="Pesajes" subtitle="Peso y ganancia diaria" href="/pesajes" />
            <Opcion
              icon="swap-horizontal"
              modulo="movimientos"
              title="Movimientos"
              subtitle="Ventas, compras, muertes y traslados"
              href="/movimientos"
            />
            <Opcion icon="map" modulo="potreros" title="Potreros" subtitle="Rotación, descanso, carga y labores" href="/potreros" />
            <Opcion icon="cube" modulo="insumos" title="Insumos" subtitle="Vacunas, medicamentos, sal, concentrado y pajillas" href="/insumos" ultima />
          </Card>
        </Aparecer>

        <Aparecer index={4}>
          <SectionHeader title="Datos" />
        </Aparecer>
        <Aparecer index={5}>
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            <Opcion icon="document-text" modulo="movimientos" title="Reportes PDF" subtitle="Informe mensual, inventario, sanitario, hoja de vida" href="/reportes" />
            <Opcion
              icon="cloud"
              modulo="animales"
              title="Cuenta y nube"
              subtitle={EN_WEB ? 'Entrar y sincronizar con el celular' : 'Sincroniza para ver y cambiar tus datos desde el computador'}
              href="/cuenta"
              ultima={EN_WEB}
            />
            {!EN_WEB && (
              <Opcion icon="cloud-upload" modulo="animales" title="Copia de seguridad" subtitle="Guardar y restaurar tus datos" href="/respaldo" ultima />
            )}
          </Card>
        </Aparecer>

        {/* Sin animación de entrada: estas tarjetas cambian de alto al cargar y, si se animan
            mientras crecen, en Android pueden quedar montadas sobre la siguiente. */}
        {/* Recordatorios y actualizaciones son del celular. */}
        {!EN_WEB && (
          <>
            <SectionHeader title="Recordatorios" />
            <AjustesNotificaciones />

            <SectionHeader title="Versión de la app" />
            <AjustesActualizaciones />
          </>
        )}

        <Text variant="caption" muted style={{ textAlign: 'center', marginTop: Spacing.sm }}>
          Ganadería · versión {Constants.expoConfig?.version ?? '1.0.0'}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
