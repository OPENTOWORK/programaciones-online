/** Carga el PDF en memoria. No crea un archivo ni una URL descargable. */
export async function loadPdfBytes(source: { bytes?: Uint8Array; url?: string }) {
  if (source.bytes) return source.bytes;
  if (!source.url) throw new Error('PDF no disponible');

  const response = await fetch(source.url);
  if (!response.ok) throw new Error('No se pudo abrir el PDF');
  return new Uint8Array(await response.arrayBuffer());
}

export function pdfBytesToBase64(bytes: Uint8Array) {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}
