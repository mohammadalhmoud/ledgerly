import { createContext, useContext } from 'react';
import type { Membership, OrganizationDetail, Role } from '../lib/types';

export interface OrgContextValue {
  org: OrganizationDetail;
  membership: Membership;
  role: Role;
  canWrite: boolean;
  isAdmin: boolean;
}

export const OrgContext = createContext<OrgContextValue | null>(null);

export function useOrg() {
  const context = useContext(OrgContext);
  if (!context) throw new Error('useOrg must be used inside the app layout');
  return context;
}

export function useCurrency() {
  return useOrg().org.currency;
}
