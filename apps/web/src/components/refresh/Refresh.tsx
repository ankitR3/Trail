'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';

type RefreshValue = {
  // Whenever this changes, everything below loads its data again, keeping what's on screen meanwhile
  refreshKey: unknown;
  // Load everything again now, because Trail changed something on GitHub
  refresh: () => void;
};

const RefreshContext = createContext<RefreshValue>({ refreshKey: null, refresh: () => {} });

export function useRefresh(): RefreshValue {
  return useContext(RefreshContext);
}

export default function Refresh({ refreshKey, refresh, children }: RefreshValue & { children: ReactNode }) {
  const value = useMemo(() => ({ refreshKey, refresh }), [refreshKey, refresh]);
  return <RefreshContext.Provider value={value}>{children}</RefreshContext.Provider>;
}
