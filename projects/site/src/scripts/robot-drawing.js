// Draws the robot as robot.js poses him. Which part hangs on which, where each lies and where its bolt is stands in the page itself, in Robot.astro
// and toys.css, which also show him where nothing moves. Here it is read once, and then drawn on one canvas, see drawn.js
import { createDrawn, sketch } from "./drawn.js"
import { figureLight, PASSES, placeIn } from "./figure-light.js"
import { firelight } from "./light.js"

const share = (value) => parseFloat(value) / 100
// Opened for good. A picture of the page may be let go and opened again in the middle of a frame
const load = async (src) => {
    const image = new Image()
    image.src = src
    await image.decode()
    return createImageBitmap(image)
}
const urlOf = (style, name) => style.getPropertyValue(name).match(/url\(["']?([^"')]+)/)[1]

/** Reads a transform as robot.js writes it, as steps for a pen. Lengths in percent count from the box of what is moved */
const steps = new Map()
function stepsOf(transform) {
    let found = steps.get(transform)
    if (!found) {
        found = [...transform.matchAll(/(\w+)\(([^)]*)\)/g)].map(([, kind, values]) => [
            kind,
            ...values.split(",").map(parseFloat),
        ])
        if (steps.size > 400) steps.clear()
        steps.set(transform, found)
    }
    return found
}
function turn(pen, transform, [x, y, w, h], [originX, originY]) {
    const [atX, atY] = [x + originX * w, y + originY * h]
    pen.translate(atX, atY)
    for (const [kind, a, b] of stepsOf(transform)) {
        if (kind === "translate") pen.translate((a / 100) * w, (b / 100) * h)
        else if (kind === "rotate") pen.rotate((a * Math.PI) / 180)
        else if (kind === "scaleY") pen.scale(1, a)
        // Seen from the front, what turns around a lying axis gets lower
        else if (kind === "rotateX") pen.scale(1, Math.cos((a * Math.PI) / 180) || 0.001)
    }
    pen.translate(-atX, -atY)
}

/** How many painted flames there are */
const FLAMES = 16

let opened
/** The pictures he is made of: his parts, his key, the stick and the flames in his glass. They open from the first time somebody asks for them */
export const robotPictures = (element) => {
    const own = getComputedStyle(element)
    return (opened ??= Promise.all([
        load(urlOf(own, "--sheet")),
        load(urlOf(own, "--key")),
        load(element.querySelector(".robot-stick").src),
        load(element.querySelector(".robot-flame").src),
    ]))
}

/** Resolves once he can be drawn. `mirrored` is the picture of the flames, and says how they stand in his glass */
export async function createRobotDrawing(element, mirrored) {
    const [[sheet, keys, stick, flame], lights] = await Promise.all([robotPictures(element), figureLight()])
    const whole = [0, 0, 1, 1]
    const originOf = (style) => {
        const [x, y] = style.transformOrigin.split(" ").map(parseFloat)
        return [x / parseFloat(style.width) || 0, y / parseFloat(style.height) || 0]
    }
    // Every length is a share of his own box
    const boxOf = ({ style }) => [share(style.left), share(style.top), share(style.width), share(style.height)]
    const robotStyle = getComputedStyle(element)
    const ratio = parseFloat(robotStyle.width) / parseFloat(robotStyle.height)
    const spriteOf = (size, place) => {
        const [w, h] = size.split(" ").map(share)
        const [x, y] = place.split(" ").map(share)
        const [width, height] = [sheet.width / w, sheet.height / h]
        return [x * (sheet.width - width), y * (sheet.height - height), width, height]
    }
    const read = (node) => {
        const style = getComputedStyle(node)
        const joint = node.dataset.joint
        const base = { joint, origin: joint ? originOf(style) : [0, 0] }
        if (node.matches(".robot-stick")) {
            const wide = share("55.53%")
            const high = ((wide * stick.height) / stick.width) * ratio
            return { ...base, kind: "stick", side: node.matches(".robot-side"), box: [-0.3771, 0.372, wide, high] }
        }
        if (node.matches(".robot-key")) {
            const [columns, rows] = node.dataset.key.split(" ").map(Number)
            return { ...base, kind: "key", box: boxOf(node), columns, rows }
        }
        if (node.matches(".robot-glass")) return { ...base, kind: "glass", box: boxOf(node) }
        if (node.matches(".robot-part")) {
            const { backgroundSize, backgroundPosition } = node.style
            const name = node.classList[1].replace("robot-", "")
            return { ...base, kind: name, box: boxOf(node), sprite: spriteOf(backgroundSize, backgroundPosition) }
        }
        return { ...base, kind: "joint", box: whole, parts: [...node.children].map(read) }
    }
    const tree = [...element.children].map(read)
    const find = (kind, among = tree) =>
        among.reduce((found, node) => found ?? (node.kind === kind ? node : node.parts && find(kind, node.parts)), null)

    // ---------- the light of the fire ----------
    // It lies on each of his parts as it fell on them where they were painted, and moves with them. So every picture he is made of is there once for
    // each step of the fire, made when that step is first seen
    const screen = find("screen")
    const leaves = (nodes) => nodes.flatMap((node) => (node.parts ? leaves(node.parts) : [node]))
    /** Where the painting of his eyes is on the glass. They move, so the glass is clean there, and no light of them is left on it */
    const clearEyes = (pen, [x, y, w, h]) => {
        pen.globalCompositeOperation = "destination-out"
        for (const [atX, atY, soft] of [
            [0.24, 0.45, 0.64],
            [0.72, 0.57, 0.66],
        ]) {
            pen.save()
            pen.translate(x + atX * w, y + atY * h)
            pen.scale(0.2 * w, 0.39 * h)
            const spot = pen.createRadialGradient(0, 0, 0, 0, 0, 1)
            spot.addColorStop(soft, "#000")
            spot.addColorStop(1, "#0000")
            pen.fillStyle = spot
            pen.fillRect(-1, -1, 2, 2)
            pen.restore()
        }
        pen.globalCompositeOperation = "source-over"
    }
    const clean = sketch(sheet.width, sheet.height, (pen, w, h) => {
        pen.drawImage(sheet, 0, 0, w, h)
        clearEyes(pen, screen.sprite)
    })
    const glassLight = new Map()
    /** Lights up places of a picture, each `[name of the light, where it is on the picture, the same place as shares of his box]` */
    const lit = (image, step, places, [fromX, fromY, w, h] = [0, 0, image.width, image.height]) =>
        sketch(w, h, (pen) => {
            pen.drawImage(image, fromX, fromY, w, h, 0, 0, w, h)
            for (const [name, [x, y, wide, high], [left, top, width, height]] of places) {
                const [lx, ly, lw, lh] = lightBoxes[name]
                pen.save()
                pen.beginPath()
                pen.rect(x, y, wide, high)
                pen.clip()
                for (const [kind, blend] of PASSES) {
                    pen.globalCompositeOperation = blend
                    if (image === keys) {
                        pen.imageSmoothingQuality = "high"
                        pen.drawImage(broadLight(`robot-${kind}@${step}`, find("key").box), x, y, wide, high)
                        continue
                    }
                    pen.drawImage(
                        kind === "light" && left === screen.box[0] && top === screen.box[1]
                            ? withoutEyes(step)
                            : lights.get(`${name}-${kind}@${step}`),
                        x + ((lx - left) / width) * wide,
                        y + ((ly - top) / height) * high,
                        (lw / width) * wide,
                        (lh / height) * high,
                    )
                }
                pen.restore()
            }
            // Only what is his own stays
            pen.globalCompositeOperation = "destination-in"
            pen.drawImage(image === sheet ? clean : image, fromX, fromY, w, h, 0, 0, w, h)
        })
    // His box on the artboard, as src/styles/camp.css places it
    const ROBOT = [2327, 763, 769, 844]
    const lightBoxes = { robot: placeIn("robot", ROBOT), stick: placeIn("stick", ROBOT) }
    const withoutEyes = (step) => {
        if (!glassLight.has(step)) {
            const picture = lights.get(`robot-light@${step}`)
            glassLight.set(
                step,
                sketch(picture.width, picture.height, (pen, w, h) => {
                    pen.drawImage(picture, 0, 0)
                    const [lx, ly, lw, lh] = lightBoxes.robot
                    const [x, y, wide, high] = screen.box
                    clearEyes(pen, [((x - lx) / lw) * w, ((y - ly) / lh) * h, (wide / lw) * w, (high / lh) * h])
                }),
            )
        }
        return glassLight.get(step)
    }
    /** The light on the key is that of the painting where it stood still. As it turns only how bright it is there can stay, not its shape */
    const broad = new Map()
    const broadLight = (name, box) => {
        if (!broad.has(name)) {
            const picture = lights.get(name)
            const [lx, ly, lw, lh] = lightBoxes.robot
            const [x, y, wide, high] = box
            broad.set(
                name,
                sketch(3, 3, (pen, w, h) => {
                    pen.imageSmoothingQuality = "high"
                    const [fromX, fromY] = [((x - lx) / lw) * picture.width, ((y - ly) / lh) * picture.height]
                    const [across, down] = [(wide / lw) * picture.width, (high / lh) * picture.height]
                    pen.drawImage(picture, fromX, fromY, across, down, 0, 0, w, h)
                }),
            )
        }
        return broad.get(name)
    }
    const onSheet = leaves(tree)
        .filter(({ sprite, kind }) => sprite && !/eye$/.test(kind))
        .map(({ sprite, box }) => ["robot", sprite, box])
    const key = find("key")
    /** One picture of his key in the light of a step. Each is made as the key gets there, or he would have to wait for all of them */
    const turnedKeys = new Map()
    const keyOf = (number, step) => {
        const name = `${number}@${step}`
        if (!turnedKeys.has(name)) {
            const [w, h] = [keys.width / key.columns, keys.height / key.rows]
            const from = [(number % key.columns) * w, Math.floor(number / key.columns) * h, w, h]
            turnedKeys.set(name, lit(keys, step, [["robot", [0, 0, w, h], key.box]], from))
        }
        return turnedKeys.get(name)
    }
    const onStick = [["stick", [0, 0, stick.width, stick.height], find("stick").box]]
    const made = new Map()
    const stepOf = (step) => {
        if (!made.has(step)) {
            const own = lit(stick, step, onStick)
            made.set(step, {
                sheet: lit(sheet, step, onSheet),
                stick: own,
                // Marshmallows that have been over the fire for long
                toasted: sketch(own.width, own.height, (pen, w, h) => {
                    pen.drawImage(own, 0, 0)
                    pen.globalCompositeOperation = "multiply"
                    pen.fillStyle = "#cf9a62"
                    pen.fillRect(0, 0, w, h)
                    pen.globalCompositeOperation = "destination-in"
                    pen.drawImage(own, 0, 0)
                }),
            })
        }
        return made.get(step)
    }
    const glass = document.createElement("canvas")
    const mirror = glass.getContext("2d")
    const drawn = createDrawn(element, [0.42, 0.12, 0.16, 0.06])

    return {
        canvas: drawn.canvas,
        paint(pose) {
            const began = drawn.begin()
            if (!began) return false
            const { pen, width, height, scale } = began
            const place = ([x, y, w, h]) => [x * width, y * height, w * width, h * height]
            const { low, high: next, share: grown } = firelight
            /** One of his pictures in the light of this moment */
            const show = (name, ...where) => showFrom((step) => stepOf(step)[name], ...where)
            const showFrom = (at, ...where) => {
                const strength = pen.globalAlpha
                pen.drawImage(at(low), ...where)
                if (grown < 0.01) return
                pen.globalAlpha = strength * grown
                pen.drawImage(at(next), ...where)
                pen.globalAlpha = strength
            }
            const draw = (node) => {
                const box = place(node.box)
                const transform = node.joint && pose.joints[node.joint]
                pen.save()
                if (transform) turn(pen, transform, box, node.origin)
                if (node.parts) node.parts.forEach(draw)
                else if (node.kind === "stick") {
                    pen.globalAlpha = node.side ? pose.side : 1
                    if (pen.globalAlpha > 0.004) {
                        show("stick", ...box)
                        pen.globalAlpha *= pose.golden
                        show("toasted", ...box)
                    }
                } else if (node.kind === "key") {
                    const number = Math.round(pose.key * node.columns * node.rows) % (node.columns * node.rows)
                    showFrom((step) => keyOf(number, step), ...box)
                } else if (node.kind === "glass") {
                    const { slide = 0, scale: large = 1, frame = 0, strength = 0 } = mirrored.pose ?? {}
                    const [w, h] = [Math.ceil(box[2] * scale), Math.ceil(box[3] * scale)]
                    if (glass.width !== w || glass.height !== h) Object.assign(glass, { width: w, height: h })
                    mirror.setTransform(1, 0, 0, 1, 0, 0)
                    mirror.globalCompositeOperation = "source-over"
                    mirror.clearRect(0, 0, w, h)
                    // The painted flames side by side, as they burn in the camp
                    const one = flame.width / FLAMES
                    const high = 0.25 * h * large
                    const across = (high * one) / flame.height
                    const moved = stepsOf(pose.joints.mirror)[0][1] / 100
                    mirror.translate((0.085 + moved) * w, 0.9 * h)
                    mirror.rotate((6 * Math.PI) / 180)
                    mirror.translate((slide / 100) * across, 0)
                    mirror.drawImage(
                        flame,
                        (frame % FLAMES) * one,
                        0,
                        one,
                        flame.height,
                        -across / 2,
                        -high * 0.94,
                        across,
                        high,
                    )
                    mirror.setTransform(1, 0, 0, 1, 0, 0)
                    mirror.globalCompositeOperation = "destination-in"
                    mirror.drawImage(sheet, ...screen.sprite, 0, 0, w, h)
                    pen.globalCompositeOperation = "screen"
                    pen.globalAlpha = strength
                    pen.drawImage(glass, ...box)
                } else {
                    if (/eye$/.test(node.kind)) {
                        pen.shadowColor = "#58f9fc75"
                        pen.shadowBlur = (width / 769) * 18 * scale
                        // They shine by themselves
                        pen.drawImage(sheet, ...node.sprite, ...box)
                    } else show("sheet", ...node.sprite, ...box)
                }
                pen.restore()
            }
            tree.forEach(draw)
            return true
        },
    }
}
