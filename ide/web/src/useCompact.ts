import { useEffect, useState } from 'react';

/** Below this the columns cannot sit side by side. styles.css uses the same width. */
export const COMPACT = '(max-width: 899px)';

export function useCompact() {
  const [compact, setCompact] = useState(() => window.matchMedia(COMPACT).matches);
  useEffect(() => {
    const query = window.matchMedia(COMPACT);
    const read = () => setCompact(query.matches);
    query.addEventListener('change', read);
    return () => query.removeEventListener('change', read);
  }, []);
  return compact;
}
