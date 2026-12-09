"use client";

import { motion, useInView, useMotionValueEvent, useScroll } from "motion/react";
import dynamic from "next/dynamic";
import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties } from "react";
import { experience, xpDetail } from "@/data/site";

const Scene = dynamic(() => import("./experience-scene"), { ssr: false });
const reducedMotion = "(prefers-reduced-motion: reduce)";
function subscribeMotion(cb: () => void) {
  const query = window.matchMedia(reducedMotion);
  query.addEventListener("change", cb);
  return () => query.removeEventListener("change", cb);
}
const readMotion = () => window.matchMedia(reducedMotion).matches;

// YYYY-MM sorts chronologically. The stable detail key breaks same-month ties.
const roles = [...experience]
  .sort((a, b) => a.startMonth.localeCompare(b.startMonth) || a.n.localeCompare(b.n))
  .map((role, i) => ({ ...role, position: String(i + 1).padStart(2, "0") }));
const N = roles.length;
const STEP = (2 * Math.PI) / N;
const FOCUS = 0.62; // radians: where the active point rests on the ellipse (lower right)
const CX = 50, CY = 50, RX = 44, RY = 31;

/** Scroll pins the stage: the points travel round the ellipse and the role on the right follows. Click a point to jump. */
export function Experience() {
  const track = useRef<HTMLElement>(null);
  const near = useInView(track, { once: true, margin: "300px" });
  const reduce = useSyncExternalStore(subscribeMotion, readMotion, () => true);
  const progress = useRef(0);
  const [failed, setFailed] = useState(false);
  const onFail = useCallback(() => setFailed(true), []);
  const [pos, setPos] = useState(0);
  const active = Math.round(pos);

  const { scrollYProgress } = useScroll({ target: track, offset: ["start start", "end end"] });
  useMotionValueEvent(scrollYProgress, "change", (v) => {
    if (track.current && getComputedStyle(track.current).getPropertyValue("--pinned").trim() === "1") {
      progress.current = Math.min(1, Math.max(0, v));
      setPos(progress.current * (N - 1));
    }
  });

  const jump = (i: number) => {
    const el = track.current;
    if (!el) return;
    if (getComputedStyle(el).getPropertyValue("--pinned").trim() !== "1") {
      progress.current = i / (N - 1);
      setPos(i);
      return;
    }
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + (el.offsetHeight - window.innerHeight) * (i / (N - 1)), behavior: "smooth" });
  };

  const r = roles[active];
  const d = xpDetail[r.n];
  return (
    <section
      ref={track}
      className="scr xp"
      id="experience"
      aria-labelledby="xp-h"
      style={{ "--steps": N } as CSSProperties}
    >
      <div className="xp__stick">
        <nav className="xp__orbit" aria-label="Work experience timeline">
          <span className="xp__number" aria-hidden="true">{r.position}</span>
          {near && !reduce && !failed && <Scene roles={roles} progress={progress} onFail={onFail} />}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <ellipse cx={CX} cy={CY} rx={RX} ry={RY} vectorEffect="non-scaling-stroke" />
          </svg>
          {roles.map((role, i) => {
            const a = FOCUS + (i - pos) * STEP;
            return (
              <button
                key={role.n}
                type="button"
                className={"xp__dot" + (i === active ? " on" : "") + (Math.cos(a) > 0.55 ? " xp__dot--r" : "")}
                style={{ left: `${CX + RX * Math.cos(a)}%`, top: `${CY + RY * Math.sin(a)}%` }}
                aria-label={`Role ${i + 1} of ${N}, ${role.role}, ${role.org}`}
                aria-current={i === active ? "step" : undefined}
                onClick={() => jump(i)}
              >
                {role.position}
                <span className="xp__lb">{role.org}</span>
              </button>
            );
          })}
        </nav>

        <div className="xp__panel">
          <h2 className="giant" id="xp-h">Work experience</h2>
          <motion.article
            key={r.n}
            initial={reduce ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <p className="xp__when">Role {r.position} / {N.toString().padStart(2, "0")} · {r.when}</p>
            <h3>{r.role}</h3>
            <p className="mono">{r.org} · {r.where}</p>
            <p className="xp__txt">{d.summary}</p>
            <p className="xp__k">Key contributions</p>
            <ul className="xp__pts">
              {d.points.map((t) => <li key={t}>{t}</li>)}
            </ul>
            <p className="xp__k">Tech stack</p>
            <ul>
              {d.tags.map((t) => <li className="tag" key={t}>{t}</li>)}
            </ul>
          </motion.article>
        </div>
      </div>
    </section>
  );
}
