// The light of the fire on the two who sit at it, painted once for each step of the fire like all around them. First comes the shade, which
// darkens, and on top of it the light
import { figures } from "../scene.json"
import { firelight } from "./light.js"
import { openPack } from "./pack.js"
import { packs } from "./packs.js"

export const PASSES = [
    ["shade", "multiply"],
    ["light", "screen"],
]
const pictures = new Map()
let coming
let all
const begin = () => {
    if (coming) return
    coming = openPack(packs().figures)
    all = coming.each((name, picture) => void pictures.set(name, picture)).then(() => pictures)
    all.catch(() => {})
}
/** Resolves with the pictures of the light by their names, once those of a small fire are there */
export const figureLight = () => {
    begin()
    return Promise.race([coming.enough.then(() => pictures), all])
}
/** The same once those of the largest fire are there as well */
export const wholeFigureLight = () => {
    begin()
    return all
}
/** Where the light of a figure lies, as shares of a box on the artboard: left, top, width and height */
export const placeIn = (name, [left, top, width, height]) => {
    const [x, y, w, h] = figures[name]
    return [(x - left) / width, (y - top) / height, w / width, h / height]
}
/** Lays the light of this moment over what `pen` has drawn, in this box */
export function lightUp(pen, pictures, name, box) {
    const { low, high, share } = firelight
    for (const [kind, blend] of PASSES) {
        pen.globalCompositeOperation = blend
        for (const [step, strength] of [
            [low, 1 - share],
            [high, share],
        ]) {
            if (strength < 0.01) continue
            pen.globalAlpha = strength
            pen.drawImage(pictures.get(`${name}-${kind}@${step}`), ...box)
        }
    }
    pen.globalCompositeOperation = "source-over"
    pen.globalAlpha = 1
}
