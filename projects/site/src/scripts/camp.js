// Brings the page to life: the painted camp, the fire that burns what visitors throw in, the black hole it feeds, the figures and the
// painted objects. The page is whole without any of it
import { mountFluxerlyMascot } from "./conductor-face.js"
import { createFuel } from "./fuel.js"
import { clamp, colorAt, smooth } from "./light.js"
import { createSparks, ORBITS } from "./sparks.js"
import { createStage, HOLE, HORIZON, MIDDLE, scene, seen } from "./stage.js"
import { mountToys, spring } from "./toys.js"

const root = document.documentElement
const camp = document.querySelector(".scene")
const find = (selector) => camp.querySelector(selector)
const fire = find("#fire")
const told = find("#told")
const seat = find("[data-taken]")
const ruler = find(".ruler")
const isStill = () => root.hasAttribute("data-still")

/** What a visitor chose or did, kept in this browser only */
const kept = {
    read: (key) => {
        try {
            return localStorage.getItem(`nts.${key}`)
        } catch {
            return null
        }
    },
    write: (key, value) => {
        try {
            localStorage.setItem(`nts.${key}`, value)
        } catch {}
    },
}

// ---------- how the painting lies on this screen, which src/styles/camp.css decides ----------
const GROUPS = [...new Set(scene.layers.map(({ group }) => group)), "conductor", "robot"]
// Every thing that is not on the canvases moves with the ground under it: its group and how far away that is, as in scene.json.
// The title and the line under it stand still
const STANDING = [
    [".guest-1 .figure", "conductor", 543],
    [".guest-2 .figure", "robot", 525],
    [".guest-1 .label", "conductor", 665],
    [".guest-2 .label", "robot", 665],
    [".seat", "bench", 1002],
    ["#fire", "wood", 702],
].map(([selector, group, far]) => ({ element: find(selector), group, far }))
let layout
function measureLayout() {
    const base = camp.getBoundingClientRect()
    const { left, top, width } = ruler.getBoundingClientRect()
    const style = getComputedStyle(camp)
    const read = (name, fallback) => {
        const value = parseFloat(style.getPropertyValue(name))
        return Number.isNaN(value) ? fallback : value
    }
    const unit = width / 1000
    const groups = Object.fromEntries(
        GROUPS.map((name) => [
            name,
            read(`--${name}-size`, 1) && [
                read(`--${name}-size`, 1),
                read(`--${name}-right`, 0),
                read(`--${name}-low`, 0),
            ],
        ]),
    )
    const x = left - base.left
    // What frames the camp keeps to the sides of the screen
    const roomLeft = x / unit - MIDDLE
    const roomRight = (base.width - x) / unit - (3840 - MIDDLE)
    const spread = (room) => (room > 0 ? room * 0.8 : room * 0.6)
    for (const [name, side] of [
        ["reeds-left", -spread(roomLeft)],
        ["stones-left", -spread(roomLeft) * 0.9],
        ["reeds-right", spread(roomRight)],
        ["stones-right", spread(roomRight) * 0.9],
    ])
        if (groups[name]) groups[name][1] += side
    // The leaves hang in the two lower corners
    for (const [name, corner] of [
        ["leaves-left", (size) => MIDDLE * size - x / unit],
        ["leaves-right", (size) => (base.width - x) / unit - (3840 - MIDDLE) * size],
    ]) {
        const group = groups[name]
        if (!group) continue
        group[1] += corner(group[0])
        group[2] += (base.height - top + base.top) / unit - (2160 - HORIZON) * group[0]
    }
    return { width: base.width, height: base.height, x, y: top - base.top, unit, groups }
}

// ---------- the camera: everything moves with this one, which follows the pointer or the tilted phone softly ----------
const camera = { aim: [0, 0], now: [0, 0], at: [0, 0], held: null }
camp.addEventListener(
    "pointermove",
    ({ clientX, clientY, pointerType }) => {
        if (pointerType !== "touch") camera.aim = [clientX / innerWidth - 0.5, clientY / innerHeight - 0.5]
    },
    { passive: true },
)
camp.addEventListener("pointerleave", () => (camera.aim = [0, 0]))
addEventListener("deviceorientation", ({ beta, gamma }) => {
    if (beta === null || gamma === null) return
    // How the phone is held counts as straight, and follows slowly when somebody shifts on the sofa
    camera.held ??= { beta, gamma }
    camera.held.beta += (beta - camera.held.beta) * 0.01
    camera.held.gamma += (gamma - camera.held.gamma) * 0.01
    camera.aim = [clamp((gamma - camera.held.gamma) / 32, -0.5, 0.5), clamp((beta - camera.held.beta) / 32, -0.5, 0.5)]
})
function moveCamera(step) {
    const soft = 1 - Math.exp(-step * 3.7)
    for (const i of [0, 1]) camera.now[i] += (camera.aim[i] - camera.now[i]) * soft
    // It also sways a little by itself
    camera.at = [-(camera.now[0] + Math.sin(time / 5.2) * 0.08) * 0.13, -camera.now[1] * 0.035]
}
function placeStanding() {
    const [k, u] = camera.at
    for (const { element, group, far } of STANDING) {
        const way = far * layout.groups[group][0] * layout.unit
        element.style.transform = k || u ? `translate3d(${(k * way).toFixed(2)}px, ${(u * way).toFixed(2)}px, 0)` : ""
    }
}

// ---------- the fire and what it brings ----------
const ALL = ORBITS.length
const fuel = createFuel({ all: ALL })
const sparks = createSparks({ ...HOLE, ball: (HOLE.ball * 0.39) / HOLE.wide }, onSpark)
// What is seen follows what burns a little later. `roar` is the flame answering a piece of wood
const roar = spring(11, 0.3, { forward: true, kick: 1.1, limit: 2.2 })
const shown = { heat: 0, dawn: 0, hue: 0, hueGoal: 0, speed: 1, turn: 0, down: 0.3, lift: 0 }
let ignited = false
let lit = false
let stage
let visible = true
let frame = 0
let before = 0
let time = 0
let drawnAt = -1
let slow = 0
let finishedAt = -Infinity
let toldAll = false

const dawnGoal = () => (ignited ? fuel.day : 0.1 * smooth(0.45, 1, fuel.count / ALL))

/** Writes what the styles and the figures need to know. `--fuel` is how strongly the fire burns, `--dawn` how much the hole lights the sky,
 *  both 0 to 1 */
const written = {}
function write(name, value) {
    if (Math.abs(value - (written[name] ?? -1)) < 0.004 && value !== 0 && value !== 1) return
    if (written[name] === value) return
    written[name] = value
    camp.style.setProperty(`--${name}`, value.toFixed(3))
    if (name === "fuel") camp.dispatchEvent(new CustomEvent("fuel", { detail: { fuel: value } }))
}
function show() {
    write("fuel", shown.heat)
    write("dawn", shown.dawn)
    // How far the big light of the fire reaches, as scene.json has it
    const blaze = Math.min(1, (Math.max(0, heatOf()) / 2.3) ** 0.8)
    write("blaze", blaze)
    root.style.setProperty("--warm", blaze.toFixed(2))
    // The same light from another spot, which comes and goes with the flame, so that the shadows on the two jump
    const jump = 0.55 * Math.sin(time / 0.31) + 0.35 * Math.sin(time / 0.137 + 2) + 0.25 * Math.sin(time / 0.071)
    write("dance", blaze * (frame ? clamp(0.5 + 0.5 * jump, 0, 1) : 0.6))
    const words = ignited ? seat.dataset.taken : seat.dataset.free
    if (seat.textContent !== words) seat.textContent = words
    fire.setAttribute("aria-disabled", String(pieces() === 0))
}
/** How strongly the flames burn as the painting counts it, 0 to 3 */
const heatOf = () => shown.heat * 2.5 + Math.max(0, roar.position) * 0.35

/** The disk is full: it flashes once, everybody looks up, and then it lights the sky */
function finish() {
    if (ignited) return
    ignited = true
    if (!toldAll) told.textContent = "The black hole is fed, and it lights up the whole sky"
    toldAll = true
    if (!frame) return
    finishedAt = performance.now()
    camp.classList.add("whole")
    setTimeout(() => camp.classList.remove("whole"), 2400)
    // The conductor is glad about it. Not a real click, which would follow the link he sits in
    find("[data-fx-conductor]")?.dispatchEvent(new MouseEvent("click", { detail: 0 }))
}
function onSpark() {
    if (fuel.count === ALL) finish()
    else told.textContent = `${fuel.count} of ${ALL} sparks circle the black hole`
}
/** Time passes for the fire, also while nobody looks */
function burn(seconds) {
    fuel.burn(seconds)
    if (ignited && fuel.day === 0) ignited = toldAll = false
    sparks.keep(fuel.count, Boolean(frame))
}

// ---------- wood: a piece flies from the stack into the fire, and as one burns down a new one is tossed onto the stack ----------
const FLY = 0.8
const RETURN = 0.62
let thrown = []
let returning = []
let throws = 0
/** How many pieces lie in the stack */
let stacked = ALL
const pieces = () => stacked
function throwWood() {
    if (!stacked || returning.length) return
    const number = stacked--
    thrown.push({ age: 0, from: scene.wood[number - 1], to: scene.rest[throws++ % scene.rest.length], landed: false })
}
function land() {
    fuel.feed()
    // Each spark's color burns in the flame it comes from
    const color = colorAt((fuel.count - 1) / (ALL - 1))
    shown.hueGoal = -1.5 + ((fuel.count - 1) / (ALL - 1)) * 2.2
    roar.push()
    camp.dispatchEvent(new CustomEvent("wood"))
    navigator.vibrate?.(10)
    sparks.flare(color, fuel.count - 1)
}
/** Everything that is in the air or burns, as stage.js draws it */
function fly(step) {
    const logs = []
    thrown = thrown.filter((piece) => {
        piece.age += step
        const t = Math.min(1, piece.age / FLY)
        const [x1, y1, z1, rest] = piece.to
        const [x0, y0, z0] = piece.from
        // It is lifted first, then thrown, and hops once as it lands
        const share = t < 0.14 ? 0 : (t - 0.14) / 0.86
        let y = y0 + (y1 - y0) * share + 660 * share * (1 - share)
        let turn = (rest - 348) * share
        y += t < 0.14 ? 9 * Math.sin((t / 0.14) * (Math.PI / 2)) : 9 * (1 - share)
        if (t >= 1) {
            const after = piece.age - FLY
            y += Math.abs(Math.sin(after * 13)) * 16 * Math.exp(-after * 8)
            turn = rest + 6 * Math.sin(after * 16) * Math.exp(-after * 7)
            if (!piece.landed) {
                piece.landed = true
                land()
            }
        }
        const burnt = clamp((piece.age - 1.6) / 4.5, 0, 1)
        const gone = clamp((piece.age - 8.5) / 3, 0, 1)
        const at = seen(x0 + (x1 - x0) * share, y, z0 + (z1 - z0) * share)
        at[1] += gone * 32
        // Once it has passed the edge of the ring it is behind the stones in front
        piece.inside ||= at[0] < 2156
        logs.push({
            at,
            from: "wood",
            to: "fire",
            share,
            angle: (turn * Math.PI) / 180,
            burnt,
            gone,
            grow: (1 - 0.35 * gone) * (1 - 0.12 * burnt),
            inside: piece.inside,
        })
        return gone < 1
    })
    // New wood comes from outside the picture, one piece for each that has burned down
    const flying = thrown.filter(({ landed }) => !landed).length
    if (stacked + returning.length + flying + fuel.count < ALL)
        returning.push({ age: -0.5, number: stacked + returning.length + 1 })
    returning = returning.filter((piece) => {
        piece.age += step
        if (piece.age < 0) return true
        const [x, y, z] = scene.wood[piece.number - 1]
        const left = 1 - Math.min(1, piece.age / RETURN)
        const after = Math.max(0, piece.age - RETURN)
        const hop = Math.abs(Math.sin(after * 15)) * 13 * Math.exp(-after * 11)
        logs.push({
            at: seen(x + left * 1150, y + left * 60 + 600 * left * (1 - left) + hop, z - left * 240),
            from: "wood",
            to: "wood",
            share: 0,
            angle: ((left * -250 + 5 * Math.sin(after * 19) * Math.exp(-after * 9)) * Math.PI) / 180,
        })
        if (after < 0.42) return true
        stacked++
        return false
    })
    return logs
}

// ---------- one frame ----------
function paint(step, logs, shine) {
    const moving = Boolean(frame)
    const heat = heatOf()
    const points = sparks.step(step, { moving, heat, turn: shown.turn, shine })
    if (!stage) return
    // The top piece lifts toward a pointer, and wiggles now and then so that somebody finds it
    const over = fire.matches(":hover, :focus-visible")
    shown.lift += ((over ? 1 : 0) - shown.lift) * (moving ? 1 - Math.exp(-step * 12) : 1)
    const since = time % 9
    const wiggle = moving && !over && !logs.length && since < 0.7 ? Math.sin(since * 27) * (0.7 - since) * 1.6 : 0
    const flicker = moving
        ? 0.5 * Math.sin(time / 0.17) + 0.3 * Math.sin(time / 0.097 + 1) + 0.2 * Math.sin(time / 0.053 + 2)
        : 0
    const drawn = stage.draw({
        time,
        moving,
        camera: camera.at,
        heat,
        flicker,
        hue: shown.hue,
        dawn: shown.dawn,
        left: pieces(),
        lift: shown.lift,
        wiggle,
        turn: shown.turn,
        down: shown.down,
        shine,
        logs,
        ...points,
    })
    camp.classList.toggle("painted", drawn)
    if (drawn && !lit) {
        // The light of the large fire on the two figures can wait until the camp is there
        lit = true
        camp.classList.add("lit")
        for (const image of camp.querySelectorAll("img[data-late]")) image.src = image.dataset.late
    }
}
function tick(now) {
    frame = requestAnimationFrame(tick)
    const real = before ? (now - before) / 1000 : 0
    const step = Math.min(0.25, real)
    before = now
    time += step
    burn(real)
    const logs = fly(step)
    moveCamera(step)
    placeStanding()
    roar.step(step)
    shown.hueGoal *= Math.exp(-step * 1.1)
    shown.hue += (shown.hueGoal - shown.hue) * (1 - Math.exp(-step * 9))
    if (Math.abs(shown.hue) < 0.004) shown.hue = 0
    shown.heat += (fuel.share - shown.heat) * (1 - Math.exp(-step * 2.4))
    // The sky waits until the hole has had its moment
    const age = Math.max(0, (now - finishedAt) / 1000)
    if (age > 1) shown.dawn += (dawnGoal() - shown.dawn) * (1 - Math.exp(-step * 0.95))
    const shine = Math.max(0, Math.min(age / 0.4, 1, (1.9 - age) / 1.2))
    // The hungrier the hole, the faster its disk turns and its inside falls in
    shown.speed += (1 + 3.2 * shown.heat + 7 * shine - shown.speed) * (1 - Math.exp(-step * 1.6))
    shown.turn += step * shown.speed * 0.075
    shown.down = (shown.down + step * (0.26 + 0.1 * (shown.speed - 1))) % 1
    show()
    paint(time - drawnAt, logs, shine)
    drawnAt = time
    // Frames that keep coming late mean the picture is too much for this device
    slow += ((step > 0.045 ? 1 : 0) - slow) * Math.min(0.7, real * 2.4)
    if (slow > 0.6 && stage?.coarser()) slow = 0
}
/** The same camp where nothing may move. What the fire does still counts, and is simply there */
function rest() {
    thrown = []
    returning = []
    camera.at = [0, 0]
    camera.now = [0, 0]
    placeStanding()
    roar.settle()
    sparks.keep(fuel.count, false)
    stacked = ALL - fuel.count
    if (fuel.count === ALL) finish()
    Object.assign(shown, { heat: fuel.share, dawn: dawnGoal(), hue: 0, hueGoal: 0, turn: 0, down: 0.3 })
    show()
    paint(0, [], 0)
}

/** Runs while the camp is on screen. In Still the fire only burns down, a little every second */
let clock = 0
let since = performance.now()
function follow() {
    const here = visible && !document.hidden
    const moves = here && !isStill()
    if (here && stage === undefined)
        stage = createStage(
            [find(".stage-back"), find(".stage-front")],
            () => layout,
            () => frame || rest(),
            () => camp.classList.remove("painted"),
        )
    if (moves !== Boolean(frame)) {
        cancelAnimationFrame(frame)
        // The time away counts for the fire
        if (moves) burn((performance.now() - since) / 1000)
        frame = moves ? requestAnimationFrame(tick) : 0
        before = 0
        since = performance.now()
        letGo()
    }
    clearInterval(clock)
    if (moves) return
    rest()
    if (here)
        clock = setInterval(() => {
            burn((performance.now() - since) / 1000)
            since = performance.now()
            if (fuel.share > 0 || shown.heat > 0) rest()
        }, 1000)
}
function measure() {
    for (const { element } of STANDING) element.style.transform = ""
    layout = measureLayout()
    stage?.measure()
    if (frame) placeStanding()
    else rest()
}

// ---------- feeding the fire: a press throws a piece, holding keeps them coming ----------
let holding = 0
let touching = 0
function letGo() {
    clearInterval(holding)
    clearTimeout(touching)
    holding = touching = 0
}
function push() {
    if (frame) return throwWood()
    if (fuel.count === ALL) return
    fuel.feed()
    since = performance.now()
    if (fuel.count < ALL) told.textContent = `${fuel.count} of ${ALL} sparks circle the black hole`
    rest()
}
function feed() {
    letGo()
    holding = setInterval(push, 260)
    push()
}
// The stack is the button, and a press on the flames does the same
fire.disabled = false
for (const place of [fire, find(".flames")]) {
    place.addEventListener("pointerdown", (event) => {
        if (event.button || !event.isPrimary) return
        letGo()
        // A finger that lands here may only want to scroll on, which the browser reports a moment later
        if (event.pointerType === "touch") touching = setTimeout(feed, 150)
        else feed()
    })
    place.addEventListener("pointerup", () => {
        const tapped = touching && !holding
        letGo()
        if (tapped) push()
    })
    for (const end of ["pointercancel", "pointerleave", "blur"]) place.addEventListener(end, letGo)
    // A long press would open the browser's menu
    place.addEventListener("contextmenu", (event) => event.preventDefault())
}
addEventListener("blur", letGo)
// Keyboards and screen readers click without a pointer
fire.addEventListener("click", (event) => event.detail === 0 && push())

// ---------- Motion and Still ----------
const motion = find("#motion")
motion.hidden = false
function tell() {
    motion.setAttribute("aria-checked", String(!isStill()))
    follow()
}
motion.addEventListener("click", () => {
    root.toggleAttribute("data-still")
    kept.write("motion", isStill() ? "off" : "on")
    tell()
})
// The device's own setting counts until a visitor has used the switch
matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", ({ matches }) => {
    if (kept.read("motion")) return
    root.toggleAttribute("data-still", matches)
    tell()
})

seat.dataset.free = seat.textContent
new ResizeObserver(measure).observe(camp)
new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    follow()
}).observe(camp)
document.addEventListener("visibilitychange", follow)
// A fold can change where everything stands without changing the size of the page
for (const fold of ["horizontal", "vertical"])
    matchMedia(`(${fold}-viewport-segments: 2)`).addEventListener("change", () => requestAnimationFrame(measure))
for (const place of document.querySelectorAll("[data-conductor]")) mountFluxerlyMascot(place)
mountToys()
measure()
tell()
