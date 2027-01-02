// The painted places below the camp. Each is several sheets one behind the other, which this lays on one canvas: the nearer a sheet is, the more it
// moves as somebody scrolls past or moves the pointer. The lamps breathe, steam rises from the mugs, and src/scripts/life.js
// is in the air. Nothing of it loads before one gets near
import places from "../places.json" with { type: "json" }
import { drawLife, windAt } from "./life.js"
import { clamp, mix, smooth } from "./light.js"
import { unpack } from "./pack.js"

const files = import.meta.glob("../packs/place-*.pack", { query: "?url", import: "default", eager: true })
// How far the nearest sheet goes to each side, and how far up and down, in pixels of the painting. The farthest stays where it is, except that
// it goes a little the other way as we look up and down
const [TRAVEL, RISE, LEVEL] = [240, 130, 0.15]
// Where the nearest ground begins to go over into the night below it, and where it has
const DARK = [1350, 1460]
// How many seconds the lamps take from one state to the other and back
const LAMPS = 8
const touches = matchMedia("(pointer: coarse)").matches && !navigator.connection?.saveData

export function mountPlaces() {
    for (const element of document.querySelectorAll("[data-place]")) mount(element)
}

/** What has to be drawn of a picture that lies there: a piece for each of its painted parts, as where it is in the picture and in the painting */
function piecesOf({ width, height }, [x, y, w, h], [, ...parts] = []) {
    if (!parts.length) return [[0, 0, width, height, x, y, w, h]]
    return parts.flatMap(([left, top, wide, high]) => {
        // In whole pixels of the picture, so that nothing of it gets softer
        const [from, to] = [(left - x) / w, (left + wide - x) / w].map((at) => clamp(at, 0, 1) * width)
        const [up, down] = [(top - y) / h, (top + high - y) / h].map((at) => clamp(at, 0, 1) * height)
        const [X, Y] = [Math.floor(from), Math.floor(up)]
        const [across, deep] = [Math.ceil(to) - X, Math.ceil(down) - Y]
        if (to <= from || down <= up) return []
        return [
            [X, Y, across, deep, x + (X / width) * w, y + (Y / height) * h, (across / width) * w, (deep / height) * h],
        ]
    })
}

function mount(element) {
    const root = document.documentElement
    const name = element.dataset.place
    const { sheets: all, boxes, pixels: sizes, high, night } = places[name]
    let sheets = all
    // The sheets of the size that was loaded last, until their pictures are open
    let coming = all
    const canvas = Object.assign(document.createElement("canvas"), { className: "place-live" })
    const pen = canvas.getContext("2d")
    let size = null
    let asked = null
    let fresh = false
    let waiting = new Map()
    let pictures = null
    let made = ""
    let view = null
    let near = false
    let seen = false
    let frame = 0
    let before = 0
    let scrolled = -1
    let time = 0
    // How much it moves. It begins at rest, as the picture under it
    let awake = 0
    // Where the pointer is, from -0.5 to 0.5 to the right and down, and how far the view has followed it
    let pointer = [0, 0]
    // The push that what hangs here gets as the page or the pointer moves
    const jolt = { at: 0, speed: 0, from: null }
    let [side, look] = [0, 0]
    const isStill = () => root.hasAttribute("data-still")

    const fitting = () => (innerWidth < 600 ? "small" : "normal")
    async function load() {
        const fits = fitting()
        if (fits === asked) return
        asked = fits
        // A phone that was turned on its side needs more than it has. The flat picture shows until that is there
        canvas.hidden = true
        const found = new Map()
        await unpack(files[`../packs/place-${name}-${fits}.pack`], (id, file) => found.set(id, file))
        if (fits !== asked) return
        size = fits
        waiting = found
        made = ""
        fresh = true
        // Not every light can be seen on a phone
        coming = all
            .filter(({ name: id }) => found.has(id))
            .map((sheet) => ({ ...sheet, box: sheet.boxes?.[size] ?? sheet.box }))
        await prepare()
    }
    /** How the painting lies on this screen: which place of it is in the middle, which src/styles/ground.css knows, and how large it is */
    function measure() {
        const { width, height } = element.getBoundingClientRect()
        if (!width || !height) return
        const scale = height / high
        const middle = parseFloat(getComputedStyle(element).getPropertyValue("--middle"))
        view = { width, height, scale, left: middle - width / 2 / scale }
    }
    /** Opens the sheets as large as they are needed here, and only what can be seen of them */
    async function prepare() {
        measure()
        if (!view || !waiting.size) return
        const pixels = view.scale * Math.min(devicePixelRatio || 1, 2)
        const [x, y, w] = boxes[size]
        const from = Math.max(x, view.left - TRAVEL - 20)
        const to = Math.min(x + w, view.left + view.width / view.scale + TRAVEL + 20)
        const key = [from, to, pixels].map(Math.round).join() + pixels.toFixed(2)
        if (key === made) return
        made = key
        const opened = await Promise.all(
            coming.map(async ({ name: id, box, paint }) => {
                const file = waiting.get(id)
                if (box) {
                    const picture = await createImageBitmap(file)
                    return [id, { picture, pieces: piecesOf(picture, box, paint?.[size]) }]
                }
                // Only the part of it that has paint and can be seen here, in whole pixels, or it would lie a little beside the picture under it
                const [left, top, wide, tall] = paint?.[size][0] ?? boxes[size]
                const own = sizes[size][0] / w
                const [x0, x1] = [Math.max(from, left), Math.min(to, left + wide)]
                if (x1 <= x0) return [id, null]
                const cut = [Math.floor((x0 - x) * own), Math.floor((top - y) * own)]
                const end = [
                    Math.min(sizes[size][0], Math.ceil((x1 - x) * own)),
                    Math.min(sizes[size][1], Math.ceil((top + tall - y) * own)),
                ]
                const [across, down] = [end[0] - cut[0], end[1] - cut[1]]
                const share = Math.min(1, (pixels / own) * 1.1)
                // All in one step, which the browser takes beside the page, so that scrolling stays smooth meanwhile
                const picture = await createImageBitmap(file, ...cut, across, down, {
                    resizeWidth: Math.max(1, Math.round(across * share)),
                    resizeHeight: Math.max(1, Math.round(down * share)),
                    resizeQuality: "high",
                })
                const lies = [x + cut[0] / own, y + cut[1] / own, across / own, down / own]
                return [id, { picture, pieces: piecesOf(picture, lies, paint?.[size]) }]
            }),
        )
        // Another size was asked for meanwhile
        if (key !== made) return
        for (const old of pictures?.values() ?? []) old?.picture.close()
        pictures = new Map(opened)
        sheets = coming
        // Another set of pictures begins at rest, exactly as the flat picture under it
        if (fresh) {
            ;[time, awake, before, fresh] = [0, 0, 0, false]
            Object.assign(jolt, { at: 0, speed: 0, from: null })
        }
        canvas.hidden = false
        // By now there is time for the flat picture of the other way to hold a phone
        if (touches) element.dataset.turns = ""
        if (!canvas.isConnected) element.append(canvas)
        draw()
    }

    /** Water in narrow rows, each a little to the side and up or down, as waves run towards us over it. Far ones are small, near ones larger */
    function ripple(pieces, picture, [far, near]) {
        for (const [X, Y, across, deep, x, y, w, h] of pieces) {
            const row = Math.max(1, Math.round((deep / h) * 2.6))
            for (let at = 0; at < deep; at += row) {
                const place = y + (at / deep) * h
                const close = clamp((place - far) / (near - far), 0, 1)
                if (place >= near) {
                    // Further down there is only night, which needs no waves
                    pen.drawImage(picture, X, Y + at, across, deep - at, x, place, w, h - (place - y))
                    break
                }
                // The distance between two waves grows towards us, so they get longer and slower to look at
                const run = Math.log(close + 0.14) * 9
                const much = awake * smooth(0, 0.05, close) * mix(1.4, 6, close)
                const aside =
                    much * (Math.sin(run * 1.7 - time * 1.4) * 0.75 + Math.sin(run * 3.1 - time * 2.1 + 1) * 0.25)
                const lifted = ((much * 0.3 * Math.sin(run * 2.3 - time * 1.7 + 2)) / h) * deep
                // One more row under each, or a thin line could show between two of them
                const high = Math.min(row + 1, deep - at)
                const from = clamp(Y + at + lifted, Y, Y + deep - high)
                pen.drawImage(picture, X, from, across, high, x + aside, place, w, (high / deep) * h)
            }
        }
    }
    /** How far something is turned right now: what hangs swings in its own time and with every move of the page, what stands bends in the wind */
    function turnOf({ pivot: [x], degrees, seconds, hangs }) {
        const own = Math.sin((time / seconds) * Math.PI * 2 + x * 0.01)
        const much = hangs
            ? 0.5 * own + 0.25 * windAt(x, time) + jolt.at
            : 0.45 * own + 0.6 * windAt(x, time) + 0.3 * jolt.at
        return (clamp(much, -1, 1) * degrees * awake * Math.PI) / 180
    }
    function draw() {
        if (!pictures || !view) return
        const { width, height, scale, left } = view
        const detail = Math.min(Math.min(devicePixelRatio || 1, 2), 2800 / width)
        const [wide, tall] = [Math.round(width * detail), Math.round(height * detail)]
        if (canvas.width !== wide || canvas.height !== tall) Object.assign(canvas, { width: wide, height: tall })
        const { top } = element.getBoundingClientRect()
        // From -1 while it comes in below to 1 when it leaves above
        const passed = clamp((innerHeight / 2 - top - height / 2) / ((innerHeight + height) / 2), -1, 1)
        const across = clamp(passed * 0.75 - side * 1.1, -1, 1) * TRAVEL * awake
        const up = clamp(-passed - look * 1.3, -1, 1) * RISE * awake
        const flicker = 0.07 * Math.sin(time * 5.1) * Math.sin(time * 2.3 + 1)
        const lamps = clamp(0.5 - 0.5 * Math.cos((time / LAMPS) * Math.PI * 2) + flicker * awake, 0, 1)
        const s = scale * detail
        pen.setTransform(1, 0, 0, 1, 0, 0)
        pen.clearRect(0, 0, wide, tall)
        for (const {
            name: id,
            depth,
            slope = 0,
            at: origin = 0,
            light,
            shines,
            drift,
            water,
            box,
            frames,
            seconds,
            swings = [],
        } of sheets) {
            // What lies outside of this screen was not even opened
            const { picture, pieces } = pictures.get(id) ?? {}
            const sway = drift ? Math.sin((time / drift[1]) * Math.PI * 2) * drift[0] * 2.4 * awake : 0
            // What leads away from us moves the less the further away each part of it is, so both its ends stay where they stand
            const far = depth - slope * origin
            pen.setTransform(
                s * (1 + across * slope),
                s * up * slope,
                0,
                s,
                s * (across * far + sway - left),
                s * up * (far - LEVEL),
            )
            for (const swing of awake ? swings : []) {
                const [x, y] = swing.pivot
                pen.translate(x, y)
                pen.rotate(turnOf(swing))
                pen.translate(-x, -y)
            }
            pen.globalCompositeOperation = light || shines ? "screen" : "source-over"
            if (!frames) {
                pen.globalAlpha = light ? (light === "a" ? 1 - lamps : lamps) : 1
                if (picture && pen.globalAlpha > 0.004)
                    water && awake
                        ? ripple(pieces, picture, water)
                        : pieces.forEach((piece) => pen.drawImage(picture, ...piece))
                if (!light && awake) drawLife(pen, name, id, time, awake)
                continue
            }
            const at = ((time / seconds) * frames) % frames
            const one = picture.width / frames
            for (const [number, strength] of [
                [Math.floor(at), 1 - (at % 1)],
                [Math.ceil(at) % frames, at % 1],
            ]) {
                // The flat picture shows nothing that changes, so it comes softly
                pen.globalAlpha = strength * awake
                pen.drawImage(picture, number * one, 0, one, picture.height, ...box)
            }
        }
        pen.globalCompositeOperation = "source-over"
        // As we look down, the nearest sheet comes up and the night under it with it. What is behind it goes dark there as well
        const lifted = smooth(0, 0.5, -up / RISE)
        if (lifted > 0) {
            pen.globalAlpha = lifted
            pen.setTransform(s, 0, 0, s, 0, s * up * (1 - LEVEL))
            const ground = pen.createLinearGradient(0, DARK[0], 0, DARK[1])
            ground.addColorStop(0, `${night}00`)
            ground.addColorStop(1, night)
            pen.fillStyle = ground
            pen.fillRect(0, DARK[0], width / scale, high + RISE - DARK[0])
        }
        pen.globalAlpha = 1
    }

    function tick(now) {
        frame = requestAnimationFrame(tick)
        // By itself it moves slowly, so half the frames are enough. While somebody scrolls or moves the pointer it has to keep up with them
        const busy = scrollY !== scrolled || Math.abs(pointer[0] - side) + Math.abs(pointer[1] - look) > 0.004
        if (before && now - before < (busy ? 10 : 28)) return
        scrolled = scrollY
        const step = before ? Math.min(0.1, (now - before) / 1000) : 0
        before = now
        time += step
        awake = smooth(0, 1.6, time)
        side += (pointer[0] - side) * (1 - Math.exp(-step * 3))
        look += (pointer[1] - look) * (1 - Math.exp(-step * 3))
        const from = scrollY / innerHeight - side
        jolt.speed += clamp((jolt.from ?? from) - from, -0.25, 0.25) * 9 - (jolt.at * 15 + jolt.speed * 1.1) * step
        jolt.at = clamp(jolt.at + jolt.speed * step, -1, 1)
        jolt.from = from
        draw()
    }
    function follow() {
        const moves = seen && pictures && !document.hidden && !isStill()
        if (isStill()) {
            ;[time, awake, side, look] = [0, 0, 0, 0]
            draw()
        }
        if (Boolean(moves) === Boolean(frame)) return
        cancelAnimationFrame(frame)
        before = 0
        frame = moves ? requestAnimationFrame(tick) : 0
    }

    // It loads while it is still two screens away
    new IntersectionObserver(
        ([entry], watching) => {
            if (!entry.isIntersecting || near) return
            near = true
            watching.disconnect()
            // Without them the still picture stays
            load().then(follow, (error) => console.error(error.message))
        },
        { rootMargin: "200% 0px" },
    ).observe(element)
    new IntersectionObserver((entries) => {
        seen = entries.at(-1).isIntersecting
        follow()
    }).observe(element)
    let resized = 0
    const resize = () =>
        load()
            .then(prepare)
            .then(follow, (error) => console.error(error.message))
    new ResizeObserver(() => {
        measure()
        clearTimeout(resized)
        // A phone that was turned needs the other size, and what is there would not reach the edges
        if (asked && asked !== fitting()) return void resize()
        draw()
        resized = setTimeout(() => (asked ? resize() : prepare()), 200)
    }).observe(element)
    new MutationObserver(follow).observe(root, { attributeFilter: ["data-still"] })
    document.addEventListener("visibilitychange", follow)
    addEventListener(
        "pointermove",
        ({ clientX, clientY, pointerType }) => {
            if (pointerType !== "touch") pointer = [clientX / innerWidth - 0.5, clientY / innerHeight - 0.5]
        },
        { passive: true },
    )
}
