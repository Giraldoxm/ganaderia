import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui';
import { Radius, Spacing, TouchMin, useTheme } from '@/theme';

/**
 * Datos opcionales de un formulario, guardados detrás de un botón grande.
 * Así el formulario muestra primero solo lo necesario; el resto, si la persona quiere.
 */
export function MasDatos({
  children,
  abierto = false,
  resumen,
  titulo = 'Agregar más datos (opcional)',
}: {
  children: ReactNode;
  /** Abrir desde el inicio (por ejemplo, al editar algo que ya tiene datos opcionales). */
  abierto?: boolean;
  /** Qué hay adentro, para que se sepa sin abrir: "Raza, nacimiento, madre…". */
  resumen?: string;
  titulo?: string;
}) {
  const { colors } = useTheme();
  const [visible, setVisible] = useState(abierto);
  // Si algo pide abrirlo después (un error en un campo de adentro), se abre.
  const [abiertoAntes, setAbiertoAntes] = useState(abierto);
  if (abierto !== abiertoAntes) {
    setAbiertoAntes(abierto);
    if (abierto) setVisible(true);
  }

  return (
    <View style={{ gap: Spacing.xl }}>
      <Pressable
        onPress={() => setVisible((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: visible }}
        style={({ pressed }) => ({
          minHeight: TouchMin,
          borderRadius: Radius.md,
          borderWidth: 1.5,
          borderStyle: visible ? 'solid' : 'dashed',
          borderColor: colors.primary,
          backgroundColor: pressed ? colors.surfaceAlt : colors.primarySoft,
          paddingHorizontal: Spacing.lg,
          paddingVertical: Spacing.md,
          flexDirection: 'row',
          alignItems: 'center',
          gap: Spacing.md,
        })}>
        <Ionicons name={visible ? 'remove-circle' : 'add-circle'} size={26} color={colors.onPrimarySoft} />
        <View style={{ flex: 1 }}>
          <Text variant="label" color={colors.onPrimarySoft}>
            {visible ? 'Ocultar datos opcionales' : titulo}
          </Text>
          {!visible && resumen ? (
            <Text variant="caption" color={colors.onPrimarySoft}>
              {resumen}
            </Text>
          ) : null}
        </View>
        <Ionicons name={visible ? 'chevron-up' : 'chevron-down'} size={22} color={colors.onPrimarySoft} />
      </Pressable>
      {visible && children}
    </View>
  );
}
