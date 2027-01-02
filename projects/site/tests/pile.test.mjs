// How the wood lies in the fire
import assert from "node:assert/strict"
import { test } from "node:test"
import { heightOn, nextPlace, settle } from "../src/scripts/pile.js"

const pileOf = (count) => {
    const lying = []
    for (let i = 0; i < count; i++) lying.push({ ...nextPlace(lying), gone: 0 })
    return lying
}
const sink = (lying, seconds) => {
    for (let i = 0; i < seconds * 60; i++) settle(lying, 1 / 60)
}

test("Nine pieces have nine places, in three rows", () => {
    const lying = pileOf(9)
    assert.equal(new Set(lying.map(({ place }) => place.number)).size, 9)
    const rows = lying.map(({ at }) => Math.round(at / 49))
    assert.deepEqual(rows, [0, 0, 0, 0, 1, 1, 1, 2, 2])
    sink(lying, 1)
    assert.deepEqual(
        lying.map(({ at }) => Math.round(at / 49)),
        rows,
        "It stands by itself",
    )
})

test("As the oldest go, what lay on them sinks, and nothing hangs in the air", () => {
    const lying = pileOf(9)
    while (lying.length) {
        const [oldest] = lying
        for (let gone = 0; gone <= 1; gone += 0.1) {
            oldest.gone = gone
            sink(lying, 0.1)
        }
        lying.shift()
        sink(lying, 1.5)
        for (const [i, { place, at }] of lying.entries()) assert.equal(at, heightOn(place, lying.slice(0, i)))
    }
})

test("New wood in a burning pile takes a place that is free", () => {
    const lying = pileOf(9)
    for (let i = 0; i < 40; i++) {
        lying.shift()
        sink(lying, 1)
        const next = nextPlace(lying)
        assert.ok(!lying.some(({ place }) => place.number === next.place.number))
        lying.push({ ...next, gone: 0 })
    }
})
