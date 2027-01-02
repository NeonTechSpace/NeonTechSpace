// How the wood lies in the fire: nine pieces as they lie in the stack, four below, three on them and two on top. The oldest goes first, and what lay
// on it sinks down. All lengths are in units of the camp, see `seen` in src/scripts/stage.js
import { clamp } from "./light.js"

/** How thick a piece is, and how near two have to be for one to lie on the other */
const [THICK, NEAR] = [49, 77]
const GROUND = 16
/** To the right, towards us, how it is turned, whether we see its other end, and which of the drawings it is */
const PLACES = [
    [-72, 2062, 13, false, 0],
    [74, 2054, 1, false, 1],
    [-204, 2044, -3, false, 2],
    [204, 2036, 3, true, 0],
    [4, 2100, 1, false, 2],
    [-138, 2088, -6, false, 1],
    [142, 2084, 20, false, 0],
    [-66, 2120, -7, false, 0],
    [74, 2116, 18, false, 1],
].map(([x, z, angle, mirrored, kind], number) => ({ number, x, z, angle, mirrored, kind }))

/** How high a piece lies over the ground on those that were there before it. The less is left of one, the less it carries */
export const heightOn = (place, lying) =>
    lying.reduce(
        (high, { place: under, at, gone }) =>
            Math.abs(under.x - place.x) < NEAR ? Math.max(high, (at + THICK) * (1 - gone)) : high,
        0,
    )

/** Where the next piece goes: as low as there is room, and never where another one is */
export function nextPlace(lying) {
    const free = PLACES.filter(({ number }) => !lying.some(({ place }) => place.number === number))
    const on = (free.length ? free : PLACES).map((place) => ({ place, at: heightOn(place, lying) }))
    return on.reduce((best, one) => (one.at < best.at - 1 ? one : best))
}

/** Lets every piece sink to where it is carried. They are in the order in which they came */
export function settle(lying, step) {
    for (const [i, piece] of lying.entries()) {
        const on = heightOn(piece.place, lying.slice(0, i))
        piece.falls = (piece.falls ?? 0) + 900 * step
        piece.at -= piece.falls * step
        if (piece.at > on) continue
        // It comes down hard enough to hop a little
        piece.falls = piece.falls > 90 ? piece.falls * -0.22 : 0
        piece.at = on
    }
}

/** The height of its middle over the ground */
export const middleOf = ({ at }) => GROUND + THICK / 2 + clamp(at, 0, 4 * THICK)
