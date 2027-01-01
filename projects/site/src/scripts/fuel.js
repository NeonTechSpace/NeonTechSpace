const ease = (t) => t * t * (3 - 2 * t)

/**
 * What the fire has to burn. Every piece of wood sends a spark to the black hole, and the last one lights up the sky, which is the day here. Then it burns down slowly until all is
 * as it was before: first the day goes, then the sparks, one after the other. Wood at any time keeps it going from where it is.
 * `keeps` is how many seconds all stays as it is after a piece, `day` how long the day takes to go, and `piece` how long each spark does
 */
export function createFuel({ all, keeps = 13, day = 26, piece = 5, most = 40 }) {
    let level = 0
    let light = 0
    let rest = 0
    const count = () => Math.max(0, Math.ceil(level - 1e-6))
    return {
        /** How many pieces are still burning, the last one only partly */
        get count() {
            return count()
        },
        /** How much of the day is left, 0 to 1 */
        get day() {
            return ease(light)
        },
        /** How strongly it burns, 0 to 1 */
        get share() {
            return (level / all) * 0.8 + light * 0.2
        },
        /** Adds a piece and says whether the fire was full already. Then it only burns longer */
        feed() {
            const full = count() === all
            level = Math.min(all, count() + 1)
            rest = full ? Math.min(most, rest + keeps / 2) : keeps
            if (level === all) light = 1
            return full
        },
        burn(seconds) {
            const use = (amount) => {
                seconds -= amount
                return amount
            }
            rest -= use(Math.min(rest, seconds))
            light -= use(Math.min(light * day, seconds)) / day
            if (light < 1e-6) light = 0
            level -= use(Math.min(level * piece, seconds)) / piece
            if (level < 1e-6) level = 0
        },
    }
}
