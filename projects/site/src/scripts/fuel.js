const ease = (t) => t * t * (3 - 2 * t)

/**
 * What the fire has to burn. Every piece of wood sends a spark to the black hole, and the last one lights up the sky, which is the day here. After a
 * moment it burns down until all is as it was before: the pieces go one after the other, each with its spark, and the day fades with the first of
 * them. Wood at any time keeps it going from where it is, only a piece that has begun to go goes on.
 * `keeps` is how many seconds all stays as it is after a piece, `day` how long the day takes to go, `piece` how long each piece burns, and `apart`
 * how much is left of it when it falls apart
 */
export function createFuel({ all, keeps = 2.6, day = 7.2, piece = 2.1, most = 7.8, apart = 0.5 }) {
    let level = 0
    let light = 0
    let rest = 0
    const count = () => Math.max(0, Math.ceil(level - apart - 1e-6))
    return {
        /** How many pieces are still whole. One that falls apart no longer counts: its spark goes, and a new piece comes to the stack */
        get count() {
            return count()
        },
        /** All there is to burn, in pieces, with the part that is left of the one that burns down */
        get level() {
            return level
        },
        /** How much of the day is left, 0 to 1 */
        get day() {
            return ease(light)
        },
        /** How strongly it burns, 0 to 1 */
        get share() {
            return (level / all) * 0.8 + light * 0.2
        },
        /** The same once this many pieces are in it */
        shareOf: (pieces) => (pieces / all) * 0.8 + (pieces === all ? 0.2 : 0),
        /** Adds a piece and says whether the fire was full already. Then it only burns longer */
        feed() {
            const full = count() === all
            level = Math.min(all, level + 1)
            rest = full ? Math.min(most, rest + keeps / 2) : keeps
            if (count() === all) light = 1
            return full
        },
        burn(seconds) {
            const waits = Math.min(rest, seconds)
            rest -= waits
            const begun = level - Math.ceil(level - 1e-6) + 1
            if (begun < 1 - 1e-6) level -= Math.min(begun, waits / piece)
            light = Math.max(0, light - (seconds - waits) / day)
            level = Math.max(0, level - (seconds - waits) / piece)
        },
    }
}
