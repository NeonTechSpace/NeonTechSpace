// How the fire burns, on a clock of its own
import assert from "node:assert/strict"
import { test } from "node:test"
import { createFuel } from "../src/scripts/fuel.js"

const fed = (times, fuel = createFuel({ all: 9 })) => {
    for (let i = 0; i < times; i++) fuel.feed()
    return fuel
}

test("Each piece of wood sends one spark, and the last one brings the day", () => {
    const fuel = createFuel({ all: 9 })
    for (let i = 1; i <= 9; i++) {
        assert.equal(fuel.day, 0)
        assert.equal(fuel.feed(), false)
        assert.equal(fuel.count, i)
    }
    assert.equal(fuel.day, 1)
    assert.equal(fuel.share, 1)
})

test("It stays for a moment, then the pieces go one by one and the day with the first of them, until all is as before", () => {
    const fuel = fed(9)
    fuel.burn(2.5)
    assert.deepEqual([fuel.day, fuel.count], [1, 9])
    let [day, count, share] = [1, 9, 1]
    for (let second = 0; second < 30; second++) {
        fuel.burn(1)
        assert.ok(fuel.day <= day && fuel.count <= count && count - fuel.count <= 1 && fuel.share <= share)
        if (fuel.count > 0) assert.ok(fuel.share < share, "The fire gets weaker all the time")
        ;[day, count, share] = [fuel.day, fuel.count, fuel.share]
    }
    assert.deepEqual([fuel.day, fuel.count, fuel.share], [0, 0, 0])
})

test("Time in one piece or in many makes no difference", () => {
    const [once, often] = [fed(9), fed(9)]
    once.burn(11)
    for (let i = 0; i < 110; i++) often.burn(0.1)
    assert.ok(Math.abs(once.share - often.share) < 1e-6)
})

test("Wood into a full fire makes it last longer, but not forever", () => {
    const fuel = fed(9)
    assert.equal(fuel.feed(), true)
    fuel.burn(3.8)
    assert.equal(fuel.day, 1)
    fed(100, fuel).burn(13)
    assert.ok(fuel.day < 1)
})

test("Wood while it burns down goes on from there", () => {
    const fuel = fed(9)
    fuel.burn(2.6 + 9)
    const { count } = fuel
    assert.ok(count > 0 && count < 9)
    fuel.feed()
    assert.equal(fuel.count, count + 1)
})

test("A piece that falls apart no longer counts, goes on while new wood lands, and the others wait", () => {
    const fuel = fed(3)
    fuel.burn(2.6 + 1.2)
    assert.equal(fuel.count, 2, "Its spark goes")
    assert.ok(fuel.level > 2 && fuel.level < 2.5)
    fuel.feed()
    assert.equal(fuel.count, 3)
    fuel.burn(2)
    assert.ok(Math.abs(fuel.level - 3) < 1e-6, "Only the one that had begun is gone")
})
