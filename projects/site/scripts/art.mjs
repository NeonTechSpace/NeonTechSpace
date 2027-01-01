// Cuts the painted originals in art-source/ into the small files in public/art/, and writes where each moving part sits in its
// figure to src/art.json and src/toys.json. Run `pnpm run art` for everything, or `pnpm run art toys` for the toys alone
import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { basename, join } from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"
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

/** One still picture, trimmed to what it shows, in the widths it is used in */
async function picture(name, file, widths) {
    const box = await boundsOf(file)
    await mkdir(to("camp"), { recursive: true })
    const sizes = widths.filter((width) => width <= box.width)
    if (!sizes.length) sizes.push(box.width)
    await Promise.all(
        sizes.map((width) =>
            sharp(file)
                .extract(box)
                .resize({ width })
                .avif(avif)
                .toFile(to("camp", `${name}-${width}.avif`)),
        ),
    )
    return {
        width: sizes.at(-1),
        height: Math.round((box.height / box.width) * sizes.at(-1)),
        src: `/art/camp/${name}-${sizes.at(-1)}.avif`,
        srcset: sizes.map((width) => `/art/camp/${name}-${width}.avif ${width}w`).join(", "),
    }
}

// Turning points are in pixels of the original paintings, before any trimming or resizing
const toys = {
    rocket: { rocket: ["launch"] },
    key: { top: ["press"] },
    terminal: { keyboard: ["type"], cursor: ["cursor"], output: ["lines"] },
    flask: { water: ["slosh", [1030, 1650]], check: ["float", [1025, 1220]], stopper: ["pop", [1024, 420]] },
    beacon: { mark: ["signal"], rays: ["pulse"] },
    balloon: { balloon: ["lift", [1040, 1230]], parcel: ["swing", [1040, 1290]] },
    gavel: { gavel: ["strike", [572, 379]] },
    ticket: { stub: ["flutter", [1430, 1370]] },
    tags: { tags: ["dangle", [613, 345]] },
    door: { door: ["open", [292, 342]] },
    trophy: { trophy: ["rock", [320, 513]] },
    headphones: { headphones: ["sway", [255, 75]] },
}

/** The robot is alive, so the night and the fire of the painting lie on each of his parts and move with it. The light that comes and goes with
 *  the fire is two more pictures of each part. Only what can be seen of a part is painted light, the rest stays as it is */
const ROBOT = { left: 2327, top: 763, width: 769, height: 844 }
async function light(parts, places, canvas) {
    const { layers } = JSON.parse(await readFile(from("scene/scene.json"), "utf8"))
    // All of him at the size his parts have
    const scale = parts[0].width / (parts[0].place[2] * ROBOT.width)
    const whole = { width: Math.round(ROBOT.width * scale), height: Math.round(ROBOT.height * scale) }
    const passOf = async (name) => {
        const { file, x, y, w, h, opacity } = layers.find((layer) => layer.name === name)
        const room = 40
        const size = [w, h].map((length) => Math.round(length * scale))
        const input = await sharp(from("scene", file))
            .resize(...size, { fit: "fill" })
            .toBuffer()
        const wide = await sharp({
            create: {
                width: whole.width + 2 * room,
                height: whole.height + 2 * room,
                channels: 4,
                background: "#0000",
            },
        })
            .composite([
                {
                    input,
                    left: room + Math.round((x - ROBOT.left) * scale),
                    top: room + Math.round((y - ROBOT.top) * scale),
                },
            ])
            .png()
            .toBuffer()
        const data = await sharp(wide)
            .extract({ left: room, top: room, ...whole })
            .raw()
            .toBuffer()
        return { data, opacity }
    }
    const [night, fire, blaze, dance] = await Promise.all(
        ["Night side of robot", "Firelight on robot", "Big firelight on robot", "Big firelight on robot, dancing"].map(
            passOf,
        ),
    )
    const opened = await Promise.all(
        parts.map(async ({ file, width, height, place }) => ({
            file,
            width,
            height,
            left: Math.round(place[0] * whole.width),
            top: Math.round(place[1] * ROBOT.width * scale),
            data: await sharp(file).ensureAlpha().raw().toBuffer(),
        })),
    )
    // How much of a pixel is left for a part after all that lies in front of it, from the nearest part to the furthest
    const free = new Float32Array(whole.width * whole.height).fill(1)
    for (const { file, width, height, left, top, data } of opened.toReversed()) {
        const own = Buffer.from(data)
        const lights = [blaze, dance].map(({ data: pass }) => ({ pass, out: Buffer.alloc(data.length) }))
        for (let y = 0; y < height; y++)
            for (let x = 0; x < width; x++) {
                const [X, Y] = [Math.min(whole.width - 1, x + left), Math.min(whole.height - 1, y + top)]
                const i = (y * width + x) * 4
                const o = Y * whole.width + X
                const seen = free[o]
                const [dark, lit] = [night, fire].map((pass) => (pass.data[o * 4 + 3] / 255) * pass.opacity * seen)
                for (let c = 0; c < 3; c++) {
                    const shaded = data[i + c] * (1 - dark + (dark * night.data[o * 4 + c]) / 255)
                    own[i + c] = Math.round(shaded * (1 - lit) + fire.data[o * 4 + c] * lit)
                    for (const { pass, out } of lights) out[i + c] = pass[o * 4 + c]
                }
                for (const { pass, out } of lights)
                    out[i + 3] = Math.round((pass[o * 4 + 3] * seen * data[i + 3]) / 255)
                free[o] = seen * (1 - data[i + 3] / 255)
            }
        const raw = { raw: { width, height, channels: 4 } }
        await Promise.all([
            sharp(own, raw).avif(exact).toFile(file.replace(".avif", "-lit.avif")),
            ...["blaze", "dance"].map((name, i) =>
                sharp(lights[i].out, raw)
                    .avif(exact)
                    .toFile(file.replace(".avif", `-${name}.avif`)),
            ),
        ])
        await rename(file.replace(".avif", "-lit.avif"), file)
        if (/\/key\.avif$/.test(file)) await turningKey(data, own)
    }
    await sheets(parts, places)
    return { key: placeOfKey(canvas) }
}

/** The key as it turns. The night and the fire change its colors as they change those of the painted key */
async function turningKey(painted, lit) {
    const size = Math.round(2 * REACH * 0.46)
    const { data, width, height } = await turnOfKey(size)
    for (let c = 0; c < 3; c++) {
        // The straight line that leads from the painted colors to the lit ones
        let [n, x, y, xx, xy] = [0, 0, 0, 0, 0]
        for (let i = 0; i < painted.length; i += 4) {
            if (painted[i + 3] < 250) continue
            const [a, b] = [painted[i + c], lit[i + c]]
            n++
            x += a
            y += b
            xx += a * a
            xy += a * b
        }
        const slope = (n * xy - x * y) / (n * xx - x * x)
        const start = (y - slope * x) / n
        for (let i = c; i < data.length; i += 4)
            data[i] = Math.min(255, Math.max(0, Math.round(start + slope * data[i])))
    }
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

/** All parts of the robot on one sheet, and the two lights of the large fire on sheets of the same kind. A first visit then loads three
 *  files instead of seventy. Every part learns where it lies on them, as a CSS background */
async function sheets(files, places) {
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
    await Promise.all(
        ["", "-blaze", "-dance"].map(async (name) =>
            sharp({ create: { width: wide, height: high, channels: 4, background: "#0000" } })
                .composite(
                    await Promise.all(
                        order.map(async ({ file, x: left, y: top }) => ({
                            input: await sharp(file.replace(".avif", `${name}.avif`))
                                .png()
                                .toBuffer(),
                            left,
                            top,
                        })),
                    ),
                )
                .avif(name ? { ...avif, quality: 50 } : avif)
                .toFile(join(root, `src/packs/robot${name}.avif`)),
        ),
    )
}

/** His stick with the marshmallows: the quiet light of the fire is always on it, and the big one is a picture of its own */
async function stick() {
    const [own, quiet, big] = JSON.parse(await readFile(from("scene/stick/stick.json"), "utf8"))
    const file = ({ file: name }) => from("scene/stick", name)
    const light = sharp(file(quiet)).ensureAlpha()
    const { data, info } = await light.raw().toBuffer({ resolveWithObject: true })
    for (let i = 3; i < data.length; i += 4) data[i] = Math.round(data[i] * quiet.opacity)
    const input = await sharp(data, { raw: info }).png().toBuffer()
    const whole = await sharp(file(own))
        .composite([{ input, left: quiet.x - own.x, top: quiet.y - own.y }])
        .png()
        .toBuffer()
    await mkdir(to("robot"), { recursive: true })
    await Promise.all([
        sharp(whole).avif(avif).toFile(to("robot", "stick.avif")),
        sharp(file(big)).avif(avif).toFile(to("robot", "stick-blaze.avif")),
    ])
    return { width: own.w, height: own.h }
}

async function makeToys() {
    const made = {}
    // Decode one set of large layers at a time
    for (const [name, joints] of Object.entries(toys)) made[name] = await figure(`toys/${name}`, null, joints)
    await writeFile(join(root, "src/toys.json"), `${JSON.stringify(made, null, 4)}\n`)
}

const makers = {
    campfire: () => figure("campfire", 0.5),
    stick,
    robot: async () => {
        const folder = await mkdtemp(join(tmpdir(), "nts-robot-"))
        const { parts, ...more } = await figure("robot", 0.46, null, light, (...rest) => join(folder, ...rest))
        await rm(folder, { recursive: true })
        return {
            ...more,
            parts: parts.filter(({ part }) => part !== "key").map(({ src, width, height, ...rest }) => rest),
        }
    },
    // The soil below the camp, painted like the one around the fire but without its pit
    ground: () => picture("ground", from("camp/ground.png"), [1600, 2800]),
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
