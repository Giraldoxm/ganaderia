import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Alert, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FotoImagen } from '@/components/foto-imagen';
import { Text } from '@/components/ui';
import { PermisoDenegadoError, tomarFotos } from '@/lib/fotos-archivos';
import { Radius, Spacing, useTheme } from '@/theme';

export type FotoItem = { key: string; archivo: string; principal?: boolean };

/** Botones para agregar fotos desde la cámara o la galería. */
export function BotonesAgregarFoto({ onAgregadas }: { onAgregadas: (archivos: string[]) => void }) {
  const { colors } = useTheme();
  const [cargando, setCargando] = useState<'camara' | 'galeria' | null>(null);

  const agregar = async (origen: 'camara' | 'galeria') => {
    setCargando(origen);
    try {
      const archivos = await tomarFotos(origen);
      if (archivos.length) onAgregadas(archivos);
    } catch (e) {
      Alert.alert(
        e instanceof PermisoDenegadoError ? 'Permiso necesario' : 'No se pudo agregar la foto',
        e instanceof Error ? e.message : String(e)
      );
    } finally {
      setCargando(null);
    }
  };

  const boton = (origen: 'camara' | 'galeria', icon: 'camera' | 'images', label: string) => (
    <Pressable
      onPress={() => agregar(origen)}
      disabled={cargando !== null}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 52,
        borderRadius: Radius.md,
        borderWidth: 1.5,
        borderStyle: 'dashed',
        borderColor: colors.primary,
        backgroundColor: pressed ? colors.primarySoft : colors.surface,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: Spacing.sm,
      })}>
      {cargando === origen ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <Ionicons name={icon} size={22} color={colors.primary} />
      )}
      <Text variant="label" color={colors.primary}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
      {Platform.OS !== 'web' && boton('camara', 'camera', 'Tomar foto')}
      {boton('galeria', 'images', Platform.OS === 'web' ? 'Elegir fotos del computador' : 'Galería')}
    </View>
  );
}

/** Miniaturas horizontales. Tocar abre el visor. */
export function MiniaturasFotos({
  fotos,
  onPress,
  onQuitar,
  size = 96,
}: {
  fotos: FotoItem[];
  onPress?: (index: number) => void;
  onQuitar?: (foto: FotoItem) => void;
  size?: number;
}) {
  const { colors } = useTheme();
  if (fotos.length === 0) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Spacing.sm, paddingTop: 8, paddingRight: 8 }}>
      {fotos.map((f, i) => (
        <Pressable key={f.key} onPress={() => onPress?.(i)}>
          <FotoImagen
            archivo={f.archivo}
            style={{ width: size, height: size, borderRadius: Radius.md, backgroundColor: colors.surfaceAlt }}
            contentFit="cover"
            transition={150}
          />
          {f.principal && (
            <View
              style={{
                position: 'absolute',
                left: 6,
                bottom: 6,
                backgroundColor: 'rgba(0,0,0,0.6)',
                borderRadius: 6,
                paddingHorizontal: 6,
                paddingVertical: 2,
              }}>
              <Text variant="caption" color="#fff" style={{ fontSize: 13 }}>
                Principal
              </Text>
            </View>
          )}
          {onQuitar && (
            <Pressable
              onPress={() => onQuitar(f)}
              hitSlop={8}
              accessibilityLabel="Quitar foto"
              style={{
                position: 'absolute',
                top: -8,
                right: -8,
                width: 28,
                height: 28,
                borderRadius: 14,
                backgroundColor: colors.danger,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 2,
                borderColor: colors.background,
              }}>
              <Ionicons name="close" size={16} color="#fff" />
            </Pressable>
          )}
        </Pressable>
      ))}
    </ScrollView>
  );
}

/** Visor de fotos a pantalla completa, con acciones opcionales. */
export function VisorFotos({
  fotos,
  index,
  onClose,
  onPrincipal,
  onEliminar,
}: {
  fotos: FotoItem[];
  index: number | null;
  onClose: () => void;
  onPrincipal?: (foto: FotoItem) => void;
  onEliminar?: (foto: FotoItem) => void;
}) {
  const [actual, setActual] = useState(0);
  const [abiertoEn, setAbiertoEn] = useState<number | null>(null);
  // Al abrir el visor en otra foto, empezar en esa.
  if (index !== abiertoEn) {
    setAbiertoEn(index);
    if (index !== null) setActual(index);
  }
  const foto = index !== null ? fotos[Math.min(actual, fotos.length - 1)] : undefined;

  const accion = (icon: 'star' | 'star-outline' | 'trash' | 'chevron-back' | 'chevron-forward', onPress: () => void, label: string, disabled = false) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      style={{ alignItems: 'center', gap: 4, opacity: disabled ? 0.3 : 1, minWidth: 64, paddingVertical: 8 }}>
      <Ionicons name={icon} size={26} color="#fff" />
      <Text variant="caption" color="#fff">
        {label}
      </Text>
    </Pressable>
  );

  return (
    <Modal visible={index !== null && !!foto} animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#000' }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: Spacing.md }}>
          <Text variant="label" color="#fff">
            {Math.min(actual, fotos.length - 1) + 1} / {fotos.length}
          </Text>
          <Pressable onPress={onClose} accessibilityLabel="Cerrar" style={{ padding: 8 }}>
            <Ionicons name="close" size={30} color="#fff" />
          </Pressable>
        </View>
        {foto && (
          <FotoImagen archivo={foto.archivo} style={{ flex: 1 }} contentFit="contain" transition={150} />
        )}
        {foto && (
          <View style={{ flexDirection: 'row', justifyContent: 'space-around', padding: Spacing.md }}>
            {accion('chevron-back', () => setActual((a) => Math.max(0, a - 1)), 'Anterior', actual === 0)}
            {onPrincipal &&
              accion(foto.principal ? 'star' : 'star-outline', () => onPrincipal(foto), foto.principal ? 'Principal' : 'Hacer principal', !!foto.principal)}
            {onEliminar && accion('trash', () => onEliminar(foto), 'Eliminar')}
            {accion('chevron-forward', () => setActual((a) => Math.min(fotos.length - 1, a + 1)), 'Siguiente', actual >= fotos.length - 1)}
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}
