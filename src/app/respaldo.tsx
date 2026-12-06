import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';

import { Button, Card, ChipGroup, IconBadge, SectionHeader, Text } from '@/components/ui';
import {
  CONFIG_ULTIMO_RESPALDO,
  contarDatos,
  contarRespaldo,
  DIAS_AVISO_RESPALDO,
  getConfig,
  RespaldoInvalidoError,
  restaurarDatos,
  type Respaldo,
} from '@/db/respaldo';
import { diasHasta, formatDate, toISODate } from '@/lib/domain';
import { escribirFotosBase64 } from '@/lib/fotos-archivos';
import {
  compartirRespaldo,
  copiaAntesDeRestaurar,
  elegirRespaldo,
  leerCopiaLocal,
  listarCopiasLocales,
  type CopiaLocal,
} from '@/lib/respaldo-archivos';
import { Radius, Spacing, useTheme } from '@/theme';

type Conteo = Awaited<ReturnType<typeof contarDatos>>;

const describirConteo = (c: Conteo) =>
  `${c.animales} animales · ${c.ordenos} registros de leche · ${c.sanidad} de sanidad · ${c.reproduccion} de reproducción · ${c.pesajes} pesajes · ${c.movimientos} movimientos · ${c.fotos} fotos · ${c.finanzas} registros de finanzas · ${c.potreros} potreros · ${c.insumos} insumos`;

export default function RespaldoScreen() {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const [ultimo, setUltimo] = useState<string | null>(null);
  const [conteo, setConteo] = useState<Conteo | null>(null);
  const [copias, setCopias] = useState<CopiaLocal[]>([]);
  const [ocupado, setOcupado] = useState<'compartir' | 'restaurar' | null>(null);
  const [incluirFotos, setIncluirFotos] = useState(true);

  const cargar = useCallback(() => {
    getConfig(db, CONFIG_ULTIMO_RESPALDO).then(setUltimo);
    contarDatos(db).then(setConteo);
    try {
      setCopias(listarCopiasLocales());
    } catch {
      setCopias([]);
    }
  }, [db]);

  useFocusEffect(cargar);

  const diasSinRespaldo = ultimo ? -diasHasta(toISODate(new Date(ultimo))) : null;
  const atrasado = diasSinRespaldo === null || diasSinRespaldo >= DIAS_AVISO_RESPALDO;

  const compartir = async () => {
    setOcupado('compartir');
    try {
      await compartirRespaldo(db, incluirFotos);
      cargar();
    } catch (e) {
      Alert.alert('No se pudo crear la copia', e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(null);
    }
  };

  /** Muestra lo que trae el respaldo, pide confirmación y lo restaura. */
  const confirmarYRestaurar = (respaldo: Respaldo, modo: 'combinar' | 'reemplazar') => {
    const c = contarRespaldo(respaldo);
    const explicacion =
      modo === 'combinar'
        ? 'Se combinará con los datos actuales: no se borra nada, y si un registro está en los dos lados se queda el más reciente.'
        : 'Los datos volverán a quedar EXACTAMENTE como en esa copia. Lo registrado después se perderá (antes se guarda una copia del estado actual, por si acaso).';
    Alert.alert(
      modo === 'combinar' ? 'Restaurar copia' : 'Volver a esta copia',
      `Copia del ${formatDate(toISODate(new Date(respaldo.exportado)))} con:\n${describirConteo(c)}.\n\n${explicacion}`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: modo === 'combinar' ? 'Restaurar' : 'Volver a esta copia',
          style: modo === 'reemplazar' ? 'destructive' : 'default',
          onPress: async () => {
            setOcupado('restaurar');
            try {
              await copiaAntesDeRestaurar(db);
              const r = await restaurarDatos(db, respaldo, modo);
              if (respaldo.archivos) await escribirFotosBase64(respaldo.archivos);
              Alert.alert(
                'Copia restaurada',
                modo === 'combinar'
                  ? `${r.nuevos} registros nuevos, ${r.actualizados} actualizados y ${r.sinCambios} sin cambios.`
                  : 'Los datos quedaron como en la copia elegida.'
              );
            } catch (e) {
              Alert.alert('No se pudo restaurar', e instanceof Error ? e.message : String(e));
            } finally {
              setOcupado(null);
              cargar();
            }
          },
        },
      ]
    );
  };

  const restaurarArchivo = async () => {
    try {
      const respaldo = await elegirRespaldo();
      if (respaldo) confirmarYRestaurar(respaldo, 'combinar');
    } catch (e) {
      Alert.alert(
        'Archivo no válido',
        e instanceof RespaldoInvalidoError ? e.message : 'No se pudo leer el archivo.'
      );
    }
  };

  const restaurarLocal = async (copia: CopiaLocal) => {
    try {
      confirmarYRestaurar(await leerCopiaLocal(copia), 'reemplazar');
    } catch (e) {
      Alert.alert('Copia dañada', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 40 }}>
      {/* Estado */}
      <Card
        style={{
          flexDirection: 'row',
          gap: Spacing.md,
          alignItems: 'center',
          backgroundColor: atrasado ? colors.accentSoft : colors.primarySoft,
          borderColor: atrasado ? colors.accent : colors.primarySoft,
        }}>
        <IconBadge
          name={atrasado ? 'warning' : 'shield-checkmark'}
          color={atrasado ? colors.onAccent : colors.onPrimary}
          background={atrasado ? colors.accent : colors.primary}
        />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="label">
            {ultimo
              ? diasSinRespaldo === 0
                ? 'Última copia: hoy'
                : `Última copia: hace ${diasSinRespaldo} ${diasSinRespaldo === 1 ? 'día' : 'días'}`
              : 'Nunca has hecho una copia'}
          </Text>
          <Text variant="caption">
            {atrasado
              ? 'Si pierdes o se daña el celular, perderías los datos. Haz una copia y guárdala fuera del teléfono.'
              : 'Tus datos están protegidos.'}
          </Text>
        </View>
      </Card>

      {conteo && (
        <Text variant="caption" muted>
          En este celular: {describirConteo(conteo)}.
        </Text>
      )}

      {/* Crear */}
      <SectionHeader title="Crear copia" />
      <Text muted style={{ marginTop: -Spacing.sm }}>
        Se crea un archivo con todos los datos. Guárdalo en Google Drive, envíatelo por WhatsApp o correo. No necesitas
        internet para crearlo; se enviará cuando haya señal.
      </Text>
      {(conteo?.fotos ?? 0) > 0 && (
        <ChipGroup<'si' | 'no'>
          value={incluirFotos ? 'si' : 'no'}
          onChange={(v) => v && setIncluirFotos(v === 'si')}
          options={[
            { value: 'si', label: 'Con fotos', icon: 'images' },
            { value: 'no', label: 'Sin fotos (más liviana)' },
          ]}
        />
      )}
      <Button
        title="Crear copia y compartir"
        icon="share-social"
        onPress={compartir}
        loading={ocupado === 'compartir'}
        disabled={ocupado !== null}
      />

      {/* Restaurar */}
      <SectionHeader title="Restaurar" />
      <Text muted style={{ marginTop: -Spacing.sm }}>
        Para pasar los datos a un celular nuevo, recuperarlos, o juntar lo registrado en dos celulares. No se borra nada:
        los registros se combinan.
      </Text>
      <Button
        title="Restaurar desde un archivo"
        icon="folder-open"
        kind="secondary"
        onPress={restaurarArchivo}
        loading={ocupado === 'restaurar'}
        disabled={ocupado !== null}
      />

      {/* Copias automáticas */}
      <SectionHeader title="Copias automáticas" />
      <Text variant="caption" muted style={{ marginTop: -Spacing.sm }}>
        La app guarda una copia por día dentro del celular (las últimas 7). Sirven para volver atrás si borras o cambias
        algo por error, pero no te protegen si pierdes el teléfono.
      </Text>
      {copias.length === 0 ? (
        <Text muted>Aún no hay copias automáticas.</Text>
      ) : (
        <View style={{ gap: Spacing.sm }}>
          {copias.map((c) => (
            <Pressable
              key={c.nombre}
              onPress={() => restaurarLocal(c)}
              disabled={ocupado !== null}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: Spacing.md,
                padding: Spacing.md,
                borderRadius: Radius.md,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: pressed ? colors.surfaceAlt : colors.surface,
              })}>
              <Ionicons
                name={c.tipo === 'auto' ? 'time-outline' : 'arrow-undo-outline'}
                size={22}
                color={colors.primary}
              />
              <View style={{ flex: 1 }}>
                <Text variant="label">{c.fecha}</Text>
                <Text variant="caption" muted>
                  {c.tipo === 'auto' ? 'Copia diaria' : 'Antes de restaurar'} · {Math.max(1, Math.round(c.tamano / 1024))} KB
                </Text>
              </View>
              <Text variant="label" color={colors.primary}>
                Volver aquí
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </ScrollView>
  );
}
