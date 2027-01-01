import { useEffect, useRef } from 'react';
import gsap from 'gsap';

interface AnimatedCounterProps {
  value: number;
  format?: (val: number) => string;
  className?: string;
  duration?: number;
}

/** Smooth GSAP-tweened numeric telemetry readout. */
export function AnimatedCounter({
  value,
  format = (v) => Math.round(v).toString(),
  className = '',
  duration = 0.75,
}: AnimatedCounterProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const lastValueRef = useRef(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obj = { val: lastValueRef.current };
    const tween = gsap.to(obj, {
      val: value,
      duration,
      ease: 'power3.out',
      onUpdate: () => {
        if (ref.current) {
          ref.current.textContent = format(obj.val);
        }
      },
      onComplete: () => {
        lastValueRef.current = value;
      },
    });
    return () => {
      tween.kill();
    };
  }, [value, duration, format]);

  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {format(value)}
    </span>
  );
}
