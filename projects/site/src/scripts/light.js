export const mix = (from, to, k) => from + (to - from) * k
export const clamp = (x, from, to) => Math.min(to, Math.max(from, x))
export const smooth = (from, to, x) => {
    const t = clamp((x - from) / (to - from), 0, 1)
    return t * t * (3 - 2 * t)
}

// The org's own colors, one after the other
const COLORS = [
    [0.36, 0.91, 0.98],
    [0.69, 0.55, 1],
    [1, 0.5, 0.78],
]
/** The color at a place between the first at 0 and the last at 1 */
export function colorAt(x) {
    const at = clamp(x, 0, 1) * (COLORS.length - 1)
    const i = Math.min(COLORS.length - 2, Math.floor(at))
    return COLORS[i].map((part, c) => mix(part, COLORS[i + 1][c], at - i))
}
