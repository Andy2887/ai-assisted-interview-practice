import { useCallback, useState } from 'react';
import { usePanelRef, type PanelSize } from 'react-resizable-panels';

/** A collapsible panel: whether it is folded away, and how to toggle it. */
export function usePane(collapsedSize: number, animate: () => void, openPercent: number, id: string, back: string) {
  const ref = usePanelRef();
  const [collapsed, setCollapsed] = useState(false);
  const onResize = useCallback((size: PanelSize) => setCollapsed(size.inPixels <= collapsedSize + 1), [collapsedSize]);
  const set = useCallback((open: boolean) => {
    const panel = ref.current;
    if (!panel || open === !panel.isCollapsed()) return;
    animate();
    if (!open) {
      // Folding away whatever holds the keyboard would drop focus to the page.
      const inside = id === 'results'
        ? document.activeElement?.closest('.terminal-screen')
        : document.activeElement?.closest('[data-panel]')?.id === id;
      if (inside) document.querySelector<HTMLElement>(back)?.focus();
      return panel.collapse();
    }
    panel.expand();
    // A pane that was never opened would otherwise come back at its bare minimum.
    if (openPercent && panel.getSize().asPercentage < openPercent) panel.resize(`${openPercent}%`);
  }, [ref, animate, openPercent, id, back]);
  const toggle = useCallback(() => set(ref.current?.isCollapsed() ?? false), [ref, set]);
  return { ref, collapsed, onResize, set, toggle };
}
