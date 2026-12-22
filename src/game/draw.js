import { BODY, HALF, LONG_LINE, NET_DROP, NET_H, SHORT_LINE, SINGLES, SWING, WIDTH } from "./badminton";

/**
 * The match on a canvas: the court, the net, and the two players, posed from
 * their state each frame. The shuttle is not drawn here; it is the same SVG
 * as everywhere else on the site, moved by Play.jsx.
 *
 * The court is seen from the side and a little above, so the floor shows as a
 * shallow band: a point on it at depth z (metres towards the viewer, players
 * standing at z = 0) sits Q of z lower on screen, and the near side is P per
 * metre wider than the far, for perspective. Everything is drawn in the
 * site's own terms: bare mat, white lines.
 */

const P = 0.035;
const Q = 0.1;
const SPAN = 15.4; // metres of court across the view

/**
 * Where things go in a box W x H, with `reserve` px kept clear at the bottom.
 * The floor sits at the bottom, so whatever height is left over is sky for
 * the clears to climb into; on an upright phone that is a great deal of it.
 */
export function makeView(width, height, reserve = 0) {
  const s = Math.min(width / SPAN, height / 6.4); // px per metre
  const floorY = height - reserve - WIDTH * s * Q - 12;
  return { width, height, s, cx: width / 2, floorY };
}

export const toScreen = (v, x, y, z = 0) => [v.cx + x * v.s * (1 + z * P), v.floorY - y * v.s + z * v.s * Q];

const line = (ctx, a, b) => {
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.stroke();
};

export function drawCourt(ctx, v, c) {
  const f = (x, z) => toScreen(v, x, 0, z);

  ctx.fillStyle = c.floor;
  const ex = HALF + 0.9;
  const ez = WIDTH + 0.7;
  ctx.beginPath();
  [f(-ex, -ez), f(ex, -ez), f(ex, ez), f(-ex, ez)].forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
  ctx.fill();

  ctx.strokeStyle = c.line;
  ctx.lineWidth = Math.max(1.5, v.s * 0.035);
  ctx.lineCap = "butt";
  for (const z of [-WIDTH, -SINGLES, SINGLES, WIDTH]) line(ctx, f(-HALF, z), f(HALF, z));
  for (const x of [-HALF, -LONG_LINE, -SHORT_LINE, SHORT_LINE, LONG_LINE, HALF]) line(ctx, f(x, -WIDTH), f(x, WIDTH));
  line(ctx, f(-HALF, 0), f(-SHORT_LINE, 0));
  line(ctx, f(SHORT_LINE, 0), f(HALF, 0));
}

/*
 * The net, leaning a little so it reads as a net and not a pole: the far post
 * a touch left of the centre, the near one a touch right, crossing the
 * centre at the players' depth, where the shuttle meets it.
 */
const lean = (v, z) => (z / WIDTH) * v.s * 0.12;

export function drawNet(ctx, v, c, part) {
  const at = (y, z) => {
    const [x, sy] = toScreen(v, 0, y, z);
    return [x + lean(v, z), sy];
  };
  const w = Math.max(1.5, v.s * 0.04);
  ctx.lineCap = "round";
  if (part === "back") {
    ctx.strokeStyle = c.post;
    ctx.lineWidth = w;
    line(ctx, at(0, -WIDTH), at(NET_H, -WIDTH));

    const tl = at(NET_H, -WIDTH);
    const tr = at(NET_H, WIDTH);
    const br = at(NET_H - NET_DROP, WIDTH);
    const bl = at(NET_H - NET_DROP, -WIDTH);
    ctx.fillStyle = c.mesh;
    ctx.beginPath();
    [tl, tr, br, bl].forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
    ctx.fill();
    ctx.strokeStyle = c.meshLine;
    ctx.lineWidth = 1;
    for (let i = 1; i < 12; i += 1) {
      const z = -WIDTH + (i / 12) * WIDTH * 2;
      line(ctx, at(NET_H, z), at(NET_H - NET_DROP, z));
    }
    for (let i = 1; i < 4; i += 1) {
      const y = NET_H - (i / 4) * NET_DROP;
      line(ctx, at(y, -WIDTH), at(y, WIDTH));
    }
    ctx.strokeStyle = c.line;
    ctx.lineWidth = w * 1.4;
    line(ctx, tl, tr);
  } else {
    ctx.strokeStyle = c.line;
    ctx.lineWidth = w * 1.3;
    line(ctx, at(0, WIDTH), at(NET_H + 0.02, WIDTH));
  }
}

export function drawShadow(ctx, v, x, y, size) {
  const [sx, sy] = toScreen(v, x, 0);
  const k = Math.max(0.35, 1 - y / 5);
  ctx.fillStyle = `rgba(0, 0, 0, ${0.2 * k})`;
  ctx.beginPath();
  ctx.ellipse(sx, sy, size * v.s * k, size * v.s * k * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
}

/* --- a player ------------------------------------------------------------- */

const ease = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

/*
 * The racket arm's angle through a swing, measured from straight up and
 * positive towards the way the player faces. Overhead it is drawn back behind
 * the head, whipped through over the top and follows through down in front;
 * underhand it comes from low behind and finishes high in front.
 */
function armAngle(p, idle) {
  const sw = p.swing;
  if (!sw) return idle;
  const u = Math.min(sw.t / SWING, 1);
  const [cock, meet, finish] = sw.over ? [-2.3, 0.3, 2.5] : [3.7, 2.0, 0.2];
  if (u < 0.12) return lerp(idle, cock, ease(u / 0.12));
  if (u < 0.42) return lerp(cock, meet, ease((u - 0.12) / 0.3));
  return lerp(meet, finish, ease((u - 0.42) / 0.58));
}

/**
 * One player, from the side: legs that stride with the distance run, a body
 * that leans into its running, a free arm, and the racket arm swinging.
 * `look` is the kit: { shirt, shorts, skin, hair, shoe, racket, strings }.
 */
export function drawPlayer(ctx, v, p, look, time) {
  const f = p.face;
  const s = v.s;
  const speed = Math.min(Math.abs(p.vx) / 4.5, 1);
  const run = p.air ? 0 : speed;
  const ahead = Math.sign(p.vx) * f || 1; // running forwards or backwards
  const phase = p.stride * 2.4;
  const crouch = p.air ? 0 : 0.06 + p.land * 0.12 - run * 0.03;
  const lean = (Math.max(-1, Math.min(1, p.vx / 5)) * f * 0.2 + 0.08) * f;

  // In body space: x forward (multiplied by f on the way out), y up.
  const D = (a) => [f * Math.sin(a), Math.cos(a)]; // a from up, + forward
  const Ddown = (a) => [f * Math.sin(a), -Math.cos(a)]; // a from down, + forward
  const add = (o, d, l) => [o[0] + d[0] * l, o[1] + d[1] * l];

  let hip = [0, BODY.hip - crouch];
  const legs = [0, 1].map((i) => {
    const ph = phase + i * Math.PI;
    let thigh;
    let knee;
    if (p.air) {
      thigh = i ? 0.75 : -0.15;
      knee = i ? 1.3 : 0.9;
    } else {
      const stance = (i ? 0.28 : -0.22) * (1 - run);
      thigh = stance + run * 0.7 * Math.sin(ph) * ahead;
      knee = 0.25 + crouch * 2 + run * 0.9 * Math.max(0, Math.cos(ph));
    }
    const k = add(hip, Ddown(thigh), BODY.thigh);
    const foot = add(k, Ddown(thigh - knee), BODY.shin);
    return { k, foot };
  });
  // On the ground, the lower foot is on the floor: the body rides up and down
  // with the stride rather than the legs sinking into the court.
  if (!p.air) {
    const low = Math.min(legs[0].foot[1], legs[1].foot[1]);
    hip = [hip[0], hip[1] - low];
    for (const l of legs) {
      l.k = [l.k[0], l.k[1] - low];
      l.foot = [l.foot[0], l.foot[1] - low];
    }
  }

  const shoulder = add(hip, [Math.sin(lean), Math.cos(lean)], BODY.torso);
  const head = add(shoulder, [Math.sin(lean) * 0.6, 1], BODY.neck);

  const idle = p.swing ? 0.6 : 0.55 + Math.sin(time * 2.6) * 0.06 + run * 0.4;
  const a = armAngle(p, idle);
  const elbow = add(shoulder, D(a - 0.3), BODY.upper);
  const hand = add(elbow, D(a + 0.12), BODY.fore);
  const ra = a + 0.3;
  const headAt = add(hand, D(ra), BODY.racket * 0.78);

  const free = p.swing && p.swing.over ? lerp(0.4, -2.2, Math.min(p.swing.t / SWING, 1)) : -2.5 + run * 0.7 * Math.sin(phase);
  const fElbow = add(shoulder, D(free - 0.2), BODY.upper);
  const fHand = add(fElbow, D(free + 0.35), BODY.fore);

  const at = (pt) => toScreen(v, p.x + pt[0], p.y + pt[1]);
  const limb = (pts, color, width) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    pts.forEach((pt, i) => {
      const [x, y] = at(pt);
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    ctx.stroke();
  };

  const lw = Math.max(2.4, s * 0.11);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Far side first.
  limb([hip, legs[0].k, legs[0].foot], look.skinShade, lw);
  limb([legs[0].foot, add(legs[0].foot, [f * 0.12, 0], 1)], look.shoe, lw * 1.1);
  limb([shoulder, fElbow, fHand], look.skinShade, lw * 0.9);

  // Shorts over the tops of both thighs, then the body.
  limb([hip, add(hip, [legs[0].k[0] - hip[0], legs[0].k[1] - hip[1]], 0.45)], look.shorts, lw * 1.7);
  limb([hip, shoulder], look.shirt, Math.max(5, s * 0.27));
  limb([hip, add(hip, [legs[1].k[0] - hip[0], legs[1].k[1] - hip[1]], 0.45)], look.shorts, lw * 1.7);

  limb([add(hip, [legs[1].k[0] - hip[0], legs[1].k[1] - hip[1]], 0.4), legs[1].k, legs[1].foot], look.skin, lw);
  limb([legs[1].foot, add(legs[1].foot, [f * 0.12, 0], 1)], look.shoe, lw * 1.1);

  // Head: face, hair over the crown and back, an eye looking ahead.
  const [hx, hy] = at(head);
  const r = Math.max(4, s * 0.125);
  ctx.fillStyle = look.skin;
  ctx.beginPath();
  ctx.arc(hx, hy, r, 0, Math.PI * 2);
  ctx.fill();
  // Hair: the top of the head, and down the back of it.
  ctx.fillStyle = look.hair;
  ctx.beginPath();
  ctx.arc(hx, hy, r * 1.05, Math.PI * 1.02, Math.PI * 1.98);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(hx - f * r * 0.42, hy - r * 0.1, r * 0.66, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1a1a1a";
  ctx.beginPath();
  ctx.arc(hx + f * r * 0.55, hy - r * 0.05, Math.max(1, r * 0.12), 0, Math.PI * 2);
  ctx.fill();

  // Racket arm, racket and strings, nearest of all.
  limb([shoulder, elbow, hand], look.skin, lw * 0.95);
  const [rx, ry] = at(headAt);
  const [hx2, hy2] = at(hand);
  ctx.strokeStyle = look.racket;
  ctx.lineWidth = Math.max(1.5, s * 0.035);
  ctx.beginPath();
  ctx.moveTo(hx2, hy2);
  ctx.lineTo(rx, ry);
  ctx.stroke();
  const tip = add(hand, D(ra), BODY.racket);
  const [tx, ty] = at(tip);
  const cxr = (rx + tx) / 2 + (tx - rx) * 0.15;
  const cyr = (ry + ty) / 2 + (ty - ry) * 0.15;
  const rot = Math.atan2(ty - ry, tx - rx);
  ctx.fillStyle = look.strings;
  ctx.beginPath();
  ctx.ellipse(cxr, cyr, s * 0.16, s * 0.11, rot, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = Math.max(1.4, s * 0.03);
  ctx.stroke();
}

/** A shuttle above the top of the view: a mark at the edge, so it is not lost. */
export function drawMarker(ctx, v, x, color) {
  const [sx] = toScreen(v, x, 0);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(sx, 4);
  ctx.lineTo(sx - 6, 14);
  ctx.lineTo(sx + 6, 14);
  ctx.closePath();
  ctx.fill();
}
