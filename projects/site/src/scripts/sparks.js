// What glows and flies: embers out of the fire, and the sparks of the black hole. Every piece of wood that burns sends one up, which goes
// around the hole in its disk. When the fire burns down, the hole swallows them one by one. Lengths are pixels of the artboard, see stage.js
import { clamp, colorAt, mix, smooth } from "./light.js"

const TAU = Math.PI * 2
const between = (from, to) => mix(from, to, Math.random())
const FIRE = [1912, 1420]
// The painted sparks: the first four fly with their tip ahead, the next four are bits that tumble, the last four flakes of ash
const [STREAKS, BITS, FLAKES] = [
    [0, 4],
    [4, 4],
    [8, 4],
]
const oneOf = ([first, count]) => first + Math.floor(Math.random() * count)
/** The air over the fire, as how fast it goes at a place: whirls of three sizes that rise and change, and never push the sparks together */
function air(x, y, time) {
    let [vx, vy] = [0, 0]
    for (const [size, strength, rise] of [
        [310, 62, 120],
        [140, 54, 190],
        [62, 30, 260],
    ]) {
        const [a, b] = [x / size + time * 0.31, (y + time * rise) / size]
        vx += strength * Math.cos(b + 1.7 * Math.sin(a * 0.7))
        vy += strength * 0.7 * Math.sin(a + 1.3 * Math.cos(b * 0.6))
    }
    return [vx, vy]
}
const FLIGHT = 1.15
const TRAIL = 130
const SWALLOW = 1.7

/** Where the sparks go around the hole, each with its distance from the middle as a share of the disk's width, and the place it starts from */
export const ORBITS = [
    [0.369, 2.5],
    [0.297, 0.5],
    [0.414, 5.4],
    [0.333, 3.7],
    [0.396, 1.4],
    [0.315, 2.2],
    [0.432, 0.1],
    [0.36, 4.6],
    [0.45, 3],
]

/** `hole` says how flat its disk is seen, how far it leans and how large the ball is beside it. `onArrive` is called when a spark is there */
export function createSparks({ flat, lean, ball, wide }, onArrive) {
    let embers = []
    let flights = []
    let next = 0
    const orbits = ORBITS.map(([radius, from], i) => ({
        radius,
        from,
        color: colorAt(i / (ORBITS.length - 1)),
        on: 0,
        wanted: false,
        flying: false,
        // Seconds since the hole began to swallow it
        gone: -1,
    }))
    /** Where something in the disk is seen from the middle of the hole, and whether the ball hides it */
    const seen = (radius, angle) => {
        const [x, y] = [Math.cos(angle) * radius, Math.sin(angle) * radius * flat]
        return {
            x: x * Math.cos(lean) - y * Math.sin(lean),
            y: x * Math.sin(lean) + y * Math.cos(lean),
            hidden: y < 0 && Math.hypot(x, y) < ball,
        }
    }
    const angleOf = ({ from, radius }, turn) => from + turn * 2.6 * (0.4 / radius) ** 1.5
    /** One leaves the wood. A crack of the wood throws it, the hot air takes it from there */
    const ember = (strong) => {
        const way = between(-1, 1)
        // Most are specks, a few are large. The small ones are light: the air takes them at once and they are soon out
        const large = Math.random() ** 3.2
        const draw = Math.random()
        embers.push({
            x: FIRE[0] + between(-120, 120),
            y: FIRE[1] + between(-60, 50),
            vx: way * (strong ? between(160, 620) : between(20, 150)),
            vy: -between(strong ? 180 : 90, strong ? 900 : 340),
            life: between(0.5, 1.5) + large * between(0.4, 2.6),
            age: -(strong ? between(0, 0.22) : 0),
            size: 24 + 62 * large,
            kind: oneOf(draw < (strong ? 0.5 : 0.3) ? STREAKS : draw < 0.86 ? BITS : FLAKES),
            spin: between(-7, 7),
            // Each feels the air in its own way
            air: between(0.5, 1.7),
            seed: Math.random() * TAU,
        })
    }
    let clock = 0
    let crack = 1

    return {
        /** A piece of wood has landed: sparks fly up, and the one with this number flies to the hole */
        flare(number) {
            for (let i = 0; i < 34; i++) ember(true)
            Object.assign(orbits[number], { wanted: true, flying: true, gone: -1 })
            flights.push({ number, color: orbits[number].color, age: 0, bend: between(-0.3, 0.3) })
        },
        /** A piece of wood breaks */
        crack() {
            for (let i = 0; i < 12; i++) ember(true)
        },
        /** How many sparks belong around the hole now. The others are swallowed, or simply gone where nothing may move */
        keep(count, moving) {
            for (const [i, orbit] of orbits.entries()) {
                const wanted = i < count
                if (!moving) Object.assign(orbit, { wanted, on: wanted ? 1 : 0, flying: false, gone: -1 })
                else if (orbit.wanted && !wanted) {
                    orbit.wanted = false
                    if (orbit.on > 0.5) orbit.gone = 0
                }
            }
            if (!moving) [embers, flights] = [[], []]
        },
        /** Moves everything on by a step of seconds. Returns the glowing points over the fire and those around the hole */
        step(step, { moving, heat, turn, shine }) {
            const sparks = []
            const around = []
            if (moving) {
                clock += step
                next -= step
                while (next <= 0) {
                    ember(false)
                    next += between(0.05, 0.22) / (1 + 2.2 * heat)
                }
                // Now and then the wood cracks
                crack -= step * (1 + 0.5 * heat)
                if (crack <= 0) {
                    for (let i = between(5, 13); i > 0; i--) ember(true)
                    crack = between(1.4, 4.2)
                }
            }
            embers = embers.filter((one) => (one.age += step) < one.life && one.y < 1640)
            for (const one of embers) {
                // It is still in the wood
                if (one.age < 0) continue
                const t = one.age / one.life
                // The hot air is fastest over the middle of the fire and slower further up
                const over = Math.exp(-(((one.x - FIRE[0]) / (150 + (FIRE[1] - one.y) * 0.22)) ** 2))
                const lift =
                    -(150 + 330 * (0.6 + 0.25 * heat) * Math.exp(-Math.max(0, FIRE[1] - one.y) / 620)) *
                    over *
                    (1 - 0.55 * t)
                const [ax, ay] = air(one.x, one.y, clock)
                const calm = 1 - Math.exp((-step * 46) / (8 + one.size * 0.3))
                one.vx += (ax * 1.9 * one.air + 14 - one.vx) * calm
                one.vy += (lift * (0.6 + 0.4 * one.air) + ay * one.air + (1 - over) * 46 * t - one.vy) * calm
                // Who gets that far up feels the hole
                const [toX, toY] = [1912 - one.x, 640 - one.y]
                const far = Math.hypot(toX, toY)
                const pull = 5.2e6 / Math.max(160, far) ** 2
                one.vx += ((toX + toY * 0.9) / far) * pull * step
                one.vy += ((toY - toX * 0.9) / far) * pull * step
                one.x += one.vx * step
                one.y += one.vy * step
                if (far < 190) one.age = one.life
                const speed = Math.hypot(one.vx, one.vy) || 1
                const turned = one.seed + one.spin * one.age
                sparks.push({
                    x: one.x,
                    y: one.y,
                    // It comes out of the flames, and burns up
                    size: one.size * Math.min(1, one.age * 9) * (1 - 0.3 * t) * smooth(1, 0.8, t),
                    bright: 1,
                    color: [1, 1, 1],
                    // Which way it looks, which one it is, and how far it has cooled
                    paint: [
                        ...(one.kind < STREAKS[1]
                            ? [one.vx / speed, one.vy / speed]
                            : [Math.cos(turned), Math.sin(turned)]),
                        one.kind,
                        smooth(0.3, 1, t) * 1.5,
                    ],
                })
                // What is hot shines around itself, and flickers as the air gets to it
                const glow = (1 - t) ** 1.3 * Math.min(1, one.age * 9) * (0.8 + 0.2 * Math.sin(one.age * 23 + one.seed))
                sparks.push({
                    x: one.x,
                    y: one.y,
                    size: one.size * 2.1,
                    bright: 0.7 * glow,
                    paint: [1, 0, -2, 0],
                    color: [1, mix(0.34, 0.66, 1 - t), mix(0.06, 0.26, 1 - t)],
                })
            }
            flights = flights.filter((flight) => {
                flight.age += step
                const t = clamp(flight.age / FLIGHT, 0, 1)
                const orbit = orbits[flight.number]
                const { x, y } = seen(orbit.radius, angleOf(orbit, turn))
                // One streak, as long as it is fast. So many points that none of them can be told from the next
                for (let i = TRAIL - 1; i >= 0; i--) {
                    const left = 1 - i / TRAIL
                    const share = 1 - (1 - clamp(t - (1 - left) * 0.16, 0, 1)) ** 3
                    sparks.push({
                        x: FIRE[0],
                        y: FIRE[1] - 80,
                        aim: [x, y],
                        share,
                        bend: flight.bend,
                        size: (i ? 12 + 26 * left : 66) * (1 - 0.25 * t),
                        bright: i ? left ** 1.6 * 0.5 : 1,
                        color: flight.color,
                    })
                }
                if (t < 1) return true
                orbit.flying = false
                if (orbit.wanted) onArrive()
                return false
            })
            for (const orbit of orbits) {
                if (moving) {
                    const goal = orbit.wanted && !orbit.flying ? 1 : 0
                    if (orbit.gone >= 0) orbit.gone += step
                    if (orbit.gone > SWALLOW) Object.assign(orbit, { gone: -1, on: 0 })
                    if (orbit.gone < 0) orbit.on += Math.max(-step * 2.2, Math.min(step * 4, goal - orbit.on))
                }
                if (orbit.on <= 0) continue
                // Going down, it comes closer and runs faster until the dark closes over it
                const sunk = Math.max(0, orbit.gone) / SWALLOW
                const radius = orbit.radius * (1 - sunk ** 2) + 0.1 * sunk ** 2
                const angle = angleOf(orbit, turn) + sunk ** 2 * TAU * 1.35
                const bright = orbit.on * (1 - sunk ** 5)
                const tail = 0.4 + 0.5 * Math.min(1, heat / 2.6 + sunk)
                for (let i = 110; i >= 0; i--) {
                    const { x, y, hidden } = seen(radius, angle - (i / 110) * tail)
                    if (hidden) continue
                    const left = 1 - i / 111
                    around.push({
                        x,
                        y,
                        size: i ? 15 + 16 * left : 72 + 60 * shine,
                        bright: i ? bright * left * left * 0.42 : bright,
                        color: orbit.color,
                    })
                }
            }
            return { sparks, orbits: around }
        },
    }
}
