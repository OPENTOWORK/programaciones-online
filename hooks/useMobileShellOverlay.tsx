import { createContext, useContext } from 'react';

export const MobileShellOverlayContext = createContext<unknown>(null);

export function useMobileShellOverlayHost() {
  return useContext(MobileShellOverlayContext);
}
