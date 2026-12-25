import { useCallback, useEffect, useRef, useState } from "react";

export type ScheduleId = "16/8" | "20/4" | null;

const HOURS = Array.from({ length: 24 }, (_, i) => i);

function hourLabel(h: number) {
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  const ampm = h < 12 ? "AM" : "PM";
  return { display: `${hour12}`, ampm };
}

interface Props {
  schedule: ScheduleId;
  resetSignal: number;
}

/**
 * HourCarousel
 * - Props:
 *    - schedule: "16/8" | "20/4" | null
 *    - resetSignal: bump this (number) to force a reset/remeasure from parent
 *
 * Behavior:
 * - Click a card to mark "last eaten hour" (requires schedule to compute next).
 * - Computes next = (last + fastingHours) % 24 and scrolls the middle copy of that hour
 *   to the exact viewport center.
 * - Bounces the target card for 60s (stops when user clicks the target; clicking reveals emojis).
 * - Snap-to-center after user scroll stops (debounced).
 * - Infinite-look via tripled array; re-centering guarded to avoid loops.
 */
export default function HourCarousel({ schedule, resetSignal }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const itemRef = useRef<HTMLButtonElement | null>(null); // for measuring card width

  const targetRef = useRef<number | null>(null);
  const frameRef = useRef(0);
  const bounceTimerRef = useRef<number | null>(null);

  const [lastEatenHour, setLastEatenHour] = useState<number | null>(null);
  const [nextMealHour, setNextMealHour] = useState<number | null>(null);
  const [isBouncing, setIsBouncing] = useState(false);
  const [revealedEmojis, setRevealedEmojis] = useState<Record<number, { icons: string[]; positions: { top: number; left: number }[] }>>({});

  const tripled = [...HOURS, ...HOURS, ...HOURS];

  // map schedule id to fasting hours
  const fastingHoursFromSchedule = (s: ScheduleId) => {
    if (s === "16/8") return 16;
    if (s === "20/4") return 20;
    return 0;
  };

  // Measure the actual card centers, including track padding and responsive gaps.
  const position = useCallback(() => {
    const track = containerRef.current;
    const first = itemRef.current;
    const second = first?.nextElementSibling;
    if (!track || !first || !(second instanceof HTMLElement)) return;
    const stride = second.offsetLeft - first.offsetLeft;
    if (!stride) return;
    const origin = first.offsetLeft + (first.offsetWidth - track.clientWidth) / 2;
    const index = Math.round((track.scrollLeft - origin) / stride);
    return { track, index, left: (i: number) => origin + i * stride };
  }, []);

  const centerHourInViewport = (hour: number, behavior: ScrollBehavior = "smooth") => {
    const view = position();
    if (!view) return;
    cancelAnimationFrame(frameRef.current);
    targetRef.current = null;
    view.track.scrollTo({ left: view.left(HOURS.length + hour), behavior });
  };

  const step = useCallback((direction: -1 | 1) => {
    const view = position();
    if (!view) return;
    // Rapid clicks advance from the intended destination, not a partial animation.
    const next = (targetRef.current ?? view.index) + direction;
    targetRef.current = next;
    cancelAnimationFrame(frameRef.current);
    const start = view.track.scrollLeft;
    const distance = view.left(next) - start;
    const started = performance.now();
    const animate = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - started) / 200));
      view.track.scrollTo({ left: start + distance * (1 - (1 - progress) ** 3), behavior: "instant" });
      if (progress < 1) {
        frameRef.current = requestAnimationFrame(animate);
      } else {
        targetRef.current = null;
        const middle = HOURS.length + (next % HOURS.length);
        if (middle !== next) view.track.scrollTo({ left: view.left(middle), behavior: "instant" });
      }
    };
    frameRef.current = requestAnimationFrame(animate);
  }, [position]);

  useEffect(() => {
    cancelAnimationFrame(frameRef.current);
    targetRef.current = null;
    const view = position();
    if (view) view.track.scrollLeft = view.left(HOURS.length);
  }, [position, resetSignal]);

  // ---------- click handling: choose last-eaten or reveal target ----------
  const handleCardClick = (hour: number, idx: number) => {
    // if user clicked the exact middle-copy target card, treat as reveal
    if (nextMealHour === hour && idx === HOURS.length + hour) {
      revealEmojis(hour);
      stopBounce();
      return;
    }

    // otherwise mark last-eaten
    setLastEatenHour(hour);
    if (!schedule) {
      setNextMealHour(null);
      return;
    }
    const fasting = fastingHoursFromSchedule(schedule);
    const next = (hour + fasting) % 24;
    setNextMealHour(next);

    // center exact pixel center
    centerHourInViewport(next, "smooth");

    // start bounce for 60s
    startBounce();
  };

  // ---------- Bounce & reveal ----------
  const startBounce = () => {
    if (bounceTimerRef.current) {
      window.clearTimeout(bounceTimerRef.current);
      bounceTimerRef.current = null;
    }
    setIsBouncing(true);
    bounceTimerRef.current = window.setTimeout(() => {
      setIsBouncing(false);
      bounceTimerRef.current = null;
    }, 60_000);
  };

  const stopBounce = () => {
    if (bounceTimerRef.current) {
      window.clearTimeout(bounceTimerRef.current);
      bounceTimerRef.current = null;
    }
    setIsBouncing(false);
  };

  const revealEmojis = (hour: number) => {
    stopBounce();
    // generate positions and emoji list
    const pool = ["🍗", "🍖", "🍲", "🍫", "🍌", "🍇", "🥗", "🍎", "🍞", "🧀"];
    const count = 6;
    const icons = Array.from({ length: count }, () => pool[Math.floor(Math.random() * pool.length)]);
    const positions = icons.map(() => ({ top: Math.floor(Math.random() * 80) + 5, left: Math.floor(Math.random() * 80) + 5 }));
    setRevealedEmojis((p) => ({ ...p, [hour]: { icons, positions } }));
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let timer: number | undefined;
    const settle = () => {
      if (targetRef.current !== null) return;
      window.clearTimeout(timer);
      const view = position();
      if (!view) return;
      const { index, left } = view;
      // Snap locally first. Never animate across a whole duplicate set.
      if (Math.abs(container.scrollLeft - left(index)) > 1) {
        container.scrollTo({ left: left(index), behavior: "smooth" });
        return;
      }
      const middle = HOURS.length + (index % HOURS.length);
      if (index !== middle) container.scrollTo({ left: left(middle), behavior: "instant" });
    };
    const onScroll = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(settle, 120);
    };
    const interrupt = () => {
      cancelAnimationFrame(frameRef.current);
      targetRef.current = null;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      step(event.key === "ArrowLeft" ? -1 : 1);
    };
    container.addEventListener("scroll", onScroll);
    container.addEventListener("scrollend", settle);
    container.addEventListener("pointerdown", interrupt);
    container.addEventListener("wheel", interrupt);
    container.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(frameRef.current);
      window.clearTimeout(timer);
      container.removeEventListener("scroll", onScroll);
      container.removeEventListener("scrollend", settle);
      container.removeEventListener("pointerdown", interrupt);
      container.removeEventListener("wheel", interrupt);
      container.removeEventListener("keydown", onKeyDown);
    };
  }, [position, step]);

  // ---------- Wheel -> horizontal behavior ----------
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) < Math.abs(e.deltaY)) {
        e.preventDefault();
        container.scrollLeft += e.deltaY;
      }
    };
    container.addEventListener("wheel", onWheel, { passive: false });
    return () => container.removeEventListener("wheel", onWheel);
  }, []);

  // ---------- Reset handler ----------
  const doReset = () => {
    setLastEatenHour(null);
    setNextMealHour(null);
    setIsBouncing(false);
    setRevealedEmojis({});
    if (bounceTimerRef.current) {
      window.clearTimeout(bounceTimerRef.current);
      bounceTimerRef.current = null;
    }
    centerHourInViewport(0, "instant");
  };

  // Clear selection when schedule becomes null
  useEffect(() => {
    if (!schedule) {
      setLastEatenHour(null);
      setNextMealHour(null);
      setIsBouncing(false);
      setRevealedEmojis({});
      if (bounceTimerRef.current) {
        window.clearTimeout(bounceTimerRef.current);
        bounceTimerRef.current = null;
      }
    }
  }, [schedule]);

  useEffect(() => {
    return () => {
      if (bounceTimerRef.current) window.clearTimeout(bounceTimerRef.current);
    };
  }, []);

  // ---------- Render ----------
  return (
    <div className="w-full bg-cream p-3 rounded-xl border-2 border-primary">
      {/* Instruction */}
      <p className="mb-3 text-sm text-primary text-center">
        Select the hour in which you <strong>last</strong> ate and we will show you when you should be eating again.
      </p>

      <div className="flex items-center gap-1 sm:gap-3">
        <button
          aria-label="scroll left"
          onClick={() => step(-1)}
          className="grid size-10 shrink-0 place-items-center rounded-full opacity-75 transition-opacity hover:opacity-100 focus:opacity-100 border-2 border-primary bg-white hover:shadow-sm text-primary"
        >
          ←
        </button>
        {/* Carousel container */}
        <div
          ref={containerRef}
          role="list"
          tabIndex={0}
          aria-label="Hours carousel. Use left/right arrow keys to navigate."
          className="relative min-w-0 flex-1 overflow-x-auto no-scrollbar"
          style={{ WebkitOverflowScrolling: "touch" }}
        >
          <div className="flex gap-3 px-3 py-4">
            {tripled.map((h, idx) => {
              const { display, ampm } = hourLabel(h);
              const key = `${h}-${idx}`;

              const isMiddleCopy = idx >= HOURS.length && idx < HOURS.length * 2;
              const actualHour = h % 24;

              const isTarget = nextMealHour === actualHour && idx === HOURS.length + actualHour; // exact middle copy match
              const isSelectedAsLast = lastEatenHour === actualHour && isMiddleCopy;

              // set itemRef on first element for measurement
              const setRef = idx === 0 ? (el: HTMLButtonElement | null) => {
                itemRef.current = el;
              } : undefined;

              // theme classes: normal = cream bg + subtle secondary border; target = bold primary border + bounce
              const baseBorder = "border-primary";
              const lastBorder = "border-primary";
              const targetBorder = "border-primary";

              const borderClass = isTarget ? `border-4 ${targetBorder}` : `border-2 ${isSelectedAsLast ? lastBorder : baseBorder}`;
              const bounceClass = isTarget && isBouncing ? "animate-bounce" : "";

              const reveal = revealedEmojis[actualHour];

              return (
                <button
                  key={key}
                  ref={setRef}
                  onClick={() => handleCardClick(actualHour, idx)}
                  role="listitem"
                  aria-label={`${display} ${ampm}`}
                  className={`min-w-[84px] sm:min-w-[100px] lg:min-w-[120px] h-28 flex-shrink-0 rounded-xl bg-cream ${borderClass} shadow-sm flex flex-col items-center justify-center p-2 focus:outline-none focus:ring-2 focus:ring-primary ${bounceClass}`}
                >
                  {/* Top-left "Last" badge if user marked this as last (middle copy) */}
                  {isSelectedAsLast && (
                    <div className="absolute left-auto right-2 top-2 text-xs px-2 py-0.5 bg-secondary text-white rounded-full">Last</div>
                  )}

                  {!reveal ? (
                    <>
                      <div className="text-2xl font-bold text-primary leading-none">{display}</div>
                      <div className="text-sm text-secondary">{ampm}</div>
                    </>
                  ) : (
                    // emoji reveal overlay (random positions)
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="relative w-full h-full">
                        {reveal.icons.map((ic, i) => (
                          <span
                            key={i}
                            style={{
                              position: "absolute",
                              top: `${reveal.positions[i].top}%`,
                              left: `${reveal.positions[i].left}%`,
                              transform: "translate(-50%, -50%)",
                              fontSize: "18px",
                            }}
                          >
                            {ic}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
        <button
          aria-label="scroll right"
          onClick={() => step(1)}
          className="grid size-10 shrink-0 place-items-center rounded-full opacity-75 transition-opacity hover:opacity-100 focus:opacity-100 border-2 border-primary bg-white hover:shadow-sm text-primary"
        >
          →
        </button>
      </div>

      {/* Footer: Reset & status */}
      <div className="mt-4 flex items-center gap-3 justify-between">
        <button
          onClick={doReset}
          className="px-4 py-2 rounded-md bg-primary text-white hover:bg-secondary transition-colors"
        >
          Reset
        </button>

        <div className="text-sm text-primary/90">
          {lastEatenHour === null ? (
            <>No hour selected yet.</>
          ) : nextMealHour === null ? (
            <>Pick a fasting schedule to compute next meal.</>
          ) : (
            <>
              Last ate at <span className="font-medium">{`${lastEatenHour % 12 === 0 ? 12 : lastEatenHour % 12}${lastEatenHour < 12 ? "AM" : "PM"}`}</span>.
              Next meal at <span className="font-medium text-primary">{`${nextMealHour % 12 === 0 ? 12 : nextMealHour % 12}${nextMealHour < 12 ? "AM" : "PM"}`}</span>.
            </>
          )}
        </div>
      </div>
    </div>
  );
}
