import { createContext, useContext, type ReactNode } from 'react';

import type { UserRole } from '@/lib/types';

const StaffPreviewRoleContext = createContext<UserRole | null>(null);

/** Fuerza el rol que ve una vista previa de staff, sin cambiar la sesión real. */
export function StaffPreviewRoleProvider({
  role,
  children,
}: {
  role: UserRole;
  children: ReactNode;
}) {
  return <StaffPreviewRoleContext.Provider value={role}>{children}</StaffPreviewRoleContext.Provider>;
}

export function useStaffPreviewRole() {
  return useContext(StaffPreviewRoleContext);
}
