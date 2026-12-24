import { useEffect, useRef } from 'react';

/** False once the component has unmounted, for state updates after an await. */
export function useAlive(): { readonly current: boolean } {
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  return alive;
}
