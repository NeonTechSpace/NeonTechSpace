// The shapes of a screen that the camp has a first picture for, see scripts/still.mjs. The first that fits counts, and the last fits all
import book from "./packs/first-book.avif?url"
import deskLarge from "./packs/first-desk-large.avif?url"
import desk from "./packs/first-desk.avif?url"
import fold from "./packs/first-fold.avif?url"
import low from "./packs/first-low.avif?url"
import table from "./packs/first-table.avif?url"
import tall from "./packs/first-tall.avif?url"
import ultraLarge from "./packs/first-ultra-large.avif?url"
import ultra from "./packs/first-ultra.avif?url"
import wideLarge from "./packs/first-wide-large.avif?url"
import wide from "./packs/first-wide.avif?url"

const lying = "(max-height: 480px) and (min-aspect-ratio: 17/10)"
const high = "(min-height: 480.02px)"
/** Two sizes, and how wide the picture lies on the page: so many parts of the height of the screen, as in src/styles/camp.css */
const sizes = (small, smallWidth, large, largeWidth, wide) => ({
    srcset: `${small} ${smallWidth}w, ${large} ${largeWidth}w`,
    sizes: `${((wide / 2160) * 100).toFixed(1)}vh`,
})
// Two screens with a hinge between them, held like a book or standing on a table. Browsers that know none skip these
const [asBook, onTable] = ["(horizontal-viewport-segments: 2)", "(vertical-viewport-segments: 2)"]
export const shapes = [
    { name: "book", src: book, media: asBook, only: asBook },
    { name: "table", src: table, media: onTable, only: onTable },
    { name: "low", src: low, media: lying, only: lying },
    { name: "tall", src: tall, media: "(max-aspect-ratio: 7/10)", only: "(max-aspect-ratio: 7/10)" },
    {
        name: "fold",
        src: fold,
        media: "(max-aspect-ratio: 27/25)",
        only: "(min-aspect-ratio: 7001/10000) and (max-aspect-ratio: 27/25)",
    },
    {
        name: "desk",
        src: desk,
        ...sizes(desk, 1620, deskLarge, 3000, 3240),
        media: "(max-aspect-ratio: 3/2)",
        only: "(min-aspect-ratio: 10801/10000) and (max-aspect-ratio: 3/2)",
    },
    {
        name: "wide",
        src: wide,
        ...sizes(wide, 2000, wideLarge, 3900, 4428),
        media: "(max-aspect-ratio: 41/20)",
        only: `(min-aspect-ratio: 15001/10000) and (max-aspect-ratio: 41/20) and ${high}`,
    },
    {
        name: "ultra",
        src: ultra,
        ...sizes(ultra, 2200, ultraLarge, 4000, 5832),
        only: `(min-aspect-ratio: 20501/10000) and ${high}`,
    },
]
