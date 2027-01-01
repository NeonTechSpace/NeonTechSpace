// The shadows of the two who sit at the fire, worked out as light really falls: from every place on the ground some of the flames are
// hidden behind a figure, and some of the sky. So a shadow is dark and sharp at the feet, leads away from the fire and grows wide and soft
// Lengths are those of the camp in src/scripts/stage.js: x to the right, h up from the ground and z away from us, where the fire is at 2313
const HORIZON = 1050
const EYE = 543
const FAR = 1900
const FIRE = [-8, 2313]
/** How deep the darkest place is, and its color, the night of the painting */
const COLOR = [20, 9, 46]

// What stands in the light, as blocks: middle, lowest and highest point, depth, and half its width and half its depth
const block = (x, low, high, z, wide, deep) => [x - wide, x + wide, low, high, z - deep, z + deep]
export const FIGURES = {
    conductor: {
        box: [-900, 1600, 1440, 2200],
        // His bow tie, then the round corners of the glass, then the glass
        blocks: [
            block(-770, 0, 75, 1912, 160, 42),
            block(-770, 40, 75, 1930, 200, 110),
            block(-770, 75, 115, 1930, 255, 150),
            block(-770, 115, 170, 1930, 290, 175),
            block(-770, 170, 580, 1930, 304, 185),
        ],
    },
    robot: {
        box: [2240, 4740, 1440, 2200],
        // Two feet, two ankles, the body, the head, and his right hand
        blocks: [
            block(690, 0, 60, 2018, 108, 78),
            block(700, 60, 108, 2022, 74, 56),
            block(906, 0, 60, 1948, 104, 78),
            block(912, 60, 108, 1954, 72, 56),
            block(716, 100, 170, 2022, 34, 34),
            block(914, 100, 170, 1962, 34, 34),
            block(815, 140, 400, 1985, 180, 135),
            block(820, 380, 710, 1985, 250, 170),
            block(1120, 140, 320, 1950, 70, 30),
        ],
    },
}

const seeded = (n) => {
    const x = Math.sin(n * 127.1) * 43758.5453
    return x - Math.floor(x)
}
// Points all over the flames, and ways into the sky, more of them straight up since those bring the most light
const flames = Array.from({ length: 120 }, (_, i) => {
    const up = (i + seeded(i)) / 120
    const round = i * 2.39996
    const wide = 46 * Math.sqrt(seeded(i + 500)) * (1 - 0.6 * up)
    return [FIRE[0] + Math.cos(round) * wide, 110 + 170 * up, FIRE[1] + Math.sin(round) * wide]
})
const sky = Array.from({ length: 72 }, (_, i) => {
    const out = Math.sqrt((i + 0.5) / 72)
    const round = i * 2.39996
    return [out * Math.cos(round), Math.sqrt(1 - out * out), out * Math.sin(round)]
})

/** Whether a block lies on the way from the ground at x, z in this direction, before `far` times its length */
function hits([x1, x2, h1, h2, z1, z2], x, z, [dx, dh, dz], far) {
    let [near, end] = [0, far]
    for (const [at, way, from, to] of [
        [x, dx, x1, x2],
        [0, dh, h1, h2],
        [z, dz, z1, z2],
    ]) {
        if (Math.abs(way) < 1e-9) {
            if (at < from || at > to) return false
            continue
        }
        const [a, b] = [(from - at) / way, (to - at) / way]
        near = Math.max(near, Math.min(a, b))
        end = Math.min(end, Math.max(a, b))
        if (near > end) return false
    }
    return true
}

/** One shadow as raw pixels, `factor` pixels of the artboard each, and the box it lies in there */
export function shadowOf(name, factor) {
    const { box, blocks } = FIGURES[name]
    const [left, right, top, bottom] = box
    const [width, height] = [Math.round((right - left) / factor), Math.round((bottom - top) / factor)]
    const data = Buffer.alloc(width * height * 4)
    for (let row = 0; row < height; row++)
        for (let column = 0; column < width; column++) {
            const z = (EYE * FAR) / (top + (row + 0.5) * factor - HORIZON)
            const x = ((left + (column + 0.5) * factor - 1920) * z) / FAR
            const [toX, toZ] = [FIRE[0] - x, FIRE[1] - z]
            const away = Math.hypot(toX, toZ)
            const shareOf = (ways, wayOf, far) =>
                ways.reduce((sum, way) => sum + Number(blocks.some((one) => hits(one, x, z, wayOf(way), far))), 0) /
                ways.length
            const hidden = shareOf(flames, ([a, b, c]) => [a - x, b, c - z], 1)
            const closed = Math.max(0, shareOf(sky, (way) => way, 900) - 0.16) / 0.84
            // How much of the light here comes from the fire
            const fire = 1 / (1 + (away / 1650) ** 3)
            // Nothing is left at the edges of the picture
            const inside = Math.min(column / 24, (width - 1 - column) / 24, row / 6, (height - 1 - row) / 24, 1)
            const alpha = (1 - (1 - 0.96 * hidden * fire) ** 1.7 * (1 - 0.85 * closed)) * 0.9 * inside
            data.set([...COLOR, Math.round(alpha * 255)], (row * width + column) * 4)
        }
    return { data, width, height, box: [left, top, right - left, bottom - top] }
}
