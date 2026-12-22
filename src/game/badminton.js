/**
 * Singles against the computer, seen from the side, for the Play pane.
 *
 * This file is the game and nothing else: the court, the two players, the
 * shuttle in flight, the shots, the scoring, and the computer's head. It never
 * touches the DOM. Play.jsx hands it the keys that are down, draws what comes
 * back (draw.js) and turns its events into effects, and the same functions
 * run headless for testing.
 *
 * Units are metres and seconds on a real court: 13.4m long with the net at
 * x = 0 and 1.55m high. You are on the left (x < 0), the computer on the
 * right. The shuttle flies as a real one does, through air that pulls on it
 * with the square of its speed, which is why a clear hangs and then drops
 * steeply at the back, and a smash has lost half its pace by the far court.
 *
 * Shots are aimed, not guessed: `aimSpeed` and `aimAngle` fly trial shuttles
 * until one lands where the shot is meant to, and that launch is what the
 * real one gets. The same flight model tells the computer where a shuttle
 * coming at it can be met.
 */

export const HALF = 6.7; // net to baseline
export const SHORT_LINE = 1.98; // short service line, from the net
export const LONG_LINE = 5.94; // doubles long service line; drawn, not played
export const WIDTH = 3.05; // half the court's width, for drawing
export const SINGLES = 2.59;
export const NET_H = 1.55;
export const NET_DROP = 0.76; // depth of the net below its tape

export const YOU = -1;
export const CPU = 1;
export const TARGET = 11; // a short game: first to 11, by two, capped at 15
const CAP = 15;

const G = 9.81;
const TERMINAL = 6.7; // a real shuttle's terminal velocity, which fixes drag
const DRAG = G / (TERMINAL * TERMINAL);
export const DT = 1 / 240; // the fixed step everything is integrated at
// Game seconds per real second. Real smashes are faster than anyone can
// react to; slowed a touch, a well-placed player gets a racket to one.
export const PACE = 0.85;

/** A body 1.8m tall. draw.js poses it; reach below is measured from it. */
export const BODY = { hip: 0.92, thigh: 0.46, shin: 0.46, torso: 0.53, neck: 0.21, upper: 0.3, fore: 0.28, racket: 0.68 };
const SHOULDER = BODY.hip + BODY.torso;

const RUN = { [YOU]: 5.4, [CPU]: 4.9 }; // top speed, m/s; you are a little quicker
const ACCEL = 40;
const AIR_CONTROL = 0.45;
const JUMP_V = 4.4; // with BODY_G, a 0.65m jump and 0.6s in the air
const BODY_G = 15; // players fall faster than life, so a jump reads crisply
export const SWING = 0.3; // one swing of the racket, s
const ACTIVE = 0.2; // the part of it in which it can meet the shuttle
const RECOVER = 0.05;
// Where a racket can meet the shuttle: within REACH of the shoulder, and
// between BACK behind and FRONT in front of the body.
const REACH = 1.6;
const FRONT = 1.5;
const BACK = 0.6;
const BOUNDS = 7.3; // how far behind the baseline a player can go
const NET_GAP = 0.4; // how close to the net

const SMASH_V = 48; // m/s off the racket: 173 km/h
// The hardest anything else is hit. Through real air even this carries only
// so far: from behind your own baseline the far one is out of reach.
const MAX_V = 62;
const SUPER_V = 76; // 274 km/h
export const POWER_FULL = 6; // your hits that charge a super smash
const SMASH_H = 2.3; // the least contact height, in the air, for a smash
const OVERHEAD = 1.85;
const MID = 1.0;

// Where each shot is meant to land (metres past the net), the launch angles
// to try, lowest first (the first that lands there and clears the net is
// played), and the hardest it may be hit. A drop or a net shot is soft by
// definition: allowed any pace, the lowest angle that cleared the net was a
// flat, fast push that nobody could get to, and it won every point.
const SHOTS = {
  clear: { depth: [5.2, 6.3], angles: [36, 42, 48, 54, 60, 66, 72] },
  lift: { depth: [5.0, 6.3], angles: [44, 50, 56, 62, 68, 74, 80] },
  drive: { depth: [3.6, 5.6], angles: [-4, 0, 4, 8, 12, 16, 22, 30] },
  drop: { depth: [0.9, 2.2], angles: [0, 8, 16, 24, 34, 44, 56], most: 13 },
  net: { depth: [0.35, 1.1], angles: [35, 45, 55, 65, 75], most: 8 },
  serveHigh: { depth: [5.6, 6.4], angles: [60, 66, 72] },
  serveShort: { depth: [2.15, 2.7], angles: [12, 20, 28, 36, 44, 52] },
};

const SERVE_X = 2.4;
const RECEIVE_X = 3.0;
const HOME = 3.0; // where the computer waits between shots
const REACT = 0.16; // s before the computer moves for a shot
// The chance a computer shot goes out or into the net, and how much it grows
// with every shot of the rally: a long rally wears down anyone, and without it
// two computers could rally for ever.
const CPU_ERR = 0.04;
const TIRE = 0.004;
const SMASH_CHANCE = 0.6; // when it could smash, how often it does
const JUMP_LEAD = 0.28; // s before contact the computer leaves the ground
const SWING_LEAD = 0.1;
const DEAD_TIME = 1.3; // s between a shuttle landing and the next serve

const wrap = (a) => {
  let d = a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

const gauss = (random) => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(Math.PI * 2 * random());

/* --- the shuttle in the air ------------------------------------------------ */

// One step of flight, shared by the real shuttle and every trial one, so a
// shot aimed at a spot lands on it.
const air = (b) => {
  const v = Math.hypot(b.vx, b.vy);
  b.vx -= DRAG * v * b.vx * DT;
  b.vy -= (G + DRAG * v * b.vy) * DT;
};

/** Where a shuttle launched from (x, y) lands, and by how much it clears the net. */
function flight(x0, y0, vx0, vy0) {
  const b = { vx: vx0, vy: vy0 };
  let x = x0;
  let y = y0;
  // Struck from this side of the net and never crossing it is as good as in
  // it; struck from over it already, there is nothing to clear.
  let clear = x0 * vx0 >= 0 ? Infinity : -Infinity;
  for (let t = 0; t < 10; t += DT) {
    air(b);
    const nx = x + b.vx * DT;
    const ny = y + b.vy * DT;
    if (x < 0 !== nx < 0) clear = y + (ny - y) * (x / (x - nx)) - NET_H;
    x = nx;
    y = ny;
    if (y <= 0) break;
  }
  return { x, clear };
}

/** Where a shuttle in flight will be, every 1/60s until it lands or nets. */
function path(s, horizon) {
  const b = { vx: s.vx, vy: s.vy };
  let { x, y } = s;
  const out = [];
  let n = 0;
  for (let t = DT; t < horizon; t += DT) {
    air(b);
    const nx = x + b.vx * DT;
    const ny = y + b.vy * DT;
    if (x < 0 !== nx < 0 && y + (ny - y) * (x / (x - nx)) < NET_H) break;
    x = nx;
    y = ny;
    if (y <= 0) break;
    n += 1;
    if (n % 4 === 0) out.push({ t, x, y });
  }
  return out;
}

const launch = (v, deg, dir) => ({
  vx: v * Math.cos((deg * Math.PI) / 180) * dir,
  vy: v * Math.sin((deg * Math.PI) / 180),
});

// The speed at a given angle that lands at tx, or `most` if nothing reaches it.
function aimSpeed(x, y, dir, deg, tx, most = MAX_V) {
  const over = (v) => {
    const l = launch(v, deg, dir);
    return (flight(x, y, l.vx, l.vy).x - tx) * dir;
  };
  let lo = 0.5;
  let hi = most;
  if (over(hi) < 0) return hi;
  if (over(lo) > 0) return lo;
  for (let i = 0; i < 26; i += 1) {
    const mid = (lo + hi) / 2;
    if (over(mid) > 0) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

// The angle at a given speed that lands at tx: flatter goes farther.
function aimAngle(x, y, dir, v, tx) {
  const over = (deg) => {
    const l = launch(v, deg, dir);
    return (flight(x, y, l.vx, l.vy).x - tx) * dir;
  };
  let lo = -80;
  let hi = 25;
  if (over(hi) < 0) return hi;
  if (over(lo) > 0) return lo;
  for (let i = 0; i < 24; i += 1) {
    const mid = (lo + hi) / 2;
    if (over(mid) > 0) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

/**
 * The launch for a shot of `kind` struck at (x, y) towards `dir`. `fast` is a
 * super smash; `err` makes it a mistake, long or into the net.
 */
function aim(m, x, y, dir, kind, fast, err) {
  const r = m.random;
  if (kind === "smash") {
    const v = fast ? SUPER_V : SMASH_V;
    if (err) return launch(v, aimAngle(x, y, dir, v, dir * (r() < 0.5 ? 0.4 : HALF + 0.4 + r() * 0.6)), dir);
    let shot = null;
    // From deep, a smash at the mid-court can catch the tape; aim longer
    // until it clears.
    for (let depth = 2.2 + r() * 2.6; depth <= HALF; depth += 0.35) {
      shot = launch(v, aimAngle(x, y, dir, v, dir * depth), dir);
      if (flight(x, y, shot.vx, shot.vy).clear > 0.08) break;
    }
    return shot;
  }
  const spec = SHOTS[kind];
  if (err && r() < 0.5) {
    for (const deg of spec.angles) {
      const shot = launch(aimSpeed(x, y, dir, deg, dir * 0.6, spec.most), deg, dir);
      if (flight(x, y, shot.vx, shot.vy).clear < 0) return shot;
    }
  }
  let depth = err ? HALF + 0.3 + r() * 0.8 : spec.depth[0] + r() * (spec.depth[1] - spec.depth[0]);
  // The lowest angle that lands on the spot and clears the net. Failing that,
  // whatever clears the net and carries farthest; and if nothing clears it at
  // all, the spot was too close, so aim a little deeper and look again.
  for (let tries = 0; tries < 4; tries += 1, depth += 0.6) {
    let best = null;
    let bestX = -Infinity;
    for (const deg of spec.angles) {
      const shot = launch(aimSpeed(x, y, dir, deg, dir * depth, spec.most), deg, dir);
      const f = flight(x, y, shot.vx, shot.vy);
      if (f.clear <= 0.12) continue;
      if ((f.x - dir * depth) * dir > -0.05) return shot;
      if (f.x * dir > bestX) {
        best = shot;
        bestX = f.x * dir;
      }
    }
    if (best) return best;
  }
  // A soft shot from too far back to carry: it becomes the big shot instead.
  return aim(m, x, y, dir, y >= OVERHEAD ? "clear" : "lift", false, err);
}

/* --- the players ----------------------------------------------------------- */

function makePlayer(side) {
  return {
    side,
    face: -side, // +1 faces right
    x: side * RECEIVE_X,
    y: 0,
    vx: 0,
    vy: 0,
    air: false,
    stride: 0, // distance run, for the legs
    land: 0, // 1 on touching down, fading: the knees give
    swing: null, // { t, over, hit }
    cool: 0,
    plan: null,
    wait: 0,
    noise: 0,
    mood: 0,
  };
}

const sideClamp = (side, x) => {
  const lo = side < 0 ? -BOUNDS : NET_GAP;
  const hi = side < 0 ? -NET_GAP : BOUNDS;
  return Math.min(hi, Math.max(lo, x));
};

function run(p, want) {
  const dv = (p.air ? ACCEL * AIR_CONTROL : ACCEL) * DT;
  p.vx += Math.max(-dv, Math.min(dv, want - p.vx));
}

// Head for x, easing off over the last stride rather than overshooting it.
function walk(p, x) {
  run(p, Math.max(-1, Math.min(1, (x - p.x) * 4)) * RUN[p.side]);
}

function jump(p) {
  if (p.air) return;
  p.vy = JUMP_V;
  p.air = true;
}

function swing(p, s) {
  if (p.swing || p.cool > 0) return false;
  p.swing = { t: 0, over: s.state === "flight" && s.y - p.y > 1.75, hit: false };
  return true;
}

function move(p) {
  p.x += p.vx * DT;
  const x = sideClamp(p.side, p.x);
  if (x !== p.x) {
    p.x = x;
    p.vx = 0;
  }
  if (p.air) {
    p.vy -= BODY_G * DT;
    p.y += p.vy * DT;
    if (p.y <= 0) {
      p.y = 0;
      p.vy = 0;
      p.air = false;
      p.land = 1;
    }
  }
  p.land = Math.max(0, p.land - DT * 5);
  p.stride += Math.abs(p.vx) * DT;
  if (p.swing) {
    p.swing.t += DT;
    if (p.swing.t >= SWING) {
      p.swing = null;
      p.cool = RECOVER;
    }
  } else {
    p.cool = Math.max(0, p.cool - DT);
  }
}

const toward = (input, p) => (p.face > 0 ? input.right : input.left);

// The shot a contact at this height makes. `pick` is the computer's coin;
// a person chooses with `short`, by moving towards the net as they hit.
function choose(p, s, short, pick) {
  const h = s.y;
  if (p.air && h >= SMASH_H) return "smash";
  if (h >= OVERHEAD) return (pick ? pick() < 0.4 : short) ? "drop" : "clear";
  if (h >= MID) return (pick ? pick() < 0.45 : short) ? "drop" : "drive";
  return (pick ? pick() < 0.35 : short) && Math.abs(s.x) < 1.8 ? "net" : "lift";
}

/* --- a match --------------------------------------------------------------- */

/**
 * A new match. With `demo`, the computer plays both sides: the rally that
 * runs behind the start screen.
 */
export function makeMatch({ random = Math.random, demo = false } = {}) {
  const m = {
    random,
    auto: { [YOU]: demo, [CPU]: true },
    time: 0,
    acc: 0,
    freeze: 0, // real seconds the action holds still for, on a big hit
    players: { [YOU]: makePlayer(YOU), [CPU]: makePlayer(CPU) },
    shuttle: { x: 0, y: 1, vx: 0, vy: 0, angle: -Math.PI / 2, state: "held", by: YOU, last: 0, netted: false, lie: 1 },
    score: { [YOU]: 0, [CPU]: 0 },
    server: YOU,
    phase: "serve", // serve | rally | dead | over
    clock: 0, // time in this phase
    serveDelay: 1,
    rally: 0, // shots so far in this rally, the serve included
    longest: 0,
    power: 0,
    winner: 0,
    events: [],
  };
  setUpServe(m);
  return m;
}

function setUpServe(m) {
  for (const side of [YOU, CPU]) {
    const p = m.players[side];
    p.x = side * (side === m.server ? SERVE_X : RECEIVE_X);
    p.y = 0;
    p.vx = 0;
    p.vy = 0;
    p.air = false;
    p.swing = null;
    p.plan = null;
  }
  m.phase = "serve";
  m.clock = 0;
  m.rally = 0;
  m.serveDelay = 0.8 + m.random() * 0.6;
  Object.assign(m.shuttle, { state: "held", by: m.server, last: 0, netted: false, vx: 0, vy: 0 });
  hold(m);
  m.events.push({ type: "ready", server: m.server });
}

function hold(m) {
  const s = m.shuttle;
  const p = m.players[s.by];
  s.x = p.x + p.face * 0.42;
  s.y = 1.0;
  s.angle = -Math.PI / 2;
}

// The shuttle leaves a racket: the other side starts to read it.
function send(m, p, shot, kind, fast) {
  const s = m.shuttle;
  s.vx = shot.vx;
  s.vy = shot.vy;
  s.state = "flight";
  s.last = p.side;
  s.netted = false;
  m.rally += 1;
  const speed = Math.hypot(shot.vx, shot.vy);
  const other = m.players[-p.side];
  other.plan = null;
  other.wait = REACT;
  // The faster it comes, the worse it is read.
  other.noise = gauss(m.random) * (0.08 + speed / 160);
  other.mood = m.random();
  p.plan = null;
  m.events.push({ type: "hit", side: p.side, kind, x: s.x, y: s.y, speed, fast });
}

function serve(m, p, short) {
  const s = m.shuttle;
  const kind = short ? "serveShort" : "serveHigh";
  p.swing = { t: 0.06, over: false, hit: true };
  send(m, p, aim(m, s.x, s.y, p.face, kind, false, false), kind, false);
  m.phase = "rally";
  m.clock = 0;
}

// A swing in progress meets the shuttle if it is in reach.
function reachFor(m, p, input) {
  const s = m.shuttle;
  const sw = p.swing;
  if (!sw || sw.hit || sw.t > ACTIVE || s.state !== "flight" || s.netted || s.last === p.side) return;
  if (s.x * p.side < -0.12) return; // not over the net
  const dx = (s.x - p.x) * p.face;
  const dy = s.y - p.y;
  if (dx < -BACK || dx > FRONT || dy < 0.05) return;
  if (Math.hypot(dx - 0.15, dy - SHOULDER) > REACH) return;
  sw.hit = true;
  const auto = m.auto[p.side];
  const kind = choose(p, s, !auto && toward(input, p), auto ? m.random : null);
  const fast = kind === "smash" && !auto && m.power >= POWER_FULL;
  const err = auto && m.random() < CPU_ERR + TIRE * m.rally;
  if (!auto) m.power = fast ? 0 : Math.min(POWER_FULL, m.power + 1);
  send(m, p, aim(m, s.x, s.y, p.face, kind, fast, err), kind, fast);
  if (kind === "smash") m.freeze = fast ? 0.16 : 0.05;
}

function land(m) {
  const s = m.shuttle;
  const by = s.last;
  const side = s.x < 0 ? YOU : CPU;
  let call = "in";
  if (s.netted || side === by) call = "net";
  else if (Math.abs(s.x) > HALF) call = "out";
  else if (m.rally === 1 && Math.abs(s.x) < SHORT_LINE) call = "short";
  const winner = call === "in" ? -side : -by;
  m.score[winner] += 1;
  m.server = winner;
  m.longest = Math.max(m.longest, m.rally);
  const a = m.score[winner];
  const b = m.score[-winner];
  if ((a >= TARGET && a - b >= 2) || a >= CAP) m.winner = winner;
  m.phase = "dead";
  m.clock = 0;
  m.events.push({ type: "point", call, winner, x: s.x, rally: m.rally });
}

function ballistics(m) {
  const s = m.shuttle;
  if (s.state === "rest") return;
  air(s);
  let nx = s.x + s.vx * DT;
  let ny = s.y + s.vy * DT;
  if (s.state === "flight" && !s.netted && s.x < 0 !== nx < 0) {
    const yc = s.y + (ny - s.y) * (s.x / (s.x - nx));
    if (yc < NET_H) {
      // Into the net: it drops dead on the side it came from.
      s.netted = true;
      nx = (s.x < 0 ? -1 : 1) * 0.05;
      ny = Math.max(yc, 0.01);
      s.vx = -s.vx * 0.06;
      s.vy = Math.min(s.vy, 0) * 0.3;
      m.events.push({ type: "net", y: ny });
    }
  }
  s.x = nx;
  s.y = ny;
  // Cork first: turned into its own flight, quicker the faster it goes, so
  // off a racket it flips over in a blink.
  const speed = Math.hypot(s.vx, s.vy);
  if (s.state === "flight" && speed > 0.3) {
    s.angle = wrap(s.angle + wrap(Math.atan2(s.vy, s.vx) - s.angle) * (1 - Math.exp(-DT * (3 + speed * 1.4))));
  }
  if (s.y <= 0) {
    s.y = 0;
    if (s.state === "flight") {
      s.lie = s.vx >= 0 ? 1 : -1;
      land(m);
      s.state = "down";
      s.vy = -s.vy * 0.16;
      s.vx *= 0.3;
    } else {
      s.vx = 0;
      s.vy = 0;
      s.state = "rest";
    }
  }
}

/* --- the computer ---------------------------------------------------------- */

/*
 * Read the shuttle coming over: fly it forward, and of the points on this
 * side it passes through, find those that can be reached in time. Smash it
 * if it is high enough and the mood takes; otherwise take it overhead if
 * that can be done, and failing that as late and low as can be reached.
 */
function scout(m, p) {
  const s = m.shuttle;
  const check = m.time + 0.2;
  let high = null;
  let over = null;
  let low = null;
  let last = null;
  for (const pt of path(s, 4)) {
    if (pt.x * p.side < 0.3) continue;
    last = pt;
    const stand = sideClamp(p.side, pt.x - p.face * 0.45 + p.noise);
    if (Math.abs(stand - p.x) / RUN[p.side] + 0.06 > pt.t) continue;
    const c = { at: m.time + pt.t, stand };
    if (!high && pt.y >= 2.45 && pt.y <= 3.15) high = c;
    if (!over && pt.y >= 1.9 && pt.y <= 2.6) over = c;
    if (pt.y >= 0.35 && pt.y < 2.6) low = c;
  }
  if (high && p.mood < SMASH_CHANCE) return { ...high, smash: true, check };
  const pick = over || low || (high && { ...high, smash: true });
  if (pick) return { ...pick, check };
  // Out of reach: run for it anyway.
  return { stand: sideClamp(p.side, last ? last.x : p.x), check };
}

function ai(m, p) {
  const s = m.shuttle;
  if (m.phase === "serve") {
    run(p, 0);
    if (m.server === p.side && m.clock > m.serveDelay) serve(m, p, m.random() < 0.4);
    return;
  }
  if (s.state !== "flight" || s.netted || s.last === p.side) {
    walk(p, p.side * HOME);
    return;
  }
  if (p.wait > 0) {
    p.wait -= DT;
    return;
  }
  if (!p.plan || m.time >= p.plan.check) {
    // Look again now and then, as it gets nearer. A second look that finds
    // nothing in reach does not undo a first one that did: the first was
    // made from farther off, and the run it set off on is still the best bet.
    const next = scout(m, p);
    p.plan = next.at || !p.plan || !p.plan.at || p.plan.at < m.time ? next : { ...p.plan, check: next.check };
  }
  const plan = p.plan;
  walk(p, plan.stand);
  const left = plan.at ? plan.at - m.time : Infinity;
  if (plan.smash && left <= JUMP_LEAD && left > 0) jump(p);
  // Swing on the plan's beat, or whenever the shuttle is plainly in reach:
  // the plan is a forecast, and a person swings at what is in front of them.
  const dx = (s.x - p.x) * p.face;
  const dy = s.y - p.y;
  const inReach = dx > -0.3 && dx < 1.3 && dy > 0.1 && Math.hypot(dx - 0.15, dy - SHOULDER) < REACH - 0.15;
  if (left <= SWING_LEAD || (inReach && !(plan.smash && !p.air && left > 0))) swing(p, s);
}

function person(m, p, input) {
  if (m.phase === "serve") {
    run(p, 0);
    if (m.server === p.side && input.hit) {
      input.hit = false;
      serve(m, p, toward(input, p));
    }
    return;
  }
  run(p, ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * RUN[p.side]);
  if (input.jump) {
    input.jump = false;
    jump(p);
  }
  if (input.hit && swing(p, m.shuttle)) input.hit = false;
}

/* --- time ------------------------------------------------------------------ */

function tick(m, input) {
  m.time += DT;
  m.clock += DT;
  for (const side of [YOU, CPU]) {
    const p = m.players[side];
    if (m.phase === "dead") {
      // Between points everyone walks to where the next one starts.
      walk(p, side * (side === m.server ? SERVE_X : RECEIVE_X));
    } else if (m.auto[side]) {
      ai(m, p);
    } else {
      person(m, p, input);
    }
    move(p);
  }
  if (m.shuttle.state === "held") hold(m);
  else ballistics(m);
  for (const side of [YOU, CPU]) reachFor(m, m.players[side], input);
  if (m.phase === "dead" && m.clock > DEAD_TIME) {
    if (m.winner) {
      m.phase = "over";
      m.events.push({ type: "over", winner: m.winner });
    } else {
      setUpServe(m);
    }
  }
}

/**
 * Advance the match by `realDt` seconds of real time. `input` holds what the
 * person is doing: `left` and `right` while held, and `jump` and `hit` as
 * presses, which are cleared here once they have been acted on. Returns what
 * happened, for the effects: hits, the net, points, the end of the match.
 */
export function step(m, realDt, input) {
  m.events = [];
  if (m.phase === "over") return m.events;
  if (m.freeze > 0) {
    m.freeze -= realDt;
    return m.events;
  }
  m.acc += Math.min(realDt, 0.05) * PACE;
  while (m.acc >= DT && m.phase !== "over") {
    m.acc -= DT;
    tick(m, input);
  }
  return m.events;
}
