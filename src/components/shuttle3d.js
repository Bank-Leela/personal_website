/**
 * The shuttlecock as a real 3D model, lit and shadowed, drawn over the page in
 * its own WebGL canvas. Shuttle.jsx still runs the physics and decides where
 * the shuttle is and which way it points; this file only renders it there.
 *
 * It is built from the same measurements as the SVG in ShuttleArt.jsx, which
 * stands in for it until three.js has loaded, so the two are the same size and
 * the outline the physics collides with fits both. The materials are the SVG's
 * too: white goose-feather vanes that grey a little towards the cork, straw
 * quills, white thread, a leather cork and a band of dark green tape.
 *
 * The camera is orthographic and sized to the window in CSS pixels, so a point
 * on screen and a point in the scene are the same number and the physics needs
 * no conversion. The shuttle flies a little above the mat, and a light from in
 * front of the screen, slightly up and to the left, throws its shadow down onto
 * the mat: the shadow is the thing that makes it read as an object in the room
 * rather than a sticker on the glass.
 *
 * Feathers overlap the way they do on a real shuttle. Each vane follows the
 * cone round from its quill and tucks under the next feather, so every quill
 * sits proud on the outside and the tips form the sawtooth edge of the skirt.
 */

import {
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  BufferGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  Scene,
  ShadowMaterial,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { SPEC, vaneWidth } from "./shuttleBody";

const {
  PX_PER_MM,
  TAIL,
  CORK_R,
  CORK_BASE,
  DOME,
  BAND,
  QUILL_R,
  SKIRT_R,
  FEATHERS,
  RINGS,
  VANE_FROM,
  VANE_CUT,
  VANE_W,
  VANE_IN,
  TURN,
} = SPEC;

const TUCK = 0.12; // mm a vane sinks inward per mm across, to slide under its neighbour
const QUILL_LIFT = 0.7; // mm the quill sits proud of its own vane
// The materials, as ShuttleArt.jsx has them.
const CORK = "#f3f1ea"; // white leather
const TAPE = "#17493a"; // dark green
const FEATHER = "#ffffff";
const VANE_SHADE = 0.86; // how grey a vane is where it leaves the cork
const STRAW = "#ecd9ae";
const THREAD = "#fbfaf4";
// px between the shuttle's axis and the mat, which sets how far the shadow
// falls: well clear in flight, and down to the skirt's own depth lying down,
// so the mat never cuts into the model.
const HOVER = 75;
const HOVER_LYING = 30;
// Towards the light: mostly from the viewer's side, a little up and to the left.
const TO_LIGHT = new Vector3(-0.16, 0.24, 1).normalize();

// The cone the quills lie on, a fraction t of the way from the cork to the tip.
const alongX = (t) => CORK_BASE + (TAIL - CORK_BASE) * t;
const alongR = (t) => QUILL_R + (SKIRT_R - QUILL_R) * t;

/*
 * A point on feather `a`, a fraction t along it and w mm across its vane. The
 * vane wraps round the cone rather than lying flat, sinking as it goes so its
 * free edge passes under the next feather.
 */
const onFeather = (a, t, w, lift = 0) => {
  const r = alongR(t);
  const phi = a + w / r;
  const radius = r - TUCK * w + lift;
  return new Vector3(alongX(t), radius * Math.cos(phi), radius * Math.sin(phi));
};

function corkGeometry() {
  // The profile from the centre of the back face, out to the rim, forward along
  // the drum and over the nose, turned about the axis.
  const profile = [new Vector2(0, CORK_BASE), new Vector2(CORK_R, CORK_BASE), new Vector2(CORK_R, DOME)];
  for (let i = 1; i <= 16; i += 1) {
    const phi = (i / 16) * (Math.PI / 2);
    profile.push(new Vector2(Math.max(CORK_R * Math.cos(phi), 0), DOME + CORK_R * Math.sin(phi)));
  }
  const g = new LatheGeometry(profile, 48);
  g.rotateZ(-Math.PI / 2); // the lathe turns about y; the shuttle's axis is x
  return g;
}

function bandGeometry() {
  const g = new CylinderGeometry(CORK_R + 0.25, CORK_R + 0.25, BAND, 48, 1, true);
  g.translate(0, CORK_BASE + BAND / 2, 0);
  g.rotateZ(-Math.PI / 2);
  return g;
}

// A tapered rod from one point to another, thick at the cork and fine at the tip.
function rod(from, to, rFrom, rTo) {
  const dir = new Vector3().subVectors(to, from);
  const g = new CylinderGeometry(rTo, rFrom, dir.length(), 6, 1);
  g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.clone().normalize()));
  const mid = from.clone().addScaledVector(dir, 0.5);
  g.translate(mid.x, mid.y, mid.z);
  return g;
}

/*
 * One vane, as a mesh between its two long edges: the sliver on the near side
 * of the quill, and the wide outer edge. The outer edge stops short of the tip
 * and the end of the mesh runs from there back to the quill's tip, which is
 * the angled cut.
 */
function vaneGeometry(a) {
  const along = 20;
  const across = 6;
  const positions = [];
  for (let i = 0; i <= along; i += 1) {
    const u = i / along;
    const tIn = VANE_FROM + (1 - VANE_FROM) * u;
    const tOut = VANE_FROM + (VANE_CUT - VANE_FROM) * u;
    const wIn = -VANE_IN * vaneWidth(tIn);
    const wOut = VANE_W * vaneWidth(tOut);
    for (let j = 0; j <= across; j += 1) {
      const s = j / across;
      const p = onFeather(a, tIn + (tOut - tIn) * s, wIn + (wOut - wIn) * s);
      positions.push(p.x, p.y, p.z);
    }
  }
  const index = [];
  for (let i = 0; i < along; i += 1) {
    for (let j = 0; j < across; j += 1) {
      const p = i * (across + 1) + j;
      const q = p + across + 1;
      index.push(p, q, p + 1, q, q + 1, p + 1);
    }
  }
  // Greyer where the feathers crowd in at the cork, clean white at the tips.
  const colors = [];
  for (let i = 0; i <= along; i += 1) {
    const shade = VANE_SHADE + (1 - VANE_SHADE) * Math.min(1, i / (along * 0.6));
    for (let j = 0; j <= across; j += 1) colors.push(shade, shade, shade);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function ringGeometry(t) {
  const g = new TorusGeometry(alongR(t) + QUILL_LIFT + 0.5, 0.5, 6, 64);
  g.rotateY(Math.PI / 2); // the torus circles z; the shuttle's axis is x
  g.translate(alongX(t), 0, 0);
  return g;
}

function buildModel() {
  const angles = Array.from({ length: FEATHERS }, (_, k) => ((k + 0.5) * Math.PI * 2) / FEATHERS);

  const parts = [
    [corkGeometry(), new MeshStandardMaterial({ color: CORK, roughness: 0.82 })],
    [
      bandGeometry(),
      new MeshPhysicalMaterial({ color: TAPE, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.1 }),
    ],
    [
      mergeGeometries(angles.map((a) => vaneGeometry(a))),
      new MeshStandardMaterial({ color: FEATHER, vertexColors: true, roughness: 0.62, side: DoubleSide }),
    ],
    [
      mergeGeometries(
        // Each quill starts a little inside the cork, where it is glued in.
        angles.map((a) => rod(onFeather(a, -0.06, 0, QUILL_LIFT), onFeather(a, 1, 0, QUILL_LIFT), 1.15, 0.4)),
      ),
      new MeshStandardMaterial({ color: STRAW, roughness: 0.45 }),
    ],
    [mergeGeometries(RINGS.map(ringGeometry)), new MeshStandardMaterial({ color: THREAD, roughness: 0.55 })],
  ];

  const model = new Group();
  parts.forEach(([geometry, material]) => {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    model.add(mesh);
  });
  model.scale.setScalar(PX_PER_MM);
  return model;
}

/**
 * Sets up the renderer on `canvas`, or returns null where WebGL is not
 * available so the caller can keep showing the SVG shuttle instead.
 *
 * `zoom` is only for inspecting the model up close; the page leaves it at 1.
 */
export function createShuttle3D(canvas, { onChange, zoom = 1 } = {}) {
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch (e) {
    return null;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  scene.environment = environment;
  scene.environmentIntensity = 0.85;

  const camera = new OrthographicCamera(0, 1, 0, -1, 1, 2000);
  camera.position.z = 1000;
  camera.zoom = zoom;

  const light = new DirectionalLight(0xffffff, 1.7);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.camera.left = -90;
  light.shadow.camera.right = 90;
  light.shadow.camera.top = 90;
  light.shadow.camera.bottom = -90;
  light.shadow.camera.near = 1;
  light.shadow.camera.far = 600;
  light.shadow.radius = 4;
  light.shadow.bias = -0.0006;
  light.shadow.normalBias = 0.6;
  scene.add(light, light.target);

  // Catches the shadow on the mat and draws nothing else.
  const mat = new Mesh(new PlaneGeometry(320, 320), new ShadowMaterial({ opacity: 0.3 }));
  mat.receiveShadow = true;
  scene.add(mat);

  // The outer group takes the position, the turn and the stretch; the model
  // inside it is built in millimetres.
  const shuttle = new Group();
  shuttle.rotation.order = "ZYX";
  shuttle.add(buildModel());
  scene.add(shuttle);

  /*
   * three.js already recovers from a lost context on its own; this only tells
   * the caller, so it can fall back to the flat shuttle while the context is
   * gone rather than leave the page with no shuttle at all.
   */
  let lost = false;
  const onLost = () => {
    lost = true;
    onChange?.();
  };
  const onRestored = () => {
    lost = false;
    onChange?.();
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);

  return {
    get ready() {
      return !lost;
    },

    resize(width, height, dpr) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      camera.right = width;
      camera.bottom = -height;
      camera.updateProjectionMatrix();
    },

    /*
     * `angle` is the screen angle the cork points along, `roll` how far it has
     * turned about its own axis, `stretch` how much to draw it out along that
     * axis for speed, and `lift` how far it is off the mat, from 1 in flight
     * to 0 lying down. Screen y runs down and the scene's runs up, hence the
     * flipped signs.
     */
    draw({ x, y, angle, roll, stretch, lift = 1 }) {
      shuttle.position.set(x, -y, 0);
      shuttle.rotation.set(roll, TURN, -angle);
      shuttle.scale.set(stretch, 1, 1);

      light.target.position.set(x, -y, 0);
      light.position.copy(light.target.position).addScaledVector(TO_LIGHT, 300);
      mat.position.set(x, -y, -(HOVER_LYING + (HOVER - HOVER_LYING) * lift));

      renderer.render(scene, camera);
    },

    dispose() {
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      scene.traverse((node) => {
        if (node.isMesh) {
          node.geometry.dispose();
          node.material.dispose();
        }
      });
      environment.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
