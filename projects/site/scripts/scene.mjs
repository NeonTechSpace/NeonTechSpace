// Cuts the painted camp in art-source/scene/ into the pictures that src/scripts/stage.js draws, and writes their list to src/scene.json.
// Run `pnpm run scene`. The painting is one artboard of 3840 x 2160. The sky is in wide/, and scene.json says where each picture of it lies, how it
// is laid over those behind it and how it moves. All the fire shines on is in steps/, painted five times, from the small fire to the largest.
// A first visit would wait long for three hundred files, so they come in a few packs, see src/scripts/pack.js: `camp` is the sky and the camp with a
// small fire, `fed` what a larger fire needs and `figures` the light on the two at the fire. Each is there in three sizes, and a visitor loads the one
// that fits the screen. `face` is the conductor's face
import { existsSync } from "node:fs"
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { basename, join } from "node:path"
import { fileURLToPath } from "node:url"
import { isMainThread, Worker, workerData } from "node:worker_threads"
import sharp from "sharp"
import { smooth } from "../src/scripts/light.js"
import { HOLE_SHEET, PARTS } from "../src/scripts/conductor-parts.js"
import { LATER } from "../src/scripts/pack.js"

// Every worker takes its share of the pictures
const WORKERS = 4
if (!isMainThread) sharp.concurrency(1)

const root = fileURLToPath(new URL("..", import.meta.url))
const from = (...parts) => join(root, "art-source/scene", ...parts)
const folder = isMainThread ? await mkdtemp(join(tmpdir(), "nts-scene-")) : workerData.folder
const to = (...parts) => join(folder, ...parts)
const open = (...parts) => join(root, "public/art/conductor", ...parts)
const scene = JSON.parse(await readFile(from("scene.json"), "utf8"))
const layerOf = (name) => scene.layers.find((layer) => layer.name === name)

/** A picture as numbers from 0 to 1, its colors multiplied by its alpha, and in the size it has in the scene where that is given */
async function pixelsOf(file, size) {
    const image = sharp(file).ensureAlpha()
    if (size) image.resize(size.w, size.h, { fit: "fill" })
    const { data, info } = await image.raw().toBuffer({ resolveWithObject: true })
    const out = new Float32Array(data.length)
    for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3] / 255
        for (let c = 0; c < 3; c++) out[i + c] = (data[i + c] / 255) * alpha
        out[i + 3] = alpha
    }
    return { data: out, width: info.width, height: info.height }
}
/** Back to a picture file's own numbers */
function picture({ data, width, height }) {
    const out = Buffer.alloc(data.length)
    for (let i = 0; i < data.length; i += 4) {
        const alpha = Math.min(1, data[i + 3])
        for (let c = 0; c < 3; c++) out[i + c] = alpha ? Math.round(Math.min(1, data[i + c] / alpha) * 255) : 0
        out[i + 3] = Math.round(alpha * 255)
    }
    return sharp(out, { raw: { width, height, channels: 4 } })
}
/** Lays one picture over another, at a place in it, as the scene says */
function lay(base, top, { x = 0, y = 0, blend = "normal", opacity = 1 }) {
    for (let row = 0; row < top.height; row++) {
        if (row + y < 0 || row + y >= base.height) continue
        for (let column = 0; column < top.width; column++) {
            if (column + x < 0 || column + x >= base.width) continue
            const i = (row * top.width + column) * 4
            const o = ((row + y) * base.width + column + x) * 4
            const alpha = top.data[i + 3] * opacity
            if (!alpha) continue
            const under = base.data[o + 3]
            for (let c = 0; c < 3; c++) {
                const light = top.data[i + c] * opacity
                const dark = base.data[o + c]
                if (blend === "screen") base.data[o + c] = dark + light * (under - dark) + 0
                else if (blend === "multiply") base.data[o + c] = dark * (1 - alpha) + dark * light
                else base.data[o + c] = light + dark * (1 - alpha)
            }
            // Light and shade only fall on what is there
            if (blend === "normal") base.data[o + 3] = alpha + under * (1 - alpha)
        }
    }
    return base
}

/** How much smaller a picture can be without anybody seeing it */
async function softness(image, width, height) {
    const raw = { raw: { width, height, channels: 4 } }
    const data = await image.clone().raw().toBuffer()
    for (const factor of [8, 4, 2]) {
        if (Math.min(width, height) / factor < 24) continue
        const [w, h] = [Math.round(width / factor), Math.round(height / factor)]
        const small = await sharp(data, raw).resize(w, h).raw().toBuffer()
        const back = await sharp(small, { raw: { width: w, height: h, channels: 4 } })
            .resize(width, height, { kernel: "cubic" })
            .raw()
            .toBuffer()
        let worst = 0
        for (let i = 0; i < data.length; i += 4 * 13) {
            const alpha = Math.max(data[i + 3], back[i + 3]) / 255
            let off = Math.abs(data[i + 3] - back[i + 3])
            for (let c = 0; c < 3; c++) off = Math.max(off, Math.abs(data[i + c] - back[i + c]) * alpha)
            if (off > 9) worst++
        }
        if (worst / (data.length / 52) < 0.002) return factor
    }
    return 1
}

/** The sizes of the packs, and how many pixels of the artboard are one of theirs at least */
const SIZES = { small: 1 / 0.36, normal: 2, sharp: 1 }
const PACKS = [
    ...["camp", "fed", "figures"].flatMap((pack) => Object.keys(SIZES).map((size) => `${pack}-${size}`)),
    "face",
]
if (isMainThread) await Promise.all([...PACKS.map((pack) => mkdir(to(pack))), mkdir(open(), { recursive: true })])
const everySize = (make) => Promise.all(Object.entries(SIZES).map(make))

async function save(name, image, width, height) {
    const soft = await softness(image, width, height)
    const source = await image.raw().toBuffer()
    await everySize(([size, least]) => {
        const factor = Math.max(least, soft)
        return sharp(source, { raw: { width, height, channels: 4 } })
            .resize(Math.max(1, Math.round(width / factor)), Math.max(1, Math.round(height / factor)), { fit: "fill" })
            .avif({ quality: soft > 1 ? 56 : 52, effort: 3, chromaSubsampling: "4:4:4" })
            .toFile(to(`camp-${size}`, `${name}.avif`))
    })
}

const list = []
const work = []

// ---------- what the fire shines on, painted once for each of its steps, and the sky over it ----------
const steps = JSON.parse(await readFile(from("steps/steps.json"), "utf8"))
const STEPS = [0, 1, 2, 3, 4]
/** The first two steps are there when the camp comes to life, the others soon after */
const packOf = (step) => (step < 2 ? "camp" : "fed")
/** Every picture is there in each size. What is not in `small` or `sharp` is the same in all of them */
const sourceOf = (size, file) => {
    const own = from("steps", size, file)
    return existsSync(own) ? own : from("steps/normal", file)
}
/** These pictures are as small as they can be, and go on as they are */
const bring = (name, pack, as = name) =>
    work.push(() =>
        everySize(async ([size]) =>
            writeFile(to(`${pack}-${size}`, `${as}.avif`), await readFile(sourceOf(size, `${name}.avif`))),
        ),
    )
// Lying on the ground, a thing moves as the ground does where it lies. Standing, all of it moves as its foot
const GROUND = [0, 1, -1050]
const standing = (foot) => [0, 0, foot - 1050]
// The bench reaches from far to near
const BENCH = [0.20738, 0.00923, 437.12599]
// The mug stands on it, and moves as the bench does where its foot is
const MUG = [0, 0, Math.round(BENCH[0] * 1913 + BENCH[1] * 1698 + BENCH[2])]
const ownGroup = { bench: "bench", conductor: "conductor", robot: "robot", wood: "wood", fire: "fire", ring: "fire" }
const sideOf = (x) => (x < 1900 ? "shore-left" : "shore-right")

/** A picture that is the same in every step. `far` is how far the camera moves it */
function still(name, group, far) {
    const [, box, blend, opacity] = steps.sky.find(([one]) => one === name)
    bring(name, "camp")
    list.push({ id: name, group, box, blend, opacity, g: [0, 0, far] })
}
function thing(name) {
    const [, owner, box, foot, count] = steps.things.find(([one]) => one === name)
    const number = Number(/^wood-(\d)$/.exec(name)?.[1] ?? 0)
    const pictures = STEPS.slice(0, count).map((step) => [`${name}@${step}`])
    for (const [step, [picture]] of pictures.entries()) bring(picture, packOf(step))
    const flat = /^(ground|feet|ring-trim|bench-trim)/.test(name)
    list.push({
        id: name,
        group: name === "ground" ? "ground" : (ownGroup[owner] ?? sideOf(box[0])),
        box,
        g: flat
            ? GROUND
            : name === "bench"
              ? BENCH
              : name === "mug"
                ? MUG
                : number
                  ? alongWood(number)
                  : standing(foot),
        pictures,
        ...(number && { wood: number }),
    })
}
/** A piece of wood leads away from us as well: how far its two ends move, and all between them */
function alongWood(number) {
    const { c, ax, L } = steps.wood[number - 1]
    const [[x0, far0], [x1, far1]] = [-0.5, 0.5].map((way) => {
        const size = 1900 / (c[2] + ax[2] * L * way)
        return [1920 + (c[0] + ax[0] * L * way) * size, 543 * size]
    })
    const A = (far1 - far0) / (x1 - x0)
    return [A, 0, far0 - A * x0]
}

/** The shadow of one owner. It has two states where the fire is large, which the flames sway between */
const statesOf = (names) =>
    STEPS.map((step) => names.filter((name) => name.startsWith(step))).filter((found) => found[0])
function shadow({ name, owner, logs, box, pictures }) {
    const entry = { group: ownGroup[owner], role: "shadow", box, g: GROUND }
    if (owner !== "rocks") {
        for (const state of pictures) bring(`${name}@${state}`, packOf(Number(state[0])))
        list.push({
            ...entry,
            id: name,
            // Each number of pieces that are left has one of its own
            ...(logs && { left: logs }),
            pictures: statesOf(pictures).map((found) => found.map((state) => `${name}@${state}`)),
        })
        return
    }
    // One half for each shore, since the shores stand further apart on wide screens
    const [x, y, w, h] = box
    for (const [side, left] of [
        ["left", 0],
        ["right", 0.5],
    ]) {
        const id = `${name}-${side}`
        list.push({
            ...entry,
            id,
            group: `shore-${side}`,
            box: [x + left * w, y, w / 2, h],
            pictures: statesOf(pictures).map((found) => found.map((state) => `${id}@${state}`)),
        })
        for (const state of pictures)
            work.push(() =>
                everySize(async ([size]) => {
                    const picture = sharp(sourceOf(size, `${name}@${state}.avif`)).ensureAlpha()
                    const { width, height } = await picture.metadata()
                    const half = Math.floor(width / 2)
                    await picture
                        .extract({ left: left ? width - half : 0, top: 0, width: half, height })
                        .avif({ quality: 64, effort: 4 })
                        .toFile(to(`${packOf(Number(state[0]))}-${size}`, `${id}@${state}.avif`))
                }),
            )
    }
}

/** Light in the air, its box as large as the fire throws it in each step */
function light(kind) {
    const { opacity, boxes } = steps.light[kind]
    const pictures = STEPS.map((step) => {
        if (!boxes[step]) return []
        return kind === "flare" ? [`light-flare@${step}`] : ["a", "b"].map((state) => `light-${kind}@${step}-${state}`)
    })
    for (const [step, names] of pictures.entries()) for (const name of names) bring(name, packOf(step))
    list.push({
        id: `light-${kind}`,
        group: "fire",
        role: "light",
        boxes: STEPS.map((step) => boxes[step] ?? null),
        blend: "screen",
        opacity,
        g: kind === "glow" ? GROUND : standing(1525),
        pictures,
    })
}
function flames() {
    const { foot, speed, frames, burst, sizes, steps: burns } = steps.flame
    // Which size burns in each step, and how large it is then
    const at = burns.map(([name, scale]) => [sizes.findIndex(([one]) => one === name), scale])
    const names = (name, count, digits = 1) =>
        Array.from({ length: count }, (_, i) => `${name}-${String(i + 1).padStart(digits, "0")}`)
    const pictures = sizes.map(([size]) => names(`flame-${size}`, frames, 2))
    const bursts = sizes.map(([size]) => ["a", "b"].map((kind) => names(`burst-${size}-${kind}`, burst)))
    for (const size of sizes.keys())
        for (const name of [...pictures[size], ...bursts[size].flat()])
            bring(name, packOf(at.findIndex(([one]) => one === size)))
    list.push({
        id: "flames",
        group: "fire",
        role: "flames",
        boxes: sizes.map(([, box]) => box),
        foot,
        speed,
        steps: at,
        g: standing(1525),
        pictures,
        bursts,
    })
}
/** The moon of the first painting, with its night side */
function moon() {
    const [own, night] = scene.layers
    list.push({ id: "moon", group: "moon", box: [own.x, own.y, own.w, own.h], g: own.g })
    work.push(async () => {
        const base = await pixelsOf(from(own.file), own)
        lay(base, await pixelsOf(from(night.file), night), { ...night, x: night.x - own.x, y: night.y - own.y })
        return save("moon", picture(base), own.w, own.h)
    })
}

// ---------- all of it, from back to front ----------
still("sky", "sky", 10.4)
still("sky-twinkle", "sky", 10.4)
still("sky-planet-air", "planet", 26)
still("planet", "planet", 26)
still("sky-planet-shadow", "planet", 26)
still("sky-planet-haze", "planet", 26)
still("sky-hole-air", "hole", 10.4)
// The hole itself comes before its light, see src/scripts/stage.js
still("sky-disk-light", "hole", 10.4)
still("sky-moon-air", "moon", 10.4)
moon()
still("sky-moon-haze", "moon", 10.4)
still("sky-horizon", "horizon", 41.6)
still("sky-mist", "horizon", 52)
// It reaches up into the disk, so it can't move much against it
list.push({ id: "lake", group: "lake", role: "lake", box: steps.lake.box, g: [0, 0, 40] })
let front = Infinity
for (const name of steps.order) {
    if (name === "(shadows)") {
        light("glow")
        for (const one of steps.shadows) shadow(one)
    } else if (name === "(air-far)") still("air-far", "ground", 290)
    else if (name === "(air-near)") still("air-near", "ground", 330)
    else if (name === "(flame)") {
        light("shafts")
        light("halo")
        for (const one of ["over-hot-core", "over-halo-of-the-fire", "over-wide-glow-in-the-air"])
            still(one, "fire", 475)
        flames()
    } else if (name === "conductor") {
        still("over-smoke", "fire", 475)
        light("flare")
        // From here on all is in front of the two at the fire, who are not pictures of this list
        front = list.length
    } else if (name === "stick" || name === "robot") continue
    else if (name === "wood-1") {
        still("over-steam-from-the-mug", "bench", MUG[2])
        thing(name)
    } else if (name === "(corner leaves)")
        for (const [corner, box] of steps.corners) {
            for (const step of STEPS) bring(`${corner}@${step}`, packOf(step))
            const pictures = STEPS.map((step) => [`${corner}@${step}`])
            list.push({ id: corner, group: corner, box, g: [0, 0, 1600], pictures })
        }
    else thing(name)
}
still("sky-bloom", "bloom", 0)
still("over-darker-rim", "rim", 0)
for (const [i, layer] of list.entries()) layer.front = i >= front

const ids = list.map(({ id }) => id)
if (new Set(ids).size < ids.length) throw new Error("Two pictures have the same name")
for (const [name, as] of [
    ["hole-disk-top", "disk"],
    ["hole-live-lens", "hole-lens"],
    ["hole-live-openings", "hole-openings"],
    ["hole-live-ball", "hole-ball"],
])
    bring(name, "camp", as)
// A piece of wood as it burns
// There are three kinds of it, so that nine of them don't look the same
for (const [kind, letter] of ["", "b-", "c-"].entries())
    for (const [i, state] of ["1-fresh", "2-catching", "3-glowing", "4-ash"].entries())
        bring(`log-${letter}${state}`, "camp", `log-${kind}-${i}`)
// The sparks on one sheet, twelve in a row and a row for each heat. They fly to the right
const CELL = [60, 24]
work.push(async () => {
    const cells = ["yellow", "orange", "dying"].flatMap((heat, row) =>
        Array.from({ length: 12 }, async (_, i) => {
            const file = sourceOf("normal", `spark-${i + 1}-${heat}.avif`)
            const { width, height } = await sharp(file).metadata()
            return {
                input: await sharp(file).png().toBuffer(),
                left: i * CELL[0] + Math.floor((CELL[0] - width) / 2),
                top: row * CELL[1] + Math.floor((CELL[1] - height) / 2),
            }
        }),
    )
    const sheet = await sharp({
        create: { width: 12 * CELL[0], height: 3 * CELL[1], channels: 4, background: "#0000" },
    })
        .composite(await Promise.all(cells))
        .avif({ quality: 70, effort: 5, chromaSubsampling: "4:4:4" })
        .toBuffer()
    await everySize(([size]) => writeFile(to(`camp-${size}`, "sparks.avif"), sheet))
})
// The lake at rest, and the long strokes that run up the rope of water, see src/scripts/lake.js
work.push(() =>
    everySize(([size]) =>
        sharp(from("lake", `first-${size === "small" ? "small" : "normal"}.webp`))
            .avif({ quality: 60, effort: 5, chromaSubsampling: "4:4:4" })
            .toFile(to(`camp-${size}`, "lake.avif")),
    ),
)
work.push(() =>
    everySize(([size]) =>
        sharp(from("lake/strokes.webp"))
            .resize(size === "small" ? 1024 : 2048)
            .avif({ quality: 60, effort: 5, chromaSubsampling: "4:4:4" })
            .toFile(to(`camp-${size}`, "strokes.avif")),
    ),
)
// What gives the glass of the conductor its depth, for src/scripts/conductor-face.js, and the picture of him at rest
const GLASS = { left: 537, top: 800, width: 992, height: 815 }
for (const [name, parts] of Object.entries({
    room: [
        ["room-shade", 0.72],
        ["glass-wall", 1],
    ],
    // The shade and the light on each part of the face, which move with it
    volume: [["face-volume", 0.52]],
    relief: [["face-light", 0.42]],
    edge: [["glass-inner-edge", 0.4]],
}))
    work.push(async () => {
        const base = {
            width: GLASS.width,
            height: GLASS.height,
            data: new Float32Array(GLASS.width * GLASS.height * 4),
        }
        for (const [part, opacity] of parts) {
            const cut = await sharp(from(`face/${part}.webp`))
                .ensureAlpha()
                .extract(GLASS)
                .png()
                .toBuffer()
            lay(base, await pixelsOf(cut), { opacity })
        }
        await picture(base)
            .resize(name === "volume" || name === "relief" ? 800 : 500)
            .avif({ quality: 58, chromaSubsampling: "4:4:4" })
            .toFile(to("face", `${name}.avif`))
    })
// His small hole: its parts side by side, as src/scripts/conductor-face.js reads them. Two thirds of the painting are enough on every screen
work.push(async () => {
    const parts = Object.entries(HOLE_SHEET).map(async ([name, { at }]) => ({
        input: await sharp(
            from(
                "hole-small",
                name === "disk"
                    ? "hole-disk-top.webp"
                    : /flow|violet/.test(name)
                      ? `${name}.webp`
                      : `hole-${name}.webp`,
            ),
        )
            .ensureAlpha()
            .resize(at[2], at[3], { fit: "fill" })
            .png()
            .toBuffer(),
        left: at[0],
        top: at[1],
    }))
    const [, , width, height] = PARTS.hole
    const sheet = await sharp({ create: { width, height, channels: 4, background: "#0000" } })
        .composite(await Promise.all(parts))
        .png()
        .toBuffer()
    await sharp(sheet)
        .resize(Math.round(width * 0.8), Math.round(height * 0.8), { fit: "fill" })
        .avif({ quality: 56, effort: 5, chromaSubsampling: "4:4:4" })
        .toFile(to("face", "hole.avif"))
})
// The conductor at rest, as he sits in his box: 584 pixels for 1168 of the painting's canvas. What is in his glass comes from scripts/glass.mjs
work.push(async () => {
    const whole = await sharp({ create: { width: 1168, height: 1676, channels: 4, background: "#0000" } })
        .composite([
            {
                input: await sharp(from("hole-small/conductor-at-rest.webp"))
                    .resize(1152, 1660, { fit: "fill" })
                    .png()
                    .toBuffer(),
                left: 6,
                top: 8,
            },
            {
                input: await sharp(join(root, "art-source/conductor/glass-at-rest.webp")).png().toBuffer(),
                left: 87,
                top: 702,
            },
        ])
        .png()
        .toBuffer()
    await sharp(whole).resize(584, 838).webp({ quality: 88, alphaQuality: 95 }).toFile(open("mascot.webp"))
})

// The flames as the glass of the robot mirrors them, a little out of focus, side by side
work.push(async () => {
    const [wide, high] = [150, 180]
    const cells = Array.from({ length: steps.flame.frames }, async (_, i) => ({
        input: await sharp(from("steps/normal", `flame-small-${String(i + 1).padStart(2, "0")}.avif`))
            .resize(wide - 16, high - 16, { fit: "fill" })
            .extend({ top: 8, bottom: 8, left: 8, right: 8, background: "#0000" })
            .blur(2)
            .png()
            .toBuffer(),
        left: i * wide,
        top: 0,
    }))
    await sharp({ create: { width: steps.flame.frames * wide, height: high, channels: 4, background: "#0000" } })
        .composite(await Promise.all(cells))
        .avif({ quality: 50, effort: 5 })
        .toFile(join(root, "public/art/robot/flame.avif"))
})
// The light on the two at the fire, as src/scripts/figure-light.js lays it over them
for (const name of Object.keys(steps.figures))
    for (const kind of ["shade", "light"])
        for (const step of STEPS)
            if (name === "conductor") work.push(() => everySize(([size]) => clearFace(kind, step, size)))
            else bring(`${name}-${kind}@${step}`, "figures")
/** Where he sits on the artboard */
const HIM = [849.8, 721.8, 608.5, 873.2]
/** The light on the conductor was painted over his face at rest, so it has thin lines around his eyes, his mouth and all else in his glass. As he
 *  looks around and blinks they would stay where they are. What lies in his glass shines by itself, so neither light nor shade falls on that. Only its
 *  rim and what the cap throws on the glass stay */
async function clearFace(kind, step, size) {
    const file = `conductor-${kind}@${step}`
    const { data, info } = await sharp(sourceOf(size, `${file}.avif`))
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true })
    const { width, height } = info
    // His glass in the picture of him, as src/components/Conductor.astro has it, and him in the light around him
    const [x, y, w, h] = [
        (steps.figures.conductor[0] - HIM[0]) / HIM[2],
        (steps.figures.conductor[1] - HIM[1]) / HIM[3],
        steps.figures.conductor[2] / HIM[2],
        steps.figures.conductor[3] / HIM[3],
    ]
    const [left, top] = [(0.07449 - x) / w, (0.41885 - y) / h]
    const box = [left * width, top * height, (0.84932 / w) * width, (0.48628 / h) * height].map(Math.round)
    // One step after the other, or sharp would take both channels at once
    const glass = await sharp(join(root, "art-source/conductor/glass.webp"))
        .ensureAlpha()
        .extractChannel(3)
        .png()
        .toBuffer()
    const pane = await sharp(glass).resize(box[2], box[3], { fit: "fill" }).png().toBuffer()
    const whole = await sharp({ create: { width, height, channels: 3, background: "#000" } })
        .composite([{ input: pane, left: box[0], top: box[1] }])
        .png()
        .toBuffer()
    const shape = await sharp(whole)
        .blur(width * 0.018)
        .extractChannel(0)
        .raw()
        .toBuffer()
    // Well inside its rim
    const inside = Float32Array.from(shape, (share) => smooth(0.72, 0.99, share / 255))
    const clear = Buffer.from(data)
    // No light is black, and no shade is white
    const nothing = kind === "light" ? 0 : 255
    for (let i = 0; i < inside.length; i++)
        for (let c = 0; c < 3; c++) clear[i * 4 + c] += (nothing - data[i * 4 + c]) * inside[i]
    await sharp(clear, { raw: { width, height, channels: 4 } })
        .avif({ quality: 64, effort: 5, chromaSubsampling: "4:4:4" })
        .toFile(to(`figures-${size}`, `${file}.avif`))
}

if (isMainThread) {
    await Promise.all(
        Array.from(
            { length: WORKERS },
            (_, i) =>
                new Promise((done, fail) =>
                    new Worker(new URL(import.meta.url), { workerData: { share: i, folder } }).once("exit", (code) =>
                        code ? fail(code) : done(),
                    ),
                ),
        ),
    )
    await writeFile(
        join(root, "src/scene.json"),
        `${JSON.stringify(
            {
                wood: steps.wood.map(({ c }) => c),
                rest: scene.throw.to,
                figures: steps.figures,
                layers: list.map(({ blend = "normal", opacity = 1, ...layer }) => ({ ...layer, blend, opacity })),
            },
            null,
            4,
        )}\n`,
    )
    const files = (folder) => readdir(folder).then((names) => names.sort().map((name) => join(folder, name)))
    await mkdir(join(root, "src/packs"), { recursive: true })
    for (const name of PACKS) {
        const parts = await files(to(name))
        if (name === "face") parts.unshift(...(await files(join(root, "art-source/conductor"))))
        const all = await Promise.all(
            parts.map(async (file) => [basename(file).replace(/\.\w+$/, ""), await readFile(file)]),
        )
        // What the camp can begin without comes last. The largest take the longest to open, so they come first
        all.sort(([a, one], [b, other]) => LATER.test(a) - LATER.test(b) || other.length - one.length)
        const pictures = all.map(([, picture]) => picture)
        const head = Buffer.from(JSON.stringify(all.map(([id, { length }]) => [id, length])))
        const length = Buffer.alloc(4)
        length.writeUInt32LE(head.length)
        const pack = Buffer.concat([length, head, ...pictures])
        await writeFile(join(root, `src/packs/${name}.pack`), pack)
        console.log(`${name}: ${parts.length} pictures, ${Math.round(pack.length / 1000)} kB`)
    }
    await rm(folder, { recursive: true })
} else for (const [i, job] of work.entries()) if (i % WORKERS === workerData.share) await job()
