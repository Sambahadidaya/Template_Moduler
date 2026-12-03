'use client';

import { useEffect, useRef } from 'react';
import gsap from 'gsap';

/**
 * Animasi transisi masuk halus yang menghormati prefers-reduced-motion.
 */
export function useGsapEntrance(selector = '[data-animate="item"]') {
  const containerRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !containerRef.current) return undefined;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return undefined;

    const ctx = gsap.context(() => {
      const targets = containerRef.current.querySelectorAll(selector);
      if (targets.length > 0) {
        gsap.fromTo(
          targets,
          { opacity: 0, y: 10 },
          {
            opacity: 1,
            y: 0,
            duration: 0.32,
            stagger: 0.04,
            ease: 'power2.out',
            clearProps: 'transform',
          }
        );
      }
    }, containerRef);

    return () => ctx.revert();
  }, [selector]);

  return containerRef;
}
