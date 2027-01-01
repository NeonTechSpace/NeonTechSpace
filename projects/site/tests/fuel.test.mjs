// How the fire burns, on a clock of its own
import assert from "node:assert/strict"
import { test } from "node:test"
import { createFuel } from "../src/scripts/fuel.js"

const fed = (times, fuel = createFuel({ all: 8 })) => {
    for (let i = 0; i < times; i++) fuel.feed()
    return fuel
}

test("Each piece of wood sends one spark, and the last one brings the day", () => {
    const fuel = createFuel({ all: 8 })
    for (let i = 1; i <= 8; i++) {
        assert.equal(fuel.day, 0)
        assert.equal(fuel.feed(), false)
        assert.equal(fuel.count, i)
    }
    assert.equal(fuel.day, 1)
    assert.equal(fuel.share, 1)
})

test("It stays for a while, then first the day goes, then the sparks one by one, until all is as before", () => {
    const fuel = fed(8)
    fuel.burn(12)
    assert.deepEqual([fuel.day, fuel.count], [1, 8])
    let [day, count, share] = [1, 8, 1]
    for (let second = 0; second < 90; second++) {
        fuel.burn(1)
        assert.ok(fuel.day <= day && fuel.count <= count && count - fuel.count <= 1 && fuel.share <= share)
        if (fuel.day > 0) assert.equal(fuel.count, 8)
        ;[day, count, share] = [fuel.day, fuel.count, fuel.share]
    }
    assert.deepEqual([fuel.day, fuel.count, fuel.share], [0, 0, 0])
})

test("Time in one piece or in many makes no difference", () => {
    const [once, often] = [fed(8), fed(8)]
    once.burn(47)
    for (let i = 0; i < 470; i++) often.burn(0.1)
    assert.ok(Math.abs(once.share - often.share) < 1e-6)
})

test("Wood into a full fire makes it last longer, but not forever", () => {
    const fuel = fed(8)
    assert.equal(fuel.feed(), true)
    fuel.burn(18)
    assert.equal(fuel.day, 1)
    fed(100, fuel).burn(41)
    assert.ok(fuel.day < 1)
})

test("Wood while it burns down goes on from there", () => {
    const fuel = fed(8)
    fuel.burn(13 + 26 + 12)
    const { count } = fuel
    assert.ok(count > 0 && count < 8)
    fuel.feed()
    assert.equal(fuel.count, count + 1)
})
