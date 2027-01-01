import { mountRobot } from "./robot.js"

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
const forward = { forward: true }

// Each joint has its own rate, damping and travel. Fixed paint rides with the body
const moves = {
    light: [6.5, 1, (x) => 1 - Math.exp(-1.7 * x), { ...forward, kick: 1.95, limit: 3.2 }],
    rocket: [9, 0.54, (x) => drift(9 * x, -14 * x), forward],
    launch: [25, 0.22, (x) => rotate(3 * x)],
    key: [24, 0.48, (x) => rise(-2 * x), forward],
    press: [24, 0.48, (x) => rise(-9 * Math.tanh(1.6 * x)), forward],
    terminal: [15, 0.41, (x) => rotate(-2.2 * x)],
    type: [32, 0.26, (x) => rise(-5 * x), forward],
    cursor: [10, 0.78, (x) => drift(65 * x, -9 * x), forward],
    lines: [8, 0.32, (x) => rise(3 * x)],
    flask: [13, 0.29, (x) => rotate(7 * x)],
    slosh: [17, 0.19, (x) => rotate(-6 * Math.tanh(x))],
    float: [12, 0.32, (x) => rise(7 * x)],
    pop: [14, 0.56, (x) => rise(32 * x), forward],
    beacon: [14, 0.42, (x) => rise(4 * x), forward],
    signal: [19, 0.28, (x) => rise(5 * x)],
    pulse: [15, 0.2, (x) => `scale(${1 + 0.13 * x})`],
    balloon: [5, 0.58, (x) => `${drift(4 * x, -16 * x)} ${rotate(6 * x)}`, forward],
    lift: [6, 0.4, (x) => rotate(1.5 * x)],
    swing: [9, 0.26, (x) => rotate(-4 * Math.tanh(x))],
    gavel: [17, 0.46, (x) => rise(2 * x), forward],
    strike: [13, 0.3, (x) => rotate(16 * Math.abs(x)), forward],
    ticket: [12, 0.3, (x) => rotate(-8 * x)],
    flutter: [22, 0.17, (x) => rotate(6 * x)],
    tags: [8, 0.38, (x) => rise(4 * x)],
    dangle: [13, 0.24, (x) => rotate(10 * x)],
    door: [11, 0.53, (x) => rotate(-1.5 * x)],
    open: [6.8, 0.59, (x) => `rotateY(${-54 * Math.tanh(1.25 * x)}deg)`, forward],
    trophy: [10, 0.46, (x) => rise(4 * x), forward],
    rock: [11, 0.28, (x) => rotate(8 * x)],
    headphones: [9, 0.47, (x) => rise(5 * x), forward],
    sway: [12, 0.27, (x) => rotate(-9 * x)],
    wind: [3.8, 1, (x) => `rotateX(${x}turn)`, { wheel: true, kick: 0.68, limit: 4 }],
}

export function motionFor(action) {
    const [rate, damping, pose, options] = moves[action]
    const motion = spring(rate, damping, options)
    return { motion, pose: () => pose(motion.position) }
}

function joint(element, action) {
    const { motion, pose } = motionFor(action)
    const lit = element.querySelector(":scope > .toy-lit")
    return {
        motion,
        draw() {
            element.style.transform = motion.resting ? "" : pose()
            if (lit) lit.style.opacity = Math.tanh(Math.abs(motion.position) * 1.45)
        },
    }
}

function toy(element) {
    const parts = [...element.querySelectorAll("[data-action]")].filter((part) => part.dataset.action !== "fixed")
    const joints = parts.map((part) => joint(part, part.dataset.action))
    joints.push(joint(element.querySelector(".toy-body"), element.dataset.toy))
    const { motion: light, pose: glow } = motionFor("light")
    return {
        press(still) {
            light.push()
            if (!still) for (const { motion } of joints) motion.push()
        },
        draw(seconds, still) {
            light.step(seconds)
            element.style.setProperty("--toy-light", glow())
            let moving = !light.resting
            for (const part of joints) {
                if (part.motion.resting) continue
                if (still) part.motion.settle()
                else part.motion.step(seconds)
                part.draw()
                if (!part.motion.resting) moving = true
            }
            return moving
        },
    }
}

/** All the toys share a clock, but even two copies of the same toy keep their own momentum */
export function mountToys(root = document) {
    for (const robot of root.querySelectorAll("[data-robot]")) mountRobot(robot, spring, motionFor)
    const still = () => document.documentElement.hasAttribute("data-still")
    const visible = new Set()
    const active = new Map()
    let frame = 0
    const tick = (now) => {
        frame = 0
        for (const [element, state] of active) {
            if (!visible.has(element) || document.hidden) continue
            const moving = state.toy.draw(Math.max(0, now - state.last) / 1000, still())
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
            if (isIntersecting) visible.add(target)
            else visible.delete(target)
        }
        wake()
    })
    for (const element of root.querySelectorAll("[data-toy]")) {
        observer.observe(element)
        const state = { toy: toy(element), last: 0 }
        const press = () => {
            if (!active.has(element)) state.last = performance.now()
            state.toy.press(still())
            active.set(element, state)
            wake()
        }
        element.addEventListener(
            "pointerdown",
            (event) => {
                if (event.button === 0) press()
            },
            { passive: true },
        )
    }
    document.addEventListener("visibilitychange", wake)
    new MutationObserver(wake).observe(document.documentElement, { attributeFilter: ["data-still"] })
}
