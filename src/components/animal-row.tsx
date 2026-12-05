import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui';
import type { Animal } from '@/db/animales';
import { categoriaLabel, formatAge } from '@/lib/domain';
import { fotoUri } from '@/lib/fotos-archivos';
import { Fonts, Radius, Spacing, useTheme } from '@/theme';

export function AreteBadge({ arete, sexo, size = 'md' }: { arete: string; sexo: 'H' | 'M'; size?: 'md' | 'lg' }) {
  const { colors } = useTheme();
  const big = size === 'lg';
  const tint = sexo === 'H' ? colors.female : colors.male;
  return (
    <View
      style={{
        minWidth: big ? 88 : 60,
        height: big ? 88 : 52,
        paddingHorizontal: Spacing.sm,
        borderRadius: big ? Radius.lg : Radius.md,
        backgroundColor: colors.accentSoft,
        borderWidth: 2,
        borderColor: colors.accent,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{ fontFamily: Fonts.extrabold, fontSize: big ? 28 : 18 }}
        color={colors.text}>
        {arete}
      </Text>
      <View
        style={{
          position: 'absolute',
          top: -6,
          right: -6,
          width: big ? 26 : 20,
          height: big ? 26 : 20,
          borderRadius: 13,
          backgroundColor: tint,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: 2,
          borderColor: colors.surface,
        }}>
        <Ionicons name={sexo === 'H' ? 'female' : 'male'} size={big ? 14 : 11} color="#fff" />
      </View>
    </View>
  );
}

export function AnimalRow({ animal, onPress }: { animal: Animal; onPress?: () => void }) {
  const { colors, shadow, isDark } = useTheme();
  const edad = formatAge(animal.fecha_nacimiento);
  const detalle = [categoriaLabel(animal.categoria), animal.raza, edad].filter(Boolean).join(' · ');

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.lg,
        paddingVertical: Spacing.md,
        paddingHorizontal: Spacing.lg,
        backgroundColor: pressed ? colors.surfaceAlt : colors.surface,
        borderRadius: Radius.lg,
        borderWidth: isDark ? 1 : 0,
        borderColor: colors.border,
        ...shadow,
        transform: [{ scale: pressed ? 0.985 : 1 }],
      })}>
      {animal.foto ? <FotoArete archivo={animal.foto} arete={animal.arete} /> : <AreteBadge arete={animal.arete} sexo={animal.sexo} />}
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="heading" numberOfLines={1}>
          {animal.nombre || `Arete ${animal.arete}`}
        </Text>
        <Text variant="caption" muted numberOfLines={1}>
          {detalle}
        </Text>
        {animal.estado !== 'activo' && (
          <Text variant="caption" color={colors.danger}>
            {animal.estado === 'vendido' ? 'Vendido' : 'Muerto'}
          </Text>
        )}
      </View>
      {animal.potrero && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            backgroundColor: colors.primarySoft,
            paddingHorizontal: Spacing.sm,
            paddingVertical: 4,
            borderRadius: Radius.pill,
            maxWidth: 110,
          }}>
          <Ionicons name="location" size={12} color={colors.primary} />
          <Text variant="caption" color={colors.primary} numberOfLines={1}>
            {animal.potrero}
          </Text>
        </View>
      )}
      <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
    </Pressable>
  );
}

/** Miniatura con la foto del animal y su arete encima. */
function FotoArete({ archivo, arete }: { archivo: string; arete: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: 60, height: 60 }}>
      <Image
        source={{ uri: fotoUri(archivo) }}
        style={{ width: 60, height: 60, borderRadius: Radius.md, backgroundColor: colors.surfaceAlt }}
        contentFit="cover"
        recyclingKey={archivo}
      />
      <View
        style={{
          position: 'absolute',
          left: 4,
          right: 4,
          bottom: 4,
          borderRadius: 6,
          backgroundColor: colors.accent,
          alignItems: 'center',
        }}>
        <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: Fonts.extrabold, fontSize: 12 }} color={colors.onAccent}>
          {arete}
        </Text>
      </View>
    </View>
  );
}
