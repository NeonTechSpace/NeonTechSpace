// The small life in the air of all three painted places: wind, fireflies, dust on its way to the black hole, seeds, moths and glints on crystals.
// All of it follows from the time alone, so nothing has to be kept from frame to frame, and it is the same on every screen
import { clamp, mix, smooth } from "./light.js"

const TAU = Math.PI * 2
/** The same number between 0 and 1 for the same two numbers every time */
const chance = (i, salt = 0) => {
    const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
    return x - Math.floor(x)
}

/** How strongly the wind blows at a place, about -1 to 1. Gusts run through from left to right */
export function windAt(x, time) {
    const gust = 0.5 + 0.5 * Math.sin(time * 0.23 - x * 0.0004) * Math.sin(time * 0.37 - x * 0.0007 + 2)
    return (
        (0.35 + 0.65 * gust) *
        (0.55 * Math.sin(time * 0.95 - x * 0.0016) + 0.3 * Math.sin(time * 1.7 - x * 0.0031 + 1.3) + 0.25)
    )
}

/** Where the fireflies are: each wanders around its home, glows up, and rests in the dark for a while. `homes` are places with how far they fly
 *  from there, and each firefly gets one of them */
export function fireflies(count, homes, time) {
    const all = []
    for (let i = 0; i < count; i++) {
        const [x, y, wide, high] = homes[i % homes.length]
        const [a, b, c, d] = [1, 2, 3, 4].map((salt) => chance(i, salt))
        const pace = mix(0.16, 0.34, a)
        const beat = (time * mix(0.13, 0.24, b) + c) % 1
        const bright = smooth(0, 0.16, beat) * smooth(0.62, 0.34, beat)
        if (bright < 0.01) continue
        all.push({
            x:
                x +
                (c - 0.5) * wide * 1.4 +
                wide * 0.3 * (Math.sin(time * pace + a * TAU) + 0.5 * Math.sin(time * pace * 2.3 + d * TAU)),
            y:
                y +
                (d - 0.5) * high * 1.2 +
                high * 0.3 * (Math.sin(time * pace * 1.4 + b * TAU) + 0.5 * Math.cos(time * pace * 2.9 + c * TAU)),
            bright: bright * (0.86 + 0.14 * Math.sin(time * 9 + i)),
            size: mix(0.75, 1.3, a),
            near: d,
        })
    }
    return all
}

/** Dust that rises from the lake, slowly at first, and falls into the hole in the end */
export function dust(count, [fromX, toX, level], [holeX, holeY], time) {
    const all = []
    for (let i = 0; i < count; i++) {
        const life = time / mix(9, 16, chance(i, 7)) + chance(i, 8)
        const [turn, t] = [Math.floor(life), life % 1]
        const side = mix(fromX, toX, chance(i + turn * 31, 9))
        const share = t ** 3.2
        const bend = Math.sin(share * Math.PI) * 190 * (side < holeX ? -1 : 1)
        all.push({
            x: mix(side + 46 * Math.sin(time * 0.5 + i), holeX, share) + bend,
            y: mix(level - 190 * t, holeY, share),
            bright: smooth(0, 0.15, t) * smooth(1, 0.93, t) * mix(0.35, 0.8, chance(i, 3)),
            size: mix(0.7, 1.2, chance(i, 4)) * (1 - 0.5 * share),
        })
    }
    return all
}

/** A star that shoots over the sky now and then. Gives back where its head is, where its tail ends and how bright it is, or nothing */
export function shootingStar(time, every = 13) {
    const turn = Math.floor(time / every)
    const t = (time - turn * every - every * mix(0.3, 0.6, chance(turn, 1))) / 1.1
    if (turn < 1 && t < 0) return null
    if (t <= 0 || t >= 1) return null
    const way = chance(turn, 2) < 0.5 ? -1 : 1
    const [x, y] = [1912 + way * mix(900, 1500, chance(turn, 3)), mix(40, 260, chance(turn, 4))]
    const at = (share) => [x - way * 620 * share, y + 190 * share + 60 * share ** 2]
    return { head: at(t), tail: at(Math.max(0, t - 0.34)), bright: smooth(0, 0.2, t) * smooth(1, 0.55, t) }
}

// ---------- drawn with a pen, for the places further down ----------
const glows = new Map()
/** A soft point of light in a color, drawn once */
function glowOf(color) {
    if (glows.has(color)) return glows.get(color)
    const canvas = Object.assign(document.createElement("canvas"), { width: 64, height: 64 })
    const pen = canvas.getContext("2d")
    const light = pen.createRadialGradient(32, 32, 0, 32, 32, 32)
    for (const [at, alpha] of [
        [0, 1],
        [0.07, 0.95],
        [0.16, 0.5],
        [0.5, 0.09],
        [1, 0],
    ])
        light.addColorStop(at, `rgb(${at < 0.15 ? "255 255 240" : color} / ${alpha})`)
    pen.fillStyle = light
    pen.fillRect(0, 0, 64, 64)
    glows.set(color, canvas)
    return canvas
}
function glow(pen, { x, y, bright, size }, color, wide) {
    pen.globalCompositeOperation = "lighter"
    pen.globalAlpha = clamp(bright, 0, 1)
    pen.drawImage(glowOf(color), x - (wide * size) / 2, y - (wide * size) / 2, wide * size, wide * size)
}
/** A glint on the tip of a crystal: a star with four rays that opens, turns a little and closes */
function glint(pen, [x, y, large = 1], i, time, awake) {
    const every = mix(4.5, 9, chance(i, 1))
    const t = ((time + every * chance(i, 2)) % every) / 1.3
    if (t >= 1) return
    const open = Math.sin(t * Math.PI) ** 2 * awake
    pen.save()
    pen.translate(x, y)
    pen.rotate((t - 0.5) * 0.5)
    pen.globalCompositeOperation = "lighter"
    pen.globalAlpha = open
    pen.fillStyle = "#e6fbff"
    pen.beginPath()
    for (let ray = 0; ray < 8; ray++) {
        const far = (ray % 2 ? 3.4 : ray % 4 ? 26 : 42) * large * open
        pen.lineTo(Math.cos((ray * TAU) / 8) * far, Math.sin((ray * TAU) / 8) * far)
    }
    pen.fill()
    pen.restore()
    glow(pen, { x, y, bright: open * 0.7, size: large }, "130 220 255", 110)
}
/** A moth that circles a lamp, and flutters */
function moth(pen, [x, y, far], i, time, awake) {
    const turn = time * mix(0.9, 1.5, chance(i, 1)) * (i % 2 ? 1 : -1) + chance(i, 2) * TAU
    const wide = far * (0.8 + 0.3 * Math.sin(time * 0.7 + i))
    const [dx, dy] = [Math.cos(turn) * wide, Math.sin(turn * 1.3 + i) * far * 0.55]
    const wing = 0.25 + 0.75 * Math.abs(Math.sin(time * 15 + i * 2))
    pen.save()
    pen.translate(x + dx + 5 * Math.sin(time * 7 + i), y + dy + 4 * Math.sin(time * 9.3 + i))
    pen.rotate(Math.sin(turn) * 0.5)
    pen.globalCompositeOperation = "source-over"
    pen.globalAlpha = 0.95 * awake
    for (const side of [-1, 1]) {
        pen.fillStyle = side < 0 ? "#ffd9a0" : "#d99a6c"
        pen.beginPath()
        pen.ellipse(side * 6.5 * wing, -2.5, 7.5 * wing, 8, side * 0.5, 0, TAU)
        pen.ellipse(side * 4.5 * wing, 5, 4.6 * wing, 5, side * -0.4, 0, TAU)
        pen.fill()
    }
    pen.fillStyle = "#4b2a4e"
    pen.beginPath()
    pen.ellipse(0, 0, 2, 7, 0, 0, TAU)
    pen.fill()
    pen.restore()
}
/** A seed with its tuft, which the wind carries along. `reach` is how far over the painting it flies before it begins again */
function seed(pen, i, time, [left, right, top, low], awake) {
    const life = time / mix(20, 34, chance(i, 1)) + chance(i, 2)
    const [turn, t] = [Math.floor(life), life % 1]
    const x = mix(left, right, t) + 40 * Math.sin(time * 0.6 + i)
    const y =
        mix(top, low, chance(i + turn * 17, 3)) + 70 * Math.sin(t * 7 + i) + 16 * Math.sin(time * 1.1 + i * 2) + 60 * t
    const large = mix(0.7, 1.35, chance(i, 4))
    pen.save()
    pen.translate(x, y)
    pen.rotate(0.35 * Math.sin(time * 0.9 + i) + 0.25 * windAt(x, time))
    pen.scale(large, large)
    pen.globalCompositeOperation = "source-over"
    pen.globalAlpha = smooth(0, 0.08, t) * smooth(1, 0.9, t) * 0.85 * awake
    pen.strokeStyle = "#d9d4ff"
    pen.lineWidth = 1.5
    pen.beginPath()
    for (let ray = -3; ray <= 3; ray++) {
        pen.moveTo(0, 0)
        pen.quadraticCurveTo(ray * 2, -7, ray * 4.2, -14 + Math.abs(ray) * 1.6)
    }
    pen.moveTo(0, 0)
    pen.lineTo(0, 10)
    pen.stroke()
    pen.fillStyle = "#ffcf8f"
    pen.beginPath()
    pen.ellipse(0, 12, 1.8, 3.4, 0, 0, TAU)
    pen.fill()
    pen.restore()
}

/** Light that breaks on water: short strokes that open and close, further away smaller and closer together */
function glimmer(pen, i, time, [left, right, far, near], color, awake) {
    const life = time / mix(1.5, 3.4, chance(i, 1)) + chance(i, 2)
    const [turn, t] = [Math.floor(life), life % 1]
    const close = chance(i + turn * 13, 3) ** 1.5
    const open = Math.sin(t * Math.PI) ** 2
    const wide = mix(10, 46, close) * mix(0.6, 1.2, chance(i + turn * 7, 4)) * open
    const x = mix(left, right, chance(i + turn * 29, 5)) + 7 * Math.sin(time * 1.3 + i)
    pen.globalCompositeOperation = "lighter"
    pen.globalAlpha = 0.5 * open * awake
    pen.fillStyle = color
    pen.beginPath()
    pen.ellipse(x, mix(far, near, close), wide, mix(0.8, 2, close), 0, 0, TAU)
    pen.fill()
}

// What lives in each place, in pixels of its painting. Each of these goes with the sheet whose name it has, in front of it
const HOMES = {
    path: {
        lake: [
            ["glimmer", 22, [2860, 3560, 372, 470], "#d9fdff"],
            ["glimmer", 12, [3040, 3420, 366, 420], "#ffd9b0"],
            ["glimmer", 8, [3400, 3540, 455, 560], "#c8f6ff"],
        ],
        return: [
            [
                "flies",
                5,
                [
                    [1900, 620, 500, 130],
                    [3000, 640, 600, 150],
                ],
                "180 255 150",
                70,
            ],
        ],
        bend: [
            [
                "flies",
                6,
                [
                    [1300, 620, 600, 200],
                    [2000, 800, 500, 140],
                ],
                "190 255 150",
                92,
            ],
        ],
        rise: [
            [
                "flies",
                6,
                [
                    [800, 800, 600, 260],
                    [1700, 1060, 700, 160],
                ],
                "200 255 140",
                124,
            ],
            ["seeds", 6, [-200, 3900, 240, 1000]],
        ],
        lip: [
            [
                "flies",
                5,
                [
                    [500, 900, 560, 420],
                    [2700, 1180, 700, 200],
                ],
                "210 255 140",
                150,
            ],
            ["seeds", 4, [-300, 4100, 420, 1200]],
            [
                "moths",
                [
                    [388, 560, 120],
                    [388, 560, 90],
                ],
            ],
        ],
    },
    bridge: {
        pool: [
            ["glimmer", 16, [1560, 2900, 1180, 1390], "#a8f4ff"],
            ["glimmer", 7, [1960, 2240, 1180, 1380], "#ffc873"],
        ],
        ridge: [
            [
                "glints",
                [
                    [2758, 204, 0.7],
                    [3069, 72, 0.9],
                    [3080, 246, 0.7],
                    [3186, 372, 0.6],
                ],
            ],
        ],
        landing: [["flies", 4, [[2900, 520, 420, 160]], "130 225 255", 72]],
        vault: [
            [
                "glints",
                [
                    [1078, 464, 0.9],
                    [1196, 618, 0.7],
                    [751, 584, 0.9],
                    [768, 322, 1],
                    [1932, 686, 0.8],
                    [1700, 660, 0.7],
                ],
            ],
        ],
        island: [
            [
                "flies",
                6,
                [
                    [1100, 760, 800, 260],
                    [1500, 1180, 800, 160],
                ],
                "130 215 255",
                112,
            ],
            ["moths", [[880, 845, 78]]],
        ],
        bridge: [
            [
                "flies",
                6,
                [
                    [2500, 980, 800, 300],
                    [2300, 1330, 900, 160],
                ],
                "180 165 255",
                130,
            ],
            [
                "moths",
                [
                    [3456, 700, 135],
                    [3456, 700, 100],
                ],
            ],
        ],
    },
}
/** Draws all that lives in front of one sheet of a place. The pen stands where that sheet does */
export function drawLife(pen, place, sheet, time, awake) {
    for (const [kind, ...about] of HOMES[place]?.[sheet] ?? []) {
        pen.save()
        if (kind === "flies") {
            const [count, homes, color, wide] = about
            for (const one of fireflies(count, homes, time))
                glow(pen, { ...one, bright: one.bright * awake }, color, wide)
        } else {
            if (kind === "glints") for (const [i, at] of about[0].entries()) glint(pen, at, i, time, awake)
            if (kind === "moths") for (const [i, at] of about[0].entries()) moth(pen, at, i, time, awake)
            if (kind === "glimmer")
                for (let i = 0; i < about[0]; i++) glimmer(pen, i + about[0] * 31, time, about[1], about[2], awake)
            if (kind === "seeds")
                for (let i = 0; i < about[0]; i++) seed(pen, i + sheet.length * 7, time, about[1], awake)
        }
        pen.restore()
    }
}
