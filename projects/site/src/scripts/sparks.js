// What glows and flies: embers out of the fire, and the sparks of the black hole. Every piece of wood that burns sends one up, which goes
// around the hole in its disk. When the fire burns down, the hole swallows them one by one. Lengths are pixels of the artboard, see stage.js
import { clamp, colorAt, mix } from "./light.js"

const TAU = Math.PI * 2
const between = (from, to) => mix(from, to, Math.random())
const FIRE = [1912, 1420]
const EMBER = [1, 0.66, 0.33]
const FLIGHT = 1.15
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
]

/** `hole` says how flat its disk is seen, how far it leans and how large the ball is beside it. `onArrive` is called when a spark is there */
export function createSparks({ flat, lean, ball }, onArrive) {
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
    const ember = (strong, color = EMBER) => {
        const speed = strong ? 1 : 0.5
        embers.push({
            x: FIRE[0] + between(-70, 70),
            y: FIRE[1] - between(0, 120),
            vx: between(-230, 230) * speed,
            vy: -between(260, strong ? 980 : 620),
            life: strong ? between(0.7, 1.7) : between(1, 2),
            age: 0,
            size: between(16, strong ? 44 : 30),
            color,
            seed: Math.random() * TAU,
        })
    }

    return {
        /** A piece of wood has landed: sparks in its color, and the one with this number flies to the hole */
        flare(color, number) {
            for (let i = 0; i < 26; i++) ember(true, i % 3 ? EMBER : color)
            Object.assign(orbits[number], { wanted: true, flying: true, gone: -1 })
            flights.push({ number, color: orbits[number].color, age: 0, bend: between(-0.3, 0.3) })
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
                next -= step
                if (next <= 0) {
                    ember(false)
                    next = between(0.35, 0.95) / (1 + 2.6 * heat)
                }
            }
            embers = embers.filter((one) => (one.age += step) < one.life)
            for (const one of embers) {
                const t = one.age / one.life
                one.vy += 300 * step
                one.vx += (Math.sin(one.seed + one.age * 6) * 120 + 28) * step
                one.x += one.vx * step
                one.y += one.vy * step
                sparks.push({
                    x: one.x,
                    y: one.y,
                    size: one.size * (1 - 0.5 * t),
                    bright: (1 - t * t) * 0.95,
                    color: one.color,
                })
            }
            flights = flights.filter((flight) => {
                flight.age += step
                const t = clamp(flight.age / FLIGHT, 0, 1)
                const orbit = orbits[flight.number]
                const { x, y } = seen(orbit.radius, angleOf(orbit, turn))
                for (let i = 0; i < 16; i++) {
                    const share = 1 - (1 - clamp(t - i * 0.012, 0, 1)) ** 3
                    sparks.push({
                        x: FIRE[0],
                        y: FIRE[1] - 80,
                        aim: [x, y],
                        share,
                        bend: flight.bend,
                        size: (64 - i * 3) * (1 - 0.25 * t),
                        bright: 1 - i / 16,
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
