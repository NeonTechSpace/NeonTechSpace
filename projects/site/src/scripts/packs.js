// Which size of the painted camp this screen gets. Only one of them is ever loaded
import campNormal from "../packs/camp-normal.pack?url"
import campSharp from "../packs/camp-sharp.pack?url"
import campSmall from "../packs/camp-small.pack?url"
import fedNormal from "../packs/fed-normal.pack?url"
import fedSharp from "../packs/fed-sharp.pack?url"
import fedSmall from "../packs/fed-small.pack?url"
import figuresNormal from "../packs/figures-normal.pack?url"
import figuresSharp from "../packs/figures-sharp.pack?url"
import figuresSmall from "../packs/figures-small.pack?url"
import { openPack } from "./pack.js"

const sizes = {
    small: { camp: campSmall, fed: fedSmall, figures: figuresSmall },
    normal: { camp: campNormal, fed: fedNormal, figures: figuresNormal },
    sharp: { camp: campSharp, fed: fedSharp, figures: figuresSharp },
}
/** How many pixels of the screen there are for one of the artboard. A phone is held far enough away to do with fewer */
export function sizeFor(pixels, phone, saves) {
    if (saves || pixels <= (phone ? 0.48 : 0.38)) return "small"
    return pixels <= 0.74 ? "normal" : "sharp"
}
let chosen
/** How many pixels of this screen there are for one of the artboard */
const pixelsHere = () =>
    (document.querySelector(".ruler").getBoundingClientRect().width / 1000) * Math.min(devicePixelRatio || 1, 2)
export function packs() {
    if (!chosen) {
        const size = sizeFor(pixelsHere(), Math.min(innerWidth, innerHeight) < 500, navigator.connection?.saveData)
        chosen = sizes[size]
    }
    return chosen
}
let camp
/** The pictures of the camp. They load and open from the first time somebody asks for them */
export const campPictures = () => (camp ??= openPack(packs().camp, { premultiplyAlpha: "premultiply" }))
