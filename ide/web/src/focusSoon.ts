/** Focus something in a pane that is still sliding open: it refuses focus until it is no longer inert. */
export function focusSoon(target: () => HTMLElement | null) {
  const timers = [120, 300, 600, 900].map((delay) =>
    window.setTimeout(() => {
      const element = target();
      if (!element || document.activeElement === element) return;
      element.focus();
      if (document.activeElement === element) timers.forEach(window.clearTimeout);
    }, delay),
  );
  return () => timers.forEach(window.clearTimeout);
}
