// Cuts the painted camp in art-source/scene/ into the pictures that src/scripts/stage.js draws, and writes their list to src/scene.json.
// Run `pnpm run scene`. The painting is one artboard of 3840 x 2160, and scene.json there says where every picture lies, how it is laid over
// those behind it and how it moves. Pictures that never move apart become one, and soft light is kept in few pixels.
// A first visit would wait long for two hundred files, so they come in a few packs, see src/scripts/pack.js:
// `camp` is all the first look needs, `light` the large fire, `sharp` the finer pictures for large screens, and `face` the conductor's face
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { basename, join } from "node:path"
import { fileURLToPath } from "node:url"
import { isMainThread, Worker, workerData } from "node:worker_threads"
import sharp from "sharp"
import { FIGURES, shadowOf } from "./shadows.mjs"

// Every worker takes its share of the pictures
const WORKERS = 10
if (!isMainThread) sharp.concurrency(1)

const root = fileURLToPath(new URL("..", import.meta.url))
const from = (...parts) => join(root, "art-source/scene", ...parts)
const folder = isMainThread ? await mkdtemp(join(tmpdir(), "nts-scene-")) : workerData.folder
const to = (...parts) => join(folder, ...parts)
const open = (...parts) => join(root, "public/art/conductor", ...parts)
const scene = JSON.parse(await readFile(from("scene.json"), "utf8"))
const layerOf = (name) => scene.layers.find((layer) => layer.name === name)

/** A picture as numbers from 0 to 1, its colors multiplied by its alpha */
async function pixelsOf(file) {
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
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

// ---------- pictures that stay together ----------
const merged = {
    "Night sky": ["Nebula in cut paper", "Stars, far", "Stars, near"],
    "Ringed planet": ["Night side of the planet"],
    "Gem moon": ["Night side of the moon"],
}
/** What belongs to which thing, by its name. On narrow screens the things stand elsewhere, see src/styles/camp.css */
const groups = [
    // On the water, though the planet shines there too
    ["lake", /^Glints/],
    ["moon", /moon/],
    ["planet", /planet/],
    ["lake", /horizon|^Wave|water|lake|^Glints/],
    ["sky", /^Night sky|^Nebula|^Stars/],
    ["hole", /hole|disk/i],
    ["robot", /robot|^Stick|plant 1[34]/i],
    ["conductor", /conductor|plant 1[12]/i],
    ["bench", /bench|mug|plant (6|7|8|9|10)$/i],
    ["wood", /firewood/i],
    ["leaves-left", /leaves on the left/i],
    ["leaves-right", /leaves on the right/i],
    ["reeds-left", /reeds on the left/],
    ["reeds-right", /reeds on the right/],
    ["stones-left", /stones on the left/i],
    ["stones-right", /stones on the right/i],
    ["grade", /^Bloom|^Darker rim/],
    ["ground", /ground|^Pool|^Breath|^Crumbs/i],
    ["fire", /./],
]
const groupOf = ({ name, contains }) => groups.find(([, like]) => [name, ...contains].some((one) => like.test(one)))[0]
// The living figures, the turning disk and the inside of the hole are not pictures of this list
const isLive = ({ name, role }) =>
    role === "hole" || role === "firelight-dance" || (/conductor|robot|^Stick/i.test(name) && !/^Earth/.test(name))
const earth = scene.layers.findIndex(({ name }) => /^Earth at the feet/.test(name))
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-")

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

if (isMainThread) {
    await Promise.all([...["half", "full", "face"].map((size) => mkdir(to(size))), mkdir(open(), { recursive: true })])
}

async function save(name, image, width, height, sharpest = 1) {
    const soft = Math.max(sharpest, await softness(image, width, height))
    const source = await image.raw().toBuffer()
    await Promise.all(
        [
            ["full", Math.max(1, soft)],
            ["half", Math.max(2, soft)],
        ].map(([size, factor]) =>
            sharp(source, { raw: { width, height, channels: 4 } })
                .resize(Math.max(1, Math.round(width / factor)), Math.max(1, Math.round(height / factor)), {
                    fit: "fill",
                })
                .avif({ quality: soft > 1 ? 56 : 52, effort: 3, chromaSubsampling: "4:4:4" })
                .toFile(to(size, `${name}.avif`)),
        ),
    )
}

const list = []
const work = []
const gone = new Set(Object.values(merged).flat())
for (const [i, layer] of scene.layers.entries()) {
    const { name, file, x, y, w, h, blend, opacity, g, role, repeatX, depth } = layer
    if (isLive(layer) || gone.has(name)) continue
    const group = groupOf(layer)
    const id = /^Reeds behind/.test(name) ? group : slug(name)
    const piece = /firewood (\d)$/i.exec(name)?.[1]
    const entry = {
        id,
        group,
        box: [x, y, w, h],
        blend,
        opacity,
        g,
        ...(role && { role }),
        ...((repeatX || /^Embers,/.test(name)) && { depth: depth ?? 0 }),
        // The piece of wood it is, or that it lights
        ...(piece && { wood: Number(piece) }),
        front: i >= earth,
    }
    if (name === "Shadows on the ground") {
        // The painted shadows of the bench and the stones stay. Those of the two at the fire are worked out, since they fall far
        const ownerOf = (left, top) => {
            if (top > 112 || (left > 487 && left < 900 && top > 80)) return "bench"
            return top < 58 && (left < 316 || left > 1150) ? "stones" : null
        }
        for (const [owner, where] of [
            ["bench", "bench"],
            ["stones", "ground"],
        ]) {
            list.push({ ...entry, id: `shadow-${owner}`, group: where })
            work.push(async () => {
                const own = await pixelsOf(from(file))
                const { width, height, data } = own
                const scale = width / 1400
                for (let row = 0; row < height; row++)
                    for (let column = 0; column < width; column++)
                        if (ownerOf(column / scale, row / scale) !== owner)
                            data.fill(0, (row * width + column) * 4, (row * width + column) * 4 + 4)
                return save(`shadow-${owner}`, picture(own), width, height, 2)
            })
        }
        for (const owner of Object.keys(FIGURES)) {
            const [left, right, top, bottom] = FIGURES[owner].box
            list.push({
                ...entry,
                id: `shadow-${owner}`,
                group: owner,
                role: "shadow",
                box: [left, top, right - left, bottom - top],
            })
            work.unshift(async () => {
                const { data, width, height } = shadowOf(owner, 8)
                const soft = sharp(data, { raw: { width, height, channels: 4 } })
                    .blur(0.9)
                    .avif({ quality: 64, effort: 3, chromaSubsampling: "4:4:4" })
                await Promise.all(["full", "half"].map((size) => soft.clone().toFile(to(size, `shadow-${owner}.avif`))))
            })
        }
        continue
    }
    list.push(entry)
    work.push(async () => {
        if (!merged[name]) return save(id, sharp(from(file)).ensureAlpha(), w, h)
        const base = await pixelsOf(from(file))
        for (const next of merged[name]) {
            const over = layerOf(next)
            lay(base, await pixelsOf(from(over.file)), { ...over, x: over.x - x, y: over.y - y })
        }
        return save(id, picture(base), w, h)
    })
}
// The light of a large fire lies on the ground, and the shadows lie on that light. Those of the two at the fire also fall on the plants
// and stones behind them, where they stand on a phone
const putBefore = (next, ids) => {
    const moved = ids.map(
        (id) =>
            list.splice(
                list.findIndex((one) => one.id === id),
                1,
            )[0],
    )
    list.splice(
        list.findIndex(({ id }) => id === next),
        0,
        ...moved,
    )
}
putBefore("breath-of-mist-over-the-grass", ["shadow-bench", "shadow-stones"])
putBefore("big-firelight-in-the-air", ["shadow-conductor", "shadow-robot"])
const ids = list.map(({ id }) => id)
if (new Set(ids).size < ids.length) throw new Error("Two pictures have the same name")
for (const [name, file] of [
    ["hole-empty", "hole/hole-core-empty.webp"],
    ["hole-rim", "hole/hole-core-rim.webp"],
    ["log", "fire/feed-log.webp"],
    ["log-burnt", "fire/feed-log-burnt.webp"],
])
    work.push(async () => {
        const { width, height } = await sharp(from(file)).metadata()
        return save(name, sharp(from(file)).ensureAlpha(), width, height)
    })
work.push(async () => {
    const disk = sharp(join(root, "art-source/camp/hole-disk-top.png")).ensureAlpha()
    await disk
        .clone()
        .resize(1760)
        .avif({ quality: 56, effort: 3, chromaSubsampling: "4:4:4" })
        .toFile(to("full", "disk.avif"))
    await disk
        .clone()
        .resize(1000)
        .avif({ quality: 56, effort: 3, chromaSubsampling: "4:4:4" })
        .toFile(to("half", "disk.avif"))
    const inside = sharp(join(root, "art-source/camp/hole-inside.png")).removeAlpha().avif({ quality: 70 })
    await Promise.all(["full", "half"].map((size) => inside.clone().toFile(to(size, "inside.avif"))))
})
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
work.push(async () => {
    const [left, top, width, height] = [840, 712, 640, 900]
    const whole = await sharp({ create: { width, height, channels: 4, background: "#0000" } })
        .composite(
            scene.layers
                .filter(({ name }) => /^Conductor, /.test(name))
                .map(({ file, x, y }) => {
                    return { input: from(file), left: x - left, top: y - top }
                }),
        )
        .png()
        .toBuffer()
    await sharp(whole)
        .extract({ left: 10, top: 10, width: 608, height: 873 })
        .resize(584, 838, { fit: "fill" })
        .webp({ quality: 88, alphaQuality: 95 })
        .toFile(open("mascot.webp"))
})

// The conductor is alive, so the night and the fire on him are pictures of their own, in percent of his box. What lies on his face is left
// out, since the face moves and takes its light from src/scripts/conductor-face.js
const CONDUCTOR = [849.8, 721.8, 608.5, 873.2]
const onFace = (x, y) => {
    const inside = ([left, top, right, bottom]) =>
        Math.min(1, Math.max(0, Math.min(x - left, right - x, y - top, bottom - y) / 8 + 0.5))
    return Math.max(inside([918, 1128, 1330, 1380]), inside([1310, 1128, 1400, 1302]))
}
const conductor = [
    ["night", "Night side of conductor"],
    ["light", "Firelight on conductor"],
    ["blaze", "Big firelight on conductor"],
    ["dance", "Big firelight on conductor, dancing"],
].map(([name, layer]) => {
    const { file, x, y, w, h, opacity } = layerOf(layer)
    work.push(async () => {
        const own = await pixelsOf(from(file))
        for (let row = 0; row < own.height; row++)
            for (let column = 0; column < own.width; column++) {
                const left = 1 - onFace(x + column, y + row)
                if (left < 1) for (let c = 0; c < 4; c++) own.data[(row * own.width + column) * 4 + c] *= left
            }
        await picture(own)
            .avif({ quality: 52, effort: 3 })
            .toFile(open(`${name}.avif`))
    })
    const [left, top, wide, high] = CONDUCTOR
    const percent = (part, whole) => `${((part / whole) * 100).toFixed(3)}%`
    return {
        name,
        opacity,
        place: `left:${percent(x - left, wide)};top:${percent(y - top, high)};width:${percent(w, wide)};height:${percent(h, high)}`,
    }
})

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
    const { from_: wood, to: rest } = scene.throw
    await writeFile(
        join(root, "src/scene.json"),
        `${JSON.stringify({ wood, rest, conductor, robot: layerOf("Big firelight on robot").opacity, layers: list }, null, 4)}\n`,
    )
    // Late is what only a fed fire shows
    const isLate = (file) => /^(big-firelight|log\.|log-burnt)/.test(file)
    const files = (folder) => readdir(folder).then((names) => names.sort().map((name) => join(folder, name)))
    const half = await files(to("half"))
    const finer = []
    for (const file of half) {
        const fine = join(to("full"), basename(file))
        if (!(await readFile(file)).equals(await readFile(fine))) finer.push(fine)
    }
    await mkdir(join(root, "src/packs"), { recursive: true })
    for (const [name, parts] of Object.entries({
        camp: half.filter((file) => !isLate(basename(file))),
        light: half.filter((file) => isLate(basename(file))),
        sharp: finer,
        face: [...(await files(join(root, "art-source/conductor"))), ...(await files(to("face")))],
    })) {
        const pictures = await Promise.all(parts.map((file) => readFile(file)))
        const head = Buffer.from(
            JSON.stringify(parts.map((file, i) => [basename(file).replace(/\.\w+$/, ""), pictures[i].length])),
        )
        const length = Buffer.alloc(4)
        length.writeUInt32LE(head.length)
        const pack = Buffer.concat([length, head, ...pictures])
        await writeFile(join(root, `src/packs/${name}.pack`), pack)
        console.log(`${name}: ${parts.length} pictures, ${Math.round(pack.length / 1000)} kB`)
    }
    await rm(folder, { recursive: true })
} else for (const [i, job] of work.entries()) if (i % WORKERS === workerData.share) await job()
