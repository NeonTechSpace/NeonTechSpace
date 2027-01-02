// How the water of the lake answers the black hole, which src/scripts/stage.js draws. Without wood in the fire the hole has no strength and the lake
// lies still. The first piece barely lifts the water to a small peak, from which a thin rope finds its way up. Every further piece makes it stronger.
// Once the last one has burned down the hole lets go: the rope falls back and splashes
import { clamp } from "./light.js"

// How far the hole hangs over level water. All heights are in this measure
const HANG = 0.62
// Past both ends of the rope, so that nothing of it is torn
const WHOLE = 1.2
// Long ago
const LONG = 99

/** How much goes up with so much wood in the fire, 0 to 1 */
export const flowOf = (wood) => (wood > 0 ? 0.2 + 5.6 * wood ** 1.45 : 0)

export function createLake() {
    // For each place of the rope from its foot up: how fast it swings, how soon it rests and how hard a push throws it
    const knots = [
        { swing: 3.4, rest: 1, thrown: 6 },
        { swing: 6.4, rest: 1.5, thrown: 15 },
        { swing: 8.2, rest: 2, thrown: 10 },
    ].map((knot) => ({ ...knot, at: 0, speed: 0 }))
    const rise = { at: 0, speed: 0 }
    const peak = { at: 0, speed: 0 }
    let [flow, climbed, falls] = [0, 0, 0]
    // Between which two heights nothing of the rope is there. In a calm lake that is everywhere
    let gap = [0, WHOLE]
    // Between which two places of its way in the hole there is water, from its edge at 0 to its middle at 1
    let inside = [0, 0]
    let drinks = false
    // What a piece of wood that has just landed adds
    let gulp = 0
    const splash = { since: LONG, size: 0 }
    /** Something that swings to where it belongs, so many times a second, and loses this share of it on the way */
    const swing = (it, to, often, loss, step) => {
        const pace = Math.PI * 2 * often
        it.speed += ((to - it.at) * pace ** 2 - 2 * loss * pace * it.speed) * step
        it.at += it.speed * step
    }
    function move(step, wood, push) {
        gulp *= Math.exp(-step * 1.5)
        splash.since = Math.min(LONG, splash.since + step)
        if (drinks && !(wood > 0)) {
            // It lets go. What is nearly up is swallowed, the rest falls
            splash.size = clamp(0.45 + 0.3 * Math.sqrt(flow), 0, 1)
            falls = 0
            if (gap[0] >= gap[1]) gap = [0.94, 0.94]
        }
        drinks = wood > 0
        const want = flowOf(wood) * (1 + 0.3 * gulp)
        flow += (want - flow) * Math.min(1, step * (drinks ? 3.5 : 1.3))
        swing(rise, drinks ? 0.045 * wood + 0.03 * gulp * wood : 0, 1.1, 0.34, step)
        swing(peak, drinks ? 0.06 + 0.3 * wood ** 0.7 : 0, 1.2, 0.3, step)
        peak.at = clamp(peak.at, -0.06, HANG - rise.at - 0.15)
        climbed += 1.4 * Math.max(0.55, Math.sqrt(flow)) * step
        if (drinks) {
            // From the peak it finds its way up, the faster the stronger it is
            if (gap[0] < gap[1]) gap[0] += (peak.at > 0.05 ? 0.3 + 0.55 * Math.sqrt(flow) : 0) * step
            gap[1] = Math.min(WHOLE, gap[1] + 0.9 * step)
            if (gap[0] >= Math.min(1, gap[1])) gap = [WHOLE, WHOLE]
        } else {
            gap[1] = Math.min(WHOLE, gap[1] + 1.6 * step)
            if (gap[0] > 0) {
                falls += 2.6 * step
                gap[0] -= falls * step
                if (gap[0] <= 0) {
                    gap[0] = splash.since = 0
                    // The water gives way under it and comes up again
                    peak.speed -= 0.9 * splash.size
                }
            }
        }
        if (drinks && gap[0] >= gap[1]) {
            // What is still on its way in from the last time is gone by now
            if (inside[0] > 0) inside = [0, 0]
            inside[1] = Math.min(1.2, inside[1] + (0.5 + 0.35 * Math.sqrt(flow)) * step)
        } else if (inside[1] > 0) {
            inside[0] += 1.1 * step
            if (inside[0] > 1.2) inside = [0, 0]
        }
        for (const [i, knot] of knots.entries()) {
            // Every place above the foot belongs in the middle between its neighbors, and the hole holds the end
            const home = i ? (knots[i - 1].at + (knots[i + 1]?.at ?? 0)) / 2 : 0
            knot.speed += ((home - knot.at) * knot.swing ** 2 - knot.rest * knot.speed + push * knot.thrown) * step
            knot.at = clamp(knot.at + knot.speed * step, -0.3, 0.3)
        }
    }
    return {
        /** `wood` is how much of it is in the fire, 0 to 1, and `push` how hard the rope is thrown to the side, about -1 to 1 */
        step(seconds, { wood, push = 0 }) {
            // In short steps, so a slow frame can't tear it apart
            const parts = Math.ceil(Math.min(0.25, seconds) * 120)
            for (let i = 0; i < parts; i++) move(Math.min(0.25, seconds) / parts, wood, push)
        },
        /** A piece of wood has landed */
        gulp: () => (gulp = Math.min(1.4, gulp + 1)),
        get state() {
            return {
                knots: knots.map(({ at }) => at),
                rise: rise.at,
                peak: peak.at,
                flow,
                climbed,
                gap: [...gap],
                inside: [...inside],
                splash: { ...splash },
            }
        },
        /** How strongly the hole drinks right now, 0 to 1 */
        get pull() {
            return drinks ? clamp(flow / 5.8, 0, 1) : 0
        },
    }
}
