// Where the pictures of the conductor lie, in pixels of his painting's 2048 canvas. scripts/scene.mjs packs them by this as well
// Each part of the painted glass: its left, top, width and height
export const PARTS = {
    far: [537, 800, 992, 815],
    mist: [537, 682, 992, 992],
    // All of the small hole on one sheet, see HOLE_SHEET
    hole: [0, 0, 1344, 584],
    eyes: [613, 894, 802, 337],
    brows: [640, 860, 750, 116],
    waves: [830, 1040, 366, 316],
    light: [830, 1040, 366, 316],
    crescents: [600, 1187, 848, 168],
    sheen: [537, 800, 992, 815],
    // The three waves of the water, one under the other, each repeating sideways. Its box is only its own size
    water: [0, 0, 1024, 576],
    // The walls of the glass box and the light on their edge, and the shade and the light on each part of the face
    room: [537, 800, 992, 815],
    edge: [537, 800, 992, 815],
    volume: [537, 800, 992, 815],
    relief: [537, 800, 992, 815],
    glass: [537, 800, 992, 815],
}

/** Where each part of the hole lies on its sheet and where it stands in the glass: left, top, width and height. scripts/scene.mjs packs it. The
 *  disk is painted from straight above and turns */
export const HOLE_SHEET = {
    disk: { at: [0, 0, 570, 570], box: [822, 1238, 456, 456] },
    lens: { at: [586, 0, 458, 150], box: [821, 1391, 458, 150] },
    ball: { at: [1060, 0, 183, 180], box: [958, 1370, 183, 180] },
    halo: { at: [586, 166, 327, 154], box: [732, 1310, 654, 307] },
    violet: { at: [930, 196, 396, 120], box: [1071, 1372, 396, 120] },
    mirror: { at: [586, 336, 645, 58], box: [715, 1504, 645, 58] },
    flow: { at: [586, 410, 619, 163], box: [599, 1392, 619, 163] },
}
