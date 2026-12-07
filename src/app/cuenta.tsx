import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';

import { Button, Card, Field, IconBadge, Input, SectionHeader, Text } from '@/components/ui';
import { CONFIG_NOMBRE_FINCA, getConfig } from '@/db/respaldo';
import { desvincular, fincaVinculada, pendientes, ultimaSincronizacion, vincularFinca, type FincaVinculada } from '@/db/sync';
import {
  crearFinca,
  entrar,
  escucharNube,
  estadoNube,
  mensajeError,
  misFincas,
  registrarse,
  salir,
  sincronizarAhora,
  supabase,
  type FincaNube,
} from '@/lib/nube';
import { Spacing, useTheme } from '@/theme';

/** "hace 3 minutos", "hace 2 horas"… */
function haceCuanto(iso: string | null) {
  if (!iso) return 'Todavía no';
  const min = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (min < 1) return 'Hace un momento';
  if (min < 60) return `Hace ${min} ${min === 1 ? 'minuto' : 'minutos'}`;
  const h = Math.round(min / 60);
  if (h < 24) return `Hace ${h} ${h === 1 ? 'hora' : 'horas'}`;
  const d = Math.round(h / 24);
  return `Hace ${d} ${d === 1 ? 'día' : 'días'}`;
}

const ROL_LABEL = { dueno: 'Dueño', editor: 'Puede editar', lector: 'Solo ver' } as const;

function Ingreso() {
  const { colors } = useTheme();
  const [modo, setModo] = useState<'entrar' | 'registro'>('entrar');
  const [correo, setCorreo] = useState('');
  const [clave, setClave] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const enviar = async () => {
    setError(null);
    setAviso(null);
    if (!correo.includes('@')) return setError('Escribe un correo válido.');
    if (clave.length < 6) return setError('La contraseña debe tener al menos 6 caracteres.');
    setOcupado(true);
    try {
      if (modo === 'entrar') await entrar(correo, clave);
      else if (!(await registrarse(correo, clave))) {
        setAviso('Te enviamos un correo. Abre el enlace para confirmar la cuenta y luego vuelve aquí a "Entrar".');
        setModo('entrar');
      }
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <View style={{ gap: Spacing.lg }}>
      <Card style={{ flexDirection: 'row', gap: Spacing.md, alignItems: 'center' }}>
        <IconBadge name="cloud" color={colors.primary} background={colors.primarySoft} />
        <Text style={{ flex: 1 }}>
          Con una cuenta, tus datos se guardan en internet y puedes verlos y cambiarlos desde el computador o desde otro
          celular. Sin internet la app sigue funcionando igual; se sincroniza cuando vuelva la señal.
        </Text>
      </Card>

      <SectionHeader title={modo === 'entrar' ? 'Entrar' : 'Crear cuenta'} />
      <Field label="Correo">
        <Input
          value={correo}
          onChangeText={setCorreo}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          placeholder="tucorreo@ejemplo.com"
        />
      </Field>
      <Field label="Contraseña" hint={modo === 'registro' ? 'Mínimo 6 caracteres. Anótala en un lugar seguro.' : undefined}>
        <Input
          value={clave}
          onChangeText={setClave}
          secureTextEntry
          autoCapitalize="none"
          autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'}
          onSubmitEditing={enviar}
        />
      </Field>
      {error && <Text color={colors.danger}>{error}</Text>}
      {aviso && (
        <Card style={{ backgroundColor: colors.successSoft, borderColor: colors.success }}>
          <Text>{aviso}</Text>
        </Card>
      )}
      <Button
        title={modo === 'entrar' ? 'Entrar' : 'Crear cuenta'}
        icon={modo === 'entrar' ? 'log-in' : 'person-add'}
        loading={ocupado}
        onPress={enviar}
      />
      <Button
        kind="ghost"
        title={modo === 'entrar' ? '¿No tienes cuenta? Crear una' : 'Ya tengo cuenta: entrar'}
        onPress={() => {
          setModo(modo === 'entrar' ? 'registro' : 'entrar');
          setError(null);
        }}
      />
    </View>
  );
}

function ElegirFinca({ onVinculada }: { onVinculada: () => void }) {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const [fincas, setFincas] = useState<FincaNube[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const buscar = useCallback(
    () =>
      misFincas()
        .then(setFincas)
        .catch((e) => setError(mensajeError(e))),
    []
  );
  useEffect(() => {
    buscar();
  }, [buscar]);
  const cargar = () => {
    setError(null);
    buscar();
  };

  const usar = async (f: FincaVinculada) => {
    setOcupado(f.id);
    try {
      await vincularFinca(db, f);
      onVinculada();
      await sincronizarAhora(db);
    } finally {
      setOcupado(null);
    }
  };

  const crear = async () => {
    setOcupado('nueva');
    try {
      const nombre = (await getConfig(db, CONFIG_NOMBRE_FINCA)) || 'Mi finca';
      const f = await crearFinca(nombre);
      await usar(f);
    } catch (e) {
      setError(mensajeError(e));
      setOcupado(null);
    }
  };

  const confirmarUsar = (f: FincaNube) =>
    Alert.alert(
      `Usar "${f.nombre}"`,
      'Los datos de este celular se juntarán con los de esa finca en la nube. Si un registro está en los dos lados, se queda el cambio más reciente. No se borra nada.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Sí, usar esta finca', onPress: () => usar(f) },
      ]
    );

  return (
    <View style={{ gap: Spacing.lg }}>
      <SectionHeader title="Tu finca en la nube" />
      {error && <Text color={colors.danger}>{error}</Text>}
      {fincas === null && !error && <Text muted>Buscando tus fincas…</Text>}
      {fincas?.map((f) => (
        <Card key={f.id} style={{ gap: Spacing.sm }}>
          <Text variant="heading">{f.nombre}</Text>
          <Text variant="caption" muted>
            {ROL_LABEL[f.rol]}
          </Text>
          <Button title="Usar esta finca en este celular" icon="sync" loading={ocupado === f.id} onPress={() => confirmarUsar(f)} />
        </Card>
      ))}
      {fincas && (
        <Card style={{ gap: Spacing.sm }}>
          <Text variant="heading">{fincas.length ? 'Otra finca' : 'Subir mi finca'}</Text>
          <Text muted>
            Crea tu finca en la nube y sube todo lo que tienes en este celular: animales, leche, sanidad, fotos y lo demás.
          </Text>
          <Button
            kind={fincas.length ? 'secondary' : 'primary'}
            title="Crear mi finca en la nube"
            icon="cloud-upload"
            loading={ocupado === 'nueva'}
            onPress={crear}
          />
        </Card>
      )}
      {error && <Button kind="secondary" title="Intentar de nuevo" icon="refresh" onPress={cargar} />}
    </View>
  );
}

function EstadoSincronizacion({ finca, onDesvincular }: { finca: FincaVinculada; onDesvincular: () => void }) {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const [nube, setNube] = useState(estadoNube());
  const [ultima, setUltima] = useState<string | null>(null);
  const [cola, setCola] = useState(0);

  const refrescar = useCallback(() => {
    ultimaSincronizacion(db).then(setUltima);
    pendientes(db).then(setCola);
  }, [db]);

  useFocusEffect(refrescar);
  useEffect(
    () =>
      escucharNube((e) => {
        setNube(e);
        if (!e.sincronizando) refrescar();
      }),
    [refrescar]
  );

  const dejar = () =>
    Alert.alert(
      'Dejar de sincronizar',
      'Este celular conserva sus datos, pero ya no se enviarán ni recibirán cambios de la nube.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Dejar de sincronizar',
          style: 'destructive',
          onPress: async () => {
            await desvincular(db);
            onDesvincular();
          },
        },
      ]
    );

  const ok = !nube.error;
  return (
    <View style={{ gap: Spacing.lg }}>
      <Card style={{ gap: Spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
          <IconBadge
            name={ok ? 'cloud-done' : 'cloud-offline'}
            color={ok ? colors.success : colors.accent}
            background={ok ? colors.successSoft : colors.accentSoft}
          />
          <View style={{ flex: 1 }}>
            <Text variant="heading">{finca.nombre}</Text>
            <Text variant="caption" muted>
              Sincronizado: {haceCuanto(ultima)}
            </Text>
          </View>
        </View>
        <Text>
          {cola === 0
            ? 'Todo lo de este celular ya está en la nube.'
            : `${cola} ${cola === 1 ? 'registro espera' : 'registros esperan'} para subir.`}
        </Text>
        {nube.error && <Text color={colors.danger}>{nube.error}</Text>}
        <Button
          title={nube.sincronizando ? 'Sincronizando…' : 'Sincronizar ahora'}
          icon="sync"
          loading={nube.sincronizando}
          onPress={() => sincronizarAhora(db)}
        />
      </Card>
      <View style={{ flexDirection: 'row', gap: Spacing.sm, alignItems: 'flex-start' }}>
        <Ionicons name="information-circle" size={20} color={colors.textMuted} />
        <Text variant="caption" muted style={{ flex: 1 }}>
          La app se sincroniza sola cada pocos minutos cuando hay internet. Puedes seguir anotando sin señal.
        </Text>
      </View>
      <Button kind="secondary" title="Dejar de sincronizar este celular" icon="pause-circle" onPress={dejar} />
    </View>
  );
}

export default function CuentaScreen() {
  const db = useSQLiteContext();
  const [correo, setCorreo] = useState<string | null | undefined>(undefined);
  const [finca, setFinca] = useState<FincaVinculada | null>(null);

  const cargarFinca = useCallback(() => {
    fincaVinculada(db).then(setFinca);
  }, [db]);

  useFocusEffect(cargarFinca);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setCorreo(data.session?.user.email ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setCorreo(s?.user.email ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  const cerrarSesion = () =>
    Alert.alert('Cerrar sesión', 'Este celular conserva sus datos, pero dejará de sincronizarse hasta que vuelvas a entrar.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Cerrar sesión',
        style: 'destructive',
        onPress: async () => {
          await desvincular(db);
          await salir();
          setFinca(null);
        },
      },
    ]);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled">
        {correo === undefined ? null : correo === null ? (
          <Ingreso />
        ) : (
          <>
            {finca ? (
              <EstadoSincronizacion finca={finca} onDesvincular={cargarFinca} />
            ) : (
              <ElegirFinca onVinculada={cargarFinca} />
            )}
            <SectionHeader title="Cuenta" />
            <Card style={{ gap: Spacing.sm }}>
              <Text variant="caption" muted>
                Entraste como
              </Text>
              <Text variant="label">{correo}</Text>
              <Button kind="ghost" title="Cerrar sesión" icon="log-out" onPress={cerrarSesion} />
            </Card>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
