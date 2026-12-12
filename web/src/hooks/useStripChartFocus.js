import { useEffect } from 'react';

/**
 * Recharts renders its SVG wrappers and pie sectors with tabindex="0", which puts
 * meaningless stops in the tab order (and trips `aria-hidden-focus` when a chart
 * is decorative). Strip them after each paint until the chart unmounts.
 */
export default function useStripChartFocus(ref, enabled = true) {
  useEffect(() => {
    if (!enabled) return undefined;
    const root = ref?.current || document;
    let raf;
    const strip = () => {
      root.querySelectorAll?.('[tabindex="0"]').forEach((el) => {
        if (el.closest('.recharts-wrapper, .recharts-surface, .recharts-pie, .recharts-layer')) {
          el.setAttribute('tabindex', '-1');
        }
      });
    };
    strip();
    raf = requestAnimationFrame(strip);
    const t = setTimeout(strip, 400);
    const t2 = setTimeout(strip, 1200);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
      clearTimeout(t2);
    };
  }, [ref, enabled]);
}
