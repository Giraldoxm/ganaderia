import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Card, IconBadge, Text } from '@/components/ui';
import type { EventoResumen, EventoSanidad, Retiro } from '@/db/sanidad';
import { diasHasta, formatDate, formatRelativo, tipoSanidad } from '@/lib/domain';
import { Fonts, Radius, Spacing, useTheme } from '@/theme';

/** Animal en retiro de leche o carne. Ámbar = advertencia (con ícono y texto, nunca solo color). */
export function RetiroItem({ retiro }: { retiro: Retiro }) {
  const { colors } = useTheme();
  const leche = retiro.tipo === 'leche';
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/animal/[id]', params: { id: retiro.animal_id } })}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.md,
        padding: Spacing.md,
        borderRadius: Radius.md,
        borderWidth: 1.5,
        borderColor: colors.accent,
        backgroundColor: pressed ? colors.surfaceAlt : colors.accentSoft,
      })}>
      <IconBadge
        name={leche ? 'water' : 'restaurant'}
        color={colors.onAccent}
        background={colors.accent}
        size={40}
      />
      <View style={{ flex: 1 }}>
        <Text variant="label">
          <Text style={{ fontFamily: Fonts.extrabold }}>{retiro.arete}</Text>
          {retiro.nombre ? ` · ${retiro.nombre}` : ''}
        </Text>
        <Text variant="caption">
          Retiro de {leche ? 'leche' : 'carne'} · {retiro.producto}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text variant="caption" muted>
          apta desde
        </Text>
        <Text variant="label">{formatDate(retiro.hasta)}</Text>
      </View>
    </Pressable>
  );
}

export function ProximaDosisItem({
  evento,
  onDescartar,
}: {
  evento: EventoResumen;
  onDescartar: () => void;
}) {
  const { colors } = useTheme();
  const vencida = diasHasta(evento.proxima_fecha!) < 0;
  const info = tipoSanidad(evento.tipo);
  return (
    <Card style={{ gap: Spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
        <IconBadge
          name={info.icon}
          color={vencida ? colors.danger : colors.primary}
          background={vencida ? colors.dangerSoft : colors.primarySoft}
          size={40}
        />
        <View style={{ flex: 1 }}>
          <Text variant="label">
            {info.label}: {evento.producto}
          </Text>
          <Text variant="caption" muted>
            {evento.animales === 1 ? `Arete ${evento.primer_arete}` : `${evento.animales} animales`}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            {vencida && <Ionicons name="alert-circle" size={14} color={colors.danger} />}
            <Text variant="label" color={vencida ? colors.danger : colors.text}>
              {vencida ? 'Vencida' : formatRelativo(evento.proxima_fecha!)}
            </Text>
          </View>
          <Text variant="caption" muted>
            {formatDate(evento.proxima_fecha)}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
        <Pressable
          onPress={() => router.push({ pathname: '/sanidad/registrar', params: { desde: evento.id } })}
          style={({ pressed }) => ({
            flex: 1,
            minHeight: 44,
            borderRadius: Radius.md,
            backgroundColor: pressed ? colors.primaryPressed : colors.primary,
            alignItems: 'center',
            justifyContent: 'center',
          })}>
          <Text variant="label" color={colors.onPrimary}>
            Registrar aplicación
          </Text>
        </Pressable>
        <Pressable
          onPress={onDescartar}
          style={({ pressed }) => ({
            paddingHorizontal: Spacing.lg,
            minHeight: 44,
            borderRadius: Radius.md,
            backgroundColor: pressed ? colors.surfaceAlt : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          })}>
          <Text variant="label" muted>
            Descartar
          </Text>
        </Pressable>
      </View>
    </Card>
  );
}

export function EventoItem({ evento, subtitle }: { evento: EventoSanidad; subtitle?: string }) {
  const { colors } = useTheme();
  const info = tipoSanidad(evento.tipo);
  return (
    <Card
      onPress={() => router.push({ pathname: '/sanidad/[id]', params: { id: evento.id } })}
      style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md }}>
      <IconBadge name={info.icon} color={colors.primary} background={colors.primarySoft} size={40} />
      <View style={{ flex: 1 }}>
        <Text variant="label" numberOfLines={1}>
          {evento.producto}
        </Text>
        <Text variant="caption" muted numberOfLines={1}>
          {info.label} · {formatDate(evento.fecha)}
          {subtitle ? ` · ${subtitle}` : ''}
        </Text>
      </View>
      {(evento.retiro_leche_dias > 0 || evento.retiro_carne_dias > 0) && (
        <Ionicons name="warning-outline" size={18} color={colors.accent} accessibilityLabel="Con retiro" />
      )}
      <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
    </Card>
  );
}
