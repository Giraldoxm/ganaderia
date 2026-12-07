import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';

import { AnimalRow, AreteBadge } from '@/components/animal-row';
import { BarChart } from '@/components/bar-chart';
import { FotosAnimal } from '@/components/fotos-animal';
import { MovimientosSection } from '@/components/movimientos-section';
import { PesajeSection } from '@/components/pesaje-section';
import { ReproSection } from '@/components/repro-section';
import { EventoItem } from '@/components/sanidad-items';
import { Button, Card, EmptyState, SectionHeader, Text, type IconName, BotonChico } from '@/components/ui';
import {
  eliminarAnimal,
  listarHijos,
  obtenerAnimal,
  type Animal,
  type AnimalDetalle,
} from '@/db/animales';
import { lechePorDia, type LecheDia } from '@/db/leche';
import { historialAnimal, retirosVigentes, type EventoSanidad, type Retiro } from '@/db/sanidad';
import { categoriaLabel, datosFaltantes, formatAge, formatDate, formatLitros, formatShortDate } from '@/lib/domain';
import { compartirHojaDeVida } from '@/lib/reportes';
import { Radius, Spacing, useTheme } from '@/theme';

export default function AnimalDetalleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const [animal, setAnimal] = useState<AnimalDetalle | null | undefined>(undefined);
  const [hijos, setHijos] = useState<Animal[]>([]);
  const [leche, setLeche] = useState<LecheDia[]>([]);
  const [sanidad, setSanidad] = useState<EventoSanidad[]>([]);
  const [retiros, setRetiros] = useState<Retiro[]>([]);
  const [generandoPdf, setGenerandoPdf] = useState(false);

  useFocusEffect(
    useCallback(() => {
      obtenerAnimal(db, id).then(setAnimal);
      listarHijos(db, id).then(setHijos);
      lechePorDia(db, 30, id).then(setLeche);
      historialAnimal(db, id).then(setSanidad);
      retirosVigentes(db).then((r) => setRetiros(r.filter((x) => x.animal_id === id)));
    }, [db, id])
  );

  if (animal === undefined) return null;
  if (animal === null) return <EmptyState icon="alert-circle" title="Animal no encontrado" />;

  const edad = formatAge(animal.fecha_nacimiento);
  const faltan = datosFaltantes(animal);
  const diasConLeche = leche.filter((d) => d.litros > 0);
  const promedioLeche = diasConLeche.length
    ? diasConLeche.reduce((a, d) => a + d.litros, 0) / diasConLeche.length
    : 0;

  const confirmarEliminar = () =>
    Alert.alert(
      'Eliminar animal',
      `¿Seguro que quieres eliminar el arete ${animal.arete}? Si fue vendido o murió, mejor cambia su estado desde "Editar".`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            await eliminarAnimal(db, animal.id);
            router.back();
          },
        },
      ]
    );

  return (
    <>
      <Stack.Screen
        options={{
          title: '',
          headerRight: () => (
            <Pressable
              onPress={() => router.push({ pathname: '/animal/editar/[id]', params: { id: animal.id } })}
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
      <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 40 }}>
        <FotosAnimal animalId={animal.id} />

        {/* Encabezado */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.lg }}>
          <AreteBadge arete={animal.arete} sexo={animal.sexo} size="lg" />
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="title" numberOfLines={2}>
              {animal.nombre || `Arete ${animal.arete}`}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Tag label={categoriaLabel(animal.categoria)} />
              {animal.estado !== 'activo' && (
                <Tag
                  label={animal.estado === 'vendido' ? 'Vendido' : 'Muerto'}
                  color={colors.danger}
                  background={colors.dangerSoft}
                />
              )}
            </View>
          </View>
        </View>

        {retiros.map((r) => (
          <View
            key={r.tipo}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: Spacing.md,
              padding: Spacing.md,
              borderRadius: Radius.md,
              backgroundColor: colors.accentSoft,
              borderWidth: 1.5,
              borderColor: colors.accent,
            }}>
            <Ionicons name="warning" size={22} color={colors.accent} />
            <Text variant="label" style={{ flex: 1 }}>
              En retiro de {r.tipo} ({r.producto}) · apta desde {formatDate(r.hasta)}
            </Text>
          </View>
        ))}

        {animal.estado === 'activo' && faltan.length > 0 && (
          <Card style={{ gap: Spacing.sm, backgroundColor: colors.surfaceAlt }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
              <Ionicons name="create-outline" size={22} color={colors.text} />
              <Text variant="label" style={{ flex: 1 }}>
                Le faltan datos: {faltan.join(', ')}
              </Text>
            </View>
            <Text variant="caption" muted>
              No es obligatorio. Complétalos cuando quieras.
            </Text>
            <View style={{ flexDirection: 'row' }}>
              <BotonChico
                title="Completar datos"
                icon="add-circle"
                onPress={() => router.push({ pathname: '/animal/editar/[id]', params: { id: animal.id, completar: '1' } })}
              />
            </View>
          </Card>
        )}

        {/* Datos rápidos */}
        <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
          <Dato icon="time" label="Edad" value={edad ?? '—'} />
          <Dato icon="location" label="Potrero" value={animal.potrero ?? '—'} />
        </View>

        <Card style={{ gap: Spacing.md }}>
          <Fila label="Sexo" value={animal.sexo === 'H' ? 'Hembra' : 'Macho'} />
          <Fila label="Raza" value={animal.raza ?? '—'} />
          <Fila label="Nacimiento" value={formatDate(animal.fecha_nacimiento)} />
          <Fila label="Origen" value={animal.origen === 'nacido' ? 'Nacido en la finca' : 'Comprado'} />
          <Fila
            label="Madre"
            value={
              animal.madre_arete
                ? `${animal.madre_arete}${animal.madre_nombre ? ` · ${animal.madre_nombre}` : ''}`
                : '—'
            }
            onPress={
              animal.madre_id
                ? () => router.push({ pathname: '/animal/[id]', params: { id: animal.madre_id! } })
                : undefined
            }
          />
          <Fila label="Padre" value={animal.padre ?? '—'} last />
        </Card>

        {animal.notas && (
          <Card style={{ gap: Spacing.sm }}>
            <Text variant="label" muted>
              Notas
            </Text>
            <Text>{animal.notas}</Text>
          </Card>
        )}

        {animal.sexo === 'H' && (
          <>
            <SectionHeader title={`Crías (${hijos.length})`} />
            {hijos.length === 0 ? (
              <Text muted>No tiene crías registradas.</Text>
            ) : (
              <View style={{ gap: Spacing.sm }}>
                {hijos.map((h) => (
                  <AnimalRow
                    key={h.id}
                    animal={h}
                    onPress={() => router.push({ pathname: '/animal/[id]', params: { id: h.id } })}
                  />
                ))}
              </View>
            )}
          </>
        )}

        {animal.sexo === 'H' && (animal.categoria === 'vaca' || animal.categoria === 'novilla') && (
          <ReproSection animalId={animal.id} />
        )}

        <PesajeSection animalId={animal.id} />

        {diasConLeche.length > 0 && (
          <>
            <SectionHeader title="Leche · últimos 30 días" />
            <Card style={{ gap: Spacing.sm }}>
              <Text variant="caption" muted>
                Promedio {formatLitros(promedioLeche)} por día ordeñado
              </Text>
              <BarChart
                height={110}
                data={leche.map((d) => ({
                  key: d.fecha,
                  value: d.litros,
                  label: formatShortDate(d.fecha),
                  detail: formatDate(d.fecha),
                }))}
                formatValue={formatLitros}
              />
            </Card>
          </>
        )}

        <SectionHeader
          title="Sanidad"
          action={
            <BotonChico icon="add" title="Registrar" onPress={() => router.push({ pathname: '/sanidad/registrar', params: { animalId: animal.id } })} />
          }
        />
        {sanidad.length === 0 ? (
          <Text muted>Sin vacunas ni tratamientos registrados.</Text>
        ) : (
          <View style={{ gap: Spacing.sm }}>
            {sanidad.map((e) => (
              <EventoItem key={e.id} evento={e} />
            ))}
          </View>
        )}

        <MovimientosSection animalId={animal.id} activo={animal.estado === 'activo'} />

        <Button
          title="Compartir hoja de vida (PDF)"
          icon="document-text-outline"
          kind="secondary"
          loading={generandoPdf}
          onPress={async () => {
            setGenerandoPdf(true);
            try {
              await compartirHojaDeVida(db, animal.id);
            } catch (e) {
              Alert.alert('No se pudo crear el PDF', e instanceof Error ? e.message : String(e));
            } finally {
              setGenerandoPdf(false);
            }
          }}
        />
        <Button title="Eliminar animal" icon="trash-outline" kind="danger" onPress={confirmarEliminar} />
      </ScrollView>
    </>
  );
}

function Tag({ label, color, background }: { label: string; color?: string; background?: string }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        paddingHorizontal: Spacing.md,
        paddingVertical: 4,
        borderRadius: Radius.pill,
        backgroundColor: background ?? colors.primarySoft,
      }}>
      <Text variant="caption" color={color ?? colors.primary}>
        {label}
      </Text>
    </View>
  );
}

function Dato({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <Card style={{ flex: 1, gap: 4 }}>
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

function Fila({
  label,
  value,
  onPress,
  last,
}: {
  label: string;
  value: string;
  onPress?: () => void;
  last?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: Spacing.lg,
        paddingBottom: last ? 0 : Spacing.md,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.border,
      }}>
      <Text muted>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 }}>
        <Text
          variant="label"
          color={onPress ? colors.primary : colors.text}
          style={{ textAlign: 'right', fontSize: 16 }}
          numberOfLines={2}>
          {value}
        </Text>
        {onPress && <Ionicons name="chevron-forward" size={16} color={colors.primary} />}
      </View>
    </Pressable>
  );
}
