/** Los PDF de entreno se ven dentro de la app. No se abren fuera ni se descargan. */
export async function openPlanPdf(_url: string) {
  throw new Error('El PDF se abre dentro de la app.');
}
