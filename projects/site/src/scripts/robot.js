// Puts the robot of the camp on his canvas and lets him live: robot-moves.js says how he moves, and robot-drawing.js draws him
import { createRobotDrawing } from "./robot-drawing.js"
import { createRobot } from "./robot-moves.js"

export function mountRobot(element, spring, motionFor) {
    const page = document.documentElement
    const scene = element.closest(".scene")
    // Until the drawing is ready he stands there as the page shows him
    let drawing = null
    let robot = createRobot(spring, motionFor)
    let seen = false
    let frame = 0
    let before = 0
    let glow = 0
    function tick(now) {
        // He waits until the camp comes to life
        const waits = !before || (scene && !scene.classList.contains("alive"))
        const pose = robot.step(waits ? 0 : Math.min((now - before) / 1000, 0.08))
        before = now
        drawing?.paint?.(pose)
        if (pose.glow !== glow) element.style.setProperty("--toy-light", (glow = pose.glow))
        frame = requestAnimationFrame(tick)
    }
    /** Where nothing moves he is drawn once, and again when the fire changes */
    function show() {
        if (!drawing?.paint?.(robot.step(0))) return false
        if (!element.hasAttribute("data-drawn")) {
            element.toggleAttribute("data-drawn", true)
            element.dispatchEvent(new CustomEvent("drawn", { bubbles: true }))
        }
        return true
    }
    function follow() {
        const still = page.hasAttribute("data-still")
        const visible = seen && !document.hidden && !still
        if (seen)
            drawing ??= createRobotDrawing(element, element.querySelector(".robot-flame")).then(
                (made) => {
                    element.append(made.canvas)
                    drawing = made
                    // Its size is known a moment later
                    const first = () => show() || requestAnimationFrame(first)
                    first()
                },
                (error) => console.error(error.message),
            )
        if (still) {
            element.style.removeProperty("--toy-light")
            robot = createRobot(spring, motionFor)
            show()
        }
        if (visible === Boolean(frame)) return
        before = 0
        if (visible) {
            if (scene) {
                robot.tend(parseFloat(getComputedStyle(scene).getPropertyValue("--fuel")) || 0)
                robot.lookUp(scene.classList.contains("whole"))
            }
            frame = requestAnimationFrame(tick)
        } else {
            cancelAnimationFrame(frame)
            frame = 0
        }
    }
    new IntersectionObserver((entries) => {
        seen = entries.at(-1).isIntersecting
        follow()
    }).observe(element)
    new MutationObserver(follow).observe(page, { attributeFilter: ["data-still"] })
    document.addEventListener("visibilitychange", follow)
    if (scene) {
        scene.addEventListener("wood", () => {
            if (frame) robot.wood()
        })
        scene.addEventListener("fuel", ({ detail }) => robot.tend(detail.fuel))
        scene.addEventListener("light", () => frame || show())
        new MutationObserver(() => robot.lookUp(scene.classList.contains("whole"))).observe(scene, {
            attributeFilter: ["class"],
        })
    }
    window.addEventListener(
        "pointermove",
        (event) => {
            if (!frame || event.pointerType === "touch") return
            const rect = element.getBoundingClientRect()
            robot.watch((event.clientX - rect.x) / rect.width - 0.44, (event.clientY - rect.y) / rect.height - 0.35)
        },
        { passive: true },
    )
    element.addEventListener(
        "pointerdown",
        (event) => {
            if (frame && event.button === 0) robot.press()
        },
        { passive: true },
    )
}
