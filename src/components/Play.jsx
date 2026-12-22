import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import ShuttleArt from "./ShuttleArt";
import { ART, CORK, LENGTH, REST_TILT } from "./shuttleBody";
import { CPU, POWER_FULL, TARGET, YOU, makeMatch, step } from "../game/badminton";
import { drawCourt, drawMarker, drawNet, drawPlayer, drawShadow, makeView, toScreen } from "../game/draw";

/**
 * The Play pane: singles against the computer, on the court the site is
 * painted with, seen from the side.
 *
 * badminton.js is the game and draw.js draws it; this is the rest. The frame
 * loop, the keys and the touch pad, the effects a hit or a landing sets off,
 * and the scoreboard, power meter and the cards before, between and after.
 * Until a match starts the computer plays itself behind the start card.
 *
 * Nothing here re-renders per frame. The canvas is drawn and the shuttle (the
 * same SVG as everywhere else on the site) is moved directly; React state
 * changes only when the score, the meter or the stage does.
 */

const KEYS = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowUp: "jump",
  KeyW: "jump",
  KeyK: "jump",
  Space: "hit",
  KeyJ: "hit",
};
const BUFFER_MS = 160; // a press slightly early still counts
const TRAIL_MS = 110;
const PAD_RESERVE = 156; // px under the court for the touch pad, upright

const YOU_KIT = {
  shirt: "#fbfbf9",
  shorts: "#26282d",
  skin: "#d9a47c",
  skinShade: "#b7845f",
  hair: "#211a15",
  shoe: "#fbfbf9",
  racket: "#1d1e22",
  strings: "rgba(255, 255, 255, 0.4)",
};
const CPU_KIT = {
  shirt: "#1b1c20",
  shorts: "#3a3c42",
  skin: "#c58c63",
  skinShade: "#a2704c",
  hair: "#121212",
  shoe: "#1b1c20",
  racket: "#fbfbf9",
  strings: "rgba(255, 255, 255, 0.35)",
};

const CALLS = { in: "In", out: "Out", net: "Net", short: "Short serve" };

// How far the shuttle's origin sits off the floor lying on its side.
const LIE = CORK.x * Math.sin(REST_TILT) + CORK.r;

function readRecord() {
  try {
    const r = JSON.parse(localStorage.getItem("play-record") || "{}");
    return { won: Math.max(0, r.won | 0), lost: Math.max(0, r.lost | 0) };
  } catch (e) {
    return { won: 0, lost: 0 };
  }
}

const FRESH = { stage: "intro", you: 0, cpu: 0, server: YOU, power: 0, rally: 0, longest: 0, winner: 0, serving: true };

export default function Play({ restartToken = 0 }) {
  const reduce = useReducedMotion();
  const boxRef = useRef(null);
  const canvasRef = useRef(null);
  const artRef = useRef(null);
  const input = useRef({ left: false, right: false, jump: false, hit: false, jumpAt: 0, hitAt: 0 });
  const stage = useRef("intro");
  const matchRef = useRef(null);
  const fxRef = useRef(null);
  const [ui, setUi] = useState(FRESH);
  const [record, setRecord] = useState(readRecord);
  const [touch, setTouch] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches,
  );
  const touchRef = useRef(touch);
  const resizeRef = useRef(null);

  const clearInput = () => Object.assign(input.current, { left: false, right: false, jump: false, hit: false });

  const start = useCallback(() => {
    matchRef.current = makeMatch();
    fxRef.current?.reset();
    clearInput();
    stage.current = "play";
    setUi({ ...FRESH, stage: "play" });
    boxRef.current?.focus({ preventScroll: true });
  }, []);

  const pause = useCallback(() => {
    if (stage.current !== "play") return;
    stage.current = "paused";
    clearInput();
    setUi((u) => ({ ...u, stage: "paused" }));
  }, []);

  const resume = useCallback(() => {
    if (stage.current !== "paused") return;
    stage.current = "play";
    setUi((u) => ({ ...u, stage: "play" }));
    boxRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (restartToken > 0) start();
  }, [restartToken, start]);

  useEffect(() => {
    touchRef.current = touch;
    resizeRef.current?.();
  }, [touch]);

  useEffect(() => {
    const box = boxRef.current;
    const canvas = canvasRef.current;
    const art = artRef.current;
    const ctx = canvas.getContext("2d");
    let v = makeView(1, 1);
    let dpr = 1;
    let colors = null;
    let font = "sans-serif";

    matchRef.current = makeMatch({ demo: true });

    // --- effects --------------------------------------------------------
    const fx = {
      trail: [],
      sparks: [],
      rings: [],
      texts: [],
      shake: 0,
      flash: 0,
      glow: false, // the shuttle in flight off a super smash
      reset() {
        this.trail = [];
        this.sparks = [];
        this.rings = [];
        this.texts = [];
        this.shake = 0;
        this.flash = 0;
        this.glow = false;
      },
    };
    fxRef.current = fx;

    const readColors = () => {
      const css = getComputedStyle(document.documentElement);
      const get = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
      colors = {
        line: get("--line", "#fff"),
        ink: get("--ink", "#fff"),
        trail: get("--shuttle-trail", "#ff4d1f"),
        floor: "rgba(0, 0, 0, 0.1)",
        mesh: "rgba(255, 255, 255, 0.08)",
        meshLine: "rgba(255, 255, 255, 0.26)",
        post: "rgba(255, 255, 255, 0.55)",
      };
      font = getComputedStyle(document.body).fontFamily;
    };

    const resize = () => {
      const rect = box.getBoundingClientRect();
      dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      const upright = rect.height > rect.width * 1.1;
      v = makeView(rect.width, rect.height, touchRef.current && upright ? PAD_RESERVE : 0);
      readColors();
    };
    resizeRef.current = resize;
    const ro = new ResizeObserver(resize);
    ro.observe(box);
    resize();

    // The court's colours follow the mat picker.
    const mo = new MutationObserver(readColors);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-court"] });

    const burst = (x, y, n, speed, color, life) => {
      for (let i = 0; i < n; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const sp = speed * (0.4 + Math.random() * 0.6);
        fx.sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + speed * 0.3, t: 0, life, color });
      }
    };
    const ring = (x, y, r0, r1, life, color, width, floor = false) =>
      fx.rings.push({ x, y, r0, r1, t: 0, life, color, width, floor });
    const say = (text, x, y, size, life, color) => fx.texts.push({ text, x, y, size, t: 0, life, color });

    const onEvents = (events, live) => {
      const m = matchRef.current;
      for (const e of events) {
        if (e.type === "hit") {
          fx.glow = !!e.fast;
          if (e.kind === "smash") {
            const kmh = `${Math.round(e.speed * 3.6)} km/h`;
            if (e.fast) {
              ring(e.x, e.y, 0.2, 2.4, 0.5, colors.ink, 4);
              ring(e.x, e.y, 0.1, 1.5, 0.42, colors.trail, 6);
              burst(e.x, e.y, 22, 9, colors.trail, 0.55);
              say("Super smash", e.x, e.y + 1.15, 1.25, 1.2, colors.ink);
              say(kmh, e.x, e.y + 0.65, 0.9, 1.2, colors.trail);
              if (!reduce) {
                fx.shake = 1;
                fx.flash = 0.55;
              }
            } else {
              ring(e.x, e.y, 0.15, 1.2, 0.35, colors.trail, 3);
              burst(e.x, e.y, 10, 6, colors.trail, 0.4);
              say(kmh, e.x, e.y + 0.7, 0.85, 0.9, colors.ink);
              if (!reduce) fx.shake = Math.max(fx.shake, 0.4);
            }
          } else {
            ring(e.x, e.y, 0.1, 0.55, 0.22, colors.ink, 2);
            burst(e.x, e.y, 4, 2.5, colors.ink, 0.25);
          }
          if (live) {
            setUi((u) => ({
              ...u,
              power: m.power,
              rally: m.rally,
              serving: false,
            }));
          }
        } else if (e.type === "net") {
          ring(0, e.y, 0.1, 0.6, 0.3, colors.ink, 2);
        } else if (e.type === "point") {
          fx.glow = false;
          const call = CALLS[e.call];
          say(call, e.x, 0.9, 1, 1.1, e.call === "in" ? colors.ink : colors.trail);
          ring(e.x, 0, 0.1, 0.9, 0.45, colors.ink, 2, true);
          burst(e.x, 0.05, 6, 1.6, "rgba(255,255,255,0.7)", 0.4);
          if (live) {
            setUi((u) => ({
              ...u,
              you: m.score[YOU],
              cpu: m.score[CPU],
              server: m.server,
              longest: m.longest,
              rally: e.rally,
            }));
          }
        } else if (e.type === "ready") {
          if (live) setUi((u) => ({ ...u, serving: e.server === YOU, rally: 0 }));
        } else if (e.type === "over") {
          if (!live) {
            matchRef.current = makeMatch({ demo: true });
          } else {
            stage.current = "over";
            clearInput();
            setUi((u) => ({ ...u, stage: "over", winner: e.winner, longest: m.longest }));
            setRecord((r) => {
              const next = e.winner === YOU ? { ...r, won: r.won + 1 } : { ...r, lost: r.lost + 1 };
              try {
                localStorage.setItem("play-record", JSON.stringify(next));
              } catch (err) {
                /* storage unavailable; the record lasts for this page view */
              }
              return next;
            });
          }
        }
      }
    };

    // --- drawing ----------------------------------------------------------
    const drawFx = (dt) => {
      const s = v.s;
      // Streak: a fixed slice of time, so its length is the shuttle's speed.
      if (fx.trail.length > 1) {
        ctx.lineCap = "round";
        for (let i = 1; i < fx.trail.length; i += 1) {
          const a = fx.trail[i - 1];
          const b = fx.trail[i];
          const k = i / fx.trail.length;
          const fast = Math.min(b.speed / 40, 1);
          if (fast < 0.12) continue;
          const [ax, ay] = toScreen(v, a.x, a.y);
          const [bx, by] = toScreen(v, b.x, b.y);
          ctx.globalAlpha = k * (fx.glow ? 0.9 : 0.55) * fast;
          ctx.strokeStyle = colors.trail;
          ctx.lineWidth = (fx.glow ? 10 : 6) * k * fast * Math.min(1, s / 50) + 1;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
          if (fx.glow) {
            ctx.strokeStyle = colors.ink;
            ctx.lineWidth *= 0.35;
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
      }

      fx.rings = fx.rings.filter((r) => (r.t += dt) < r.life);
      for (const r of fx.rings) {
        const u = r.t / r.life;
        const rad = (r.r0 + (r.r1 - r.r0) * (1 - (1 - u) ** 3)) * s;
        const [x, y] = toScreen(v, r.x, r.y);
        ctx.globalAlpha = (1 - u) * 0.9;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = r.width * (1 - u) + 0.5;
        ctx.beginPath();
        ctx.ellipse(x, y, rad, r.floor ? rad * 0.25 : rad, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      fx.sparks = fx.sparks.filter((p) => (p.t += dt) < p.life);
      for (const p of fx.sparks) {
        p.vy -= 9 * dt;
        p.x += p.vx * dt;
        p.y = Math.max(0, p.y + p.vy * dt);
        const [x, y] = toScreen(v, p.x, p.y);
        ctx.globalAlpha = 1 - p.t / p.life;
        ctx.fillStyle = p.color;
        ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
      }

      fx.texts = fx.texts.filter((t) => (t.t += dt) < t.life);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const t of fx.texts) {
        const u = t.t / t.life;
        const pop = u < 0.12 ? 0.7 + 0.3 * (u / 0.12) * 1.15 : 1;
        const size = Math.round(Math.min(Math.max(s * 0.32 * t.size, 12), 40) * pop);
        const [x, y] = toScreen(v, t.x, t.y + u * 0.5);
        ctx.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 1;
        ctx.font = `600 ${size}px ${font}`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = "rgba(0, 0, 0, 0.25)";
        ctx.strokeText(t.text, x, y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, x, y);
      }
      ctx.globalAlpha = 1;
    };

    const placeShuttle = (s, ox, oy) => {
      const len = Math.min(Math.max(v.s * 0.32, 15), 26);
      const k = len / LENGTH;
      const down = s.state === "down" || s.state === "rest";
      const [x, y0] = toScreen(v, s.x, s.y);
      const y = y0 - (down ? LIE * k : 0);
      const speed = s.state === "flight" ? Math.hypot(s.vx, s.vy) : 0;
      let angle = -s.angle;
      if (down) angle = s.lie > 0 ? REST_TILT : Math.PI - REST_TILT;
      const stretch = 1 + Math.min(speed / 45, 1) * 1.1;
      art.style.transform =
        `translate3d(${x + ox + ART.box.x}px, ${y + oy + ART.box.y}px, 0) ` +
        `rotate(${angle}rad) scale(${k * stretch}, ${k})`;
      art.style.filter = fx.glow && s.state === "flight" ? `drop-shadow(0 0 5px ${colors.trail})` : "";
      art.style.visibility = "visible";
    };

    const render = (now, dt) => {
      const m = matchRef.current;
      const s = m.shuttle;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, v.width, v.height);

      fx.shake = Math.max(0, fx.shake - dt * 3.2);
      const ox = fx.shake ? (Math.random() - 0.5) * fx.shake * 12 : 0;
      const oy = fx.shake ? (Math.random() - 0.5) * fx.shake * 8 : 0;
      ctx.translate(ox, oy);

      drawCourt(ctx, v, colors);
      const you = m.players[YOU];
      const cpu = m.players[CPU];
      drawShadow(ctx, v, you.x, you.y, 0.34);
      drawShadow(ctx, v, cpu.x, cpu.y, 0.34);
      if (s.y < 6) drawShadow(ctx, v, s.x, s.y, 0.09);
      drawNet(ctx, v, colors, "back");
      const t = m.time;
      drawPlayer(ctx, v, cpu, CPU_KIT, t);
      drawPlayer(ctx, v, you, YOU_KIT, t);
      drawNet(ctx, v, colors, "front");

      if (s.state === "flight") fx.trail.push({ x: s.x, y: s.y, speed: Math.hypot(s.vx, s.vy), at: now });
      while (fx.trail.length && now - fx.trail[0].at > TRAIL_MS) fx.trail.shift();
      drawFx(dt);

      const [, sy] = toScreen(v, s.x, s.y);
      if (sy < 2) drawMarker(ctx, v, s.x, colors.trail);

      if (fx.flash > 0) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalAlpha = fx.flash;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, v.width, v.height);
        ctx.globalAlpha = 1;
        fx.flash = Math.max(0, fx.flash - dt * 3.5);
      }

      placeShuttle(s, ox, oy);
    };

    // --- loop -------------------------------------------------------------
    let frame = 0;
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const st = stage.current;
      if (st === "play" || st === "intro") {
        const inp = input.current;
        if (inp.hit && now - inp.hitAt > BUFFER_MS) inp.hit = false;
        if (inp.jump && now - inp.jumpAt > BUFFER_MS) inp.jump = false;
        // The demo plays with no one's hands on it.
        const events = step(matchRef.current, dt, st === "play" ? inp : {});
        if (events.length) onEvents(events, st === "play");
      }
      render(now, dt);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    // --- keys -------------------------------------------------------------
    const onKey = (e) => {
      if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]")) return;
      const st = stage.current;
      if (e.type === "keydown" && (e.code === "Escape" || e.code === "KeyP")) {
        if (st === "play") pause();
        else if (st === "paused") resume();
        return;
      }
      const k = KEYS[e.code];
      if (!k || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      const inp = input.current;
      if (e.type === "keyup") {
        if (k === "left" || k === "right") inp[k] = false;
        return;
      }
      if (k === "left" || k === "right") {
        if (st === "play") inp[k] = true;
        return;
      }
      if (e.repeat) return;
      if (st === "intro" || st === "over") {
        if (k === "hit") start();
        return;
      }
      if (st === "paused") {
        if (k === "hit") resume();
        return;
      }
      inp[k] = true;
      inp[`${k}At`] = performance.now();
    };
    const onBlur = () => clearInput();
    const onVisibility = () => {
      if (document.hidden) pause();
    };
    const onTouch = () => setTouch(true);

    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    box.addEventListener("touchstart", onTouch, { passive: true });

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
      box.removeEventListener("touchstart", onTouch);
      resizeRef.current = null;
      fxRef.current = null;
    };
  }, [pause, reduce, resume, start]);

  // --- the touch pad --------------------------------------------------------
  const press = (k) => (e) => {
    e.preventDefault();
    // Held keys stay held when the thumb slides off them. A pointer the
    // browser has already let go of cannot be captured; the press still counts.
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (err) {
      /* not capturable */
    }
    const inp = input.current;
    if (stage.current !== "play") return;
    if (k === "left" || k === "right") inp[k] = true;
    else {
      inp[k] = true;
      inp[`${k}At`] = performance.now();
    }
  };
  const release = (k) => () => {
    if (k === "left" || k === "right") input.current[k] = false;
  };
  const pad = (k) => ({
    onPointerDown: press(k),
    onPointerUp: release(k),
    onPointerCancel: release(k),
    onLostPointerCapture: release(k),
    onContextMenu: (e) => e.preventDefault(),
  });

  const playing = ui.stage === "play";
  const won = ui.winner === YOU;

  return (
    <motion.div
      ref={boxRef}
      tabIndex={-1}
      role="application"
      aria-label="Badminton against the computer"
      className="play absolute inset-0 z-10 overflow-hidden outline-none"
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reduce ? undefined : { opacity: 0, transition: { duration: 0.2 } }}
      transition={{ duration: 0.35 }}
    >
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
      <ShuttleArt ref={artRef} className="pointer-events-none absolute left-0 top-0" />

      {/* Score, rally and meter, along the top. */}
      {ui.stage !== "intro" && (
        <div className="pointer-events-none absolute inset-x-0 top-2 flex flex-col items-center gap-1.5 md:top-4">
          <div aria-live="polite" aria-atomic="true" className="sr-only">
            {`You ${ui.you}, computer ${ui.cpu}`}
          </div>
          <div aria-hidden="true" className="play-score">
            <span className="play-name" data-serving={ui.server === YOU || undefined}>
              You
            </span>
            <Bump value={ui.you} />
            <span className="meta">&ndash;</span>
            <Bump value={ui.cpu} />
            <span className="play-name" data-serving={ui.server === CPU || undefined}>
              CPU
            </span>
          </div>
          <p className="meta tabular-nums">Rally {ui.rally}</p>
          <Power value={ui.power} touch={touch} />
        </div>
      )}

      {playing && ui.serving && (
        <p className="play-prompt meta pointer-events-none absolute inset-x-0 text-center">
          {touch ? "Hit to serve" : "Space to serve. Hold → for a short one."}
        </p>
      )}

      {playing && !touch && (
        <ul className="meta pointer-events-none absolute left-3 top-3 hidden list-none space-y-0.5 p-0 text-[12px] md:block">
          <li>&larr; &rarr; move</li>
          <li>&uarr; jump</li>
          <li>Space hit</li>
          <li>Esc pause</li>
        </ul>
      )}

      {playing && touch && (
        <div className="play-pad" aria-hidden="true">
          <div className="flex gap-3">
            <button type="button" className="pad-key" {...pad("left")}>
              <Chevron flip />
            </button>
            <button type="button" className="pad-key" {...pad("right")}>
              <Chevron />
            </button>
          </div>
          <div className="flex gap-3">
            <button type="button" className="pad-key" {...pad("jump")}>
              Jump
            </button>
            <button type="button" className="pad-key pad-hit" {...pad("hit")}>
              Hit
            </button>
          </div>
        </div>
      )}

      <AnimatePresence>
        {ui.stage !== "play" && (
          <motion.div
            key={ui.stage}
            className="absolute inset-0 grid place-items-center p-4"
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, transition: { duration: 0.15 } }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="play-card">
              {ui.stage === "intro" && (
                <>
                  <p className="meta">Play</p>
                  <h2 className="mt-1 text-[24px] font-medium leading-tight tracking-[-0.02em]">
                    Singles against the computer
                  </h2>
                  <p className="prose mt-2 text-[15px]">
                    First to {TARGET}. You&rsquo;re in white, on the left.
                  </p>
                  <dl className="play-keys mt-4">
                    <dt>Move</dt>
                    <dd>{touch ? "◀ ▶" : "← → or A D"}</dd>
                    <dt>Jump</dt>
                    <dd>{touch ? "Jump" : "↑ or W"}</dd>
                    <dt>Hit</dt>
                    <dd>{touch ? "Hit" : "Space or J"}</dd>
                  </dl>
                  <p className="prose mt-4 text-[15px]">
                    Jump and hit at the top to smash. Hit while moving towards the net to play it
                    short. Every {POWER_FULL} hits charge a super smash.
                  </p>
                  {touch && (
                    <p className="play-turn meta mt-3">Turn your phone sideways for a bigger court.</p>
                  )}
                  <Start onClick={start} touch={touch} label="Start match" />
                  {record.won + record.lost > 0 && (
                    <p className="meta mt-3">
                      Your record: {record.won} won, {record.lost} lost
                    </p>
                  )}
                </>
              )}
              {ui.stage === "paused" && (
                <>
                  <h2 className="text-[24px] font-medium tracking-[-0.02em]">Paused</h2>
                  <p className="prose mt-1 text-[15px] tabular-nums">
                    You {ui.you}, CPU {ui.cpu}
                  </p>
                  <Start onClick={resume} touch={touch} label="Resume" />
                </>
              )}
              {ui.stage === "over" && (
                <>
                  <p className="meta">{won ? "Match won" : "Match lost"}</p>
                  <h2 className="mt-1 text-[clamp(1.6rem,4vw,2.2rem)] font-medium leading-tight tracking-[-0.03em] tabular-nums">
                    {won ? `You win, ${ui.you}–${ui.cpu}` : `CPU wins, ${ui.cpu}–${ui.you}`}
                  </h2>
                  <p className="prose mt-2 text-[15px]">
                    Longest rally: {ui.longest} {ui.longest === 1 ? "shot" : "shots"}.
                  </p>
                  <p className="meta mt-1">
                    Your record: {record.won} won, {record.lost} lost
                  </p>
                  <Start onClick={start} touch={touch} label="Play again" />
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function Start({ onClick, touch, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-5 rounded-full border border-ink bg-ink px-5 py-2 text-[14px] font-medium text-[color:var(--mat)] transition-opacity hover:opacity-90"
    >
      {label}
      {!touch && <span className="ml-2 opacity-60">Space</span>}
    </button>
  );
}

// A score that jumps when it changes.
function Bump({ value }) {
  return (
    <motion.b
      key={value}
      className="inline-block min-w-[1.4ch] text-center font-medium"
      initial={value > 0 ? { scale: 1.35, y: -3 } : false}
      animate={{ scale: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 500, damping: 22 }}
    >
      {value}
    </motion.b>
  );
}

function Power({ value, touch }) {
  const full = value >= POWER_FULL;
  return (
    <div className="flex flex-col items-center gap-1" data-full={full || undefined}>
      <div className="play-power" aria-hidden="true">
        {Array.from({ length: POWER_FULL }, (_, i) => (
          <span key={i} data-on={i < value || undefined} />
        ))}
      </div>
      {full && (
        <p className="play-ready text-[12px] font-medium">
          Super smash ready: {touch ? "Jump, then Hit" : "jump and hit"}
        </p>
      )}
    </div>
  );
}

const Chevron = ({ flip }) => (
  <svg viewBox="0 0 12 12" aria-hidden="true" className="h-5 w-5 fill-none stroke-current" strokeWidth="1.8">
    <path d={flip ? "M7.5 2.5 4 6l3.5 3.5" : "M4.5 2.5 8 6 4.5 9.5"} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
