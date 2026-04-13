import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

type EmployeeNameTickerProps = {
  name: string;
  scale: string;
  containerClassName?: string;
  textClassName?: string;
  gap?: number;
};

export function EmployeeNameTicker({
  name,
  scale,
  containerClassName,
  textClassName,
  gap,
}: EmployeeNameTickerProps) {
  const containerRef = useRef<HTMLSpanElement | null>(null);
  const textRef = useRef<HTMLSpanElement | null>(null);
  const [shouldScroll, setShouldScroll] = useState(false);

  const marqueeGap = useMemo(() => (typeof gap === 'number' ? gap : 24), [gap]);

  const recalcOverflow = useCallback(() => {
    const container = containerRef.current;
    const text = textRef.current;

    if (!container || !text) {
      return;
    }

    const overflowAmount = Math.max(0, text.scrollWidth - container.clientWidth);
    const hasOverflow = overflowAmount > 0;

    if (hasOverflow) {
      const travelDistance = overflowAmount + marqueeGap;
      container.style.setProperty('--scheduler-marquee-travel', `${travelDistance}px`);
    } else {
      container.style.removeProperty('--scheduler-marquee-travel');
    }

    if (text) {
      text.style.setProperty('--scheduler-marquee-gap', hasOverflow ? `${marqueeGap}px` : '0px');
    }

    setShouldScroll(hasOverflow);
  }, [marqueeGap]);

  useEffect(() => {
    recalcOverflow();

    const container = containerRef.current;
    const text = textRef.current;

    if (!container) {
      return;
    }

    let resizeObserver: ResizeObserver | null = null;

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        recalcOverflow();
      });

      resizeObserver.observe(container);

      if (text) {
        resizeObserver.observe(text);
      }
    }

    const handleWindowResize = () => {
      recalcOverflow();
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', handleWindowResize);
    }

    return () => {
      resizeObserver?.disconnect();
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', handleWindowResize);
      }
    };
  }, [recalcOverflow, name, scale, marqueeGap]);

  return (
    <span
      ref={containerRef}
      className={`scheduler-name-marquee relative block max-w-full overflow-hidden whitespace-nowrap text-gray-700 ${
        containerClassName ?? ''
      }`}
      data-scroll={shouldScroll ? 'true' : 'false'}
    >
      <span ref={textRef} className={`scheduler-name-marquee__inner ${textClassName ?? ''}`}>
        {name}
      </span>
    </span>
  );
}

