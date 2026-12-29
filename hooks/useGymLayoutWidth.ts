import { useWindowDimensions } from 'react-native';

import { useGymMobilePreviewMode } from '@/hooks/useGymMobilePreview';

const PREVIEW_PHONE_WIDTH = 390;

/** Ancho de layout del CRM de gimnasio. En la vista previa usa el ancho del teléfono. */
export function useGymLayoutWidth() {
  const { width } = useWindowDimensions();
  const preview = useGymMobilePreviewMode();
  return preview.enabled ? PREVIEW_PHONE_WIDTH : width;
}
