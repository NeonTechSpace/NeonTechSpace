// Cuts the painted originals in art-source/ into the small files in public/art/, and writes where each moving part sits in its
// figure to src/art.json and src/toys.json. Run `pnpm run art` for everything, or `pnpm run art toys` for the toys alone
import { existsSync } from "node:fs"
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { basename, join } from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"
import { clamp } from "../src/scripts/light.js"
import { COLUMNS, FRAMES, MIDDLE, REACH, turnOfKey } from "./key.mjs"

const root = fileURLToPath(new URL("..", import.meta.url))
const from = (...parts) => join(root, "art-source", ...parts)
const published = (...parts) => join(root, "public/art", ...parts)
const to = published
const exact = { lossless: true, effort: 0 }
const avif = { quality: 62, effort: 4, chromaSubsampling: "4:4:4" }

/** The box around everything a picture shows, in its own pixels */
async function boundsOf(file) {
    const { data, info } = await sharp(file).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true })
    let [left, top, right, bottom] = [info.width, info.height, -1, -1]
    for (let y = 0; y < info.height; y++)
        for (let x = 0; x < info.width; x++)
            if (data[y * info.width + x] > 6) {
                left = Math.min(left, x)
                right = Math.max(right, x)
                top = Math.min(top, y)
                bottom = Math.max(bottom, y)
            }
    if (right < 0) throw new Error(`${file} is empty`)
    return { left, top, width: right - left + 1, height: bottom - top + 1 }
}

const percent = (part, whole) => Number(((part / whole) * 100).toFixed(3))

/** One figure of several layers that share a canvas. Every layer becomes its own file, placed in percent of the figure's box.
 *  `lit` may make something else of the files, which then only lie in `to` for a while */
async function figure(name, scale, joints, lit, to = published) {
    const files = (await readdir(from(name))).filter((file) => /\.(png|webp)$/.test(file)).sort()
    const layers = await Promise.all(
        files.map(async (file) => ({ file: from(name, file), box: await boundsOf(from(name, file)) })),
    )
    const left = Math.min(...layers.map(({ box }) => box.left))
    const top = Math.min(...layers.map(({ box }) => box.top))
    const width = Math.max(...layers.map(({ box }) => box.left + box.width)) - left
    const height = Math.max(...layers.map(({ box }) => box.top + box.height)) - top
    scale ??= Math.min(1, 300 / Math.max(width, height))
    await mkdir(to(name), { recursive: true })
    const parts = await Promise.all(
        layers.map(async ({ file, box }) => {
            const part = basename(file)
                .replace(/^\d+-/, "")
                .replace(/\.\w+$/, "")
            const [action = "fixed", pivot] = joints?.[part] ?? []
            // A joint stays in the same place in the painting after its layer has been trimmed
            const aroundX = pivot ? percent(pivot[0] - box.left, box.width) : 50
            const aroundY = pivot ? percent(pivot[1] - box.top, box.height) : 50
            const size = { width: Math.round(box.width * scale), height: Math.round(box.height * scale) }
            await sharp(file)
                .extract(box)
                .resize(joints ? { ...size, fit: "fill" } : size)
                .avif(lit ? exact : joints ? { ...avif, quality: 56 } : avif)
                .toFile(to(name, `${part}.avif`))
            return {
                part,
                src: `/art/${name}/${part}.avif`,
                ...size,
                left: percent(box.left - left, width),
                top: percent(box.top - top, height),
                wide: percent(box.width, width),
                high: percent(box.height, height),
                ...(joints && { aroundX, aroundY, action }),
            }
        }),
    )
    if (joints) await lightsOf(name, layers, parts)
    const more = await lit?.(
        layers.map(({ box }, i) => ({
            file: to(name, `${parts[i].part}.avif`),
            width: parts[i].width,
            height: parts[i].height,
            place: [box.left - left, box.top - top, box.width, box.height].map((length) => length / width),
        })),
        parts,
        { left, top, width, height },
    )
    return { ratio: Number((width / height).toFixed(4)), parts, ...more }
}

// What each part does, see src/scripts/toys.js, and the point it turns around, in pixels of the original paintings before any trimming or resizing
const toys = {
    rocket: {
        smoke: ["puff", [700, 1480]],
        flame: ["burn", [870, 1290]],
        rocket: ["launch"],
        "speed-marks": ["streak"],
    },
    key: { top: ["press"] },
    terminal: { keyboard: ["type"], cursor: ["cursor"], output: ["lines"] },
    flask: { water: ["slosh", [1030, 1650]], check: ["float", [1025, 1220]], stopper: ["pop", [1024, 420]] },
    beacon: { mark: ["signal"], rays: ["pulse", [1024, 960]] },
    balloon: { balloon: ["lift", [1040, 1230]], parcel: ["swing", [1040, 1290]] },
    gavel: { block: ["struck", [667, 1640]], gavel: ["strike", [1790, 1470]] },
    ticket: { "front-ticket": ["offer", [300, 1500]], stub: ["flutter", [1430, 1370]] },
    tags: {
        "bottom-tag": ["fan-low", [330, 1600]],
        "middle-tag": ["fan", [590, 1130]],
        "top-tag": ["fan-high", [850, 660]],
    },
    door: { "floor-light": ["spill", [700, 1560]], star: ["turn"], door: ["open", [1215, 1014]] },
    trophy: { ribbon: ["ripple", [994, 760]], "ribbon-back": ["ripple", [994, 760]] },
    headphones: { "left-cup": ["beat", [900, 1400]], "right-cup": ["beat-right", [1150, 1400]], note: ["hum"] },
}

/** The light of each part of a toy, painted over the same painting: only what it changes, in the box of its part. Where the toy was lit as a
 *  whole, each part gets what is seen of it */
async function lightsOf(name, layers, parts) {
    const whole = from(name, "lit/whole.webp")
    const alphas = existsSync(whole)
        ? await Promise.all(layers.map(({ file }) => sharp(file).ensureAlpha().extractChannel(3).raw().toBuffer()))
        : null
    for (const [i, { file, box }] of layers.entries()) {
        const own = from(name, "lit", basename(file).replace(/\.\w+$/, ".webp"))
        if (!alphas && !existsSync(own)) continue
        const pixels = (picture) => sharp(picture).ensureAlpha().extract(box).raw().toBuffer()
        const [rest, lit] = await Promise.all([pixels(file), pixels(alphas ? whole : own)])
        const wide = alphas ? (await sharp(file).metadata()).width : 0
        let changed = 0
        for (let at = 0; at < lit.length; at += 4) {
            let there = rest[at + 3]
            if (alphas) {
                const pixel = at / 4
                const spot = (box.top + Math.floor(pixel / box.width)) * wide + box.left + (pixel % box.width)
                for (let over = i + 1; over < alphas.length; over++) there *= 1 - alphas[over][spot] / 255
            }
            const more = Math.max(...[0, 1, 2].map((c) => Math.abs(lit[at + c] - rest[at + c])))
            lit[at + 3] = Math.round(there * clamp((more - 3) / 12, 0, 1))
            if (lit[at + 3] > 40) changed++
        }
        if (changed < 400) continue
        const { part, width, height } = parts[i]
        await sharp(lit, { raw: { width: box.width, height: box.height, channels: 4 } })
            .resize({ width, height, fit: "fill" })
            .avif({ ...avif, quality: 56 })
            .toFile(to(name, `${part}-lit.avif`))
        parts[i].lit = `/art/${name}/${part}-lit.avif`
    }
}

/** The robot is alive, so the light of the fire is laid on him as he moves, see src/scripts/figure-light.js. His parts come as they are painted */
async function assemble(parts, places, canvas) {
    await turningKey()
    await sheet(parts, places)
    return { key: placeOfKey(canvas) }
}

/** The key as it turns */
async function turningKey() {
    const size = Math.round(2 * REACH * 0.46)
    const { data, width, height } = await turnOfKey(size)
    await sharp(data, { raw: { width, height, channels: 4 } })
        .avif({ quality: 48, effort: 5 })
        .toFile(join(root, "src/packs/key.avif"))
}
const placeOfKey = ({ left, top, width, height }) => ({
    columns: COLUMNS,
    rows: FRAMES / COLUMNS,
    left: percent(MIDDLE[0] - REACH - left, width),
    top: percent(MIDDLE[1] - REACH - top, height),
    wide: percent(2 * REACH, width),
    high: percent(2 * REACH, height),
})

/** All parts of the robot on one sheet, so that a first visit loads one file and not one for each. Every part learns where it lies there, as a
 *  CSS background */
async function sheet(files, places) {
    const room = 4
    const wide = 760
    const order = files.map((file, i) => ({ ...file, i })).filter(({ file }) => !/\/key\.avif$/.test(file))
    order.sort((a, b) => b.height - a.height)
    let [x, y, row] = [0, 0, 0]
    for (const part of order) {
        if (x + part.width > wide) [x, y, row] = [0, y + row + room, 0]
        Object.assign(part, { x, y })
        x += part.width + room
        row = Math.max(row, part.height)
    }
    const high = y + row
    for (const { i, x: left, y: top, width, height } of order)
        Object.assign(places[i], {
            size: `${percent(wide, width)}% ${percent(high, height)}%`,
            place: `${percent(left, wide - width)}% ${percent(top, high - height)}%`,
        })
    await mkdir(join(root, "src/packs"), { recursive: true })
    const parts = order.map(async ({ file, x: left, y: top }) => ({
        input: await sharp(file).png().toBuffer(),
        left,
        top,
    }))
    await sharp({ create: { width: wide, height: high, channels: 4, background: "#0000" } })
        .composite(await Promise.all(parts))
        .avif(avif)
        .toFile(join(root, "src/packs/robot.avif"))
}

/** His stick with the marshmallows */
async function stick() {
    const [{ file, w: width, h: height }] = JSON.parse(await readFile(from("scene/stick/stick.json"), "utf8"))
    await mkdir(to("robot"), { recursive: true })
    await sharp(from("scene/stick", file)).ensureAlpha().avif(avif).toFile(to("robot", "stick.avif"))
    return { width, height }
}

async function makeToys() {
    const made = {}
    // Decode one set of large layers at a time
    for (const [name, joints] of Object.entries(toys)) {
        // No picture of a part that is gone may stay
        await rm(to("toys", name), { recursive: true, force: true })
        made[name] = await figure(`toys/${name}`, null, joints)
    }
    await writeFile(join(root, "src/toys.json"), `${JSON.stringify(made, null, 4)}\n`)
}

const makers = {
    campfire: () => figure("campfire", 0.5),
    stick,
    robot: async () => {
        const folder = await mkdtemp(join(tmpdir(), "nts-robot-"))
        const { parts, ...more } = await figure("robot", 0.46, null, assemble, (...rest) => join(folder, ...rest))
        await rm(folder, { recursive: true })
        return {
            ...more,
            parts: parts.filter(({ part }) => part !== "key").map(({ src, width, height, ...rest }) => rest),
        }
    },
}
const wanted = process.argv.slice(2)
const unknown = wanted.filter((name) => name !== "toys" && !makers[name])
if (unknown.length)
    throw new Error(`Unknown art: ${unknown.join(", ")}. Expected: ${Object.keys(makers).join(", ")}, toys`)

const list = join(root, "src/art.json")
const made = await Promise.all(
    Object.entries(makers)
        .filter(([name]) => !wanted.length || wanted.includes(name))
        .map(async ([name, make]) => [name, await make()]),
)
if (made.length) {
    const before = wanted.length ? JSON.parse(await readFile(list, "utf8")) : {}
    await writeFile(list, `${JSON.stringify({ ...before, ...Object.fromEntries(made) }, null, 4)}\n`)
}
if (!wanted.length || wanted.includes("toys")) await makeToys()
