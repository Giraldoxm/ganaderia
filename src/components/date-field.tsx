import Ionicons from '@expo/vector-icons/Ionicons';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { createElement, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { Text } from '@/components/ui';
import { formatDate, parseISODate, toISODate } from '@/lib/domain';
import { Fonts, Radius, Spacing, TouchMin, useTheme } from '@/theme';

/** Selector de fecha. Guarda/recibe el valor como YYYY-MM-DD. */
export function DateField({
  value,
  onChange,
  placeholder = 'Seleccionar fecha',
  maximumDate = new Date(),
  clearable = true,
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  placeholder?: string;
  maximumDate?: Date;
  clearable?: boolean;
}) {
  const { colors } = useTheme();
  const [iosOpen, setIosOpen] = useState(false);
  const current = value ? parseISODate(value) : new Date();

  if (Platform.OS === 'web') {
    // En el computador: el selector de fecha del navegador.
    return createElement('input', {
      type: 'date',
      value: value ?? '',
      max: toISODate(maximumDate),
      onChange: (e: { target: { value: string } }) => onChange(e.target.value || null),
      style: {
        minHeight: TouchMin,
        borderRadius: Radius.md,
        border: `1.5px solid ${colors.border}`,
        backgroundColor: colors.surface,
        color: colors.text,
        padding: `0 ${Spacing.lg}px`,
        fontFamily: Fonts.medium,
        fontSize: 18,
        colorScheme: 'light dark',
      },
    });
  }

  const open = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: current,
        mode: 'date',
        maximumDate,
        onChange: (event, date) => {
          if (event.type === 'set' && date) onChange(toISODate(date));
        },
      });
    } else {
      setIosOpen((o) => !o);
    }
  };

  return (
    <View style={{ gap: Spacing.sm }}>
      <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
        <Pressable
          onPress={open}
          style={({ pressed }) => ({
            flex: 1,
            minHeight: TouchMin,
            borderRadius: Radius.md,
            borderWidth: 1.5,
            borderColor: colors.border,
            backgroundColor: pressed ? colors.surfaceAlt : colors.surface,
            paddingHorizontal: Spacing.lg,
            flexDirection: 'row',
            alignItems: 'center',
            gap: Spacing.md,
          })}>
          <Ionicons name="calendar-outline" size={20} color={colors.primary} />
          <Text
            style={{ fontFamily: Fonts.medium, fontSize: 17 }}
            color={value ? colors.text : colors.textMuted}>
            {value ? formatDate(value) : placeholder}
          </Text>
        </Pressable>
        {value && clearable && (
          <Pressable
            onPress={() => onChange(null)}
            accessibilityLabel="Borrar fecha"
            style={{
              width: TouchMin,
              minHeight: TouchMin,
              borderRadius: Radius.md,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.surfaceAlt,
            }}>
            <Ionicons name="close" size={22} color={colors.textMuted} />
          </Pressable>
        )}
      </View>
      {Platform.OS === 'ios' && iosOpen && (
        <DateTimePicker
          value={current}
          mode="date"
          display="inline"
          maximumDate={maximumDate}
          onChange={(_, date) => date && onChange(toISODate(date))}
        />
      )}
    </View>
  );
}
