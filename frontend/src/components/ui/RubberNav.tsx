import { useEffect, useLayoutEffect, useRef } from "react";
import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
} from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { Link } from "react-router-dom";
import "./RubberNav.css";

const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];
const SPRING_UI = { type: "spring", duration: 0.3, bounce: 0 } as const;
const SPRING_MOMENTUM = { type: "spring", duration: 0.4, bounce: 0.2 } as const;
const SPRING_RELAX = { type: "spring", duration: 0.16, bounce: 0 } as const;

/* Track geometry. The CSS reads these back as custom properties, so the values live here only. */
const INSET = 3;
const RADIUS = 18;
const THUMB_RADIUS = RADIUS - INSET;

const DILATE = 0.19;
const HANDOFF = 0.15;
const FLICK = 110;
const MAX_VELOCITY = 2000;
const DEADZONE = 4;
const SLOP = 10;
const RUBBER = 0.55;
const STRETCH = 1;
const SQUASH = 3;
const GLIDE = 75;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const rubber = (over: number, dim: number) => (over * dim * RUBBER) / (dim + RUBBER * Math.abs(over));
const project = (v: number, glide: number) => {
  const d = 1 - 0.1 * Math.pow(0.05, glide / 100);
  return (v / 1000) * (d / (1 - d));
};
const velocityOf = (hist: [number, number][], now: number) => {
  const recent = hist.filter(([t]) => now - t <= 100);
  if (recent.length < 2) return 0;
  const first = recent[0];
  const last = recent[recent.length - 1];
  if (!first || !last) return 0;
  const [t0, x0] = first;
  const [t1, x1] = last;
  return t1 - t0 >= 8 ? ((x1 - x0) / (t1 - t0)) * 1000 : 0;
};

type Slot = { l: number; r: number };
export type RubberNavItem = { to: string; label: string; icon?: ReactNode; title?: string };
type DragState = {
  id: number;
  x0: number;
  slot: number;
  onThumb: boolean;
  live: boolean;
  offset: number;
  w: number;
  hist: [number, number][];
};

const nearestSlot = (slots: Slot[], x: number) => {
  let best = 0;
  const center = (i: number) => {
    const s = slots[i];
    return s ? (s.l + s.r) / 2 : 0;
  };
  for (let i = 1; i < slots.length; i++) {
    if (Math.abs(center(i) - x) < Math.abs(center(best) - x)) best = i;
  }
  return best;
};

/**
 * Links with a rubber band active indicator. The thumb stretches toward the target,
 * springs into place, follows flicks and can be dragged across the bar.
 */
export function RubberNav({
  items,
  activeTo,
  onSelect,
  onPrefetch,
  label = "Sections",
  className = "",
}: {
  items: readonly RubberNavItem[];
  activeTo: string;
  onSelect?: (to: string) => void;
  onPrefetch?: (to: string) => void;
  label?: string;
  className?: string;
}) {
  const index = Math.max(
    0,
    items.findIndex((item) => item.to === activeTo),
  );
  const reduce = Boolean(useReducedMotion());

  const trackRef = useRef<HTMLElement | null>(null);
  const itemRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const slots = useRef<Slot[]>([]);
  const box = useRef<DOMRect | null>(null);
  const committed = useRef(index);
  const handoff = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const drag = useRef<DragState | null>(null);
  const gen = useRef(0);
  const suppressClick = useRef(false);

  const edgeL = useMotionValue(0);
  const edgeR = useMotionValue(0);
  const innerW = useMotionValue(0);
  const clipPath = useTransform(
    () =>
      `inset(0 ${Math.max(0, innerW.get() - edgeR.get())}px 0 ${Math.max(0, edgeL.get())}px round ${THUMB_RADIUS}px)`,
  );

  const jumpTo = (i: number) => {
    const s = slots.current[i];
    if (!s) return;
    clearTimeout(handoff.current);
    gen.current += 1;
    edgeL.jump(s.l);
    edgeR.jump(s.r);
  };

  const measure = () => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    box.current = rect;
    slots.current = items.map((_, i) => {
      const el = itemRefs.current[i];
      if (!el) return { l: 0, r: 0 };
      const r = el.getBoundingClientRect();
      return { l: r.left - rect.left - INSET, r: r.right - rect.left - INSET };
    });
    innerW.set(rect.width - INSET * 2);
    jumpTo(committed.current);
  };

  const listKey = items.map((item) => item.to).join("|");
  useLayoutEffect(() => {
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (observer && trackRef.current) observer.observe(trackRef.current);
    if (typeof document !== "undefined" && document.fonts) void document.fonts.ready.then(measure);
    return () => observer?.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listKey]);

  useEffect(() => {
    if (!drag.current && committed.current !== index) {
      committed.current = index;
      jumpTo(index);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  useEffect(
    () => () => {
      clearTimeout(handoff.current);
      edgeL.stop();
      edgeR.stop();
    },
    [edgeL, edgeR],
  );

  const commit = (i: number) => {
    committed.current = i;
    const target = items[i];
    if (!target || i === index) return;
    onSelect?.(target.to);
  };

  const land = (to: number, v: number | null, flick: boolean, withSquash: boolean) => {
    const b = slots.current[to];
    if (!b) return;
    const g = ++gen.current;
    const forward = (b.l + b.r) / 2 - (edgeL.get() + edgeR.get()) / 2 > 0;
    const dir = forward ? 1 : -1;
    const lead = forward ? edgeR : edgeL;
    const leadTo = forward ? b.r : b.l;
    const trail = forward ? edgeL : edgeR;
    const trailTo = forward ? b.l : b.r;
    const velocityFor = (mv: { getVelocity: () => number }) =>
      clamp(v === null ? mv.getVelocity() : v, -MAX_VELOCITY, MAX_VELOCITY);

    animate(lead, leadTo, {
      ...(flick ? SPRING_MOMENTUM : SPRING_UI),
      velocity: velocityFor(lead),
    });
    const trailVelocity = velocityFor(trail);
    if (!withSquash) {
      animate(trail, trailTo, { ...SPRING_UI, velocity: trailVelocity });
      return;
    }
    animate(trail, trailTo + dir * SQUASH, { ...SPRING_UI, velocity: trailVelocity }).then(() => {
      if (gen.current === g) animate(trail, trailTo, SPRING_RELAX);
    });
  };

  const travel = (from: number, to: number) => {
    const a = slots.current[from];
    const b = slots.current[to];
    if (!a || !b) return;
    clearTimeout(handoff.current);
    gen.current += 1;
    if (reduce) {
      edgeL.jump(b.l);
      edgeR.jump(b.r);
      return;
    }
    const tween = { duration: DILATE, ease: EASE_OUT };
    animate(edgeL, b.l + (Math.min(a.l, b.l) - b.l) * STRETCH, tween);
    animate(edgeR, b.r + (Math.max(a.r, b.r) - b.r) * STRETCH, tween);
    handoff.current = setTimeout(() => land(to, null, false, true), HANDOFF * 1000);
  };

  const localX = (event: { clientX: number }) => event.clientX - (box.current ? box.current.left : 0) - INSET;

  const handlePointerDown = (event: ReactPointerEvent<HTMLAnchorElement>, i: number) => {
    if (drag.current || event.button !== 0) return;
    const track = trackRef.current;
    if (!track) return;
    box.current = track.getBoundingClientRect();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* pointer capture is best effort */
    }
    const x = localX(event);
    const onThumb = x >= edgeL.get() && x <= edgeR.get();
    drag.current = {
      id: event.pointerId,
      x0: x,
      slot: i,
      onThumb,
      live: false,
      offset: 0,
      w: 0,
      hist: [[event.timeStamp, x]],
    };
    if (onThumb) {
      clearTimeout(handoff.current);
      gen.current += 1;
      edgeL.stop();
      edgeR.stop();
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id || !d.onThumb) return;
    const x = localX(event);
    d.hist.push([event.timeStamp, x]);
    if (d.hist.length > 8) d.hist.shift();
    if (!d.live) {
      if (Math.abs(x - d.x0) < DEADZONE) return;
      d.live = true;
      d.offset = x - edgeL.get();
      d.w = edgeR.get() - edgeL.get();
      if (trackRef.current) trackRef.current.dataset.held = "";
    }
    const width = innerW.get();
    const l = x - d.offset;
    const maxL = width - d.w;
    if (reduce) {
      const c = clamp(l, 0, maxL);
      edgeL.set(c);
      edgeR.set(c + d.w);
    } else if (l < 0) {
      edgeL.set(0);
      edgeR.set(d.w - rubber(-l, d.w));
    } else if (l > maxL) {
      edgeR.set(width);
      edgeL.set(maxL + rubber(l - maxL, d.w));
    } else {
      edgeL.set(l);
      edgeR.set(l + d.w);
    }
  };

  const release = () => {
    const d = drag.current;
    drag.current = null;
    if (trackRef.current) delete trackRef.current.dataset.held;
    return d;
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLAnchorElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    release();
    if (!d.live) {
      const x = localX(event);
      if (Math.abs(x - d.x0) <= SLOP && d.slot !== committed.current) {
        const from = committed.current;
        committed.current = d.slot;
        travel(from, d.slot);
      }
      return;
    }
    suppressClick.current = true;
    const v = velocityOf(d.hist, event.timeStamp);
    const flick = Math.abs(v) > FLICK;
    let to = nearestSlot(slots.current, (edgeL.get() + edgeR.get()) / 2 + project(v, GLIDE));
    if (flick && to === committed.current) to = clamp(to + Math.sign(v), 0, items.length - 1);
    commit(to);
    if (reduce) jumpTo(to);
    else land(to, v, flick, flick);
  };

  const handlePointerCancel = (event: ReactPointerEvent<HTMLAnchorElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    release();
    if (!d.live) return;
    if (reduce) jumpTo(committed.current);
    else land(committed.current, null, false, false);
  };

  const handleClick = (event: ReactMouseEvent<HTMLAnchorElement>, i: number) => {
    if (suppressClick.current) {
      event.preventDefault();
      event.stopPropagation();
      suppressClick.current = false;
      return;
    }
    if (i === committed.current) return;
    const from = committed.current;
    committed.current = i;
    travel(from, i);
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLAnchorElement>, i: number) => {
    const last = items.length - 1;
    let next: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = Math.min(last, i + 1);
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = Math.max(0, i - 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    if (next === null) return;
    event.preventDefault();
    if (next === index) return;
    commit(next);
    jumpTo(next);
    itemRefs.current[next]?.focus();
  };

  return (
    <nav
      ref={trackRef}
      aria-label={label}
      className={`rubber-nav${className ? ` ${className}` : ""}`}
      style={
        {
          "--rs-inset": `${INSET}px`,
          "--rs-radius": `${RADIUS}px`,
          "--rs-thumb-radius": `${THUMB_RADIUS}px`,
        } as CSSProperties
      }
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={handlePointerCancel}
    >
      {items.map((item, i) => (
        <Link
          key={item.to}
          ref={(el) => {
            itemRefs.current[i] = el;
          }}
          to={item.to}
          title={item.title}
          aria-current={i === index ? "page" : undefined}
          className="rubber-nav__item"
          onClick={(event) => handleClick(event, i)}
          onPointerDown={(event) => handlePointerDown(event, i)}
          onPointerEnter={() => onPrefetch?.(item.to)}
          onFocus={() => onPrefetch?.(item.to)}
          onKeyDown={(event) => handleKeyDown(event, i)}
        >
          {item.icon}
          <span className="rubber-nav__label">{item.label}</span>
        </Link>
      ))}
      <motion.div className="rubber-nav__thumb" aria-hidden="true" style={{ clipPath }}>
        {items.map((item) => (
          <span key={item.to} className="rubber-nav__item rubber-nav__copy">
            {item.icon}
            <span className="rubber-nav__label">{item.label}</span>
          </span>
        ))}
      </motion.div>
    </nav>
  );
}
