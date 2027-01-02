import assert from "node:assert/strict"
import { test } from "node:test"
import { createRobot } from "../src/scripts/robot-moves.js"
import { motionFor, spring } from "../src/scripts/toys.js"

const make = () => createRobot(spring, motionFor, () => 0.15)
const numbers = (transform) => transform.match(/-?\d+(?:\.\d+)?/g).map(Number)
function advance(robot, frames) {
    let pose
    for (let frame = 0; frame < frames; frame++) pose = robot.step(1 / 60)
    return pose
}

test("He begins exactly as the first picture shows him, and moves into his pose from there", () => {
    const robot = make()
    const { joints } = robot.step(0)
    for (const joint of ["hips", "chest", "head", "mast", "elbow", "wave", "leftLeg", "leftEye"])
        assert.ok(
            numbers(joints[joint].replace(/scaleY\(1.000\)/, "")).every((value) => value === 0),
            joint,
        )
    const soon = advance(robot, 2)
    assert.ok(Math.abs(numbers(soon.joints.leftEye)[0]) < 0.5)
    assert.ok(Math.abs(numbers(advance(robot, 90).joints.leftEye)[0]) > 5)
})

test("A second wind and a log add momentum without jumping to a new pose", () => {
    const robot = make()
    advance(robot, 90)
    robot.press()
    const before = advance(robot, 5)
    robot.press()
    robot.wood()
    assert.deepEqual(robot.step(0), before)
    const after = advance(robot, 3)
    assert.ok(after.glow > before.glow)
    assert.notEqual(after.key, before.key)
    assert.ok(numbers(after.joints.hips)[1] > 1)
    assert.ok(numbers(advance(robot, 16).joints.hop)[1] < -1)
    const rest = advance(robot, 300)
    assert.equal(rest.glow, 0)
    assert.equal(numbers(rest.joints.hop)[1], 0)
})

test("His eyes lead the head and stay in the glass, even at the limits of the pointer", () => {
    const robot = make()
    advance(robot, 60)
    robot.watch(500, -500)
    const start = advance(robot, 4)
    const later = advance(robot, 20)
    assert.ok(numbers(start.joints.leftEye)[0] > 0)
    assert.ok(numbers(later.joints.head)[0] > numbers(start.joints.head)[0])
    for (let i = 0; i < 720; i++) {
        if (i % 40 === 0) robot.watch(i % 80 ? 500 : -500, i % 120 ? 500 : -500)
        const { joints } = robot.step(1 / 60)
        const [x, y] = numbers(joints.leftEye)
        assert.ok(Math.abs(x) <= 30 && Math.abs(y) <= 18)
        assert.equal(joints.leftEye, joints.rightEye)
        assert.equal(numbers(joints.hop)[1], 0)
    }
})

test("The stick and his gaze rise each time the sky lights up, then return to the fire", () => {
    const robot = make()
    advance(robot, 90)
    for (let i = 0; i < 2; i++) {
        robot.lookUp(true)
        const sky = advance(robot, 45)
        robot.lookUp(false)
        const camp = advance(robot, 68)
        assert.ok(numbers(sky.joints.leftEye)[1] < -10)
        assert.ok(numbers(camp.joints.leftEye)[1] > -10)
        assert.ok(numbers(sky.joints.elbow)[0] > numbers(camp.joints.elbow)[0])
    }
})

test("The fire changes his stance and browns the marshmallows until he starts a fresh pair", () => {
    const cool = make()
    const hot = make()
    hot.tend(1)
    const normal = advance(cool, 60)
    const warm = advance(hot, 60)
    assert.ok(numbers(warm.joints.chest)[0] > numbers(normal.joints.chest)[0])
    assert.ok(numbers(warm.joints.elbow)[0] > numbers(normal.joints.elbow)[0])
    assert.ok(warm.golden > normal.golden)
    const brown = advance(hot, 265)
    assert.ok(brown.golden > 0.72)
    assert.ok(advance(hot, 52).golden < 0.1)
})

test("Several pieces of wood make him flinch further, then settle", () => {
    const one = make()
    const many = make()
    one.wood()
    many.wood()
    many.wood()
    const single = advance(one, 4)
    const startled = advance(many, 4)
    assert.ok(numbers(startled.joints.leftEye)[3] < numbers(single.joints.leftEye)[3])
    assert.ok(numbers(startled.joints.hips)[0] > numbers(single.joints.hips)[0])
    assert.deepEqual(advance(one, 240), advance(many, 240))
})
