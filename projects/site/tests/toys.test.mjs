import assert from "node:assert/strict"
import { test } from "node:test"
import { motionFor } from "../src/scripts/toys.js"
import toys from "../src/toys.json" with { type: "json" }

const actions = new Set(["light", "wind"])
for (const [body, { parts }] of Object.entries(toys)) {
    actions.add(body)
    for (const { action } of parts) if (action !== "fixed") actions.add(action)
}

test("A second press adds momentum without moving any part or changing the glow at the instant of the press", () => {
    for (const action of actions) {
        const { motion, pose } = motionFor(action)
        motion.push()
        motion.step(0.083)
        const before = pose()
        const energy = motion.energy
        motion.push()
        assert.equal(pose(), before, action)
        assert.ok(motion.energy > energy, action)
        motion.step(1 / 60)
        if (action === "light") assert.ok(pose() > before)
    }
})

test("Rapid taps have a limit and all the toys settle even on a slow screen", () => {
    for (const action of actions) {
        const { motion } = motionFor(action)
        const limit = action === "wind" ? 4 : action === "light" ? 3.2 : 2.6
        for (let i = 0; i < 500; i++) {
            motion.push()
            assert.ok(motion.energy <= limit ** 2 + 1e-8, action)
            motion.step((i % 7) / 120)
            if (action === "light") assert.ok(motion.position >= 0)
        }
        for (let i = 0; i < 120; i++) motion.step(1 / 20)
        assert.ok(motion.resting, action)
        assert.equal(motion.energy, 0, action)
        assert.equal(motion.position % 1, 0, action)
    }
})

test("The key winds further around the horizontal axle and runs down without turning backwards", () => {
    const { motion, pose } = motionFor("wind")
    motion.push()
    motion.step(0.2)
    const speed = motion.speed
    motion.push()
    assert.ok(motion.speed > speed)
    assert.match(pose(), /^rotateX\(/)
    for (let i = 0; i < 240; i++) {
        const previous = motion.position
        motion.step(1 / 60)
        assert.ok(motion.position >= previous)
    }
    assert.equal(motion.position, 2)
})
