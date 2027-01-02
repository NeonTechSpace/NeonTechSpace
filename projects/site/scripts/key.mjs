// The wind-up key of the robot as a solid thing, seen from every side while it turns. One painting of it could only be pressed flat.
// It is measured from art-source/robot/19-key.png: two rings of gold with dark violet sides, and a collar that holds the painted shaft.
// Lengths are pixels of the robot's 2048 canvas, x along the shaft, y down and z away from us
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads"

/** Half a turn. The other half looks the same */
export const FRAMES = 48
export const COLUMNS = 8
/** How far a picture reaches from the middle of the key, which lies on the shaft */
export const REACH = 222
export const MIDDLE = [1704, 747]
/** At rest it leans a little, as painted */
const REST = -0.14

// How far something deeper in the picture is seen to the right and further down, as for the whole robot
const [RIGHT, DOWN] = [0.6, 0.28]
const THICK = 30
const LINE = 9
const clamp = (x, from = 0, to = 1) => Math.min(to, Math.max(from, x))
const smooth = (from, to, x) => {
    const t = clamp((x - from) / (to - from))
    return t * t * (3 - 2 * t)
}
const blend = (a, b, k) => {
    const h = clamp(0.5 + (0.5 * (b - a)) / k)
    return b + (a - b) * h - k * h * (1 - h)
}
function rings(x, y, z) {
    const ring = (middle) => {
        const across = Math.abs(Math.hypot(x, (y - middle) * 0.8875) - 71) - 24 + 15
        const deep = Math.abs(z) - THICK + 15
        return Math.hypot(Math.max(across, 0), Math.max(deep, 0)) + Math.min(Math.max(across, deep), 0) - 15
    }
    return blend(ring(-97), ring(97), 16)
}
/** From the collar to the middle of the key */
const neck = (x, y, z) => Math.max(Math.hypot(y, z) - 38 + 20 * clamp((x + 100) / 90), -108 - x, x) * 0.9
/** A round collar around the end of the shaft */
function collar(x, y, z) {
    const around = Math.hypot(y, z) - 64 + 9
    const along = Math.abs(x + 121) - 17 + 9
    return Math.hypot(Math.max(around, 0), Math.max(along, 0)) + Math.min(Math.max(around, along), 0) - 9
}
const body = (x, y, z) => blend(rings(x, y, z), neck(x, y, z), 10)
const solid = (x, y, z) => Math.min(body(x, y, z), collar(x, y, z))

const ramp = (stops) => (t) => {
    const at = stops.findIndex(([from]) => from >= t)
    if (at < 0) return stops.at(-1)[1]
    if (!at) return stops[0][1]
    const [[a, from], [b, to]] = [stops[at - 1], stops[at]]
    return from.map((part, i) => part + (to[i] - part) * ((t - a) / (b - a)))
}
const gold = ramp([
    [0, [74, 28, 44]],
    [0.2, [128, 62, 48]],
    [0.4, [186, 118, 62]],
    [0.6, [220, 170, 90]],
    [0.82, [242, 210, 132]],
    [1, [255, 238, 186]],
])
const violet = ramp([
    [0, [34, 16, 92]],
    [0.4, [56, 28, 142]],
    [0.8, [92, 64, 192]],
    [1, [138, 112, 226]],
])
const LIGHT = [-0.46, -0.68, -0.57]

/** What one line of sight meets: a color and how much of it */
function look(right, down, sin, cos) {
    const local = (z) => {
        const [x, y] = [right - RIGHT * z, down - DOWN * z]
        return [x, y * cos + z * sin, z * cos - y * sin]
    }
    let z = -235
    let nearest = Infinity
    while (z < 235) {
        const at = local(z)
        const away = solid(...at)
        nearest = Math.min(nearest, away)
        if (away < 0.6) {
            const p = local(z)
            const n = [0, 1, 2].map((i) => {
                const [a, b] = [[...p], [...p]]
                a[i] += 1
                b[i] -= 1
                return solid(...a) - solid(...b)
            })
            const long = Math.hypot(...n) || 1
            const [nx, ny, nz] = n.map((part) => part / long)
            const world = [nx, ny * cos - nz * sin, nz * cos + ny * sin]
            const facing = world.reduce((sum, part, i) => sum + part * LIGHT[i], 0)
            const held = collar(...p) < body(...p)
            // A drawn line runs where the key comes out of the collar
            if (!held && collar(...p) < 5.5) return [8, 11, 46, 1]
            // Corners between two parts get less light
            const open = 0.5 + 0.5 * clamp(solid(p[0] + nx * 16, p[1] + ny * 16, p[2] + nz * 16) / 15)
            // As in the painting, the gold goes from light at the upper left to dark at the lower right of every form
            const across = held ? (p[1] * cos - p[2] * sin) / 64 : clamp((down + 0.45 * right) / 190, -1, 1)
            const lit = clamp((0.5 + 0.44 * facing - 0.2 * across) * open)
            // The sides of the rings are violet, and a fine light edge runs where the gold begins
            const own = !held && rings(...p) < neck(...p)
            const side = own ? smooth(0.5, 0.42, Math.abs(nz)) : 0
            const edge = own ? smooth(0.2, 0.04, Math.abs(Math.abs(nz) - 0.66)) * clamp(0.35 + facing) * 70 : 0
            // The rim of the collar toward us catches the light
            const rim = held ? smooth(0.3, 0.06, Math.abs(Math.abs(nx) - 0.6)) * clamp(0.2 + facing) * 60 : 0
            const shine = 46 * clamp(facing) ** 18 * (1 - side)
            // The round face of the collar is plum, like the one the shaft comes from
            const face = held && nx < -0.8 ? 1 : 0
            const [a, b] = [gold(lit), violet(lit)]
            return [
                ...a.map((part, i) =>
                    clamp(
                        part +
                            (b[i] - part) * side +
                            ([142, 74, 104][i] - part) * face * 0.8 +
                            shine +
                            (edge + rim) * [1, 0.82, 0.6][i],
                        0,
                        255,
                    ),
                ),
                1,
            ]
        }
        z += Math.max(1, away * 0.78)
    }
    return [8, 11, 46, smooth(LINE + 1, LINE - 1, nearest)]
}

/** One picture of the key, turned by a share of half a turn */
export function frame(share, size) {
    const angle = REST + share * Math.PI
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
    const out = Buffer.alloc(size * size * 4)
    const step = (2 * REACH) / size
    for (let row = 0; row < size; row++)
        for (let column = 0; column < size; column++) {
            const sum = [0, 0, 0, 0]
            for (const [x, y] of [
                [0.25, 0.25],
                [0.75, 0.25],
                [0.25, 0.75],
                [0.75, 0.75],
            ]) {
                const [r, g, b, a] = look((column + x) * step - REACH, (row + y) * step - REACH, sin, cos)
                sum[0] += r * a
                sum[1] += g * a
                sum[2] += b * a
                sum[3] += a
            }
            const i = (row * size + column) * 4
            for (let c = 0; c < 3; c++) out[i + c] = sum[3] ? Math.round(sum[c] / sum[3]) : 0
            out[i + 3] = Math.round((sum[3] / 4) * 255)
        }
    return out
}

/** All of half a turn in rows and columns, as raw pixels. Every worker draws its share */
export async function turnOfKey(size) {
    const workers = 4
    const parts = await Promise.all(
        Array.from(
            { length: workers },
            (_, first) =>
                new Promise((done, fail) =>
                    new Worker(new URL(import.meta.url), { workerData: { first, workers, size } })
                        .once("message", done)
                        .once("error", fail),
                ),
        ),
    )
    const [width, height] = [COLUMNS * size, Math.ceil(FRAMES / COLUMNS) * size]
    const data = Buffer.alloc(width * height * 4)
    for (const [i, pixels] of parts.flat())
        for (let row = 0; row < size; row++)
            data.set(
                pixels.subarray(row * size * 4, (row + 1) * size * 4),
                ((Math.floor(i / COLUMNS) * size + row) * width + (i % COLUMNS) * size) * 4,
            )
    return { data, width, height }
}
if (!isMainThread && workerData?.size) {
    const { first, workers, size } = workerData
    const made = []
    for (let i = first; i < FRAMES; i += workers) made.push([i, new Uint8Array(frame(i / FRAMES, size))])
    parentPort.postMessage(made)
}
