import { Alert, Platform, type AlertButton } from 'react-native';

/**
 * En el navegador, Alert.alert de React Native no muestra nada. Aquí se reemplaza por los
 * diálogos del navegador: un aviso simple, o "Aceptar / Cancelar" para cada opción.
 */
if (Platform.OS === 'web') {
  Alert.alert = (titulo: string, mensaje?: string, botones?: AlertButton[]) => {
    const texto = [titulo, mensaje].filter(Boolean).join('\n\n');
    const opciones = (botones ?? []).filter((b) => b.style !== 'cancel');
    const cancelar = (botones ?? []).find((b) => b.style === 'cancel');
    if (opciones.length <= 1 && !cancelar) {
      window.alert(texto);
      opciones[0]?.onPress?.();
      return;
    }
    for (const b of opciones) {
      const pregunta = opciones.length === 1 ? texto : `${texto}\n\n¿${b.text}?`;
      if (window.confirm(pregunta)) {
        b.onPress?.();
        return;
      }
    }
    cancelar?.onPress?.();
  };
}
