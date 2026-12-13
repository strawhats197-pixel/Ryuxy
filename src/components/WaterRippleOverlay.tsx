import React, {useEffect, useRef, useState} from 'react';

interface RippleInstance {
  id: number;
  x: number;
  y: number;
}

export const WaterRippleOverlay: React.FC = () => {
  const [ripples, setRipples] = useState<RippleInstance[]>([]);
  const counterRef = useRef(0);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button > 0) return;
      const id = ++counterRef.current;
      const x = e.clientX;
      const y = e.clientY;
      setRipples((prev) => [...prev.slice(-2), {id, x, y}]);

      const t = window.setTimeout(() => {
        timersRef.current = timersRef.current.filter((tid) => tid !== t);
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 460);
      timersRef.current.push(t);
    };

    window.addEventListener('pointerdown', handlePointerDown, {passive: true});
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    };
  }, []);

  if (ripples.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[95] pointer-events-none overflow-hidden"
    >
      {ripples.map((r) => (
        <span
          key={r.id}
          className="rx-ripple-ring"
          style={{
            left: `${r.x}px`,
            top: `${r.y}px`,
          }}
        />
      ))}
    </div>
  );
};
