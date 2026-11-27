import { useEffect, useState } from 'react';

/** Stands in for a network round trip so skeleton states are visible until the real API exists. */
export function useSimulatedLoad(key: string, ms = 300) {
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => setLoading(false), ms);
    return () => clearTimeout(t);
  }, [key, ms]);
  return loading;
}
