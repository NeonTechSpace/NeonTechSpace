import { clamp } from "./light.js"

// A tap adds speed, never displacement. The spring's speed is measured in units of its own
// frequency, so position² + speed² tells us how much energy is already stored
export function spring(rate, damping, { kick = 1.3, limit = 2.6, forward = false, wheel = false } = {}) {
    let target = 0
    let position = 0
    let speed = 0
    const frequency = Math.sqrt(1 - damping ** 2)
    return {
        get position() {
            return position
        },
        get speed() {
            return speed
        },
        get resting() {
            return position === target && speed === 0
        },
        get energy() {
            return (position - target) ** 2 + speed ** 2
        },
        push() {
            // A wind-up key can store a few full turns. No partial turn is lost when wound again
            if (wheel) target = Math.min(target + 1, Math.floor(position) + 3)
            const room = Math.sqrt(Math.max(0, limit ** 2 - (position - target) ** 2))
            const direction = forward || wheel || speed >= 0 ? 1 : -1
            speed = direction * Math.min(room, Math.abs(speed) + kick)
            if (wheel) speed = Math.min(speed, target - position)
        },
        settle() {
            position = target
            speed = 0
        },
        step(seconds, goal = target) {
            target = goal
            // Exact damped motion, including the critically damped case for light and the key
            const t = seconds * rate
            const decay = Math.exp(-damping * t)
            const cosine = Math.cos(frequency * t)
            const sine = frequency ? Math.sin(frequency * t) / frequency : t
            const x = position - target
            position = target + decay * (x * (cosine + damping * sine) + speed * sine)
            speed = decay * (speed * (cosine - damping * sine) - x * sine)
            if (Math.abs(position - target) + Math.abs(speed) < 0.0007) this.settle()
        },
    }
}

const rotate = (degrees) => `rotate(${degrees}deg)`
const rise = (height) => `translateY(${-height}%)`
const drift = (x, y) => `translate(${x}%, ${y}%)`
// The same for every part of a toy, however large the part is: in hundredths of the whole toy
const go = (x, y) => `translate(${x}cqw, ${y}cqh)`
const forward = { forward: true }

// Each joint has its own rate, damping and travel, and `hold` is how far it goes while somebody points at the toy or at its words: the thing is
// about to do what it is there for, and does it when they leave. What is `alive` goes on moving as long as it is held, by its own small rhythm.
// Fixed paint rides with the body
const moves = {
    light: [6.5, 1, (x) => 1 - Math.exp(-1.7 * x), { ...forward, kick: 1.95, limit: 3.2 }],
    rocket: [9, 0.54, (x) => drift(1 * x, -1.5 * x), { ...forward, hold: 0 }],
    // It lifts off and trembles on its flame, which grows, and the smoke swells under it
    launch: [
        9,
        0.5,
        (x, t) => `${go(5.5 * x, -7.5 * x)} ${rotate(0.9 * x * Math.sin(t * 31))}`,
        { ...forward, hold: 1, alive: true },
    ],
    burn: [
        9,
        0.5,
        (x, t) => `${go(5.5 * x, -7.5 * x)} scale(${1 + x * (0.3 + 0.1 * Math.sin(t * 23) + 0.07 * Math.sin(t * 37))})`,
        { ...forward, hold: 1, alive: true },
    ],
    puff: [7, 0.6, (x, t) => `scale(${1 + x * (0.09 + 0.03 * Math.sin(t * 5))})`, { ...forward, hold: 1, alive: true }],
    streak: [
        9,
        0.6,
        (x, t) =>
            `${go(-4 * x * ((t * 2.4) % 1), 5.5 * x * ((t * 2.4) % 1))} scale(${1 - x + x * Math.sin(((t * 2.4) % 1) * Math.PI)})`,
        { ...forward, hold: 1, alive: true },
    ],
    key: [24, 0.48, (x) => rise(-2 * x), forward],
    press: [24, 0.48, (x) => rise(-9 * Math.tanh(1.6 * x)), { ...forward, hold: 0.55 }],
    // Somebody types on it: the keys go down in a rhythm, and the cursor waits
    terminal: [15, 0.41, (x) => rotate(-2.2 * x)],
    type: [
        32,
        0.26,
        (x, t) => rise(-5 * x * Math.max(0, Math.sin(t * 15) * Math.sin(t * 4.1))),
        { ...forward, hold: 0.8, alive: true },
    ],
    cursor: [
        10,
        0.78,
        (x, t) => drift(65 * x * (0.5 + 0.5 * Math.tanh(5 * Math.sin(t * 7))), 0),
        { ...forward, hold: 1, alive: true },
    ],
    lines: [8, 0.32, (x) => rise(3 * x), { hold: 0.6 }],
    flask: [13, 0.29, (x) => rotate(7 * x), { hold: 0.35 }],
    slosh: [
        17,
        0.19,
        (x, t) => rotate(-6 * Math.tanh(x + 0.3 * Math.min(1, Math.abs(x)) * Math.sin(t * 5))),
        { hold: 0.35, alive: true },
    ],
    float: [12, 0.32, (x, t) => rise(7 * x + 2 * x * Math.sin(t * 4)), { hold: 0.9, alive: true }],
    pop: [
        14,
        0.56,
        (x, t) => `${rise(32 * x)} ${rotate(7 * x * Math.sin(t * 6))}`,
        { ...forward, hold: 0.9, alive: true },
    ],
    beacon: [14, 0.42, (x) => rise(4 * x), { ...forward, hold: 0 }],
    signal: [
        19,
        0.28,
        (x, t) => `${rise(5 * x)} ${rotate(3.5 * x * Math.sin(t * 17) * Math.max(0, Math.sin(t * 4)))}`,
        { hold: 0.7, alive: true },
    ],
    pulse: [15, 0.2, (x, t) => `scale(${1 + x * (0.13 + 0.13 * Math.sin(t * 8))})`, { hold: 1, alive: true }],
    balloon: [5, 0.58, (x) => `${drift(4 * x, -16 * x)} ${rotate(6 * x)}`, { ...forward, hold: 0.45 }],
    lift: [6, 0.4, (x, t) => rotate(1.5 * x + 1.6 * x * Math.sin(t * 1.9)), { hold: 0.8, alive: true }],
    swing: [9, 0.26, (x, t) => rotate(-4 * Math.tanh(x) + 5 * x * Math.sin(t * 2.6 - 0.8)), { hold: 0.8, alive: true }],
    // Held up, and as they leave it comes down on its block
    gavel: [17, 0.46, (x) => rise(1 * x), { ...forward, hold: 0 }],
    strike: [13, 0.3, (x) => rotate(16 * Math.abs(x)), { ...forward, hold: 1.1 }],
    struck: [26, 0.3, (x) => `scale(${1 + 0.03 * x}, ${1 - 0.05 * x})`, { ...forward, hold: 0 }],
    ticket: [12, 0.3, (x) => rotate(-8 * x), { hold: 0.2 }],
    offer: [10, 0.42, (x) => `${go(-2 * x, 1 * x)} ${rotate(-2.5 * x)}`, { ...forward, hold: 1 }],
    flutter: [22, 0.17, (x, t) => rotate(6 * x + 2.2 * x * Math.sin(t * 9)), { hold: 0.9, alive: true }],
    ripple: [
        14,
        0.3,
        (x, t) => `${rotate(1.4 * x * Math.sin(t * 6))} scaleY(${1 + 0.07 * x * Math.sin(t * 8.5)})`,
        { hold: 1, alive: true },
    ],
    // The tags fan out, so that each can be read
    tags: [8, 0.38, (x) => rise(2 * x), { hold: 0.6 }],
    "fan-low": [8, 0.34, (x) => rotate(8 * x), { ...forward, hold: 1 }],
    fan: [9, 0.34, (x) => rotate(1.5 * x), { ...forward, hold: 1 }],
    "fan-high": [10, 0.34, (x) => rotate(-7 * x), { ...forward, hold: 1 }],
    // It swings wide open, and the light reaches further
    door: [11, 0.53, (x) => rotate(-1.5 * x), { hold: 0 }],
    open: [6.8, 0.59, (x) => `rotateY(${-46 * Math.tanh(1.25 * x)}deg)`, { ...forward, hold: 0.9 }],
    spill: [6, 0.7, (x) => `scale(${1 + 0.14 * x}, ${1 + 0.1 * x})`, { ...forward, hold: 1 }],
    turn: [
        7,
        0.5,
        (x, t) => `rotateY(${Math.sin(t * 2.4) * 75 * x}deg) scale(${1 + 0.2 * x})`,
        { hold: 1, alive: true },
    ],
    trophy: [10, 0.4, (x) => `${rise(3 * Math.abs(x))} ${rotate(7 * x)}`, { hold: 0.6 }],
    // Music: both cups go with the beat, and the note dances over them
    headphones: [9, 0.47, (x, t) => rotate(-3 * x * Math.sin(t * 5.2)), { ...forward, hold: 0.8, alive: true }],
    beat: [
        14,
        0.4,
        (x, t) => `translateX(${-7 * x * Math.abs(Math.sin(t * 5.2))}%)`,
        { ...forward, hold: 1, alive: true },
    ],
    "beat-right": [
        14,
        0.4,
        (x, t) => `translateX(${7 * x * Math.abs(Math.sin(t * 5.2))}%)`,
        { ...forward, hold: 1, alive: true },
    ],
    hum: [
        10,
        0.4,
        (x, t) => `${rise(14 * x + 12 * x * Math.abs(Math.sin(t * 5.2)))} ${rotate(13 * x * Math.sin(t * 5.2))}`,
        { ...forward, hold: 1, alive: true },
    ],
    wind: [3.8, 1, (x) => `rotateX(${x}turn)`, { wheel: true, kick: 0.68, limit: 4 }],
}

export function motionFor(action) {
    const [rate, damping, pose, options] = moves[action]
    const motion = spring(rate, damping, options)
    const { hold = 0.5, alive = false } = options ?? {}
    return { motion, hold, alive, pose: (time = 0) => pose(motion.position, time) }
}

function joint(element, action) {
    const { motion, hold, alive, pose } = motionFor(action)
    return {
        motion,
        /** Whether there is something to draw. `held` is whether somebody points at the toy */
        moves: (held) => !motion.resting || motion.position !== (held ? hold : 0) || (held && alive),
        step: (seconds, held) => motion.step(seconds, held ? hold : 0),
        draw(time) {
            element.style.transform = motion.resting && !motion.position ? "" : pose(time)
        },
    }
}

function toy(element) {
    const parts = [...element.querySelectorAll("[data-action]")].filter((part) => part.dataset.action !== "fixed")
    const joints = parts.map((part) => joint(part, part.dataset.action))
    joints.push(joint(element.querySelector(".toy-body"), element.dataset.toy))
    let time = 0
    let held = false
    return {
        press() {
            for (const { motion } of joints) motion.push()
        },
        hold(on) {
            held = on
            // What was held up comes down with some force
            if (!on)
                for (const part of parts.keys()) if (parts[part].dataset.action === "struck") joints[part].late = 0.13
        },
        draw(seconds, still) {
            time += seconds
            let moving = false
            for (const part of joints) {
                if (part.late > 0 && (part.late -= seconds) <= 0) part.motion.push()
                if (!part.moves(held) && !(part.late > 0)) continue
                if (still) {
                    part.motion.step(0, 0)
                    part.motion.settle()
                } else part.step(seconds, held)
                part.draw(time)
                if (!still && (part.moves(held) || part.late > 0)) moving = true
            }
            return moving
        },
    }
}

// How long a toy shines after a tap, in milliseconds
const GLOWS = 1600
/** All the toys share a clock, but even two copies of the same toy keep their own momentum */
export function mountToys(root = document) {
    const still = () => document.documentElement.hasAttribute("data-still")
    const canHover = matchMedia("(hover: hover)")
    const visible = new Set()
    const active = new Map()
    let frame = 0
    const tick = (now) => {
        frame = 0
        for (const [element, state] of active) {
            if (!visible.has(element) || document.hidden) continue
            // After a hitch it goes on from where it was, or a press could be over before anybody has seen it
            const moving = state.toy.draw(clamp((now - state.last) / 1000, 0, 0.1), still())
            state.last = now
            if (!moving) active.delete(element)
            else if (!frame) frame = requestAnimationFrame(tick)
        }
    }
    const wake = () => {
        if (!frame && active.size && !document.hidden) frame = requestAnimationFrame(tick)
    }
    const observer = new IntersectionObserver((entries) => {
        for (const { target, isIntersecting } of entries) {
            if (isIntersecting) {
                visible.add(target)
                // Its light loads once it is seen, so that a first visit stays small
                for (const light of target.querySelectorAll(".toy-lit[data-src]")) {
                    light.src = light.dataset.src
                    light.removeAttribute("data-src")
                }
            } else visible.delete(target)
        }
        wake()
    })
    for (const element of root.querySelectorAll("[data-toy]")) {
        observer.observe(element)
        const state = { toy: toy(element), last: 0, held: false }
        const go = () => {
            if (!active.has(element)) state.last = performance.now()
            active.set(element, state)
            wake()
        }
        // The light of a tap goes out by itself. With a mouse or the keyboard it stays as long as they do, see src/styles/toys.css
        let glows = 0
        element.addEventListener(
            "pointerdown",
            (event) => {
                if (event.button !== 0) return
                // A finger may only be on its way down the page. It counts once it goes up again where it was
                if (event.pointerType === "touch") {
                    element.addEventListener("pointerup", press, { once: true })
                    element.addEventListener("pointercancel", () => element.removeEventListener("pointerup", press), {
                        once: true,
                    })
                } else press()
            },
            { passive: true },
        )
        function press() {
            if (!still()) state.toy.press()
            clearTimeout(glows)
            element.classList.add("lit")
            glows = setTimeout(() => element.classList.remove("lit"), GLOWS)
            go()
        }
        // It answers to its words as well: whoever points at the guide sees what it is about
        const row = element.closest("li")
        if (!row) continue
        const held = () => {
            const on = row.matches(":hover") && canHover.matches ? true : Boolean(row.querySelector(":focus-visible"))
            if (on === state.held) return
            state.held = on
            if (still()) return
            state.toy.hold(on)
            go()
        }
        for (const event of ["pointerenter", "pointerleave", "focusin", "focusout"])
            row.addEventListener(event, () => requestAnimationFrame(held))
    }
    document.addEventListener("visibilitychange", wake)
    new MutationObserver(wake).observe(document.documentElement, { attributeFilter: ["data-still"] })
}
