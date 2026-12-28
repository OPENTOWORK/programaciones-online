import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';

export function createWebPortal(node: ReactNode, host: unknown) {
  if (!host) return null;
  return createPortal(node, host as Element);
}
