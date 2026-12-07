import 'expo-sqlite/localStorage/install';

import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

/**
 * Cliente del servidor (Supabase). La dirección y la clave publicable no son secretas:
 * lo que cada usuario puede ver o cambiar lo deciden las reglas del servidor (RLS).
 * En el celular la sesión se guarda con expo-sqlite; en el navegador, en su localStorage.
 */
const URL_NUBE = 'https://hetigshtwhfczydeylvk.supabase.co';
const CLAVE_PUBLICABLE = 'sb_publishable_Y6vtdtRIUcvJxeDDXg3RNA_ew-TN-Ya';
export const BUCKET_FOTOS = 'fotos';

export const supabase = createClient(URL_NUBE, CLAVE_PUBLICABLE, {
  auth: {
    storage: localStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// En el celular, renovar la sesión solo mientras la app está abierta.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (estado) => {
    if (estado === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
