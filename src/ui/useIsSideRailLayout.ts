import { useEffect, useState } from 'react';

const SIDE_RAIL_QUERY = '(min-width: 720px) and (orientation: landscape)';

function matchesSideRail(): boolean {
  if (typeof window === 'undefined') return true;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia(SIDE_RAIL_QUERY).matches;
  }
  return window.innerWidth >= 720 && window.innerWidth >= window.innerHeight;
}

/**
 * Uses a left-edge vertical studio rail on landscape tablets and desktops,
 * and falls back to a slim bottom ribbon on portrait or narrow viewports.
 */
export function useIsSideRailLayout(): boolean {
  const [isSideRail, setIsSideRail] = useState<boolean>(matchesSideRail);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(SIDE_RAIL_QUERY);
    const onChange = () => setIsSideRail(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  return isSideRail;
}
