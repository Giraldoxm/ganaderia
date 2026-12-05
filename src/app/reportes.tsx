import Ionicons from '@expo/vector-icons/Ionicons';
import { useSQLiteContext } from 'expo-sqlite';
import { useState, type ReactNode } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';

import { AnimalPicker } from '@/components/animal-picker';
import { Aparecer, Button, Card, ChipGroup, IconBadge, Text, type IconName } from '@/components/ui';
import { addDays, today } from '@/lib/domain';
import { mesActual, mismoMes, moverMes, nombreMes, type Mes } from '@/lib/finanzas';
import { compartirHojaDeVida, compartirInforme, compartirInventario, compartirSanitario } from '@/lib/reportes';
import { Spacing, useTheme, type Modulo } from '@/theme';

type Periodo = '3m' | '6m' | 'anio' | '12m';

function rangoPeriodo(p: Periodo) {
  const hoy = today();
  switch (p) {
    case '3m':
      return { desde: addDays(hoy, -90), hasta: hoy };
    case '6m':
      return { desde: addDays(hoy, -182), hasta: hoy };
    case '12m':
      return { desde: addDays(hoy, -365), hasta: hoy };
    case 'anio':
      return { desde: `${hoy.slice(0, 4)}-01-01`, hasta: hoy };
  }
}

export default function ReportesScreen() {
  const db = useSQLiteContext();
  const [mes, setMes] = useState<Mes>(mesActual());
  const [periodo, setPeriodo] = useState<Periodo>('anio');
  const [animalId, setAnimalId] = useState<string | null>(null);
  const [generando, setGenerando] = useState<string | null>(null);

  const generar = async (clave: string, fn: () => Promise<void>) => {
    setGenerando(clave);
    try {
      await fn();
    } catch (e) {
      Alert.alert('No se pudo crear el PDF', e instanceof Error ? e.message : String(e));
    } finally {
      setGenerando(null);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 40 }}>
      <Text muted>Crea un PDF y compártelo por WhatsApp, correo o Drive. Se genera en el celular, sin internet.</Text>

      <Aparecer>
        <Reporte
          icon="calendar"
          modulo="animales"
          titulo="Informe mensual"
          descripcion="Hato, leche, reproducción, sanidad, movimientos y finanzas del mes. Para un socio, el banco o la asistencia técnica.">
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Flecha icon="chevron-back" onPress={() => setMes((m) => moverMes(m, -1))} />
            <Text variant="label" style={{ textTransform: 'capitalize' }}>
              {nombreMes(mes)}
            </Text>
            <Flecha icon="chevron-forward" onPress={() => setMes((m) => moverMes(m, 1))} disabled={mismoMes(mes, mesActual())} />
          </View>
          <Button
            title="Crear PDF"
            icon="document-text"
            loading={generando === 'informe'}
            disabled={generando !== null}
            onPress={() => generar('informe', () => compartirInforme(db, mes))}
          />
        </Reporte>
      </Aparecer>

      <Aparecer index={1}>
        <Reporte
          icon="list"
          modulo="movimientos"
          titulo="Inventario del hato"
          descripcion="Todos los animales activos con categoría, raza, edad, potrero, estado reproductivo y último peso.">
          <Button
            title="Crear PDF"
            icon="document-text"
            loading={generando === 'inventario'}
            disabled={generando !== null}
            onPress={() => generar('inventario', () => compartirInventario(db))}
          />
        </Reporte>
      </Aparecer>

      <Aparecer index={2}>
        <Reporte
          icon="shield-checkmark"
          modulo="sanidad"
          titulo="Registro sanitario"
          descripcion="Vacunas, purgas y tratamientos con fecha, producto, dosis, retiros y aretes. Útil para los ciclos del ICA.">
          <ChipGroup<Periodo>
            scroll
            value={periodo}
            onChange={(p) => p && setPeriodo(p)}
            options={[
              { value: 'anio', label: 'Este año' },
              { value: '3m', label: '3 meses' },
              { value: '6m', label: '6 meses' },
              { value: '12m', label: '12 meses' },
            ]}
          />
          <Button
            title="Crear PDF"
            icon="document-text"
            loading={generando === 'sanitario'}
            disabled={generando !== null}
            onPress={() => {
              const r = rangoPeriodo(periodo);
              generar('sanitario', () => compartirSanitario(db, r.desde, r.hasta));
            }}
          />
        </Reporte>
      </Aparecer>

      <Aparecer index={3}>
        <Reporte
          icon="id-card"
          modulo="reproduccion"
          titulo="Hoja de vida de un animal"
          descripcion="Foto, datos, genealogía, crías, reproducción, sanidad, pesos y movimientos. Para vender un animal o para el veterinario.">
          <AnimalPicker value={animalId} onChange={setAnimalId} placeholder="Elegir animal" title="Hoja de vida" />
          <Button
            title="Crear PDF"
            icon="document-text"
            loading={generando === 'hoja'}
            disabled={generando !== null || !animalId}
            onPress={() => animalId && generar('hoja', () => compartirHojaDeVida(db, animalId))}
          />
        </Reporte>
      </Aparecer>

      <Text variant="caption" muted style={{ textAlign: 'center' }}>
        También puedes crear la hoja de vida desde la ficha de cada animal.
      </Text>
    </ScrollView>
  );
}

function Reporte({
  icon,
  modulo,
  titulo,
  descripcion,
  children,
}: {
  icon: IconName;
  modulo: Modulo;
  titulo: string;
  descripcion: string;
  children: ReactNode;
}) {
  const { modulos } = useTheme();
  const m = modulos[modulo];
  return (
    <Card style={{ gap: Spacing.md }}>
      <View style={{ flexDirection: 'row', gap: Spacing.md }}>
        <IconBadge name={icon} color={m.color} background={m.soft} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="heading">{titulo}</Text>
          <Text variant="caption" muted>
            {descripcion}
          </Text>
        </View>
      </View>
      {children}
    </Card>
  );
}

function Flecha({ icon, onPress, disabled }: { icon: 'chevron-back' | 'chevron-forward'; onPress: () => void; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? colors.surfaceAlt : 'transparent',
        opacity: disabled ? 0.3 : 1,
      })}>
      <Ionicons name={icon} size={22} color={colors.text} />
    </Pressable>
  );
}
