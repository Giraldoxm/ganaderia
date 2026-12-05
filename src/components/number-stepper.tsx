import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, TextInput, View } from 'react-native';

import { Text } from '@/components/ui';
import { Fonts, Radius, Spacing, TouchMin, useTheme } from '@/theme';

/** Número entero con botones − / + (pensado para días de retiro). */
export function NumberStepper({
  value,
  onChange,
  min = 0,
  max = 999,
  suffix,
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  suffix?: string;
}) {
  const { colors } = useTheme();
  const clamp = (n: number) => Math.min(max, Math.max(min, n));

  const btn = (icon: 'remove' | 'add', delta: number) => (
    <Pressable
      onPress={() => onChange(clamp(value + delta))}
      accessibilityLabel={icon === 'add' ? 'Aumentar' : 'Disminuir'}
      style={({ pressed }) => ({
        width: TouchMin,
        height: TouchMin,
        borderRadius: Radius.md,
        backgroundColor: pressed ? colors.primarySoft : colors.surfaceAlt,
        alignItems: 'center',
        justifyContent: 'center',
      })}>
      <Ionicons name={icon} size={24} color={colors.primary} />
    </Pressable>
  );

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
      {btn('remove', -1)}
      <View
        style={{
          flex: 1,
          minHeight: TouchMin,
          borderRadius: Radius.md,
          borderWidth: 1.5,
          borderColor: colors.border,
          backgroundColor: colors.surface,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
        }}>
        <TextInput
          value={String(value)}
          onChangeText={(t) => {
            const n = parseInt(t.replace(/\D/g, ''), 10);
            onChange(clamp(Number.isNaN(n) ? 0 : n));
          }}
          keyboardType="number-pad"
          selectTextOnFocus
          style={{ fontFamily: Fonts.bold, fontSize: 20, color: colors.text, minWidth: 30, textAlign: 'center', padding: 0 }}
        />
        {suffix && <Text muted>{suffix}</Text>}
      </View>
      {btn('add', 1)}
    </View>
  );
}
