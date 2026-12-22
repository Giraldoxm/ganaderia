import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimalPicker } from '@/components/animal-picker';
import { ConsumoInsumo, type ConsumoElegido } from '@/components/consumo-insumo';
import { FechaRapida } from '@/components/fecha-rapida';
import { MasDatos } from '@/components/mas-datos';
import { NumberStepper } from '@/components/number-stepper';
import { Button, Card, ChipGroup, Field, Input, Text } from '@/components/ui';
import { AreteDuplicadoError } from '@/db/animales';
import { crearEventoRepro, estadoDeAnimal, torosUsados } from '@/db/reproduccion';
import { addDays, formatDate, parseNumero, today, type Sexo } from '@/lib/domain';
import { ESTADO_LABEL, GESTACION_DIAS, TIPOS_REPRO, type EstadoRepro, type TipoRepro } from '@/lib/reproduccion';
import { Spacing, useTheme } from '@/theme';

export default function RegistrarReproduccionScreen() {
  const params = useLocalSearchParams<{ animalId?: string; tipo?: TipoRepro }>();
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [animalId, setAnimalId] = useState<string | null>(params.animalId ?? null);
  const [tipo, setTipo] = useState<TipoRepro>(params.tipo ?? 'servicio');
  const [fecha, setFecha] = useState(today());
  const [estado, setEstado] = useState<EstadoRepro | null>(null);
  const [toros, setToros] = useState<string[]>([]);

  // Servicio
  const [metodo, setMetodo] = useState<'monta' | 'ia'>('monta');
  const [toro, setToro] = useState('');
  const [pajilla, setPajilla] = useState<ConsumoElegido>(null);
  // Palpación
  const [palpacion, setPalpacion] = useState<'prenada' | 'vacia'>('prenada');
  const [mesesGestacion, setMesesGestacion] = useState(0);
  // Parto
  const [partoResultado, setPartoResultado] = useState<'vivo' | 'muerto'>('vivo');
  const [criaSexo, setCriaSexo] = useState<Sexo>('H');
  const [criaArete, setCriaArete] = useState('');
  const [criaNombre, setCriaNombre] = useState('');
  const [criaPeso, setCriaPeso] = useState('');

  const [notas, setNotas] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    torosUsados(db).then(setToros);
  }, [db]);

  // Estado actual de la hembra elegida (para mostrar contexto y proponer el padre en el parto).
  useEffect(() => {
    if (!animalId) return;
    estadoDeAnimal(db, animalId).then(({ estado: e }) => {
      setEstado(e);
      if (e.ultimoServicio?.toro) setToro(e.ultimoServicio.toro);
    });
  }, [db, animalId]);
  const estadoActual = animalId ? estado : null;

  const guardar = async () => {
    setError(null);
    if (!animalId) return setError('Selecciona la hembra');
    if (tipo === 'parto' && partoResultado === 'vivo' && !criaArete.trim()) {
      return setError('Escribe el arete de la cría');
    }
    const pesoCria = parseNumero(criaPeso);
    if (pesoCria !== null && (Number.isNaN(pesoCria) || pesoCria <= 0)) {
      return setError('Revisa el peso al nacer');
    }
    setSaving(true);
    try {
      await crearEventoRepro(
        db,
        {
          animal_id: animalId,
          fecha,
          tipo,
          metodo: tipo === 'servicio' ? metodo : null,
          toro: tipo === 'servicio' || tipo === 'parto' ? toro : null,
          resultado: tipo === 'palpacion' ? palpacion : tipo === 'parto' ? partoResultado : null,
          dias_gestacion:
            tipo === 'palpacion' && palpacion === 'prenada' && mesesGestacion > 0 ? mesesGestacion * 30 : null,
          notas,
        },
        tipo === 'parto' && partoResultado === 'vivo'
          ? { arete: criaArete.trim(), nombre: criaNombre.trim() || null, sexo: criaSexo, peso_kg: pesoCria }
          : undefined,
        tipo === 'servicio' && metodo === 'ia' && pajilla ? { insumo_id: pajilla.insumo.id, cantidad: 1 } : null
      );
      router.back();
    } catch (e) {
      if (e instanceof AreteDuplicadoError) setError(e.message);
      else throw e;
    } finally {
      setSaving(false);
    }
  };

  const resumenOpcional = [
    tipo === 'servicio' && (toro ? `${metodo === 'ia' ? 'Pajilla' : 'Toro'}: ${toro}` : metodo === 'ia' ? 'Pajilla' : 'Toro'),
    tipo === 'palpacion' && palpacion === 'prenada' && 'Meses de gestación',
    tipo === 'parto' && partoResultado === 'vivo' && 'Nombre y peso de la cría',
    tipo === 'parto' && (toro ? `Padre: ${toro}` : 'Padre'),
    'notas',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.xl, paddingBottom: 140 }}
        keyboardShouldPersistTaps="handled">
        <Field label="Hembra" required>
          <AnimalPicker
            value={animalId}
            onChange={(id) => {
              setAnimalId(id);
              setError(null);
            }}
            sexo="H"
            placeholder="Seleccionar vaca o novilla"
            title="Seleccionar hembra"
          />
          {estadoActual && <ContextoEstado estado={estadoActual} />}
        </Field>

        <Field label="Evento" required>
          <ChipGroup<TipoRepro>
            value={tipo}
            onChange={(t) => t && setTipo(t)}
            options={TIPOS_REPRO.map((t) => ({ value: t.value, label: t.label, icon: t.icon }))}
          />
        </Field>

        <Field label="Fecha">
          <FechaRapida value={fecha} onChange={setFecha} />
        </Field>

        {tipo === 'servicio' && (
          <>
            <Field label="Método">
              <ChipGroup<'monta' | 'ia'>
                value={metodo}
                onChange={(m) => m && setMetodo(m)}
                options={[
                  { value: 'monta', label: 'Monta natural' },
                  { value: 'ia', label: 'Inseminación' },
                ]}
              />
            </Field>
            <Card style={{ flexDirection: 'row', gap: Spacing.md, backgroundColor: colors.primarySoft, borderColor: colors.primarySoft }}>
              <Ionicons name="calendar" size={20} color={colors.onPrimarySoft} />
              <Text variant="label" style={{ flex: 1 }} color={colors.onPrimarySoft}>
                Parto probable: {formatDate(addDays(fecha, GESTACION_DIAS))}
              </Text>
            </Card>
          </>
        )}

        {tipo === 'palpacion' && (
          <Field label="Resultado">
            <ChipGroup<'prenada' | 'vacia'>
              value={palpacion}
              onChange={(p) => p && setPalpacion(p)}
              options={[
                { value: 'prenada', label: 'Preñada', icon: 'heart' },
                { value: 'vacia', label: 'Vacía', icon: 'close-circle' },
              ]}
            />
          </Field>
        )}

        {tipo === 'parto' && (
          <>
            <Field label="Resultado">
              <ChipGroup<'vivo' | 'muerto'>
                value={partoResultado}
                onChange={(r) => r && setPartoResultado(r)}
                options={[
                  { value: 'vivo', label: 'Cría viva', icon: 'happy' },
                  { value: 'muerto', label: 'Cría muerta', icon: 'sad' },
                ]}
              />
            </Field>
            {partoResultado === 'vivo' && (
              <Card style={{ gap: Spacing.lg }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
                  <Ionicons name="paw" size={18} color={colors.primary} />
                  <Text variant="heading">Datos de la cría</Text>
                </View>
                <Text variant="caption" muted style={{ marginTop: -Spacing.sm }}>
                  Se registrará automáticamente con su madre, fecha de nacimiento y potrero.
                </Text>
                <Field label="Arete de la cría" required>
                  <Input
                    value={criaArete}
                    onChangeText={(t) => {
                      setCriaArete(t);
                      setError(null);
                    }}
                    placeholder="Ej: 245"
                    autoCapitalize="characters"
                    style={{ fontSize: 22 }}
                  />
                </Field>
                <Field label="Sexo">
                  <ChipGroup<Sexo>
                    value={criaSexo}
                    onChange={(s) => s && setCriaSexo(s)}
                    options={[
                      { value: 'H', label: 'Hembra', icon: 'female', color: colors.female },
                      { value: 'M', label: 'Macho', icon: 'male', color: colors.male },
                    ]}
                  />
                </Field>
              </Card>
            )}
          </>
        )}

        <MasDatos abierto={error === 'Revisa el peso al nacer'} resumen={resumenOpcional}>
          {tipo === 'servicio' && (
            <>
              <Field label={metodo === 'ia' ? 'Pajilla' : 'Toro'}>
                {toros.length > 0 && (
                  <ChipGroup<string>
                    value={toros.includes(toro) ? toro : null}
                    onChange={(t) => setToro(t ?? '')}
                    allowNone
                    options={toros.map((t) => ({ value: t, label: t }))}
                  />
                )}
                <Input
                  value={toro}
                  onChangeText={setToro}
                  placeholder={metodo === 'ia' ? 'Código de la pajilla' : 'Nombre o arete del toro'}
                />
              </Field>
              {metodo === 'ia' && (
                <ConsumoInsumo
                  categorias={['semen']}
                  value={pajilla}
                  onChange={(c) => {
                    setPajilla(c);
                    if (c) setToro(c.insumo.nombre);
                  }}
                  nombreSugerido={toro}
                  cantidadPara={() => 1}
                  fija
                  hint="Opcional. Descuenta 1 pajilla del termo."
                />
              )}
            </>
          )}

          {tipo === 'palpacion' && palpacion === 'prenada' && (
            <Field
              label="Meses de gestación (estimado)"
              hint={
                mesesGestacion > 0
                  ? `Parto probable: ${formatDate(addDays(fecha, GESTACION_DIAS - mesesGestacion * 30))}`
                  : '0 = calcular desde el último servicio registrado.'
              }>
              <NumberStepper value={mesesGestacion} onChange={setMesesGestacion} max={9} suffix="meses" />
            </Field>
          )}

          {tipo === 'parto' && (
            <>
              {partoResultado === 'vivo' && (
                <>
                  <Field label="Nombre de la cría">
                    <Input value={criaNombre} onChangeText={setCriaNombre} autoCapitalize="words" />
                  </Field>
                  <Field label="Peso al nacer (kg)" hint="Queda como su primer pesaje.">
                    <Input value={criaPeso} onChangeText={setCriaPeso} keyboardType="decimal-pad" placeholder="Ej: 32" />
                  </Field>
                </>
              )}
              <Field label="Padre" hint="Se propone el toro o pajilla del último servicio">
                <Input value={toro} onChangeText={setToro} placeholder="Toro o pajilla" />
              </Field>
            </>
          )}

          <Field label="Notas">
            <Input value={notas} onChangeText={setNotas} placeholder="Observaciones" multiline />
          </Field>
        </MasDatos>
      </ScrollView>

      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          padding: Spacing.lg,
          paddingBottom: Spacing.lg + insets.bottom,
          gap: Spacing.sm,
          backgroundColor: colors.background,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        }}>
        {error && (
          <Text variant="label" color={colors.danger} style={{ textAlign: 'center' }}>
            {error}
          </Text>
        )}
        <Button title="Guardar" icon="checkmark" onPress={guardar} loading={saving} />
      </View>
    </KeyboardAvoidingView>
  );
}

function ContextoEstado({ estado }: { estado: EstadoRepro }) {
  const partes = [ESTADO_LABEL[estado.estado]];
  if (estado.enOrdeno !== null) partes.push(estado.enOrdeno ? 'en ordeño' : 'seca');
  if (estado.fpp) partes.push(`parto probable ${formatDate(estado.fpp)}`);
  if (estado.diasDesdeServicio !== null) partes.push(`servida hace ${estado.diasDesdeServicio} días`);
  if (estado.diasPosparto !== null) partes.push(`${estado.diasPosparto} días posparto`);
  return (
    <Text variant="caption" muted>
      Estado actual: {partes.join(' · ')}
    </Text>
  );
}
