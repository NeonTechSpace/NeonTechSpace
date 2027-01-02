// The Fluxerly conductor with the living face of Fluxerly's own site. One small WebGL2 picture stands in for the painted glass: the
// eyes look around and blink, the mouth lights up, and a black hole bends the light behind it over water that sways low in the glass.
// Now and then a spark in the color of one of the camp’s colors leaves the mouth, spirals in and is gone, which runs out over the water as
// a ripple, and a tap drops one in from where it landed. The cap and the bow
// tie move as pictures of their own. Lengths are pixels of the painting's 2048 canvas, y going down, unless a comment says otherwise
//
// It moves only on screen. With animations off or without WebGL2 he is drawn at rest, with the face of mascot.webp

import pack from "../packs/face.pack?url"
import { HOLE_SHEET, PARTS } from "./conductor-parts.js"
import { createDrawn, density, sketch } from "./drawn.js"
import { figureLight, lightUp, PASSES, placeIn, wholeFigureLight } from "./figure-light.js"
import { firelight } from "./light.js"
import { unpack } from "./pack.js"
import { campPictures } from "./packs.js"
import { SWIRL } from "./swirl.js"

// The colors of the sparks: The org’s cyan, violet, pink and the fire’s gold
const AREAS = [{ rgb: "70 227 239" }, { rgb: "190 148 255" }, { rgb: "255 122 192" }, { rgb: "245 185 98" }]

// The pictures that move over the painted conductor
export const LAYERS = ["ending-fan", "ending-fold", "ending-seat", "bow", "bow-under"]

const TAU = Math.PI * 2
const HOLE = { x: 1050, y: 1466.5, radius: 82 }
// The end of the mouth, where a spark leaves it
export const MOUTH = { x: 1136, y: 1296 }
// The hole's own unit of length: its shadow is 2.6 of them wide and no matter circles closer than 3
const UNIT = HOLE.radius / 2.6
// The disk's plane, tilted as painted and seen nearly edge on
const TILT = (11 * Math.PI) / 180
const FLAT = 0.245
const LEAN = Math.sqrt(1 - FLAT * FLAT)
// The far side of the disk rises over the hole, pressed together there so it keeps clear of the mouth
const PRESS = 2.3
// The specks that always fall in, and the lengths a spark is drawn in, which come after them
export const DUST = 10
export const FALLING = DUST + 12

const clamp = (x, from, to) => Math.min(to, Math.max(from, x))
const mix = (from, to, k) => from + (to - from) * k
const smoothstep = (from, to, x) => {
    const t = clamp((x - from) / (to - from), 0, 1)
    return t * t * (3 - 2 * t)
}
const fract = (x) => x - Math.floor(x)
const hash = (n) => fract(Math.sin(n * 12.9898) * 43758.5453)

const specks = Array.from({ length: DUST }, (_, i) => ({
    seed: hash(i + 1),
    speed: 0.07 + 0.05 * hash(i + 17),
    size: 3.4 + 1.6 * hash(i + 31),
    far: 8 + 3 * hash(i + 43),
    color: hash(i + 5) >= 0.6 ? [0.86, 0.78, 1] : [0.6, 0.95, 1],
}))

// Where the light of a point of the disk shows, by its distance from the hole in units and its angle, a quarter turn being the far
// side. The bend of light past a mass after Beloborodov, whose reverse the shader uses
function placeOnDisk(distance, angle) {
    const right = Math.cos(angle)
    const away = FLAT * Math.sin(angle)
    const flat = Math.hypot(right, away)
    const up = away / flat
    const cosine = 1 - (1 + LEAN * Math.sin(angle)) * (1 - 1 / distance)
    let from = (UNIT * distance * Math.sqrt(Math.max(0, 1 - cosine * cosine))) / Math.sqrt(1 - 1 / distance)
    if (up > 0 && from > HOLE.radius) from = HOLE.radius + (from - HOLE.radius) / (1 + PRESS * smoothstep(0, 0.6, up))
    const x = (right / flat) * from
    const y = -up * from
    return [HOLE.x + Math.cos(TILT) * x + Math.sin(TILT) * y, HOLE.y - Math.sin(TILT) * x + Math.cos(TILT) * y]
}

// The first specks are drops the hole tears off the water, from both sides in turn. A drop's way up from the surface beside the hole,
// round it and in, by how far it has come, 0 to 1
const DROPS = 4
function placeOnRise(seed, side, along) {
    const [x, y] = placeOnDisk(6.4 - 3.5 * along, (side < 0 ? Math.PI : 0) - 0.7 + 6.4 * along ** 1.2)
    const caught = smoothstep(0, 0.5, along)
    return [mix(HOLE.x + side * (150 + 110 * seed), x, caught), mix(1508 + 26 * seed - 60 * along, y, caught)]
}

// Seconds after a spark lit the mouth: when it sets off, when it is gone and when all is calm again
const SPARK_FROM = 0.2
const SPARK_GONE = 1.25
// How long he is happy about a tap, in seconds
const JOY = 1.1
export const SPARK_CALM = 3

// How the hole answers a spark of this age: how strongly the disk flares, how far its ring of light has gone out in units, how bright
// that ring is and how much the hole swells
export function gulp(age) {
    const since = age - SPARK_GONE
    if (since <= -0.12 || age >= SPARK_CALM) return [0, 0, 0, 0]
    return [
        smoothstep(-0.12, 0.05, since) * Math.exp(-Math.max(0, since) / 0.55) * smoothstep(SPARK_CALM, 2, age),
        3 + 9 * (1 - (1 - clamp(since / 0.95, 0, 1)) ** 1.7),
        smoothstep(0, 0.08, since) * smoothstep(0.95, 0.25, since),
        0.07 * smoothstep(-0.12, 0.08, since) * smoothstep(0.5, 0.08, since),
    ]
}

// Everything that falls in: where each piece is and was a moment before, which draws it out as it speeds up, and its color and size.
// What isn't there has no size and comes last, so the shader stops at the first of those
export function fallIn(time, age, spark, path, look) {
    specks.forEach(({ seed, speed, size, far, color }, i) => {
        const along = fract(time * speed + seed * 7)
        const at = (share) =>
            i < DROPS
                ? placeOnRise(seed, i % 2 ? 1 : -1, share)
                : placeOnDisk(mix(far, 2.9, share), seed * TAU + share * 7)
        const life = smoothstep(0, 0.15, along) * smoothstep(1, 0.95, along)
        path.set([...at(along ** 2.4), ...at(Math.max(0, along - 0.022) ** 2.4)], i * 4)
        look.set([...color.map((part) => part * life), size * (1 - 0.35 * along ** 2.4)], i * 4)
    })
    const drawnOut = 0.2
    // The further from the mouth it starts, the sooner it sets off and the longer it takes to reach its way round the hole
    const far = smoothstep(0, 500, Math.hypot(spark.x - MOUTH.x, spark.y - MOUTH.y))
    const sets = SPARK_FROM * (1 - far)
    const head = (age - sets) / (SPARK_GONE - sets)
    // From where it starts, round the hole and into it, by how far it has come
    const at = (share) => {
        const along = clamp(share, 0, 1)
        const [x, y] = placeOnDisk(8.6 - 7.2 * along, 0.9 + 9.8 * along ** 1.3)
        const caught = smoothstep(0, mix(0.26, 0.55, far), along)
        return [mix(spark.x, x, caught), mix(spark.y, y, caught)]
    }
    for (let i = DUST; i < FALLING; i++) {
        const tail = (i - DUST) / (FALLING - DUST)
        const near = head - drawnOut * tail
        const shown = near > 0 && head - drawnOut < 1
        const bright = shown ? 1.2 * (1 - tail) * smoothstep(1, 0.9, near) : 0
        path.set([...at(near), ...at(near - drawnOut / (FALLING - DUST))], i * 4)
        // Paler at its head than along its tail
        look.set(
            [
                ...spark.color.map((part) => mix(1, (part / 255) ** 1.5, 0.75 + 0.25 * tail) * bright),
                shown ? 10 - 6 * tail : 0,
            ],
            i * 4,
        )
    }
}

const VERTEX = `#version 300 es
out vec2 vUv;
void main() {
    vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0;
    vUv = vec2(corner.x, 1.0 - corner.y);
    gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`

const FRAGMENT = `#version 300 es
precision highp float;
${Object.entries(PARTS)
    .map(([name, box]) => `uniform sampler2D ${name}Map;\nconst vec4 ${name}Box = vec4(${box.join()});`)
    .join("\n")}
uniform float uTime, uGlow, uBlink;
uniform vec2 uGaze, uView, uCharge;
uniform vec3 uSpark;
// Each eye's place and size, and each brow's and crescent's place and turn
uniform vec4 uEyes[2], uBrows[2], uCheeks[2];
uniform vec4 uPath[${FALLING}], uLook[${FALLING}], uGulp;
// How far each wave of the water has drifted, and how far the water leans
uniform vec4 uTide;
uniform float uChop;
in vec2 vUv;
out vec4 shown;

const vec2 hole = vec2(${HOLE.x}, ${HOLE.y});
const float horizon = float(${HOLE.radius});
const mat2 upright = mat2(${Math.cos(TILT)}, ${Math.sin(TILT)}, ${-Math.sin(TILT)}, ${Math.cos(TILT)});
// Where the parts hinge, left and right, and where the picture of a pair splits
const vec2 eyeMiddle[2] = vec2[2](vec2(761.5, 1080.5), vec2(1268.5, 1056.5));
const vec2 browMiddle[2] = vec2[2](vec2(761, 930), vec2(1269, 909));
const vec2 cheekMiddle[2] = vec2[2](vec2(684, 1271), vec2(1364, 1271));
const vec3 cyan = vec3(0.36, 0.92, 1.0);
const vec3 violet = vec3(0.62, 0.42, 1.0);
// The hole's low light on the water, and the shadow the cap and the bow tie throw on the glass
const vec3 sun = vec3(1.0, 0.77, 0.42);
const vec3 shadowTone = vec3(0.031, 0.02, 0.141);
const float tau = ${TAU};

mat2 turn(vec2 way) {
    return mat2(way.x, -way.y, way.y, way.x);
}
mat2 turn(float angle) {
    return turn(vec2(cos(angle), sin(angle)));
}
float wave(float x) {
    return 0.5 + 0.5 * sin(x);
}
vec4 over(vec4 under, vec4 top) {
    return top + under * (1.0 - top.a);
}

vec4 part(sampler2D map, vec4 box, vec2 at, float bias) {
    vec2 uv = (at - box.xy) / box.zw;
    vec2 inside = step(vec2(0.0), uv) * step(uv, vec2(1.0));
    return texture(map, uv, bias) * inside.x * inside.y;
}
// A little room around the box keeps the neighbors' texture steps whole along its edge
bool near(vec4 box, vec2 at) {
    vec2 room = box.zw * 0.5;
    return all(lessThan(abs(at - box.xy - room), room + 6.0));
}
// One of a pair that shares a picture
vec4 oneOf(sampler2D map, vec4 box, vec2 at, float split, float side) {
    return near(box, at) ? part(map, box, at, -0.25) * step(0.0, (at.x - split) * side) : vec4(0.0);
}

// The painted shade and light that make a part round. They are read where the part itself is read, so they turn and move with it
vec4 rounded(vec4 piece, vec2 at) {
    vec4 shade = part(volumeMap, volumeBox, at, -0.25);
    piece.rgb = piece.rgb * (1.0 - shade.a) + shade.rgb * piece.a;
    piece.rgb += part(reliefMap, reliefBox, at, -0.25).rgb * (piece.a - piece.rgb);
    return piece;
}
// A part out of focus: the light it throws behind it. It hangs in open space, where nothing can catch a shadow
vec4 haze(sampler2D map, vec4 box, vec2 at) {
    vec2 room = box.zw * 0.5;
    vec2 past = max(vec2(0.0), abs(at - box.xy - room) - room);
    float fades = max(0.0, 1.0 - length(past) / 36.0);
    if (fades == 0.0) return vec4(0.0);
    vec4 sum = vec4(0.0);
    sum += texture(map, (at + vec2(9.0, 4.0) - box.xy) / box.zw, 3.6);
    sum += texture(map, (at + vec2(-4.0, 9.0) - box.xy) / box.zw, 3.6);
    sum += texture(map, (at + vec2(-9.0, -4.0) - box.xy) / box.zw, 3.6);
    sum += texture(map, (at + vec2(4.0, -9.0) - box.xy) / box.zw, 3.6);
    return sum * 0.25 * fades * fades;
}
vec3 glowing(vec3 color, sampler2D map, vec4 box, vec2 at, float there, float shine) {
    return color + haze(map, box, at).rgb * shine * there * (1.0 - color);
}

// One wave of the water: its row in the picture, where that row starts on the canvas and how far it has drifted. Above it is nothing,
// and below what is painted its last line goes on. It never reads close to another row, which would show in it
vec4 water(vec2 at, float row, float top, float drift) {
    float down = at.y - top;
    return texture(waterMap, vec2((at.x - drift) / 1024.0, (row * 192.0 + clamp(down, 10.0, 176.0)) / 576.0), -0.25) * smoothstep(8.0, 14.0, down);
}

// One part of the hole from its sheet
vec4 ofHole(vec2 p, vec4 at, vec4 box) {
    vec2 uv = (p - box.xy) / box.zw;
    vec2 inside = step(vec2(0.0), uv) * step(uv, vec2(1.0));
    return texture(holeMap, (at.xy + uv * at.zw) / holeBox.zw, -0.25) * inside.x * inside.y;
}
${Object.entries(HOLE_SHEET)
    .map(([name, { at, box }]) => `const vec4 ${name}At = vec4(${at.join()}), ${name}Box = vec4(${box.join()});`)
    .join("\n")}

vec3 falling(vec2 p, int from, int to, float fade) {
    vec3 light = vec3(0.0);
    for (int i = from; i < to && uLook[i].w > 0.0; i++) {
        vec2 back = uPath[i].zw - uPath[i].xy;
        vec2 apart = p - uPath[i].xy;
        float along = clamp(dot(apart, back) / max(dot(back, back), 0.01), 0.0, 1.0);
        float size = uLook[i].w;
        light = max(light, uLook[i].rgb * smoothstep(size, size * 0.2, length(apart - back * along)) * (1.0 - fade * along));
    }
    return light * 1.1;
}

${SWIRL}
void main() {
    float pixel = fwidth(vUv.x) * glassBox.z / horizon;
    vec4 cover = texture(glassMap, vUv);
    float glass = cover.a;
    if (glass <= 0.0) {
        shown = vec4(0.0);
        return;
    }
    vec2 p = glassBox.xy + vUv * glassBox.zw;
    float t = uTime;
    vec2 fromHole = p - hole;
    float radius = max(length(fromHole), 1.0);
    vec2 outward = fromHole / radius;

    // Space falls in: the sky near the hole streams toward it and winds around it, as two copies half a cycle apart, each fading out
    // before it would have come too far. Its light bends round the mass, which draws the stars beside the hole out into arcs. The
    // viewer's place moves the depths against each other, far space the most
    float pull = smoothstep(330.0, 95.0, radius);
    vec2 window = uView * vec2(-13.0, -9.0);
    vec2 bend = -outward * pull * 7000.0 / max(radius, horizon);
    vec2 cycle = fract(t / 7.0 + vec2(0.0, 0.5)) - 0.5;
    vec2 farA = hole + turn(cycle.x * 0.95 * pull) * (fromHole + outward * 74.0 * pull * cycle.x) + bend + window;
    vec2 farB = hole + turn(cycle.y * 0.95 * pull) * (fromHole + outward * 74.0 * pull * cycle.y) + bend + window;
    vec4 color = part(farMap, farBox, farA, -0.25);
    if (pull > 0.0) color = mix(color, part(farMap, farBox, farB, -0.25), abs(2.0 * cycle.x));

    // Stars breathe: what stands out from its surroundings gets brighter and dimmer on its own beat
    vec3 around = part(farMap, farBox, p + bend + window, 3.5).rgb;
    float star = smoothstep(0.08, 0.34, max(max(color.r, color.g), color.b) - max(max(around.r, around.g), around.b));
    float beat = fract(sin(dot(floor(p / 40.0), vec2(7.0, 113.0)) * 12.9898) * 43758.5453);
    color.rgb *= mix(1.0, 0.82 + 0.5 * sin(t * (0.8 + 1.8 * beat) + beat * tau), star);

    // The galaxy's soft light turns slowly around the middle of the glass
    vec2 middle = mistBox.xy + mistBox.zw * 0.5;
    vec2 mistAt = turn(t * tau / 90.0) * (p + bend * 0.6 + uView * vec2(-7.0, -5.0) - middle) + middle;
    color = over(color, part(mistMap, mistBox, mistAt, 0.0) * 0.5);

    // Upright with the disk's plane, and swelling a little as the hole swallows
    vec2 level = upright * fromHole;
    float from = radius / (1.0 + uGulp.w);
    float up = -level.y / radius;

    // The black hole and all its light lie below this line, so most of the glass skips it
    if (p.y > 1310.0) {
        // The water behind the hole. It leans around the middle of the glass, and the ripple of a swallowed spark lifts it
        vec2 afloat = p;
        afloat.y -= (p.x - 1033.0) * uTide.w + (1.7 + 7.0 * uChop) * sin(p.x * 0.017 + t * 1.1) + 1.2 * sin(t * 0.8);
        float rippleAt = abs(fromHole.x) - uGulp.y * ${UNIT};
        afloat.y -= 6.0 * uGulp.z * cos(rippleAt * 0.055) * exp(-rippleAt * rippleAt / 7000.0);
        // The hole pulls at it: Its surface climbs into the hole from both sides and winds around it on the way, ripples run inward, and
        // its light bends around the hole as the sky's does
        float away = fromHole.x / 135.0;
        float climb = exp(-away * away);
        float drawnIn = exp(-0.45 * away * away);
        float inward = drawnIn * (3.4 * sin(abs(fromHole.x) * 0.075 + t * 3.1) + 1.6 * sin(abs(fromHole.x) * 0.14 + t * 4.7));
        vec2 behind = hole + turn(-0.3 * climb * smoothstep(300.0, 90.0, radius)) * fromHole + (afloat - p) + bend * vec2(0.55, 0.12);
        behind.y += climb * 74.0 + inward;
        color = over(color, water(behind - uView * vec2(8.0, 4.0), 0.0, 1462.0, uTide.x));
        color = over(color, water(behind - uView * vec2(4.0, 2.0), 1.0, 1493.0, uTide.y));

        float x = fromHole.x;
        // A soft light in the air behind it, and its mirror in the water, which the ripples break
        color.rgb += ofHole(p, haloAt, haloBox).rgb * (0.45 + 0.35 * uGulp.x) * (1.0 - color.rgb);
        vec2 broken = vec2(3.0 * sin(p.y * 0.19 + t * 1.3) + 1.6 * sin(p.y * 0.41 - t * 2.0), afloat.y - p.y);
        color = over(color, ofHole(p + broken, mirrorAt, mirrorBox) * 0.8);

        // The disk turns as one, and the ring of light a swallowed spark leaves runs out over it
        vec2 plane = vec2(level.x, level.y / ${FLAT}) / (1.0 + 0.4 * uGulp.w);
        float orbit = length(plane) / ${UNIT};
        vec2 spun = turn(t * 0.42) * plane;
        vec2 inDisk = (spun / diskBox.zw + 0.5) * diskAt.zw / holeBox.zw;
        // Its steps are those of the flat picture, or the two ends of the turn would show as a line
        vec4 disk = textureGrad(holeMap, inDisk, dFdx(plane) / diskBox.zw * diskAt.zw / holeBox.zw, dFdy(plane) / diskBox.zw * diskAt.zw / holeBox.zw * 0.6) * step(length(plane), 228.0);
        float ripple = (orbit - uGulp.y) / 0.75;
        disk.rgb = min(disk.rgb * (1.0 + 0.45 * uGulp.x * smoothstep(7.5, 3.0, orbit)), vec3(disk.a));
        disk.rgb += mix(vec3(0.66, 0.92, 1.0), uSpark, 0.6) * exp(-ripple * ripple) * uGulp.z * 0.7 * (disk.a - disk.rgb);
        color = over(color, disk);
        color = over(color, ofHole(p, lensAt, lensBox));
        // The ribbon on the right and the water on the left run into the hole. Their free ends ripple, and light runs along them toward it
        vec4 ribbon = ofHole(p + vec2(0.0, smoothstep(150.0, 400.0, x) * (5.0 * sin(x * 0.021 + t * 1.5) + 2.0 * sin(x * 0.05 + t * 2.4))), violetAt, violetBox);
        float pulled = wave(x * 0.034 + t * 3.1 + 2.0 * sin(fromHole.y * 0.05 + t * 0.6));
        ribbon.rgb = min(ribbon.rgb * (0.88 + 0.3 * pulled * pulled), vec3(ribbon.a));
        color = over(color, ribbon);
        vec4 ball = ofHole(p, ballAt, ballBox);
        color = over(color, ball);
        // Inside, everything still falls: the same spirals as in the large hole over the lake. The painted edge stays around them
        float within = ball.a * smoothstep(81.0, 75.0, radius);
        color.rgb = mix(color.rgb, swirl(level / 82.0, t * 0.2 + 3.0, pixel, 0.0) * 1.15, within);
        color.rgb += falling(p, 0, ${DUST}, 0.8) * (1.0 - within);
        vec4 flow = ofHole(p + vec2(0.0, smoothstep(120.0, 420.0, -x) * (7.0 * sin(x * 0.017 + t * 1.25) + 2.6 * sin(x * 0.043 + t * 2.1))), flowAt, flowBox);
        float run = wave(x * 0.021 - t * 2.1 + 1.8 * sin(fromHole.y * 0.024 + t * 0.47));
        flow.rgb = min(flow.rgb * (0.86 + 0.34 * run * run), vec3(flow.a));
        color = over(color, flow);

        // The nearest wave passes in front of it, and its light glitters there as a low sun's does
        // It is drawn up toward the hole and closer together there
        vec2 drawn = afloat + vec2(uView.x * 3.0 + x * 0.35 * climb, climb * (27.0 + 4.0 * sin(t * 1.7)) + 0.6 * inward);
        vec4 nearest = water(drawn, 2.0, 1544.0, uTide.z);
        color = over(color, nearest);
        float glitter = sin(p.y * 0.52 + 2.4 * sin(p.x * 0.031 + t * 0.8) - t * 1.3) * sin(p.x * 0.043 - t * 0.9 + 1.7 * sin(p.y * 0.21 + t * 0.6));
        float path = exp(-x * x / (2600.0 + 190.0 * max(p.y - 1540.0, 0.0)));
        color.rgb += sun * nearest.a * path * smoothstep(0.25, 0.95, glitter) * (0.55 + 0.6 * uGulp.x);
    }

    // All that lies deep in a box: its walls stand around it
    color = over(color, part(roomMap, roomBox, p + uView * vec2(2.0, 1.5), 0.0));
    color.rgb += part(edgeMap, edgeBox, p + uView * vec2(2.0, 1.5), 0.0).rgb * (1.0 - color.rgb);

    // The face hangs in front of them, and each part throws its own light around itself, wherever it goes. Who looks from
    // another side sees them apart
    vec2 tilt = vec2(0.9989, 0.0473);
    float lids = smoothstep(0.95, 0.3, uBlink);
    vec2 pair = p.x - 1014.0 > 0.0 ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 eyePlace = uEyes[0] * pair.y + uEyes[1] * pair.x;
    vec2 eyeAt = eyeMiddle[0] * pair.y + eyeMiddle[1] * pair.x;
    color.rgb = glowing(color.rgb, eyesMap, eyesBox, eyeAt + (p - eyeAt - eyePlace.xy) / eyePlace.zw, lids, 0.34);
    color.rgb = glowing(color.rgb, browsMap, browsBox, p - uBrows[0].xy * pair.y - uBrows[1].xy * pair.x, 1.0, 0.1);
    color.rgb = glowing(color.rgb, crescentsMap, crescentsBox, p - uCheeks[0].xy * pair.y - uCheeks[1].xy * pair.x, 1.0, 0.12);
    color.rgb = glowing(color.rgb, wavesMap, wavesBox, p, 1.0, 0.2);

    // The eyes, the brows and the crescents, left and right
    vec2 cloud = vec2(1.6 * sin(p.y * 0.09 + t * 0.8), 2.3 * sin(p.x * 0.05 + t * 1.05));
    ${[0, 1]
        .map(
            // Written out twice, since some drivers read pictures badly inside a loop
            (i) => `{
        const int i = ${i};
        float right = float(i);
        float side = right * 2.0 - 1.0;

        vec2 local = turn(vec2(tilt.x, -tilt.y)) * (p - eyeMiddle[i] - uEyes[i].xy);
        vec2 at = eyeMiddle[i] + turn(tilt) * ((local - vec2(0.0, uBlink * 14.0)) / uEyes[i].zw);
        if (near(eyesBox, at)) {
            // An eye is a ball of glass: what is in it turns with the look while its edge stays, and the water in it never quite rests
            vec2 ball = (at - eyeMiddle[i]) / vec2(64.0, 88.0);
            float round_ = max(0.0, 1.0 - dot(ball, ball));
            float low = smoothstep(-12.0, 30.0, at.y - eyeMiddle[i].y) * round_;
            vec2 turned = at - uGaze * vec2(13.0, 9.0) * round_;
            turned.y -= low * (3.0 * sin(ball.x * 3.4 + t * 1.6 + right * 2.0) + ball.x * uTide.w * 90.0);
            vec4 eye = rounded(oneOf(eyesMap, eyesBox, turned, 1014.0, side), at);
            vec2 glint = eyeMiddle[i] + vec2(-24.0, -34.0) + uGaze * vec2(26.0, 20.0);
            eye.rgb += eye.a * smoothstep(40.0, 6.0, length(at - glint)) * 0.2;
            // Two curved lids close over it, and the last sliver goes dark
            float bow = clamp(local.x / 72.0, -1.6, 1.6);
            bow *= bow;
            float upper = mix(-185.0, 50.0, uBlink) + 22.0 * bow * (0.3 + 0.7 * uBlink);
            float lower = mix(165.0, 50.0, pow(uBlink, 1.4)) - 10.0 * bow * uBlink;
            float soft = mix(18.0, 8.0, uBlink);
            float open = smoothstep(upper - soft, upper + soft, local.y) * smoothstep(lower + soft, lower - soft, local.y);
            color = over(color, eye * mix(1.0, open * smoothstep(1.0, 0.86, uBlink), smoothstep(0.0, 0.08, uBlink)));
        }

        // The brows are clouds, whose edges drift
        at = browMiddle[i] + turn(uBrows[i].zw) * (p - browMiddle[i] - uBrows[i].xy) + cloud;
        color = over(color, rounded(oneOf(browsMap, browsBox, at, 1014.0, side), at - cloud));

        // The crescents rock as small moons, and a glint crosses their facets now and then
        at = cheekMiddle[i] + turn(uCheeks[i].zw) * (p - cheekMiddle[i] - uCheeks[i].xy);
        vec4 cheek = rounded(oneOf(crescentsMap, crescentsBox, at, 1024.0, side), at);
        float glare = dot(at - cheekMiddle[i], vec2(-0.7 * side, 0.7)) / 56.0 - fract(t / (6.5 + 1.6 * right) + 0.4 * right) * 9.0 + 3.0;
        color = over(color, vec4(cheek.rgb * (1.0 + 0.8 * exp(-glare * glare * 5.0)), cheek.a));
    }`,
        )
        .join("\n    ")}

    // The mouth: light strikes, runs through its two strokes from left to right, the lower one a moment later, holds and sinks back
    if (near(wavesBox, p)) {
        float late = smoothstep(1187.0, 1207.0, p.y);
        float front = (p.x - 878.0) / 270.0 - (uCharge.x - 0.05 * late) * 1.32 + 0.04;
        float strike = 1.0 - smoothstep(0.0, 0.62, uCharge.x);
        float edge = exp(-front * front / 0.02) * (1.0 - smoothstep(0.82, 1.0, uCharge.x));
        float lit = max(smoothstep(0.18, -0.14, front), strike * (0.42 - 0.08 * late));
        float halo = part(lightMap, lightBox, p, 0.0).a * smoothstep(1.0, 0.55, length((p - vec2(1013.0, 1198.0)) / vec2(180.0, 155.0)));
        color.rgb += mix(cyan, vec3(0.72, 0.98, 1.0), strike * 0.38 * uCharge.y) * halo *
            (uGlow * 0.65 + 0.07 + 0.04 * sin(t * 0.85) + (lit * 1.08 + edge * 0.55) * uCharge.y);
        vec4 stroke = rounded(part(wavesMap, wavesBox, p, -0.25), p);
        stroke.rgb *= 1.0 + lit * uCharge.y * (0.95 + 1.25 * smoothstep(0.5, 0.92, stroke.r / max(stroke.a, 0.01)));
        stroke.rgb += mix(vec3(0.52, 0.94, 1.0), vec3(0.84, 0.99, 1.0), strike * 0.55) * stroke.a * (edge * 0.62 + strike * 0.24) * uCharge.y;
        color = over(color, stroke);
    }

    // A spark crosses in front of the face, and behind the hole
    color.rgb += falling(p, ${DUST}, ${FALLING}, 0.0) * max(step(up, 0.0), smoothstep(horizon - 4.0, horizon + 2.0, from));

    // The light on the glass moves against everything behind it, and a gleam crosses it now and then
    vec4 sheen = part(sheenMap, sheenBox, p + uView * vec2(7.0, 5.0), 0.0);
    float gleam = dot(vUv - 0.5, vec2(0.74, 0.5)) - fract(t / 11.0) * 3.4 + 2.2;
    color.rgb += sheen.rgb * (1.0 + 1.5 * exp(-gleam * gleam * 40.0)) * (1.0 - color.rgb);
    color.rgb = mix(color.rgb, shadowTone, cover.r / glass);
    shown = color * glass;
}`

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve))

// The glass as a WebGL2 picture in its slot, or null without WebGL2. load() rejects if anything is missing or it was released
function createFace(slot, onLost) {
    const canvas = document.createElement("canvas")
    const gl = canvas.getContext("webgl2", { antialias: false, depth: false })
    if (!gl) return null
    canvas.style.cssText = "display:block;width:100%;height:100%"
    canvas.addEventListener("webglcontextlost", onLost)
    const program = gl.createProgram()
    const uniforms = {}
    let size = [1, 1]
    let finest = 2
    const watching = new ResizeObserver(([{ contentRect }]) => (size = [contentRect.width, contentRect.height]))
    watching.observe(slot)

    return {
        canvas,
        async load(files) {
            for (const [type, source] of [
                [gl.VERTEX_SHADER, VERTEX],
                [gl.FRAGMENT_SHADER, FRAGMENT],
            ]) {
                const shader = gl.createShader(type)
                gl.shaderSource(shader, source)
                gl.compileShader(shader)
                gl.attachShader(program, shader)
            }
            gl.linkProgram(program)
            const bitmaps = await files.then((found) =>
                Promise.all(
                    Object.keys(PARTS).map((name) =>
                        createImageBitmap(found.get(name), {
                            premultiplyAlpha: "premultiply",
                            colorSpaceConversion: "none",
                        }),
                    ),
                ),
            )
            // Asking for the program before the driver has built it would hold the page up
            const parallel = gl.getExtension("KHR_parallel_shader_compile")
            while (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) await nextFrame()
            if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("The face's shader did not build")
            gl.useProgram(program)
            for (const [unit, name] of Object.keys(PARTS).entries()) {
                gl.activeTexture(gl.TEXTURE0 + unit)
                gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmaps[unit])
                gl.generateMipmap(gl.TEXTURE_2D)
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, name === "water" ? gl.REPEAT : gl.CLAMP_TO_EDGE)
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
                gl.uniform1i(gl.getUniformLocation(program, `${name}Map`), unit)
                bitmaps[unit].close()
                await nextFrame()
            }
            const setters = {
                [gl.FLOAT]: "uniform1fv",
                [gl.FLOAT_VEC2]: "uniform2fv",
                [gl.FLOAT_VEC3]: "uniform3fv",
                [gl.FLOAT_VEC4]: "uniform4fv",
            }
            for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
                const { name, type } = gl.getActiveUniform(program, i)
                const place = gl.getUniformLocation(program, name)
                if (setters[type]) uniforms[name.replace("[0]", "")] = (values) => gl[setters[type]](place, values)
            }
        },
        // A machine that can't keep up draws a quarter of the pixels
        coarser: () => (finest = 1),
        draw(values) {
            // Sharper where somebody has zoomed in
            const detail = finest === 1 ? 1 : Math.min(Math.max(finest, density()), 1600 / Math.max(...size, 1))
            const [width, height] = size.map((length) => Math.max(1, Math.round(length * detail)))
            if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height })
            gl.viewport(0, 0, width, height)
            for (const name in values) uniforms[name](values[name])
            gl.drawArrays(gl.TRIANGLES, 0, 3)
        },
        release() {
            watching.disconnect()
            canvas.removeEventListener("webglcontextlost", onLost)
            canvas.remove()
            gl.getExtension("WEBGL_lose_context")?.loseContext()
        },
    }
}

const between = (from, to) => mix(from, to, Math.random())

// What the face, the cap and the bow tie do by themselves: blinks, glances, a brow lifted now and then, crescents that rock, a cap
// that fills with the breath and a bow tie that wiggles. Shares are of a picture's size, turns are radians, times are seconds
function createLife() {
    let last = 0
    let blinkAt = -9
    let twice = false
    let nextBlink = between(3.4, 7.5)
    let bowAt = -9
    let nextBow = between(4.3, 5.9)
    let browAt = -9
    let lifting = 0
    let nextBrow = 4
    let nextLook = 1.5
    let wander = [0, 0]
    const speed = [0, 0]
    const air = { breath: 0, charge: 0, fold: 0, fan: 0 }
    const pose = {
        eyes: new Float32Array(8),
        brows: new Float32Array(8),
        cheeks: new Float32Array(8),
        gaze: [0, 0],
        blink: 0,
        cap: [1, 1, 0],
        fold: [1, 1, 0],
        fan: [1, 1, 0],
        bow: [1, 1, 0],
    }
    // How open the eyes are, 0 to 1: they close quickly and open a little slower
    const lids = (age) => {
        if (age <= 0 || age >= 0.28) return 1
        return age < 0.12 ? 1 - Math.min(1, age / 0.07) ** 2 : 1 - (1 - (age - 0.12) / 0.16) ** 2
    }
    const blink = (at) => {
        // A quick second tap doesn't tear the lids open again
        if (at - blinkAt < 0.28) return
        blinkAt = at
        twice = false
    }

    return {
        pose,
        blink,
        // gaze is where it looks, each from -1 to 1, or null to look around by itself. The rest go from 0 to 1, but the spark's age
        update(t, { gaze, attention, joy, breath, charge, sparkAge }) {
            const step = t - last
            last = t

            // Nothing else starts while a spark strikes
            const quiet = sparkAge > 0.6
            if (t >= nextBlink && quiet) {
                blink(t)
                twice = Math.random() < 0.22
                nextBlink = t + between(3.4, 7.5)
            }
            if (t >= nextBow && quiet) {
                bowAt = t
                nextBow = t + between(4.3, 5.9)
            }
            if (t >= nextBrow) {
                browAt = t
                lifting = Math.floor(Math.random() * 3)
                nextBrow = t + between(5, 11)
            }
            // Mostly near the middle, sometimes well to one side, which often brings a blink
            if (t >= nextLook) {
                const far = Math.random() < 0.3
                const reach = far ? 1 : 0.6
                wander = [between(-reach, reach), between(-reach, reach) * 0.7]
                nextLook = t + between(1.1, 4.2)
                if (far && Math.random() < 0.4 && t - blinkAt > 1) blink(t)
            }
            const age = t - blinkAt
            const dip = 1 - (twice ? Math.min(lids(age), lids(age - 0.34)) : lids(age))
            pose.blink = dip

            // The exact step of a spring that settles in about a third of a second, so a long frame lands where many short ones would
            const decay = Math.exp(-step * 13)
            const target = gaze ?? wander
            for (const i of [0, 1]) {
                const away = pose.gaze[i] - target[i]
                const pull = (speed[i] + 13 * away) * step
                pose.gaze[i] = target[i] + (away + pull) * decay
                speed[i] = (speed[i] - 13 * pull) * decay
            }
            const [x, y] = pose.gaze

            const since = (t - browAt) / 1.1
            const lifted = since < 1 ? Math.sin(Math.PI * Math.min(1, since * 1.15)) ** 2 : 0
            const squash = smoothstep(0, 0.85, dip)
            for (const i of [0, 1]) {
                const side = i ? -1 : 1
                const swell = 0.012 * Math.sin((TAU * t) / (6.1 + i * 1.3) + i * 2)
                const wide = 1 + swell + 0.035 * attention - 0.02 * x * Math.abs(x) * side
                const tall = 1 - swell * 0.6 + 0.04 * attention - 0.2 * joy
                pose.eyes.set([x * 22, y * 15.8, wide * (1 + 0.055 * squash), tall * (1 - 0.28 * squash)], i * 4)

                const sway = Math.sin((TAU * t) / (7.3 + i * 2.1) + i * 1.7)
                const alone = lifting === 2 || lifting === i ? lifted : 0
                const drift = 1.8 * Math.sin((TAU * t) / (5.3 + i))
                const browTurn = alone * 0.075 * side + sway * 0.018 + x * 0.016
                const browY = -alone * 15 - attention * 8 - joy * 6 + dip * 7 + y * 3 + drift
                pose.brows.set([x * 5 + sway * 3, browY, Math.cos(browTurn), -Math.sin(browTurn)], i * 4)

                const rock = 0.07 * Math.sin((TAU * t) / (8.7 + i * 2.3) + i * 3)
                const cheekX = Math.cos((TAU * t) / (11 + i * 3)) * 3 * side + x * 3
                const cheekY = Math.sin((TAU * t) / (6.7 + i * 1.4) + i) * 4 - attention * 3 - joy * 10 + y * 2
                pose.cheeks.set([cheekX, cheekY, Math.cos(rock), -Math.sin(rock)], i * 4)
            }

            // The cap fills after the breath and the mouth's light, and its fold and fan after the cap. It only ever grows, so the
            // painted cap never shows behind it
            const follow = (name, to, lag) => (air[name] += (to - air[name]) * (1 - Math.exp(-step / lag)))
            follow("breath", breath, 0.4)
            follow("charge", charge, 0.4)
            const filled = Math.max(air.breath, air.charge)
            follow("fold", filled, 0.6)
            follow("fan", filled, 0.9)
            pose.cap = [
                1 + 0.007 * air.breath + 0.005 * air.charge,
                1 + 0.018 * air.breath + 0.014 * air.charge,
                x * 0.004,
            ]
            pose.fold = [1 + 0.006 * air.fold, 1 + 0.018 * air.fold, 0]
            pose.fan = [1 + 0.012 * air.fan, 1 + 0.04 * air.fan, 0]

            // A few small swings from its knot that start softly and die away
            const swung = clamp((t - bowAt) / 1.6, 0, 1)
            const swing = Math.sin((TAU * swung * 1.6) / 0.5) * smoothstep(0, 0.25, swung * 1.6) * (1 - swung) ** 2
            const grown = 1 + 0.015 * Math.sin(Math.PI * swung) ** 2
            pose.bow = [grown, grown, 0.065 * swing]
        },
    }
}

/** All pictures of the face by their names */
const filesOf = async () => {
    const files = new Map()
    // The camp shows before his face lives, so it has the line for itself first
    await campPictures().loaded.catch(() => {})
    await unpack(pack, (name, file) => files.set(name, file))
    return files
}
const picture = async (file) => {
    const image = await createImageBitmap(file)
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height })
    canvas.getContext("2d").drawImage(image, 0, 0)
    image.close()
    return canvas
}

// His box on the artboard, as src/styles/camp.css places it, and the light on him in it
const LIGHT = placeIn("conductor", [849.8, 721.8, 608.5, 873.2])

// The parts of him that move by themselves, and where the paint of each one is, in shares of his box
const CLOTH = {
    fan: [0.25, 0, 0.71, 0.3],
    fold: [0.02, 0.05, 0.95, 0.31],
    seat: [0.02, 0.07, 0.95, 0.4],
    bow: [0.19, 0.88, 0.6, 0.12],
}
/**
 * The light of the fire fell on him as he was painted, with his cap and his bow tie at rest. Laid over him as one, it would stay there while they
 * move, like a second bow tie behind the first. So each of them takes the light that falls on it along, and the rest of him gets what is left.
 * All of it is made once for each step of the fire
 */
function createClothLight(cloth, lights) {
    const made = new Map()
    const [x, y, w, h] = LIGHT
    const { width, height } = cloth.bow
    const painted = (kind, step) => lights.get(`conductor-${kind}@${step}`)
    /** The light on the rest of him, as large as it was painted */
    const onBody = (kind, step) => {
        const light = painted(kind, step)
        const him = (pen, image, [dx, dy] = [0, 0]) =>
            pen.drawImage(
                image,
                (-x / w) * light.width + dx,
                (-y / h) * light.height + dy,
                light.width / w,
                light.height / h,
            )
        const around = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => [Math.cos((i * Math.PI) / 6), Math.sin((i * Math.PI) / 6)])
        const without = sketch(light.width, light.height, (pen) => {
            pen.drawImage(light, 0, 0)
            pen.globalCompositeOperation = "destination-out"
            // With its soft edge
            for (const way of [[0, 0], ...around]) him(pen, cloth.bow, way)
        })
        return sketch(light.width, light.height, (pen) => {
            pen.drawImage(without, 0, 0)
            // Behind the bow tie what lies beside it goes on, for when that swings aside
            pen.globalCompositeOperation = "destination-over"
            const far = light.width / 365
            for (const length of [2, 4, 7, 10, 14, 19])
                for (const [dx, dy] of around) pen.drawImage(without, dx * length * far, dy * length * far)
            pen.globalCompositeOperation = "destination-in"
            him(pen, cloth.body)
        })
    }
    /** One of his parts with the light on it, as it was painted there */
    const onPart = (name, step) => {
        const [left, top, wide, high] = CLOTH[name]
        return sketch(Math.round(wide * width), Math.round(high * height), (pen) => {
            pen.translate(-left * width, -top * height)
            pen.drawImage(cloth[name], 0, 0)
            for (const [kind, blend] of PASSES) {
                pen.globalCompositeOperation = blend
                pen.drawImage(painted(kind, step), x * width, y * height, w * width, h * height)
            }
            pen.globalCompositeOperation = "destination-in"
            pen.drawImage(cloth[name], 0, 0)
        })
    }
    return (step) => {
        if (!made.has(step))
            made.set(step, {
                ...Object.fromEntries(Object.keys(CLOTH).map((name) => [name, onPart(name, step)])),
                shade: onBody("shade", step),
                light: onBody("light", step),
            })
        return made.get(step)
    }
}

/** Draws him at rest, in the light of the fire. The living one stands in front of it */
function createResting(conductor, mascot) {
    const drawn = createDrawn(conductor, [0.02, 0.02, 0.02, 0.02])
    let lights = null
    conductor.append(drawn.canvas)
    const draw = () => {
        const began = lights && drawn.begin()
        if (!began) return false
        const { pen, width, height } = began
        pen.drawImage(mascot, 0, 0, width, height)
        const [x, y, w, h] = LIGHT
        lightUp(pen, lights, "conductor", [x * width, y * height, w * width, h * height])
        if (!conductor.hasAttribute("data-drawn")) {
            conductor.toggleAttribute("data-drawn", true)
            conductor.dispatchEvent(new CustomEvent("drawn", { bubbles: true }))
        }
        return true
    }
    Promise.all([figureLight(), mascot.decode()]).then(
        ([found]) => {
            lights = found
            const first = () => draw() || requestAnimationFrame(first)
            first()
        },
        (error) => console.error(error.message),
    )
    return { draw, canvas: drawn.canvas }
}

// Brings the conductor to life over its painted picture, or gives null without WebGL2. ready resolves once it shows.
// The face is a picture of its own, and all of him is drawn on one canvas, see drawn.js
function createLiving(conductor, mascot, slot, onLost, shown) {
    const face = createFace(slot, onLost)
    if (!face) return null
    const drawn = createDrawn(conductor, [0.06, 0.1, 0.06, 0.06])
    drawn.canvas.hidden = true
    const share = (value) => parseFloat(value) / 100
    const place = ({ style }) => [share(style.left), share(style.top), share(style.width), share(style.height)]
    const window_ = place(slot)
    let lights = null
    let cloth = null
    let lit = null
    let released = false
    let since = 0

    const load = async () => {
        const files = filesOf()
        const layers = files.then((found) => Promise.all(LAYERS.map((name) => picture(found.get(name)))))
        const [[fan, fold, seat, bow, under], found] = await Promise.all([
            layers,
            figureLight(),
            mascot.decode(),
            face.load(files),
        ])
        lights = found
        // What follows holds the page up for a moment, and the camp comes first
        await shown
        if (released) return
        // A turned bow tie would show the painted one behind it, so a copy of the conductor without its bow tie takes over
        const body = Object.assign(document.createElement("canvas"), { width: bow.width, height: bow.height })
        const pen = body.getContext("2d")
        pen.drawImage(mascot, 0, 0, body.width, body.height)
        pen.globalCompositeOperation = "destination-out"
        pen.drawImage(bow, 0, 0)
        // Its soft edge would leave a thin line of it behind. So whatever it touched goes, and what is painted behind it takes its place
        const around = [0, 0.85 * body.height, body.width, 0.15 * body.height].map(Math.round)
        const rest = pen.getImageData(...around)
        const touched = bow.getContext("2d").getImageData(...around)
        const behind = under.getContext("2d").getImageData(...around)
        for (let i = 3; i < rest.data.length; i += 4)
            if (touched.data[i] > 2 && behind.data[i] < 200) rest.data[i] = Math.min(rest.data[i], behind.data[i])
        pen.putImageData(rest, around[0], around[1])
        pen.globalCompositeOperation = "source-over"
        pen.drawImage(under, 0, 0)
        // It goes on a little further, up to where he was painted whole
        pen.globalCompositeOperation = "destination-over"
        for (const far of [1, 2, 3])
            for (const [dx, dy] of [
                [0, -far],
                [-far, -far],
                [far, -far],
                [-far, 0],
                [far, 0],
            ])
                pen.drawImage(under, dx, dy)
        conductor.append(drawn.canvas)
        conductor.style.willChange = "transform"
        cloth = { body, fan, fold, seat, bow }
        lit = createClothLight(cloth, lights)
        since = performance.now()
        // The steps of a larger fire are made one by one while there is time
        for (const step of [0, 1]) lit(step)
        wholeFigureLight().then(
            () => [2, 3, 4].forEach((step) => setTimeout(() => released || lit(step), 700 * step)),
            (error) => console.error(error.message),
        )
    }

    return {
        face,
        ready: load(),
        get shown() {
            return cloth !== null
        },
        render(pose, values, unseen) {
            const { eyes: uEyes, brows: uBrows, cheeks: uCheeks, gaze: uGaze } = pose
            face.draw({ uEyes, uBrows, uCheeks, uGaze, uBlink: [pose.blink], ...values })
            const began = drawn.begin()
            if (!began) return
            const { pen, width, height } = began
            const over = (image, [x, y, w, h] = [0, 0, 1, 1]) =>
                pen.drawImage(image, x * width, y * height, w * width, h * height)
            const moved = ([wide, high, turn], [x, y], draw) => {
                pen.save()
                pen.translate(x * width, y * height)
                pen.scale(wide, high)
                pen.rotate(turn)
                pen.translate(-x * width, -y * height)
                draw()
                pen.restore()
            }
            // The face at rest shows through until the living one has come up, and that begins once somebody sees him
            if (unseen) since = performance.now()
            const come = Math.min(1, (performance.now() - since) / 350)
            over(cloth.body)
            pen.globalAlpha = come
            over(face.canvas, window_)
            pen.globalAlpha = 1
            const { low, high, share: grown } = firelight
            for (const [kind, blend] of PASSES) {
                pen.globalCompositeOperation = blend
                for (const [step, strength] of [
                    [low, 1 - grown],
                    [high, grown],
                ]) {
                    if (strength < 0.01) continue
                    pen.globalAlpha = strength
                    over(lit(step)[kind], LIGHT)
                }
            }
            pen.globalCompositeOperation = "source-over"
            pen.globalAlpha = 1
            /** A part in the light of this moment, which goes wherever the part goes */
            const dressed = (name) => {
                over(lit(low)[name], CLOTH[name])
                if (grown < 0.01) return
                pen.globalAlpha = grown
                over(lit(high)[name], CLOTH[name])
                pen.globalAlpha = 1
            }
            moved(pose.cap, [0.497, 0.45], () => {
                for (const name of ["fan", "fold"]) moved(pose[name], [0.497, 0.335], () => dressed(name))
                dressed("seat")
            })
            moved(pose.bow, [0.4923, 0.9451], () => dressed("bow"))
            drawn.canvas.hidden = false
        },
        release() {
            released = true
            face.release()
            drawn.release()
            conductor.style.transform = conductor.style.willChange = ""
        },
    }
}

/**
 * Where the water in the glass is: how far each wave has drifted, how far it leans and how rough it is. Its waves drift past each other,
 * the middle one the other way. The glass tilts and the water does not: it runs to the low side, piles up there, swings past level and
 * settles, as in a glass that is carried
 */
function createTide() {
    // More than the tilt itself, which is small, so the water can be seen to answer it
    const gain = 2.2
    const pull = TAU / 1.9
    let lean = 0
    let speed = 0
    return (time, step, tilt) => {
        // In short steps, so a slow frame can't throw the water out of the glass
        const parts = Math.ceil(step * 60)
        for (let i = 0; i < parts; i++) {
            speed += ((-Math.tan(tilt) * gain - lean) * pull ** 2 - 0.34 * pull * speed) * (step / parts)
            lean += speed * (step / parts)
        }
        // The nearest wave runs the furthest
        const drift = (seconds, run) => ((time / seconds) % 1) * 1024 - lean * run
        return {
            waves: [drift(34, 700), drift(-23, 1000), drift(16, 1700), lean + 0.005 * Math.sin(time * 0.62)],
            chop: Math.min(1, Math.abs(speed) * 9),
        }
    }
}

/**
 * Lets the conductor inside `section` live: `[data-fx-conductor]` holds the picture `[data-fx-mascot]` and the box of its glass,
 * `[data-fx-face]`. It follows the Animations switch by itself, and `setPaused` holds it still for any other reason
 */
export function mountFluxerlyMascot(section) {
    const [conductor, mascot, slot] = ["conductor", "mascot", "face"].map((name) =>
        section.querySelector(`[data-fx-${name}]`),
    )
    if (!conductor || !mascot || !slot) return { setPaused() {} }
    const colors = AREAS.map(({ rgb }) => rgb.split(" ").map(Number))
    const minding = [conductor, ...section.querySelectorAll(".fx-visit")]
    const page = document.documentElement
    const watched = section.dataset.watch?.split(" ").map(Number)

    const resting = createResting(conductor, mascot)
    const scene = section.closest(".scene")
    scene?.addEventListener("light", () => frame || resting.draw())
    /** The camp is alive, or never will be */
    const shown =
        scene &&
        new Promise((next) => {
            scene.addEventListener("alive", next, { once: true })
            setTimeout(next, 12_000)
        })
    let paused = false
    let onScreen = false
    let living = null
    let failed = false
    const life = createLife()
    const tide = createTide()
    let frame = 0
    let before = 0
    // Its own clock runs only while it moves, so it carries on where it stopped
    let time = 0
    let pace = 0
    // The latest spark, the last one the hole took in, whose flare goes on until the next is there, and a tap that waits its turn
    let spark = { ...MOUTH, at: -9, color: colors[0] }
    let taken = spark
    let waiting = null
    let nextSpark = 4
    let sparks = 0
    let joyAt = -9
    let glow = 0
    let gaze = [0, 0]
    let gazeAt = -9
    let pointer = [0, 0]
    const view = [0, 0]
    const path = new Float32Array(FALLING * 4)
    const look = new Float32Array(FALLING * 4)

    const drop = (from) => {
        // One on its way in finishes first, its tail too
        const busy = time - spark.at < SPARK_GONE + 0.2
        waiting = busy ? from : null
        if (busy) return
        spark = { ...from, at: time, color: colors[sparks++ % colors.length] }
        nextSpark = time + between(6.4, 8.6)
    }
    // How bright the mouth is after a spark struck: it lights at once, holds and sinks back
    const charged = (age) => (1 - (1 - Math.min(1, age / 0.075)) ** 2) * (1 - smoothstep(0.97, 3.02, age))

    const tick = (now) => {
        frame = requestAnimationFrame(tick)
        // Until the camp shows him he waits at rest, as in the picture that stands there, or he would jump from there to where he is by then
        const unseen = Boolean(scene && !scene.classList.contains("alive"))
        const step = unseen || !before ? 0 : Math.min(0.1, (now - before) / 1000)
        before = now
        time += step
        pace += (step - pace) * 0.1
        if (pace > 0.04) living.face.coarser()
        if (waiting) drop(waiting)
        else if (time >= nextSpark) drop(MOUTH)
        const sparkAge = time - spark.at
        if (sparkAge > SPARK_GONE - 0.12) taken = spark
        const takenAge = time - taken.at

        // Eye contact while the pointer moves and a moment longer. Then it looks around by itself
        const contact = time - gazeAt < 3.5
        const attention = minding.some((part) => part.matches(":focus-visible") || (contact && part.matches(":hover")))
        glow += ((attention ? 1 : 0) - glow) * (1 - Math.exp(-step * (attention ? 5 : 3)))
        for (const i of [0, 1])
            view[i] += ((contact ? pointer[i] : 0) - view[i]) * (1 - Math.exp(-step * (contact ? 7.5 : 2.6)))

        const charge = Math.max(charged(sparkAge), charged(takenAge))
        const run = 1 - (1 - Math.min(1, sparkAge / 0.42)) ** 2.2
        const joy = Math.exp(-(time - joyAt) / 0.45)
        const breath = 0.5 - 0.5 * Math.cos((TAU * time) / 7.5)
        // Left alone, he mostly watches what `data-watch` points at and looks around in between
        const idle = watched && Math.sin(time * 0.42) > -0.35 ? watched : null
        life.update(time, { gaze: contact ? gaze : idle, attention: glow, joy, breath, charge, sparkAge })

        const lean = 0.9 * Math.sin((TAU * time) / 13) + 1.4 * view[0]
        const water = tide(time, step, (lean * TAU) / 360)

        fallIn(time, sparkAge, spark, path, look)
        resting.canvas.hidden = true
        living.render(
            life.pose,
            {
                uTime: [time],
                uGlow: [Math.max(glow, joy * 0.9)],
                uView: view,
                uCharge: [run, charge],
                uSpark: taken.color.map((part) => part / 255),
                uPath: path,
                uLook: look,
                uGulp: gulp(takenAge),
                uTide: water.waves,
                uChop: [water.chop],
            },
            unseen,
        )
        // It floats, breathes, sways and leans toward the pointer
        const bob = -0.55 * (1 - Math.cos((TAU * time) / 6.5))
        conductor.style.transform = `translate(${-1.2 * view[0]}%, ${bob}%) rotate(${lean}deg) scale(${1 + 0.0035 * breath})`
    }

    const rest = () => {
        living?.release()
        living = null
        resting.canvas.hidden = false
        resting.draw()
    }
    // The picture stays for good
    const fail = () => {
        failed = true
        rest()
        follow()
    }
    // Makes, moves or rests it, whichever fits what is on screen now
    const follow = () => {
        if (paused || page.hasAttribute("data-still")) rest()
        else if (onScreen && !living && !failed) {
            const made = (living = createLiving(conductor, mascot, slot, fail, shown))
            failed = !made
            made?.ready.then(
                () => {
                    follow()
                    conductor.dispatchEvent(new CustomEvent("living", { bubbles: true }))
                },
                () => living === made && fail(),
            )
        }
        const moves = Boolean(onScreen && !document.hidden && living?.shown)
        if (moves === Boolean(frame)) return
        cancelAnimationFrame(frame)
        frame = moves ? requestAnimationFrame(tick) : 0
        before = 0
    }
    // Out of sight for a while, he gives his graphics memory back. The picture of him at rest stays
    let leaving = 0
    new IntersectionObserver((entries) => {
        onScreen = entries.at(-1).isIntersecting
        clearTimeout(leaving)
        if (!onScreen) leaving = setTimeout(rest, 4000)
        follow()
    }).observe(conductor)
    new MutationObserver(follow).observe(page, { attributeFilter: ["data-still"] })
    document.addEventListener("visibilitychange", follow)

    const watch = ({ clientX, clientY }) => {
        if (!frame) return
        const box = conductor.getBoundingClientRect()
        const away = [clientX - box.left - box.width * 0.4837, clientY - box.top - box.height * 0.5791]
        // All the way to one side once the pointer is a head's width away
        const reach = Math.max(box.width, Math.hypot(...away))
        gaze = away.map((length) => length / reach)
        gazeAt = time
        pointer = [(clientX / innerWidth) * 2 - 1, (clientY / innerHeight) * 2 - 1]
    }
    addEventListener("pointermove", watch, { passive: true })
    conductor.addEventListener("click", (event) => {
        // One joy at a time. Quick taps do not start it over
        if (!frame || time - joyAt < JOY) return
        joyAt = time
        life.blink(time)
        // A key press has no place, and a spark from inside the hole would be odd, so those leave the mouth
        const box = slot.getBoundingClientRect()
        const [left, top, width, height] = PARTS.glass
        const from = {
            x: clamp(left + ((event.clientX - box.left) / box.width) * width, left + 60, left + width - 60),
            y: clamp(top + ((event.clientY - box.top) / box.height) * height, top + 60, top + height - 60),
        }
        const placed = event.detail > 0 && Math.hypot(from.x - HOLE.x, from.y - HOLE.y) > 200
        if (placed) watch(event)
        drop(placed ? from : MOUTH)
    })

    return {
        setPaused(on) {
            paused = on
            follow()
        },
    }
}
