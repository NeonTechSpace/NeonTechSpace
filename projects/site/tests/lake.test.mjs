// How the water answers the wood in the fire, on a clock of its own
import assert from "node:assert/strict"
import { test } from "node:test"
import { createLake } from "../src/scripts/lake.js"

/** Runs for some seconds with so much wood in the fire, and gives back the state after each frame */
const run = (lake, seconds, wood, frames = 60) =>
    Array.from({ length: Math.round(seconds * frames) }, () => {
        lake.step(1 / frames, { wood })
        return { ...lake.state, pull: lake.pull }
    })
const whole = ({ gap }) => gap[0] >= gap[1]

test("Without wood no water goes up", () => {
    for (const { gap, peak, pull } of run(createLake(), 40, 0)) {
        assert.equal(gap[0], 0)
        assert.ok(Math.abs(peak) < 0.01)
        assert.equal(pull, 0)
    }
})

test("The first piece lifts the water a little before a thin rope finds its way up", () => {
    const lake = createLake()
    lake.gulp()
    const way = run(lake, 3, 1 / 9)
    const starts = way.findIndex(({ gap }) => gap[0] > 0)
    const arrives = way.findIndex(whole)
    assert.ok(starts > 0 && way[starts].peak > 0.04, "First there is a peak")
    assert.ok(arrives > starts + 30, "The rope takes its time")
    assert.ok(way.at(-1).flow < 0.6, "It is thin")
})

test("Every further piece makes it stronger", () => {
    const flows = Array.from({ length: 9 }, (_, i) => run(createLake(), 8, (i + 1) / 9).at(-1))
    for (let i = 1; i < 9; i++) {
        assert.ok(flows[i].flow > flows[i - 1].flow * 1.1, `${i + 1} pieces`)
        assert.ok(flows[i].peak > flows[i - 1].peak)
    }
    assert.ok(flows[8].flow > flows[0].flow * 9)
})

test("Once the last piece has burned down the rope falls, splashes, and the lake is calm again", () => {
    const lake = createLake()
    run(lake, 6, 1 / 9)
    const falls = run(lake, 6, 0)
    const hits = falls.findIndex(({ splash }) => splash.since < 0.05)
    assert.ok(hits > 15 && hits < 90, `It takes ${hits} frames`)
    assert.ok(falls.slice(0, hits).every(({ gap }, i, all) => !i || gap[0] <= all[i - 1].gap[0]))
    assert.ok(falls[hits].splash.size > 0.4)
    const { gap, peak, splash } = falls.at(-1)
    assert.ok(gap[0] === 0 && Math.abs(peak) < 0.01 && splash.since > 3)
})

test("The water goes into the hole only once the rope is there, and the last of it is swallowed", () => {
    const lake = createLake()
    for (const state of run(lake, 6, 3 / 9)) {
        if (!whole(state) && state.inside[1] === 0) continue
        assert.ok(whole(state) && state.inside[0] === 0)
    }
    assert.ok(lake.state.inside[1] > 1, "It gets to the middle")
    const [first, ...later] = run(lake, 2, 0)
    assert.ok(first.inside[0] > 0 && first.inside[1] > 1, "Its end leaves the edge")
    assert.deepEqual(later.at(-1).inside, [0, 0])
})

test("Wood that lands while it falls catches it", () => {
    const lake = createLake()
    run(lake, 6, 1 / 9)
    run(lake, 0.3, 0)
    assert.ok(whole(run(lake, 3, 2 / 9).at(-1)))
    assert.ok(lake.state.splash.since > 3)
})

test("Slow frames and a wild camera never tear it apart", () => {
    const lake = createLake()
    for (let i = 0; i < 400; i++) {
        if (i % 7 === 0) lake.gulp()
        lake.step([0, 0.016, 0.25, 3][i % 4], { wood: (i % 50) / 50, push: i % 2 ? 1 : -1 })
        const { knots, rise, peak, flow, climbed, gap } = lake.state
        for (const value of [...knots, rise, peak, flow, climbed, ...gap]) assert.ok(Number.isFinite(value))
        assert.ok(knots.every((at) => Math.abs(at) <= 0.3) && peak < 0.5 && flow <= 9)
    }
})
