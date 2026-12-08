import { useEffect, useLayoutEffect, useRef } from "react";
import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

const canScrollTrigger = typeof window !== "undefined" && typeof window.matchMedia === "function";
if (canScrollTrigger) gsap.registerPlugin(ScrollTrigger);

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export interface AnimatedContentProps extends HTMLAttributes<HTMLDivElement> {
  children?: ReactNode;
  /** Distance travelled on the way in, in pixels. */
  distance?: number;
  duration?: number;
  blur?: number;
  /** How far into the viewport the element must enter before it plays. */
  threshold?: number;
  delay?: number;
  /** Animate the element's direct children in sequence instead of the element itself. */
  stagger?: number;
  trigger?: "scroll" | "mount";
  className?: string;
  style?: CSSProperties;
}

export default function AnimatedContent({
  children,
  distance = 100,
  duration = 0.8,
  blur = 0,
  threshold = 0.1,
  delay = 0,
  stagger = 0,
  trigger = "scroll",
  className = "",
  style,
  ...props
}: AnimatedContentProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  useIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    const ctx = gsap.context(() => {
      gsap.set(el, { visibility: "visible" });

      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

      const targets = stagger > 0 && el.children.length ? Array.from(el.children) : [el];
      const from: Record<string, number | string> = { y: distance, opacity: 0 };
      const to: Record<string, number | string> = { y: 0, opacity: 1, duration, ease: "power3.out" };
      if (blur > 0) {
        from.filter = `blur(${blur}px)`;
        to.filter = "blur(0px)";
      }
      if (stagger > 0) to.stagger = stagger;

      const tl = gsap.timeline({
        paused: true,
        onComplete: () => gsap.set(targets, { clearProps: "filter,transform" }),
      });
      tl.fromTo(targets, from, to, Math.max(delay, 0));

      if (trigger === "mount" || !canScrollTrigger) {
        tl.play();
        return;
      }

      ScrollTrigger.create({
        trigger: el,
        start: `top ${(1 - threshold) * 100}%`,
        once: true,
        onEnter: () => tl.play(),
      });
    }, el);

    return () => ctx.revert();
  }, [distance, duration, blur, threshold, delay, stagger, trigger]);

  return (
    <div ref={ref} className={className} style={{ visibility: "hidden", ...style }} {...props}>
      {children}
    </div>
  );
}
