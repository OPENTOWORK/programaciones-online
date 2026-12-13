/**
 * El contenido digital solo se vende con la tienda del dispositivo (`lib/iap`) y solo cuando
 * tiene un producto en `store_products`. Nunca se muestran precios de referencia ni otros
 * medios de pago (Apple 3.1.1 y política de pagos de Google Play).
 */

/** Mensaje para el contenido de catálogo al que el usuario aún no tiene acceso ni puede contratar. */
export const CATALOG_ACCESS_REQUEST_MESSAGE =
  'Esta programación todavía no está disponible para tu cuenta. Mientras tanto, puedes ver su semana de prueba.';

/** Texto que Apple acepta en iOS en lugar de nombrar otras tiendas. */
export const SAME_ACCOUNT_ACCESS_COPY =
  'Accede a tus entrenamientos desde tus dispositivos con la misma cuenta.';

const OTHER_MOBILE_STORE = /android|google play|play store/i;

/**
 * En iOS no se nombran otras tiendas. Android y web conservan el texto original.
 * Si Supabase aún tiene la frase antigua, la ficha de iOS ya no la muestra.
 */
export function benefitsForPlatform(benefits: readonly string[], os: string): string[] {
  if (os !== 'ios') return [...benefits];
  let replaced = false;
  return benefits.flatMap((benefit) => {
    if (!OTHER_MOBILE_STORE.test(benefit)) return [benefit];
    if (replaced) return [];
    replaced = true;
    return [SAME_ACCOUNT_ACCESS_COPY];
  });
}
