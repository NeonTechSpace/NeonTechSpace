// Packs the painted places of the page below the camp, each of them several sheets that lie behind one another, from art-source/places/.
// Run `pnpm run places`. Writes what src/scripts/place.js needs to know to src/places.json, the sheets in two sizes as packs, see
// src/scripts/pack.js, and a still picture of each place, which shows until its sheets are there and where there is no script
import { existsSync } from "node:fs"
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"

sharp.concurrency(2)
const root = fileURLToPath(new URL("..", import.meta.url))
const from = join(root, "art-source/places")
const NIGHT = "#070818"

async function pack(name, files) {
    const pictures = await Promise.all(files.map(([, file]) => readFile(file)))
    const head = Buffer.from(JSON.stringify(files.map(([id], i) => [id, pictures[i].length])))
    const length = Buffer.alloc(4)
    length.writeUInt32LE(head.length)
    const all = Buffer.concat([length, head, ...pictures])
    await writeFile(join(root, `src/packs/${name}.pack`), all)
    console.log(`${name}: ${files.length} pictures, ${Math.round(all.length / 1000)} kB`)
}

// Whose light it is where that is clear from the start. Elsewhere each part of it goes with the sheet it is seen on
const LIGHTS = { bridge: { bridge: [[-1060, 0, 4900, 1600]] } }
// The bridge leads from the island towards us: its depth at one place, and by how much more the nearest sheet moves there than the farthest for
// each pixel further to the right
const SLOPES = { bridge: { bridge: { at: 1580, depth: 0.56, slope: 0.00011 } } }

/** The boxes around all that a picture shows, in pixels of the painting. Where a wide empty strip runs through it, it falls into two, so that the
 *  page doesn't have to draw what is empty. All of them lie in the first one, which is the box around everything */
async function paintOf(file, [x, y, w, h], light) {
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const scale = w / info.width
    // Less than this nobody can see. Light is nothing where it is black
    const shows = (row, column) => {
        const i = (row * info.width + column) * 4
        return light ? Math.max(data[i], data[i + 1], data[i + 2]) * data[i + 3] > 255 : data[i + 3] > 1
    }
    /** The painted stretches of one side, leaving out every empty one that is wide enough to be worth it */
    const stretches = (from, to, painted) => {
        const found = []
        let empty = Infinity
        for (let at = from; at < to; at++) {
            if (!painted(at)) empty++
            else {
                if (empty * scale > 50) found.push([at, at])
                found.at(-1)[1] = at + 1
                empty = 0
            }
        }
        return found
    }
    const some = (from, to, is) => {
        for (let at = from; at < to; at++) if (is(at)) return true
        return false
    }
    const cut = ([left, top, right, low], across, last) => {
        const parts = across
            ? stretches(left, right, (column) => some(top, low, (row) => shows(row, column))).map(([a, b]) => [
                  a,
                  top,
                  b,
                  low,
              ])
            : stretches(top, low, (row) => some(left, right, (column) => shows(row, column))).map(([a, b]) => [
                  left,
                  a,
                  right,
                  b,
              ])
        const [one] = parts
        if (parts.length === 1 && last && one.every((side, i) => side === [left, top, right, low][i])) return parts
        return parts.flatMap((part) => cut(part, !across, parts.length === 1))
    }
    const islands = cut([0, 0, info.width, info.height], true, false)
    const around = [0, 1, 2, 3].map((i) => Math[i < 2 ? "min" : "max"](...islands.map((island) => island[i])))
    // A little more, as the edges are soft
    return [around, ...(islands.length > 1 ? islands : [])].map(([left, top, right, low]) => {
        const [from, high] = [Math.max(0, left - 2), Math.max(0, top - 2)]
        const [to, deep] = [Math.min(info.width, right + 2), Math.min(info.height, low + 2)]
        return [x + from * scale, y + high * scale, (to - from) * scale, (deep - high) * scale].map(Math.round)
    })
}

/** A picture that covers only a part of the painting, as it lies on one of this size. What is beyond the edges is cut off */
async function laid(file, [x, y, w, h], box, scale, [width, height], blend = "over") {
    const [left, top] = [x - box[0], y - box[1]].map((side) => Math.round(side * scale))
    const [wide, high] = [w, h].map((side) => Math.round(side * scale))
    const [cutLeft, cutTop] = [Math.max(0, -left), Math.max(0, -top)]
    const whole = await sharp(file).resize(wide, high, { fit: "fill" }).ensureAlpha().png().toBuffer()
    const input = await sharp(whole)
        .extract({
            left: cutLeft,
            top: cutTop,
            width: Math.min(wide, width - left) - cutLeft,
            height: Math.min(high, height - top) - cutTop,
        })
        .png()
        .toBuffer()
    return { input, left: Math.max(0, left), top: Math.max(0, top), blend }
}

/** The light of one state, cut into a picture for each sheet it belongs to */
async function lights(place, name, size, box, sheets, parts, folder) {
    const file = (id) => join(from, place, size, `${id}.avif`)
    // Light is soft, so half the pixels are enough
    const whole = await sharp(file(name)).metadata()
    const [width, height] = [whole.width, whole.height].map((side) => Math.round(side / 2))
    const data = await sharp(file(name)).resize(width, height, { fit: "fill" }).ensureAlpha().raw().toBuffer()
    const scale = width / box[2]
    const owners = sheets.filter(
        ({ frames, light, shines, drift, of }) => !frames && !light && !shines && !drift && !of,
    )
    // How much of each sheet is seen at rest
    const seen = new Map()
    if (!LIGHTS[place]) {
        const left = new Float32Array(width * height).fill(1)
        for (const { name: id } of owners.toReversed()) {
            // What stands on a sheet as a part of its own belongs to it
            const standing = parts.filter(({ sheet, blend }) => sheet === id && blend !== "screen")
            const alpha = await sharp(
                await sharp(file(id)).resize(width, height, { fit: "fill" }).ensureAlpha().png().toBuffer(),
            )
                .composite(
                    await Promise.all(
                        standing
                            .filter((part) => existsSync(file(part.name)))
                            .map((part) => laid(file(part.name), part.box, box, scale, [width, height])),
                    ),
                )
                .extractChannel(3)
                .raw()
                .toBuffer()
            seen.set(
                id,
                left.map((share, i) => share * (alpha[i] / 255)),
            )
            for (let i = 0; i < left.length; i++) left[i] *= 1 - alpha[i] / 255
        }
    }
    const found = []
    for (const { name: id } of owners) {
        const reach = LIGHTS[place]?.[id]
        if (LIGHTS[place] && !reach) continue
        const own = Buffer.from(data)
        let [x0, y0, x1, y1] = [width, height, 0, 0]
        for (let y = 0; y < height; y++)
            for (let x = 0; x < width; x++) {
                const i = y * width + x
                const [X, Y] = [box[0] + x / scale, box[1] + y / scale]
                const share = reach
                    ? Number(reach.some(([x, y, right, low]) => X >= x && Y >= y && X < right && Y < low))
                    : seen.get(id)[i]
                own[i * 4 + 3] = Math.round(data[i * 4 + 3] * share)
                const shines = Math.max(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) * (own[i * 4 + 3] / 255)
                if (shines < 3) continue
                ;[x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + 1), Math.max(y1, y + 1)]
            }
        if (x1 <= x0) continue
        const [w, h] = [x1 - x0, y1 - y0]
        const out = join(folder, `${place}-${size}-${name}-${id}.avif`)
        await sharp(own, { raw: { width, height, channels: 4 } })
            .extract({ left: x0, top: y0, width: w, height: h })
            .avif({ quality: 60, effort: 4, chromaSubsampling: "4:4:4" })
            .toFile(out)
        found.push({
            owner: id,
            file: out,
            box: [box[0] + x0 / scale, box[1] + y0 / scale, w / scale, h / scale].map(Math.round),
        })
    }
    return found
}

const folder = await mkdtemp(join(tmpdir(), "places-"))
const places = {}
for (const place of await readdir(from)) {
    const about = JSON.parse(await readFile(join(from, place, "layers.json"), "utf8"))
    const sheets = []
    for (const { name, depth, blend, move, water } of about.layers) {
        // The page darkens what lies under its words itself, where they really are, see src/styles/ground.css
        if (name === "quiet") continue
        sheets.push({
            name,
            depth,
            // The lamps have two states that take turns, all other light, such as haze and shafts, stays as it is
            ...(blend === "screen" && (/@[ab]$/.test(name) ? { light: name.at(-1) } : { shines: true })),
            ...(move.driftX && { drift: [move.driftX, move.seconds] }),
            // The far and the near edge of what ripples
            ...(water && { water }),
        })
        // Small pictures that change, such as the steam of the mugs, one beside the other in one file
        for (const { name: loop, depth: far, box, frames, seconds } of about.loops.filter(
            ({ after }) => after === name,
        ))
            sheets.push({ name: loop, depth: far, box, frames, seconds })
    }
    // Plants and lanterns that were cut loose, so that they can sway and swing around their own points. They move along with their sheet
    const parts = about.parts ?? []
    const swingOf = ({ pivot, kind, degrees, seconds }) => ({ pivot, degrees, seconds, hangs: kind === "hang" })
    for (const part of parts) {
        const { name, box, kind, blend, phase, parent, follow } = part
        // A light goes wherever the thing goes that it shines from
        const { sheet: of, depth } = parts.find((one) => one.name === follow) ?? part
        const there = ["normal", "small"].filter((size) => existsSync(join(from, place, size, `${name}.avif`)))
        sheets.push({
            name,
            of,
            depth,
            ...(blend === "screen" && { light: phase }),
            boxes: Object.fromEntries(there.map((size) => [size, box])),
            // What hangs on another part turns with that one as well, which comes first
            ...(kind !== "fixed" && {
                swings: [...(parent ? [swingOf(parts.find((one) => one.name === parent))] : []), swingOf(part)],
            }),
        })
    }
    const order = about.drawOrder
    if (order) sheets.sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name))
    const whole = about.layers[0].box
    const cut = about.small.layers[0]
    const boxes = { normal: whole, small: [cut.x, cut.y, cut.w, cut.h] }
    // Each light becomes one piece for every sheet it lies on, in the place the whole of it had
    const files = {}
    for (const [size, box] of Object.entries(boxes)) {
        files[size] = new Map(sheets.map(({ name }) => [name, join(from, place, size, `${name}.avif`)]))
        for (const { name } of sheets.filter(({ light, owner, of }) => light && !owner && !of))
            for (const { owner, file, box: lies } of await lights(place, name, size, box, sheets, parts, folder)) {
                const light = name.at(-1)
                const id = `${name}-${owner}`
                files[size].set(id, file)
                const known = sheets.find((sheet) => sheet.name === id)
                if (known) known.boxes[size] = lies
                else {
                    const { depth } = sheets.find((sheet) => sheet.name === owner)
                    const at = sheets.findLastIndex((sheet) => sheet.name === name || sheet.name.startsWith(`${name}-`))
                    sheets.splice(at + 1, 0, { name: id, owner, depth, light, boxes: { [size]: lies } })
                }
            }
    }
    const all = sheets.filter(({ light, owner, of }) => !light || owner || of)
    // Most sheets are empty for the larger part, and what is empty need not be drawn: where the paint of each one is
    for (const sheet of all.filter(({ frames }) => !frames))
        sheet.paint = Object.fromEntries(
            await Promise.all(
                Object.entries(boxes)
                    .filter(([size]) => !sheet.boxes || sheet.boxes[size])
                    .map(async ([size, box]) => [
                        size,
                        await paintOf(files[size].get(sheet.name), sheet.boxes?.[size] ?? box, sheet.light),
                    ]),
            ),
        )
    for (const sheet of all) Object.assign(sheet, SLOPES[place]?.[sheet.owner ?? sheet.of ?? sheet.name])
    places[place] = {
        high: about.artboard[1],
        night: NIGHT,
        boxes,
        // How many pixels the sheets of each size have
        pixels: Object.fromEntries(
            await Promise.all(
                Object.keys(boxes).map(async (size) => {
                    const { width, height } = await sharp(files[size].get(all[0].name)).metadata()
                    return [size, [width, height]]
                }),
            ),
        ),
        sheets: all.map(({ owner: _, of: __, ...sheet }) => sheet),
    }
    for (const [size, box] of Object.entries(boxes)) {
        const file = (name) => files[size].get(name)
        await pack(
            `place-${place}-${size}`,
            all.filter((sheet) => !sheet.boxes || sheet.boxes[size]).map(({ name }) => [name, file(name)]),
        )
        const { width, height } = await sharp(file(all[0].name)).metadata()
        const layers = await Promise.all(
            sheets
                .filter(
                    ({ frames, light, owner, boxes: lies }) =>
                        !frames && !owner && light !== "b" && (!lies || lies[size]),
                )
                .map(async ({ name, light, shines, boxes: lies }) =>
                    lies
                        ? laid(
                              join(from, place, size, `${name}.avif`),
                              lies[size],
                              box,
                              width / box[2],
                              [width, height],
                              light || shines ? "screen" : "over",
                          )
                        : {
                              input: await sharp(join(from, place, size, `${name}.avif`))
                                  .resize(width, height, { fit: "fill" })
                                  .png()
                                  .toBuffer(),
                              left: 0,
                              top: 0,
                              blend: light || shines ? "screen" : "over",
                          },
                ),
        )
        const flat = await sharp({ create: { width, height, channels: 3, background: NIGHT } })
            .composite(layers)
            .png()
            .toBuffer()
        await sharp(flat)
            .resize({ width: Math.min(width, 2600) })
            .avif({ quality: 46, effort: 4 })
            .toFile(join(root, `src/packs/place-${place}-${size}.avif`))
        boxes[size] = box.map(Math.round)
    }
}
await rm(folder, { recursive: true })
await writeFile(join(root, "src/places.json"), `${JSON.stringify(places, null, 4)}\n`)
