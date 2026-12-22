import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import Animated, { FadeInDown } from 'react-native-reanimated';

import { Fonts, Radius, Spacing, TouchMin, useEscala, useTheme } from '@/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/* ---------- Texto ---------- */

type Variant = 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption';

/**
 * Tamaños pensados para personas mayores: nada por debajo de 15. Con "Letra grande" todo se
 * multiplica por ESCALA_GRANDE; además se respeta (con tope) el tamaño de letra del celular.
 */
const variants: Record<Variant, TextStyle> = {
  display: { fontFamily: Fonts.extrabold, fontSize: 36, lineHeight: 42, letterSpacing: -0.5 },
  title: { fontFamily: Fonts.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.3 },
  heading: { fontFamily: Fonts.bold, fontSize: 20, lineHeight: 26 },
  body: { fontFamily: Fonts.medium, fontSize: 18, lineHeight: 25 },
  label: { fontFamily: Fonts.semibold, fontSize: 16, lineHeight: 21 },
  caption: { fontFamily: Fonts.medium, fontSize: 15, lineHeight: 20 },
};

/** Tope al agrandado del sistema, para que la letra grande del celular no rompa las pantallas. */
export const MAX_ESCALA_SISTEMA = 1.4;

/** Aplica la escala de letra elegida en la app a un estilo de texto. */
export function escalarTexto<T extends TextStyle>(style: StyleProp<T>, escala: number): TextStyle {
  const flat: TextStyle = StyleSheet.flatten(style) ?? {};
  if (escala === 1) return flat;
  return {
    ...flat,
    ...(flat.fontSize ? { fontSize: Math.round(flat.fontSize * escala) } : null),
    ...(flat.lineHeight ? { lineHeight: Math.round(flat.lineHeight * escala) } : null),
  };
}

export function Text({
  variant = 'body',
  muted,
  color,
  style,
  ...props
}: TextProps & { variant?: Variant; muted?: boolean; color?: string }) {
  const { colors } = useTheme();
  const escala = useEscala();
  return (
    <RNText
      maxFontSizeMultiplier={MAX_ESCALA_SISTEMA}
      {...props}
      style={escalarTexto([variants[variant], { color: color ?? (muted ? colors.textMuted : colors.text) }, style], escala)}
    />
  );
}

/* ---------- Botón ---------- */

type ButtonKind = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  title,
  icon,
  kind = 'primary',
  onPress,
  loading,
  disabled,
  style,
}: {
  title: string;
  icon?: IconName;
  kind?: ButtonKind;
  onPress?: () => void;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const palette = {
    primary: { bg: colors.primary, pressed: colors.primaryPressed, fg: colors.onPrimary, border: 'transparent' },
    secondary: { bg: colors.surface, pressed: colors.surfaceAlt, fg: colors.text, border: colors.border },
    ghost: { bg: 'transparent', pressed: colors.surfaceAlt, fg: colors.primary, border: 'transparent' },
    danger: { bg: colors.dangerSoft, pressed: colors.dangerSoft, fg: colors.danger, border: 'transparent' },
  }[kind];

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        {
          minHeight: TouchMin,
          borderRadius: Radius.md,
          paddingHorizontal: Spacing.xl,
          backgroundColor: pressed ? palette.pressed : palette.bg,
          borderWidth: 1,
          borderColor: palette.border,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: Spacing.sm,
          opacity: disabled ? 0.5 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={20} color={palette.fg} />}
          <Text variant="label" color={palette.fg} style={{ fontSize: 18, lineHeight: 24 }}>
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

/* ---------- Tarjeta ---------- */

export function Card({
  children,
  style,
  onPress,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}) {
  const { colors, shadow, isDark } = useTheme();
  const base: ViewStyle = {
    backgroundColor: colors.surface,
    borderRadius: Radius.lg,
    // En claro, la sombra separa la tarjeta del fondo; en oscuro, el borde.
    borderWidth: isDark ? 1 : 0,
    borderColor: colors.border,
    padding: Spacing.lg,
    ...shadow,
  };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        base,
        pressed && { backgroundColor: colors.surfaceAlt, transform: [{ scale: 0.985 }] },
        style,
      ]}>
      {children}
    </Pressable>
  );
}

/* ---------- Aparición animada ---------- */

/** Envuelve un bloque para que aparezca deslizándose hacia arriba. `index` escalona varios bloques. */
export function Aparecer({ children, index = 0 }: { children: ReactNode; index?: number }) {
  return <Animated.View entering={FadeInDown.duration(380).delay(Math.min(index, 8) * 60)}>{children}</Animated.View>;
}

/* ---------- Campo de formulario ---------- */

export function Field({
  label,
  hint,
  error,
  required,
  children,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: Spacing.sm }}>
      <Text variant="label">
        {label}
        {required && <Text variant="label" color={colors.danger}> *</Text>}
      </Text>
      {children}
      {error ? (
        <Text variant="caption" color={colors.danger}>
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" muted>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

export function Input({ style, invalid, ...props }: TextInputProps & { invalid?: boolean }) {
  const { colors } = useTheme();
  const escala = useEscala();
  return (
    <TextInput
      placeholderTextColor={colors.textMuted}
      maxFontSizeMultiplier={MAX_ESCALA_SISTEMA}
      {...props}
      style={escalarTexto([
        {
          minHeight: TouchMin,
          borderRadius: Radius.md,
          borderWidth: 1.5,
          borderColor: invalid ? colors.danger : colors.border,
          backgroundColor: colors.surface,
          paddingHorizontal: Spacing.lg,
          paddingVertical: Spacing.md,
          color: colors.text,
          fontFamily: Fonts.medium,
          fontSize: 18,
        },
        props.multiline && { minHeight: 96, textAlignVertical: 'top' },
        style,
      ], escala)}
    />
  );
}

/* ---------- Chips (selección rápida sin escribir) ---------- */

export function Chip({
  label,
  selected,
  onPress,
  icon,
  color,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  color?: string;
}) {
  const { colors } = useTheme();
  const tint = color ?? colors.primary;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 48,
        paddingHorizontal: Spacing.lg,
        borderRadius: Radius.pill,
        borderWidth: 1.5,
        borderColor: selected ? tint : colors.border,
        backgroundColor: selected ? tint : pressed ? colors.surfaceAlt : colors.surface,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
      })}>
      {icon && <Ionicons name={icon} size={18} color={selected ? colors.onPrimary : tint} />}
      <Text variant="label" color={selected ? colors.onPrimary : colors.text}>
        {label}
      </Text>
    </Pressable>
  );
}

export function ChipGroup<T extends string>({
  options,
  value,
  onChange,
  allowNone,
  scroll,
}: {
  options: { value: T; label: string; icon?: IconName; color?: string }[];
  value: T | null;
  onChange: (v: T | null) => void;
  allowNone?: boolean;
  scroll?: boolean;
}) {
  const chips = options.map((o) => (
    <Chip
      key={o.value}
      label={o.label}
      icon={o.icon}
      color={o.color}
      selected={value === o.value}
      onPress={() => onChange(allowNone && value === o.value ? null : o.value)}
    />
  ));
  if (scroll) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: Spacing.sm }}>
        {chips}
      </ScrollView>
    );
  }
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm }}>{chips}</View>;
}

/* ---------- Botón chico ---------- */

/**
 * Acción secundaria visible (en lugar de un enlace de texto): "Registrar", "Ver todas", "Probar"…
 * Tiene fondo y alto suficiente para tocarla sin buscarla.
 */
export function BotonChico({
  title,
  icon,
  onPress,
  disabled,
  loading,
}: {
  title: string;
  icon?: IconName;
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      hitSlop={6}
      style={({ pressed }) => ({
        minHeight: 44,
        paddingHorizontal: Spacing.md,
        borderRadius: Radius.pill,
        backgroundColor: pressed ? colors.surfaceAlt : colors.primarySoft,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        opacity: disabled ? 0.5 : 1,
      })}>
      {loading ? (
        <ActivityIndicator size="small" color={colors.onPrimarySoft} />
      ) : (
        icon && <Ionicons name={icon} size={20} color={colors.onPrimarySoft} />
      )}
      <Text variant="label" color={colors.onPrimarySoft}>
        {title}
      </Text>
    </Pressable>
  );
}

/* ---------- Estado vacío ---------- */

export function EmptyState({
  icon,
  title,
  message,
  action,
}: {
  icon: IconName;
  title: string;
  message?: string;
  action?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: 'center', padding: Spacing.xxl, gap: Spacing.md }}>
      <View
        style={{
          width: 72,
          height: 72,
          borderRadius: 36,
          backgroundColor: colors.primarySoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Ionicons name={icon} size={34} color={colors.primary} />
      </View>
      <Text variant="heading" style={{ textAlign: 'center' }}>
        {title}
      </Text>
      {message && (
        <Text muted style={{ textAlign: 'center' }}>
          {message}
        </Text>
      )}
      {action}
    </View>
  );
}

/* ---------- Encabezado de sección ---------- */

export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: Spacing.sm,
      }}>
      <Text variant="heading">{title}</Text>
      {action}
    </View>
  );
}

/* ---------- Ícono en círculo ---------- */

export function IconBadge({
  name,
  color,
  background,
  size = 44,
}: {
  name: IconName;
  color: string;
  background: string;
  size?: number;
}) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2.6,
        backgroundColor: background,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Ionicons name={name} size={size * 0.5} color={color} />
    </View>
  );
}

/* ---------- Grilla de columnas iguales ---------- */

/**
 * Reparte los hijos en filas de `columns` columnas del mismo ancho, usando todo el ancho disponible.
 * (Evita anchos en porcentaje + gap, que dejan espacio sobrante a un lado.)
 */
export function Grid({
  columns,
  gap = Spacing.md,
  children,
}: {
  columns: number;
  gap?: number;
  children: ReactNode[];
}) {
  const items = children.filter(Boolean);
  const rows: ReactNode[][] = [];
  for (let i = 0; i < items.length; i += columns) rows.push(items.slice(i, i + columns));
  return (
    <View style={{ gap }}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', gap }}>
          {row.map((child, c) => (
            <View key={c} style={{ flex: 1 }}>
              {child}
            </View>
          ))}
          {/* Rellenar la última fila para que las casillas mantengan el mismo ancho */}
          {Array.from({ length: columns - row.length }, (_, k) => (
            <View key={`vacio-${k}`} style={{ flex: 1 }} />
          ))}
        </View>
      ))}
    </View>
  );
}
