import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ARROWS, SNAKES, WIN_LOKA } from '@leela/engine';

import { gridFor, paintLabels, patchFor, tileFor } from './atlas';
import { Burst } from './burst';
import type { Deity } from './deities';
import { animationClock, frames, type Clock, type Frames } from './frames';
import {
  CELL,
  CROSSINGS,
  boardExtent,
  cornerPosition,
  planAtPoint,
  planPosition,
  plans,
} from './layout';
import {
  ARROW_FEATHER,
  ARROW_STEEL,
  ARROW_WOOD,
  SNAKE_SKINS,
  SPACE,
  type Palette,
  css,
} from './theme';
import { paintBorder } from './border';
import { starsFor } from './stars';
import { sagAt, threadsFor } from './web';
import { frameBoard } from './framing';
import { faceOutward } from './pointing';
import { paintMarking, paintScales, type Marking } from './skin';
import { arrowProfile, snakeProfile, wiggle, type Profile } from './tube';

/**
 * The board, drawn.
 *
 * Everything positional comes from `layout`, which is tested; this file only
 * turns those numbers into meshes. Keeping the split means a board that looks
 * wrong is either a layout bug (catchable by a test) or a material bug (only
 * catchable by eye), and you always know which.
 *
 * three.js 0.160: `outputColorSpace` replaced `outputEncoding`, and lights are
 * physically scaled by default, hence the explicit intensities.
 *
 * When it is drawn is not here either — see `frames`, which exists because the
 * answer used to be *never*.
 */

/**
 * The box the framing has to fit: the board, and the air the arcs travel
 * through. Fitting the flat board alone crops the tallest jump.
 */
const ARC_CEILING = 1.9;

/**
 * How many stars, and how far out.
 *
 * Forty thousand for a sky that shows a few hundred, because the lens is long.
 * At 24 degrees vertical on a phone the horizontal field is about 11, and a
 * cone that narrow is 0.64% of the sphere — so the first attempt at 1,400 put
 * **nine** stars in frame, and the four or five that landed on screen read as
 * dust on the lens rather than as a sky. Enlarging them did not help and was
 * how the count was found: at fourteen pixels a piece there were still only
 * five. `Points` does not care about forty thousand; the arithmetic did.
 */
const STAR_COUNT = 40_000;

/**
 * How much of a cell the frosted pane fills, and how frosted it is.
 *
 * Under one, so the silk still shows between the panes — a pane that reaches
 * its neighbour turns the web back into a single sheet.
 */
const PANE_INSET = 0.9;
const PANE_FROST = 0.28;

/** How finely a hanging thread is sampled, and how far it droops. */
const THREAD_STEPS = 6;
const THREAD_SAG = 0.045;
const STAR_RADIUS = 260;
/** How many samples a snake's winding path is built from. */
const SNAKE_POINTS = 14;
/**
 * How thick a snake and an arrow are.
 *
 * Set by looking, at the distance the board is actually framed to. The first
 * pass used 0.075 and 0.028, which on a phone came out as a thread — the
 * arrowheads and the fletching were there and invisible, which is the same as
 * not being there.
 */
const SNAKE_GIRTH = 0.15;

/** The scale tile, and how the scales sit on it. See `skin`. */
const SKIN_TILE = 256;
const SKIN_LATTICE = { across: 9, along: 7 };
/** World length of one row of scales. Smaller means finer scales. */
const SCALE_PITCH = 0.38;

/**
 * The markings tile, and how far one run of it reaches.
 *
 * Far longer than the scale pitch — a band every couple of squares, not every
 * few millimetres — which is the whole reason the markings ride their own UV
 * set instead of sharing the scales'.
 */
const MARKING_TILE = 256;
/** How many texels across the board's painted face. */
const FACE_TEXELS = 1024;
const MARKING_PITCH = 2.4;
/** Which pattern each of the six skins wears, in the order `SNAKE_SKINS` gives. */
const SKIN_MARKINGS: readonly Marking[] = [
  'blotched', // olive python
  'banded', // madder red
  'blotched', // tan viper
  'plain', // near-black green
  'banded', // sand
  'plain', // dark brown
];
/**
 * A shaft is slender.
 *
 * At the snake's girth an arrow reads as a branch, and with thirty of them the
 * board disappears under kindling. Thin enough to be an arrow, with the head
 * carrying the weight — which is how the published painting draws them.
 */
const ARROW_SHAFT = 0.035;

const LABEL_TILE = 128;
/**
 * How much of a cell the number covers.
 *
 * Small. The published app writes each number at nine pixels in the corner of
 * its circle at 0.85 opacity — `.cell .mark` — and every version of this board
 * had them filling the square in a heavy sans, which is what a game for
 * children does with a number and what a board for reading does not.
 */
const LABEL_SPAN = 0.55;
/** Just clear of the web, which hangs at zero. */
const LABEL_Y = 0.008;

/**
 * The Flower of Life, on 68 and nowhere else.
 *
 * Nineteen circles on a hexagonal lattice — the figure the published board
 * carries on Cosmic Consciousness, and the reason that square has no number on
 * it in any version of this game.
 */
const flowerOfLife = (
  painter: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  patch: { x: number; y: number; width: number; height: number },
  colour: string,
): void => {
  const centreX = patch.x + patch.width / 2;
  const centreY = patch.y + patch.height / 2;
  const radius = patch.width * 0.15;

  painter.save();
  painter.strokeStyle = colour;
  painter.lineWidth = Math.max(1, patch.width * 0.012);
  painter.globalAlpha = 0.85;
  painter.beginPath();
  for (let ring = 0; ring <= 2; ring += 1) {
    if (ring === 0) {
      painter.moveTo(centreX + radius, centreY);
      painter.arc(centreX, centreY, radius, 0, Math.PI * 2);
      continue;
    }
    // Six per ring at the inner radius, plus the six between them on the outer.
    const count = ring * 6;
    for (let at = 0; at < count; at += 1) {
      const angle = (at / count) * Math.PI * 2 + (ring === 2 ? Math.PI / 6 : 0);
      const reach = radius * ring * (ring === 2 ? Math.sqrt(3) / 2 : 1);
      const x = centreX + Math.cos(angle) * reach;
      const y = centreY + Math.sin(angle) * reach;
      painter.moveTo(x + radius, y);
      painter.arc(x, y, radius, 0, Math.PI * 2);
    }
  }
  painter.stroke();
  painter.restore();
};

/** One player at the table, as the board needs them. */
export interface Seat {
  readonly id: string;
  readonly deity: Deity;
}

export interface Board {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  /**
   * The token for a seat, to be moved by whoever is animating the walk.
   *
   * Null for a seat the board does not have — a caller holding an id from a
   * table that has since been resized, which the engine allows and this must
   * not throw on.
   */
  token(seatId: string): THREE.Object3D | null;
  /**
   * Throws a short particle burst at a seat's piece — the win celebration.
   *
   * Non-blocking: it draws through the frame loop for at most
   * `MOTION.particles.decayMs`, then clears itself. Null-safe like `token`.
   * Reduced motion is the caller's decision; this always animates when asked.
   */
  celebrate(seatId: string): void;
  /** Highlights a plan, and the jump it is an end of; null clears. */
  focus(plan: number | null): void;
  /**
   * @param inset pixels of the canvas the sheet covers, from the bottom and
   *        from the right. The board is framed in what is left, because a board
   *        centred behind a panel is a board with rows hidden — which is what
   *        shipped. Both edges, because the sheet is a bottom sheet on a phone
   *        and a side panel on a desktop, and framing the desktop layout as
   *        though the panel were still along the bottom left the board in a
   *        strip across the top with half the window empty beside it.
   */
  resize(
    width: number,
    height: number,
    inset?: { top?: number; bottom?: number; right?: number },
  ): void;
  /** Draws one frame. Nothing renders unless someone asks. */
  draw(): void;
  /** Which plan is under this point on the canvas, if any. */
  planAt(x: number, y: number): number | null;
  /** Who is at the table, and as whom. Rebuilds every token. */
  setSeats(seats: ReadonlyArray<Seat>): void;
  dispose(): void;
}

/** Every jump on the board, as directed edges. */
const jumps = (): ReadonlyArray<{ from: number; to: number; kind: 'snake' | 'arrow' }> => [
  ...Object.entries(SNAKES).map(([from, to]) => ({
    from: Number(from),
    to,
    kind: 'snake' as const,
  })),
  ...Object.entries(ARROWS).map(([from, to]) => ({
    from: Number(from),
    to,
    kind: 'arrow' as const,
  })),
];

/**
 * The path a jump travels.
 *
 * An arrow flies, so it arcs. A snake lies on the board, so it does not — it
 * winds. Two different curves, because drawing them the same is what made the
 * board a bowl of identical hoses.
 */
const jumpCurve = (from: number, to: number, kind: 'snake' | 'arrow'): THREE.CatmullRomCurve3 => {
  const a = planPosition(from);
  const b = planPosition(to);
  const run = Math.hypot(b.x - a.x, b.z - a.z);

  if (kind === 'arrow') {
    // Below the web, not over it.
    //
    // The field is open thread now, so a layer underneath is visible through it
    // — and the numbers stop being crossed out by thirty arcs. Deep enough to
    // tell two crossing arcs apart, shallow enough to stay legible through the
    // lattice.
    const lift = Math.max(0.55, run * 0.22);
    return new THREE.CatmullRomCurve3([
      new THREE.Vector3(a.x, -0.1, a.z),
      new THREE.Vector3((a.x + b.x) / 2, -lift, (a.z + b.z) / 2),
      new THREE.Vector3(b.x, -0.1, b.z),
    ]);
  }

  // A snake, lying across the squares it connects: a low rise so it is not
  // buried in the board, and bends across the direction of travel.
  const along = new THREE.Vector3(b.x - a.x, 0, b.z - a.z).normalize();
  const across = new THREE.Vector3(-along.z, 0, along.x);
  const amplitude = Math.min(0.9, run * 0.12);

  const points: THREE.Vector3[] = [];
  for (let step = 0; step <= SNAKE_POINTS; step += 1) {
    const t = step / SNAKE_POINTS;
    const side = across.clone().multiplyScalar(wiggle(t, amplitude));
    points.push(
      new THREE.Vector3(
        a.x + (b.x - a.x) * t + side.x,
        -0.16 - Math.sin(t * Math.PI) * 0.1,
        a.z + (b.z - a.z) * t + side.z,
      ),
    );
  }
  return new THREE.CatmullRomCurve3(points);
};

/**
 * A tube of varying radius along a curve.
 *
 * three.js has no such thing, and the profiles that decide the shape live in
 * `tube` where they can be tested. This is the sweep: a ring of vertices at
 * each sample, oriented by the curve's own frames so the body does not twist.
 */
/**
 * A geometry the snake material can actually be worn on.
 *
 * The skin's markings sit on UV channel 1 — a second set, because scales and
 * bands cycle at completely different rates down a body and one attribute
 * cannot carry both. `taperedTube` builds that set; `SphereGeometry` does not
 * have one, and the snake's head is a sphere wearing the same material.
 *
 * The result was a shader that would not compile — *'uv1' : undeclared
 * identifier* — once per snake, thirty times a load, with the heads left to
 * whatever the renderer falls back to. Found in the console rather than by eye,
 * which is how it survived: the board still draws.
 *
 * The head borrows the sphere's own coordinates, so the marking wraps it once.
 * A head is short; a band that repeated down it would read as stripes on a face.
 */
const wearsMarkings = (geometry: THREE.BufferGeometry): THREE.BufferGeometry => {
  const uv = geometry.getAttribute('uv');
  if (uv && !geometry.getAttribute('uv1')) geometry.setAttribute('uv1', uv);
  return geometry;
};

const taperedTube = (
  curve: THREE.Curve<THREE.Vector3>,
  profile: Profile,
  along = 48,
  around = 10,
  /**
   * How many times the skin repeats down the length.
   *
   * Passed in and baked into the UVs rather than set with `texture.repeat`,
   * because the snakes are different lengths and one shared texture cannot
   * carry thirty different repeats. Baking it here keeps a scale the same size
   * on a short snake as on a long one, which is the whole point of a scale.
   */
  vRepeat = 1,
  /**
   * The same trip down the body, counted in markings rather than in scales.
   *
   * A second UV set, because the two patterns cycle at completely different
   * rates — a scale every few centimetres, a band every couple of squares — and
   * one attribute cannot carry both. `Texture.channel` picks which set a map
   * reads, and the renderer honours it through `MAP_UV`.
   */
  markingRepeat = 1,
): THREE.BufferGeometry => {
  const frames = curve.computeFrenetFrames(along, false);
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const uv1: number[] = [];
  const index: number[] = [];

  for (let i = 0; i <= along; i += 1) {
    const t = i / along;
    const centre = curve.getPointAt(t);
    const radius = profile(t);
    const N = frames.normals[i] as THREE.Vector3;
    const B = frames.binormals[i] as THREE.Vector3;

    for (let j = 0; j <= around; j += 1) {
      const angle = (j / around) * Math.PI * 2;
      const out = N.clone()
        .multiplyScalar(-Math.cos(angle))
        .add(B.clone().multiplyScalar(Math.sin(angle)));
      position.push(centre.x + out.x * radius, centre.y + out.y * radius, centre.z + out.z * radius);
      normal.push(out.x, out.y, out.z);
      uv.push(j / around, t * vRepeat);
      uv1.push(j / around, t * markingRepeat);
    }
  }

  for (let i = 1; i <= along; i += 1) {
    for (let j = 1; j <= around; j += 1) {
      const a = (around + 1) * (i - 1) + (j - 1);
      const b = (around + 1) * i + (j - 1);
      const c = (around + 1) * i + j;
      const d = (around + 1) * (i - 1) + j;
      index.push(a, b, d, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2));
  geometry.setIndex(index);
  return geometry;
};

/**
 * The numbers, as one mesh.
 *
 * Seventy-two quads sharing one texture and one material. See `atlas` for the
 * arithmetic and for why the flip between canvas space and texture space is the
 * part that gets tested.
 */
const labelMesh = (
  ordered: readonly number[],
  texture: THREE.Texture,
): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> => {
  const grid = gridFor(ordered.length);
  const half = (CELL * LABEL_SPAN) / 2;

  const position = new Float32Array(ordered.length * 4 * 3);
  const uv = new Float32Array(ordered.length * 4 * 2);
  const index: number[] = [];

  for (const [at, plan] of ordered.entries()) {
    const { x, z } = planPosition(plan);
    const tile = tileFor(at, grid);

    // Wound counter-clockwise seen from above, so the face points at the
    // camera; laid out so the digits read up-screen, which is -Z.
    const corners: ReadonlyArray<readonly [number, number, number, number]> = [
      [x - half, z + half, tile.u0, tile.v0],
      [x + half, z + half, tile.u1, tile.v0],
      [x + half, z - half, tile.u1, tile.v1],
      [x - half, z - half, tile.u0, tile.v1],
    ];

    for (const [corner, [cx, cz, u, v]] of corners.entries()) {
      const vertex = at * 4 + corner;
      position[vertex * 3] = cx;
      position[vertex * 3 + 1] = LABEL_Y;
      position[vertex * 3 + 2] = cz;
      uv[vertex * 2] = u;
      uv[vertex * 2 + 1] = v;
    }

    const base = at * 4;
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();

  return new THREE.Mesh(
    geometry,
    // Basic rather than standard: a number is signage. It should read the same
    // in the shadow of an arc as it does in the light.
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
};

/**
 * Somewhere to paint the numbers.
 *
 * Injected rather than taken from `document`, and that is not fussiness. This
 * board is meant to reach `apps/mobile`, which is Expo — three.js runs there
 * against a native GL context through `expo-gl`, and there is no `document` in
 * it at all. One `document.createElement('canvas')` in this file is the
 * difference between porting the scene and rewriting it, so the DOM is a
 * default rather than a dependency. The renderer's own canvas arrives the same
 * way, from the caller.
 */
export type Surface = (width: number, height: number) => LabelCanvas;

/** What painting the atlas needs of a canvas, and nothing else. */
export interface LabelCanvas {
  width: number;
  height: number;
  getContext(kind: '2d'): CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
}

const domSurface: Surface = (width, height) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

export const createBoard = (
  canvas: HTMLCanvasElement,
  clock: Clock = animationClock(),
  surface: Surface = domSurface,
  /**
   * The light the board is built in.
   *
   * A parameter rather than the constant it was, because the reader can now
   * choose - see `look.ts`. Defaulted to the void, so every caller and every
   * test that does not care about the light reads exactly as it did.
   *
   * Taken once, at build: the palette is baked into geometry, materials, lights
   * and the painted labels, and repainting all of it in place is the change
   * this page answers the same way it answers a language switch - by reloading,
   * which cannot be half-done.
   */
  palette: Palette = SPACE,
): Board => {
  const ordered = plans();

  const scene = new THREE.Scene();
  // Transparent when the palette hands the ground to the page: alpha has to be
  // decided when the context is made, which is why the palette is a parameter
  // rather than something set afterwards.
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: palette.background === null,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  /**
   * Filmic response, and light that comes from somewhere.
   *
   * Two lamps and no environment is why every surface read as flat plastic: a
   * `MeshStandardMaterial` is a physically-based material and, given nothing to
   * reflect, it has nothing to be made of. `RoomEnvironment` is generated in
   * memory — no asset to ship — and pre-filtered into a cube map the materials
   * sample, which is what puts a gradient across a curved snake instead of one
   * flat highlight.
   *
   * ACES rolls the highlights off instead of clipping them to white. Without
   * it, the gold on 68 and the pale token both burn out to the same paper.
   */
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = room.texture;

  /**
   * The sky.
   *
   * Leela is a cosmology before it is a game — seventy-two planes from the
   * physical up to Cosmic Consciousness — and a board floating in a dark room
   * is a weaker idea than a board floating in space. `stars` places them; the
   * awkward part is there, with a test, because a sphere sampled the obvious
   * way bunches its stars at the poles and that reads as a nebula rather than
   * as a bug.
   *
   * They do not drift. This app draws a frame when something changes and not
   * otherwise — see `frames` — and a moving sky would mean rendering forever
   * for a phone in somebody's pocket. Orbiting the board parallaxes them
   * instead, which is motion the player asks for.
   */
  const sky = starsFor({ count: STAR_COUNT, radius: STAR_RADIUS });
  const skyPositions = new Float32Array(sky.length * 3);
  const skyColours = new Float32Array(sky.length * 3);
  for (const [at, star] of sky.entries()) {
    skyPositions[at * 3] = star.x;
    skyPositions[at * 3 + 1] = star.y;
    skyPositions[at * 3 + 2] = star.z;
    // A touch of colour temperature, so it is not a field of identical dots.
    const warm = 0.92 + 0.08 * Math.sin(at);
    skyColours[at * 3] = star.brightness;
    skyColours[at * 3 + 1] = star.brightness * warm;
    skyColours[at * 3 + 2] = star.brightness * (2 - warm) * 0.98;
  }
  const skyGeometry = new THREE.BufferGeometry();
  skyGeometry.setAttribute('position', new THREE.BufferAttribute(skyPositions, 3));
  skyGeometry.setAttribute('color', new THREE.BufferAttribute(skyColours, 3));
  // Properties after construction, not in a multi-line literal: `audit-unread`
  // reads source with a regex and cannot tell one ending in `});` from an
  // interface body, so it reported `vertexColors` as a field written and never
  // read. Same shape as the `roughness` finding on the link materials.
  const skyMaterial = new THREE.PointsMaterial({ vertexColors: true });
  skyMaterial.sizeAttenuation = false;
  skyMaterial.transparent = true;
  skyMaterial.depthWrite = false;
  // Additive, so a faint star adds light to black rather than being a dark grey
  // square on it. Lifting the brightness floor instead was the first try, and
  // the tests caught it flattening the distribution they exist to protect:
  // nearly a third of the sky came out "bright", where the point of the cubic
  // falloff is that most stars are faint and a few are not.
  skyMaterial.blending = THREE.AdditiveBlending;
  // Pixels, because `sizeAttenuation` is off: a star does not get bigger as you
  // lean towards it.
  skyMaterial.size = 2.4;

  const stars = new THREE.Points(skyGeometry, skyMaterial);
  // Never culled: its bounding sphere is the whole sky and the camera is inside
  // it, which frustum culling does not handle the way you would hope.
  stars.frustumCulled = false;
  scene.add(stars);

  /**
   * A long lens.
   *
   * At 42° the near edge of the board rendered about 1.36 times the width of
   * the far edge, and a rectangle that wide at one end and narrow at the other
   * does not read as a board on a table — it reads as a ramp. It is the same
   * distortion that makes a room photographed on a phone look like a corridor,
   * and every product photograph of a board game avoids it the same way: stand
   * further back and use a longer lens.
   *
   * The framing loop in `resize` solves for distance by projecting the board,
   * so it absorbs this without any other number changing — the camera simply
   * ends up further away.
   */
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 400);

  const ambient = new THREE.AmbientLight(0xffffff, palette.ambient);
  const key = new THREE.DirectionalLight(0xffffff, palette.key);
  key.position.set(4, 9, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  scene.add(ambient, key);

  /**
   * One ground for all seventy-two squares, and marks on top of it.
   *
   * The published board — `apps/miniapp/src/board-light.webp`, which is the
   * painting the phone app actually ships — tints no square at all. It is
   * snakes and arrows on bare ground, with the Flower of Life on 68 and nothing
   * else. The mini app's stylesheet colours a cell only under
   * `.board:not(.painted)`, the fallback drawn when that image has not loaded.
   *
   * This board had imported the fallback as though it were the design, so
   * roughly a third of the squares were solid red or solid green. That is what
   * made it read as a children's boardgame: the strongest colour on screen was
   * carrying the least meaning.
   *
   * Now every square is the same painted ground, and where a jump *starts* gets
   * a thin inlay around its edge — the same information, at the weight it
   * deserves.
   */
  /**
   * One surface. No tiles, no grout, no cell borders.
   *
   * `LeelaAiWeb3/assets/about/images/gameboard.png` is the board the rules
   * screen shows, and it settles the question this app kept getting wrong:
   * **there is no grid.** No squares are drawn, nothing is outlined, nothing is
   * separated. Seventy-two numbers sit on bare ground with the snakes and the
   * arrows over them, and that is the whole board.
   *
   * Every version before this drew a tray of seventy-two raised tiles with dark
   * gaps between them. That is a children's boardgame — the grout was doing
   * more visual work than the snakes were — and no amount of material or
   * lighting work was going to fix a shape that wrong.
   *
   * Losing the tiles means losing seventy-two raycast targets, which is what
   * `planAtPoint` is for.
   */
  const groundMaterial = new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0.0 });
  const { width: faceWidth, depth: faceDepth } = boardExtent();
  const slabWidth = faceWidth + CELL * 0.9;
  const slabDepth = faceDepth + CELL * 0.9;

  /**
   * The face, painted rather than filled.
   *
   * Sized to the board's own proportions rather than square, because a square
   * texture stretched onto a 9-by-8 slab draws stretched diamonds — the motif
   * would be a different shape on the long edges than on the short ones, which
   * is the kind of wrong that looks like carelessness rather than like a bug.
   */
  const faceCanvas = surface(FACE_TEXELS, Math.round((FACE_TEXELS * slabDepth) / slabWidth));
  const faceTexture = new THREE.CanvasTexture(faceCanvas as unknown as HTMLCanvasElement);
  faceTexture.colorSpace = THREE.SRGBColorSpace;
  faceTexture.anisotropy = 4;
  groundMaterial.map = faceTexture;
  groundMaterial.color.setHex(0xffffff);
  // The slab is now only a target for taps. `planAt` raycasts one surface and
  // turns the hit point into a square, and the raycaster skips an object whose
  // `visible` is false — so it is transparent instead.
  groundMaterial.transparent = true;
  groundMaterial.opacity = 0;
  groundMaterial.depthWrite = false;

  const board = new THREE.Mesh(new THREE.BoxGeometry(slabWidth, 0.1, slabDepth), groundMaterial);
  board.position.y = -0.01;
  board.receiveShadow = true;
  scene.add(board);

  /**
   * The field, as a web.
   *
   * White silk between seventy-two knots, hung in the vacuum. The painted slab
   * above it is still there and no longer painted — it is kept only so a tap
   * has something to hit, since `planAt` raycasts one surface and turns the
   * point into a square. An invisible object is skipped by the raycaster, so it
   * is transparent rather than hidden.
   *
   * `web` holds the lattice, with the counting a lattice needs: an edge emitted
   * twice renders identically at twice the cost forever, and a missing last row
   * reads as a design choice rather than as a bug.
   */
  const threadPoints: number[] = [];
  const threadShade: number[] = [];
  for (const thread of threadsFor(CROSSINGS.columns, CROSSINGS.rows)) {
    const a = cornerPosition(thread.from.column, thread.from.row);
    const b = cornerPosition(thread.to.column, thread.to.row);
    const bright = thread.rim ? 1 : 0.62;

    // Sampled rather than drawn as one segment, because a thread that hangs
    // needs somewhere to hang: two points can only be straight.
    for (let step = 0; step < THREAD_STEPS; step += 1) {
      for (const t of [step / THREAD_STEPS, (step + 1) / THREAD_STEPS]) {
        threadPoints.push(
          a.x + (b.x - a.x) * t,
          a.y + sagAt(t, THREAD_SAG),
          a.z + (b.z - a.z) * t,
        );
        threadShade.push(bright, bright, bright);
      }
    }
  }

  /**
   * The cells themselves: frosted panes held in the web.
   *
   * `MeshPhysicalMaterial.transmission` is real refraction rather than a
   * cheaper fake — three renders the scene once more into a buffer the glass
   * samples, and `roughness` is what turns that sample into a blur. So the
   * snakes and arrows lying under the web arrive through the panes as shapes
   * and colour rather than as detail, which is what a frosted cell should do to
   * what is behind it, and the numbers stay crisp because they sit on top.
   *
   * One mesh of seventy-two quads sharing one material. Inset from the pitch so
   * the silk still shows between them: a pane that reaches its neighbour turns
   * the web back into a single sheet.
   */
  const paneCorners: number[] = [];
  const paneIndex: number[] = [];
  const paneHalf = (CELL * PANE_INSET) / 2;
  for (const [at, plan] of ordered.entries()) {
    const { x, z } = planPosition(plan);
    for (const [dx, dz] of [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ] as ReadonlyArray<readonly [number, number]>) {
      paneCorners.push(x + dx * paneHalf, 0, z + dz * paneHalf);
    }
    const base = at * 4;
    paneIndex.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const paneGeometry = new THREE.BufferGeometry();
  paneGeometry.setAttribute('position', new THREE.Float32BufferAttribute(paneCorners, 3));
  paneGeometry.setIndex(paneIndex);
  paneGeometry.computeVertexNormals();

  const paneMaterial = new THREE.MeshPhysicalMaterial({ transmission: 1 });
  paneMaterial.roughness = PANE_FROST;
  paneMaterial.thickness = 0.35;
  paneMaterial.ior = 1.25;
  paneMaterial.metalness = 0;
  paneMaterial.transparent = true;
  paneMaterial.opacity = 1;
  paneMaterial.side = THREE.DoubleSide;
  paneMaterial.depthWrite = false;
  scene.add(new THREE.Mesh(paneGeometry, paneMaterial));

  const webGeometry = new THREE.BufferGeometry();
  webGeometry.setAttribute('position', new THREE.Float32BufferAttribute(threadPoints, 3));
  webGeometry.setAttribute('color', new THREE.Float32BufferAttribute(threadShade, 3));
  const webMaterial = new THREE.LineBasicMaterial({ vertexColors: true });
  // Tinted by the palette; the vertex colours only carry rim-versus-inner.
  webMaterial.transparent = true;
  webMaterial.opacity = 0.92;
  webMaterial.depthWrite = false;
  const webbing = new THREE.LineSegments(webGeometry, webMaterial);
  scene.add(webbing);

  // A knot where the threads cross, so the seventy-two places read as places.
  const knotGeometry = new THREE.BufferGeometry();
  const knotPoints: number[] = [];
  for (let column = 0; column < CROSSINGS.columns; column += 1) {
    for (let row = 0; row < CROSSINGS.rows; row += 1) {
      const knot = cornerPosition(column, row);
      knotPoints.push(knot.x, knot.y, knot.z);
    }
  }
  knotGeometry.setAttribute('position', new THREE.Float32BufferAttribute(knotPoints, 3));
  const knotMaterial = new THREE.PointsMaterial({});
  knotMaterial.sizeAttenuation = false;
  knotMaterial.size = 3.2;
  knotMaterial.transparent = true;
  knotMaterial.opacity = 0.9;
  scene.add(new THREE.Points(knotGeometry, knotMaterial));

  // --- the numbers ---------------------------------------------------------

  const grid = gridFor(ordered.length);
  const labelCanvas = surface(grid.columns * LABEL_TILE, grid.rows * LABEL_TILE);
  const labelPainter = labelCanvas.getContext('2d');

  // `CanvasTexture` is typed to the DOM's two canvases, and `Surface` is
  // deliberately looser than either so an Expo build can hand over whatever
  // `expo-gl` gives it. What three.js does with this is store it and pass it to
  // `texImage2D`, which accepts any real canvas — so the cast is about the type
  // being narrower than the runtime, not about the runtime being unchecked.
  const labelTexture = new THREE.CanvasTexture(labelCanvas as unknown as HTMLCanvasElement);
  labelTexture.colorSpace = THREE.SRGBColorSpace;
  labelTexture.anisotropy = 4;

  const repaintLabels = (): void => {
    if (!labelPainter) return;
    paintLabels(
      labelPainter,
      // 68 carries no number. The Flower of Life is painted there, and the
      // published app writes a space into that box for the same reason —
      // `GameBoard/index.tsx` leaves it blank because the flower is already on
      // the board. Drawn below rather than left empty.
      ordered.map((plan) => (plan === WIN_LOKA ? '' : String(plan))),
      LABEL_TILE,
      { colour: palette.label },
    );
    flowerOfLife(labelPainter, patchFor(ordered.indexOf(WIN_LOKA), grid, LABEL_TILE), palette.label);
    labelTexture.needsUpdate = true;
  };

  const labels = labelMesh(ordered, labelTexture);
  scene.add(labels);

  // --- the jumps -----------------------------------------------------------

  // Near-black, and shared: eyes, the flute's finger holes. Anything that has
  // to stay dark whatever colour the thing around it is.
  const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0x16191c, roughness: 0.4 });

  /**
   * One scale tile, shared by every snake.
   *
   * A height field rather than a colour, so the six skins stay six colours and
   * one texture instead of six textures. `RepeatWrapping` on both axes: the
   * body wraps around in u and the tile repeats down the length in v, and the
   * UVs `taperedTube` bakes decide how many times.
   */
  const skinCanvas = surface(SKIN_TILE, SKIN_TILE);
  const skinBrush = skinCanvas.getContext('2d');
  if (skinBrush) paintScales(skinBrush, SKIN_TILE, SKIN_LATTICE);
  const skinTexture = new THREE.CanvasTexture(skinCanvas as unknown as HTMLCanvasElement);
  skinTexture.wrapS = THREE.RepeatWrapping;
  skinTexture.wrapT = THREE.RepeatWrapping;
  skinTexture.anisotropy = 4;

  /**
   * One tile per pattern, not per snake.
   *
   * Three textures serve all thirty, because a marking here is a value and the
   * hue comes from the material — the same economy the scale tile is built on.
   * Read off UV set 1, which cycles at the marking pitch rather than the scale
   * pitch, and in sRGB because unlike the height field this one is a colour.
   */
  const markings = new Map<Marking, THREE.Texture>();
  for (const marking of ['banded', 'blotched', 'plain'] as const) {
    const tile = surface(MARKING_TILE, MARKING_TILE);
    const brush = tile.getContext('2d');
    if (brush) paintMarking(brush, MARKING_TILE, marking);
    const texture = new THREE.CanvasTexture(tile as unknown as HTMLCanvasElement);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.channel = 1;
    texture.anisotropy = 4;
    markings.set(marking, texture);
  }

  const links = new THREE.Group();
  const linkOf = new Map<number, THREE.MeshStandardMaterial[]>();

  /**
   * A material per jump, not per kind.
   *
   * Thirty materials where two would do, and the reason is `focus`: the jumps
   * touching the square you are standing on are lit, and lighting one of them
   * means changing something only it owns. The first version shared two
   * materials and highlighted by scaling the arc's group instead — which scaled
   * it about the world origin, because the arc's vertices are already in world
   * coordinates. The highlighted arrow left the board entirely.
   */
  const linkMaterials: THREE.MeshStandardMaterial[] = [];

  const remember = (plan: number, material: THREE.MeshStandardMaterial): void => {
    const held = linkOf.get(plan) ?? [];
    held.push(material);
    linkOf.set(plan, held);
  };

  /** Points a mesh's local +Y along a direction. */
  const aim = (mesh: THREE.Object3D, direction: THREE.Vector3): void => {
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
  };

  for (const [at, { from, to, kind }] of jumps().entries()) {
    const curve = jumpCurve(from, to, kind);
    const group = new THREE.Group();

    /**
     * A material per part, cloned per jump.
     *
     * Cloned because `focus` lights the jumps touching the square you stand on,
     * and lighting one means changing something only it owns. Per *part*
     * because an arrow is not one substance: the published painting shows a
     * wooden shaft, a steel head and a feather, and drawing all three in one
     * flat green is why they read as garden hose with a cone on the end.
     *
     * Built after construction rather than in the literal: `audit-unread` reads
     * source with a regex, and a multi-line object literal ending in `});` is
     * indistinguishable to it from an interface body — so `roughness` was
     * reported as a field written and never read.
     */
    const partMaterial = (colour: number, roughness: number, metalness: number) => {
      const made = new THREE.MeshStandardMaterial({ emissiveIntensity: 0 });
      made.color.setHex(colour);
      made.roughness = roughness;
      made.metalness = metalness;
      made.envMapIntensity = palette.envIntensity;
      linkMaterials.push(made);
      remember(from, made);
      remember(to, made);
      return made;
    };

    const material =
      kind === 'snake'
        ? // Assigned by position, so the board is the same board every load.
          partMaterial(SNAKE_SKINS[at % SNAKE_SKINS.length] as number, 0.42, 0.08)
        : partMaterial(ARROW_WOOD, 0.72, 0.05);

    const start = curve.getPointAt(0);
    const end = curve.getPointAt(1);
    const intoStart = start.clone().sub(curve.getPointAt(0.04)).normalize();
    const intoEnd = end.clone().sub(curve.getPointAt(0.96)).normalize();

    if (kind === 'snake') {
      // Scales, and how many of them: one row every `SCALE_PITCH` of world
      // length, so a scale is the same size on a short snake as on a long one.
      // `bumpScale` is a multiplier on the height gradient, not a distance.
      // Set to 0.035 first, as though it were world units, which is a bump of
      // nothing — the snakes rendered perfectly smooth and the texture looked
      // as if it had never been applied.
      material.bumpMap = skinTexture;
      material.bumpScale = 1.4;
      material.roughnessMap = skinTexture;
      // Which pattern this skin wears. Fixed per skin rather than per snake, so
      // the six colours are six recognisable creatures.
      material.map = markings.get(SKIN_MARKINGS[at % SKIN_MARKINGS.length] as Marking) ?? null;

      // Thick behind the head at `from` — the square you land on — tapering to
      // the tail at `to`, which is where it puts you down. The taper is the
      // rule, drawn.
      const length = curve.getLength();
      const rows = Math.max(1, Math.round(length / SCALE_PITCH));
      const marks = Math.max(1, Math.round(length / MARKING_PITCH));
      group.add(
        new THREE.Mesh(
          taperedTube(curve, snakeProfile(SNAKE_GIRTH), 64, 14, rows, marks),
          material,
        ),
      );

      const head = new THREE.Mesh(
        wearsMarkings(new THREE.SphereGeometry(SNAKE_GIRTH * 1.5, 16, 12)),
        material,
      );
      head.scale.set(1, 0.72, 1.35);
      faceOutward(head, start, intoStart);
      head.castShadow = true;
      group.add(head);

      // Two eyes, so the head end is unmistakable at a glance and at a
      // thumbnail. Their own material: a snake the colour of its own eyes is a
      // snake with no eyes.
      for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(SNAKE_GIRTH * 0.34, 8, 6), eyeMaterial);
        eye.position
          .copy(start)
          .add(intoStart.clone().multiplyScalar(SNAKE_GIRTH * 0.9))
          .add(new THREE.Vector3(-intoStart.z, 0, intoStart.x).multiplyScalar(side * SNAKE_GIRTH * 0.62))
          .add(new THREE.Vector3(0, SNAKE_GIRTH * 0.5, 0));
        group.add(eye);
      }
    } else {
      // A shaft, a head at the square it carries you to, and fletching at the
      // one it leaves. Three parts, because that is what makes it read as an
      // arrow rather than as a hose with a cone on it.
      group.add(new THREE.Mesh(taperedTube(curve, arrowProfile(ARROW_SHAFT), 40, 8), material));

      const steel = partMaterial(ARROW_STEEL, 0.26, 0.92);
      const head = new THREE.Mesh(new THREE.ConeGeometry(ARROW_SHAFT * 4.2, 0.3, 14), steel);
      // Outward, like the snake's — this read `intoEnd.clone().negate()` and
      // turned every arrowhead on the board back down its own shaft. See
      // `pointing.ts`; the rule now has one spelling and a test.
      faceOutward(head, end, intoEnd);
      head.castShadow = true;
      group.add(head);

      const feather = partMaterial(ARROW_FEATHER, 0.95, 0.0);
      for (const turn of [0, 1, 2]) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.16, 0.12), feather);
        fin.position.copy(start).add(intoStart.clone().multiplyScalar(-0.06));
        aim(fin, intoStart.clone().negate());
        fin.rotateY((turn * Math.PI * 2) / 3);
        fin.translateX(0.05);
        group.add(fin);
      }
    }

    links.add(group);
  }
  scene.add(links);

  // --- the players ---------------------------------------------------------

    /**
     * One token per seat, not one token.
     *
     * Everything below used to be a single figure and a pair of materials the
     * whole scene shared, mutated in place whenever the player changed deity.
     * With several people playing from one device that is the wrong shape: two
     * seats wearing one material is two seats the same colour. So it is a factory,
     * and each seat owns its own.
     */
    const makeToken = (deity: Deity): { group: THREE.Group; emblem: THREE.Group } => {

    const bodyMaterial = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.25 });
    const accentMaterial = new THREE.MeshStandardMaterial({ roughness: 0.2, metalness: 0.6 });

    const piece = new THREE.Group();
    /** Everything above the seat: replaced whenever the player changes deity. */
    const emblemHolder = new THREE.Group();
    emblemHolder.position.y = 0.06;

    /** The lean. Inside its own group so the billboard turn stays about Y. */
    const emblemLean = new THREE.Group();
    emblemLean.rotation.x = 0.62;
    // Beside the figure rather than on top of it: an attribute is held.
    emblemLean.position.set(0.24, 0.06, 0);
    emblemLean.scale.setScalar(0.8);
    emblemHolder.add(emblemLean);

    /**
     * The figure.
     *
     * Held to a silhouette rather than a likeness, and that is a size decision
     * before it is a taste one: the board is framed so a square is about thirty
     * pixels across on a phone, and the first token — three rings of lotus petals
     * with a modelled attribute above them — resolved at that size into a smear
     * of confetti. What survives thirty pixels is a shape, a colour and a halo.
     *
     * So: a plinth, a tapering body, a head, and the prabhamandala behind it in
     * the deity's second colour. The attribute is still there, held at the side,
     * for a player who pinches in.
     */
    /**
     * A lotus, because a chakra is a lotus.
     *
     * The texts this game is made of describe each level as a lotus with a fixed
     * number of petals — four at the base, six, ten, twelve at the heart — and
     * the deities are depicted seated on one. A tapering pawn was a chess piece
     * that happened to be here; this is the form the corpus itself keeps naming.
     *
     * Two whorls of petals around a seed cup, with the outer ring laid open and
     * the inner ring cupped upward. Held to a silhouette rather than a botanical
     * study: at the distance the board is played from, a token is a shape and a
     * colour, and the first attempt at detail here resolved into confetti.
     */
    const seat = new THREE.Group();

    const petal = (radius: number, tilt: number, lift: number, scale: number): THREE.Mesh => {
      const shaped = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), bodyMaterial);
      // Flattened and drawn to a point: a sphere squashed on two axes is a petal.
      shaped.scale.set(0.42 * scale, 0.14 * scale, scale);
      shaped.position.set(0, lift, radius);
      shaped.rotation.x = tilt;
      shaped.castShadow = true;
      return shaped;
    };

    for (const [count, radius, tilt, lift, scale] of [
      [8, 0.2, -0.42, 0.0, 1.0],
      [6, 0.12, -0.95, 0.05, 0.78],
    ] as ReadonlyArray<readonly [number, number, number, number, number]>) {
      for (let at = 0; at < count; at += 1) {
        const whorl = new THREE.Group();
        whorl.add(petal(radius, tilt, lift, scale));
        whorl.rotation.y = (at / count) * Math.PI * 2;
        seat.add(whorl);
      }
    }

    // The seed cup at the centre, and the stem the emblem rises from.
    const cup = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), accentMaterial);
    cup.scale.set(1, 0.55, 1);
    cup.position.y = 0.05;
    cup.castShadow = true;
    seat.add(cup);

    // The halo, behind the head and turned to face the camera with the emblem.
    const halo3d = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.022, 8, 20), accentMaterial);
    halo3d.position.y = 0.3;
    halo3d.castShadow = true;

    seat.position.y = -0.02;
    emblemHolder.add(halo3d);
    piece.add(seat, emblemHolder);
    // Half again as large as a square is wide at the base. A token the size of
    // the number underneath it is a token nobody can see who they are playing as,
    // and who you are playing as is now the point.
    piece.scale.setScalar(1.15);
    piece.position.set(0, 0.3, 0);


    /**
     * The attribute the deity is known by, built from primitives.
     *
     * Emblems rather than figures. A recognisable object in brass is something
     * this can build honestly at the size of a board square; a face is not, and a
     * bad one would be worse than none.
     */
    const buildEmblem = (deity: Deity): THREE.Object3D => {
      const made = new THREE.Group();
      const add = (mesh: THREE.Mesh): THREE.Mesh => {
        mesh.castShadow = true;
        made.add(mesh);
        return mesh;
      };

      switch (deity.emblem) {
        case 'chakra': {
          const disc = add(new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.032, 8, 24), accentMaterial));
          disc.rotation.x = Math.PI / 2.4;
          for (let spoke = 0; spoke < 6; spoke += 1) {
            const bar = add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.012, 0.02), accentMaterial));
            bar.rotation.set(Math.PI / 2.4, 0, 0);
            bar.rotateZ((spoke * Math.PI) / 6);
          }
          break;
        }
        case 'trishula': {
          add(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 8), accentMaterial)).position.y = 0.05;
          for (const side of [-1, 0, 1]) {
            const prong = add(new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.16, 8), accentMaterial));
            prong.position.set(side * 0.075, 0.28, 0);
            prong.rotation.z = -side * 0.22;
          }
          break;
        }
        case 'padma': {
          for (const [ring, [count, radius, tilt]] of [
            [8, 0.13, 0.9],
            [6, 0.07, 0.45],
          ].entries()) {
            for (let petal = 0; petal < (count as number); petal += 1) {
              const leaf = add(new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), accentMaterial));
              leaf.scale.set(0.5, 0.3, 1);
              const angle = (petal / (count as number)) * Math.PI * 2 + ring * 0.35;
              leaf.position.set(
                Math.cos(angle) * (radius as number),
                0.06 + ring * 0.05,
                Math.sin(angle) * (radius as number),
              );
              leaf.rotation.y = -angle;
              leaf.rotation.x = -(tilt as number) * 0.4;
            }
          }
          break;
        }
        case 'bansuri': {
          const flute = add(new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.42, 10), accentMaterial));
          flute.rotation.set(0, 0.4, Math.PI / 2.6);
          flute.position.y = 0.12;
          for (let hole = 0; hole < 4; hole += 1) {
            const dot = add(new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), eyeMaterial));
            dot.position.set(-0.09 + hole * 0.06, 0.145 + hole * 0.024, 0.026);
          }
          break;
        }
        case 'veena': {
          const gourd = add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), accentMaterial));
          gourd.position.set(-0.06, 0.06, 0);
          gourd.scale.set(1, 0.85, 1);
          const neck = add(new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.023, 0.36, 8), accentMaterial));
          neck.position.set(0.06, 0.17, 0);
          neck.rotation.z = -0.5;
          break;
        }
        case 'khanga': {
          const blade = add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, 0.012), accentMaterial));
          blade.position.y = 0.19;
          const tip = add(new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.08, 4), accentMaterial));
          tip.position.y = 0.39;
          const guard = add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.02), accentMaterial));
          guard.position.y = 0.03;
          break;
        }
        case 'vajra': {
          add(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 8), accentMaterial)).position.y = 0.14;
          for (const end of [0.05, 0.23]) {
            const bulb = add(new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), accentMaterial));
            bulb.position.y = end;
            for (let prong = 0; prong < 4; prong += 1) {
              const spike = add(new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.1, 6), accentMaterial));
              const angle = (prong / 4) * Math.PI * 2;
              spike.position.set(
                Math.cos(angle) * 0.038,
                end + (end > 0.14 ? 0.06 : -0.06),
                Math.sin(angle) * 0.038,
              );
              spike.rotation.z = (end > 0.14 ? -1 : 1) * Math.cos(angle) * 0.3;
              spike.rotation.x = (end > 0.14 ? 1 : -1) * Math.sin(angle) * 0.3;
              if (end <= 0.14) spike.rotation.x += Math.PI;
            }
          }
          break;
        }
        case 'jvala': {
          for (const [at, [scale, lift, lean]] of [
            [1, 0.1, 0],
            [0.62, 0.26, 0.3],
            [0.4, 0.36, -0.35],
          ].entries()) {
            const flame = add(new THREE.Mesh(new THREE.ConeGeometry(0.09 * (scale as number), 0.26 * (scale as number), 8), accentMaterial));
            flame.position.set((lean as number) * 0.06, lift as number, at * 0.01);
            flame.rotation.z = -(lean as number) * 0.5;
          }
          break;
        }
      }
      return made;
    };

    bodyMaterial.color.setHex(deity.colour);
    accentMaterial.color.setHex(deity.accent);
    emblemLean.add(buildEmblem(deity));

    return { group: piece, emblem: emblemHolder };
  };

  /**
   * The tokens on the board, by seat.
   *
   * Rebuilt wholesale when the seating changes, because a seat that leaves
   * takes its geometry with it and a seat that arrives needs its own — and
   * both are rare enough that keeping a diff would be more code than it saves.
   */
  const tokens = new Map<string, { group: THREE.Group; emblem: THREE.Group }>();

  const seatTokens = (seats: ReadonlyArray<Seat>): void => {
    for (const token of tokens.values()) {
      scene.remove(token.group);
      token.group.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const material = object.material;
          if (Array.isArray(material)) material.forEach((m) => m.dispose());
          else material.dispose();
        }
      });
    }
    tokens.clear();

    for (const seat of seats) {
      const token = makeToken(seat.deity);
      scene.add(token.group);
      tokens.set(seat.id, token);
    }
  };

  const haloMaterial = new THREE.MeshBasicMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
  });
  const halo = new THREE.Mesh(new THREE.RingGeometry(CELL * 0.5, CELL * 0.58, 48), haloMaterial);
  halo.rotation.x = -Math.PI / 2;
  halo.visible = false;
  scene.add(halo);

  // --- the theme -----------------------------------------------------------

  const faceBrush = faceCanvas.getContext('2d');

  const repaintFace = (): void => {
    if (!faceBrush) return;
    paintBorder(faceBrush, faceCanvas.width, faceCanvas.height, {
      ground: css(palette.cell),
      ink: css(palette.border),
    });
    faceTexture.needsUpdate = true;
  };

  const applyPalette = (): void => {
    scene.background =
      palette.background === null ? null : new THREE.Color(palette.background);
    // The stars are the surround in the dark scheme. In light the board is on a
    // table, not in space, and a field of pale dots on paper is only noise.
    stars.visible = palette.stars;
    webMaterial.color.setHex(palette.thread);
    knotMaterial.color.setHex(palette.thread);
    ambient.intensity = palette.ambient;
    key.intensity = palette.key;
    renderer.toneMappingExposure = palette.exposure;
    // `Scene.environmentIntensity` arrived in r163 and this is three 0.160, so
    // the strength is set per material. Every standard material in the scene,
    // gathered by walking it rather than by keeping a list beside the one that
    // already exists — a second list is a material that gets added and missed.
    scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (material instanceof THREE.MeshStandardMaterial) {
          material.envMapIntensity = palette.envIntensity;
        }
      }
    });
    repaintFace();
    // Snakes and arrows keep their own materials across schemes: a python is
    // not a different colour at night, and the earlier version repainted every
    // one of them from two theme swatches, which is what made thirty distinct
    // creatures into two. Only the emissive is kept in step, because that is
    // what `focus` moves.
    for (const material of linkMaterials) material.emissive.setHex(material.color.getHex());
    // The token's colours belong to the deity, not to the scheme — the point of
    // choosing Durga is that the piece is Durga's red in either theme.
    haloMaterial.color.setHex(palette.halo);
    repaintLabels();
  };
  applyPalette();

  // Orbit rather than a locked camera: a board read at one angle hides the
  // arcs that cross it. Damped, and clamped so the camera cannot drop under
  // the board or spin to a view where the numbers read upside down.
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minPolarAngle = 0.15;
  controls.maxPolarAngle = Math.PI / 2 - 0.08;
  controls.rotateSpeed = 0.6;
  controls.zoomSpeed = 0.7;

  // The win burst. The dots, the fade and the lifetime live in `burst`, on
  // top of the numbers in `motion`; the board only wires it into the frame
  // loop, which has to keep drawing while the celebration is alive.
  const burst = new Burst();
  scene.add(burst.points);

  const clockFrames: Frames = frames(() => {
    const moving = controls.update();
    const celebrating = burst.advance();

    /**
     * Turn the emblem to face whoever is looking.
     *
     * The camera stands nearly overhead on a phone — that is what makes the
     * board fit — and a trishula modelled standing upright is seen end-on from
     * there. Every token looked like a coloured smudge. So the emblem is a
     * standee: it swings about its own axis to face the camera and leans back
     * far enough to be read from above, while the lotus seat underneath stays
     * put and keeps the token's footprint honest.
     */
    for (const token of tokens.values()) {
      token.emblem.rotation.y = Math.atan2(
        camera.position.x - token.group.position.x,
        camera.position.z - token.group.position.z,
      );
    }

    renderer.render(scene, camera);
    // The loop only runs while something is moving. A burst is something
    // moving: without this the celebration would draw one frame and freeze.
    return moving || celebrating;
  }, clock);

  // The listener only asks for a frame. It must never draw one, and it must
  // never call `update` — see `frames`.
  controls.addEventListener('change', clockFrames.draw);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  let lit: THREE.MeshStandardMaterial[] = [];

  return {
    scene,
    camera,
    renderer,
    token: (seatId) => tokens.get(seatId)?.group ?? null,
    draw: clockFrames.draw,

    celebrate(seatId) {
      // A seat that is not at this table still gets a celebration: the win
      // square is where the piece should be, and a missing token must not
      // throw in the middle of a won game.
      const group = tokens.get(seatId)?.group ?? null;
      const origin = group ? group.position : planPosition(WIN_LOKA);
      burst.fire({ x: origin.x, y: origin.y + 0.18, z: origin.z });
      clockFrames.draw();
    },

    focus(plan) {
      for (const material of lit) material.emissiveIntensity = 0;
      lit = [];

      if (plan === null) {
        halo.visible = false;
        return;
      }

      const { x, z } = planPosition(plan);
      halo.position.set(x, 0.012, z);
      halo.visible = true;

      // The jumps this square is an end of, lit. On a board of thirty arcs,
      // "is there a snake here" should be answered by looking at one of them
      // rather than by tracing all of them.
      lit = linkOf.get(plan) ?? [];
      for (const material of lit) material.emissiveIntensity = 0.55;
    },

    planAt(x, y) {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      pointer.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      // One surface, so the square is arithmetic on the hit point rather than
      // whichever of seventy-two meshes was struck. `planAtPoint` is tested
      // over every square and over the ground around them.
      const [hit] = raycaster.intersectObject(board, false);
      return hit ? planAtPoint(hit.point.x, hit.point.z) : null;
    },

    setSeats(seats) {
      seatTokens(seats);
      clockFrames.draw();
    },

    resize(w, h, inset = {}) {
      // The framing itself lives in `framing`, with no WebGL in it, because it
      // is the most-broken code in this app — three defects shipped from it and
      // every one was caught by eye. See that file for the list.
      const frame = frameBoard(
        camera,
        // Not the full arc ceiling. `cornersOf` raises the ceiling at all four
        // corners, but the arcs peak over the middle of the board and are low
        // at the rim, so the box it fits is taller than anything that is
        // actually there. Fitting that phantom pushed the camera back until the
        // board filled barely half the band with empty sky above it. This is
        // the height the corners really carry.
        { width: slabWidth, depth: slabDepth, ceiling: ARC_CEILING * 0.45 },
        { width: w, height: Math.max(1, h) },
        inset,
      );

      controls.target.copy(frame.target);
      controls.minDistance = frame.distance * 0.45;
      controls.maxDistance = frame.distance * 1.6;

      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setSize(w, Math.max(1, h), false);
      clockFrames.draw();
    },

    dispose() {
      burst.dispose();
      clockFrames.stop();
      room.dispose();
      pmrem.dispose();
      controls.removeEventListener('change', clockFrames.draw);
      controls.dispose();
      labelTexture.dispose();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const material = object.material;
          if (Array.isArray(material)) material.forEach((m) => m.dispose());
          else material.dispose();
        }
      });
      renderer.dispose();
    },
  };
};
