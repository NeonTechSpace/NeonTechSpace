import assert from "node:assert/strict"
import { readdir, readFile } from "node:fs/promises"
import { test } from "node:test"
import { LATER, unpack } from "../src/scripts/pack.js"

const packs = new URL("../src/packs/", import.meta.url)

/** A pack as a slow connection brings it, in pieces that end anywhere */
async function bring(bytes, step) {
    const real = globalThis.fetch
    globalThis.fetch = async () =>
        new Response(
            new ReadableStream({
                start(stream) {
                    for (let at = 0; at < bytes.length; at += step) stream.enqueue(bytes.subarray(at, at + step))
                    stream.close()
                },
            }),
        )
    try {
        const files = new Map()
        await unpack("pack", (name, file) => files.set(name, file))
        return files
    } finally {
        globalThis.fetch = real
    }
}

const places = JSON.parse(await readFile(new URL("../src/places.json", import.meta.url), "utf8"))

test("Every pack gives back whole pictures, however the connection cuts it", async () => {
    for (const name of (await readdir(packs)).filter((file) => file.endsWith(".pack"))) {
        const bytes = new Uint8Array(await readFile(new URL(name, packs)))
        for (const step of [1013, 200_000, bytes.length]) {
            const files = await bring(bytes, step)
            const [, place, size] = /^place-(\w+)-(\w+)/.exec(name) ?? []
            if (place)
                assert.deepEqual(
                    [...files.keys()],
                    places[place].sheets.filter(({ boxes }) => !boxes || boxes[size]).map((sheet) => sheet.name),
                )
            else assert.ok(files.size > 10, name)
            for (const [picture, file] of files) {
                const head = new TextDecoder("latin1").decode(await file.slice(0, 12).arrayBuffer())
                assert.match(head, /ftypavif|^RIFF....WEBP/s, `${name}: ${picture}`)
            }
        }
    }
    const camp = new Uint8Array(await readFile(new URL("camp-small.pack", packs)))
    await assert.rejects(bring(camp.subarray(0, 5000), 1000), /end too early/)
})

const read = async (name) => [...(await bring(new Uint8Array(await readFile(new URL(name, packs))), 1e6)).keys()]
const scene = JSON.parse(await readFile(new URL("../src/scene.json", import.meta.url), "utf8"))

test("What the camp can begin without comes last in its packs, so that nothing waits for it", async () => {
    for (const size of ["small", "normal", "sharp"])
        for (const pack of ["camp", "figures"]) {
            const names = await read(`${pack}-${size}.pack`)
            const first = names.findIndex((name) => LATER.test(name))
            assert.ok(first > 0, `${pack}-${size}`)
            assert.ok(
                names.slice(first).every((name) => LATER.test(name)),
                `${pack}-${size}`,
            )
        }
})

test("The camp has every picture of its list in each size, and what it needs at first comes first", async () => {
    for (const size of ["small", "normal", "sharp"]) {
        const [camp, fed] = [await read(`camp-${size}.pack`), await read(`fed-${size}.pack`)]
        assert.equal(new Set([...camp, ...fed]).size, camp.length + fed.length)
        for (const { id, pictures, role, steps } of scene.layers) {
            for (const name of pictures?.flat() ?? [id])
                assert.ok(camp.includes(name) || fed.includes(name), `${name} is missing`)
            // Nothing may be missing while the fire is small
            if (!pictures || role === "flames") continue
            const first = pictures.length > 1 ? pictures.slice(0, 2).flat() : []
            for (const name of first) assert.ok(camp.includes(name), `${name} comes too late`)
            assert.equal(steps, undefined)
        }
        const figures = await read(`figures-${size}.pack`)
        for (const name of Object.keys(scene.figures))
            for (const kind of ["shade", "light"])
                for (let step = 0; step < 5; step++) assert.ok(figures.includes(`${name}-${kind}@${step}`))
    }
})

test("The stack has one shadow for each number of pieces that can lie there", () => {
    const shadows = scene.layers.flatMap(({ left }) => left ?? [])
    assert.deepEqual(
        shadows.sort((a, b) => a - b),
        scene.wood.map((_, i) => i + 1),
    )
    assert.equal(scene.layers.filter(({ wood }) => wood).length, scene.wood.length)
})

test("The mug and its steam stay where they are on the bench, however the camera moves", () => {
    const [bench, mug, steam] = ["bench", "mug", "over-steam-from-the-mug"].map((id) =>
        scene.layers.find((layer) => layer.id === id),
    )
    const [x, y, w, h] = mug.box
    const [a, b, c] = bench.g
    // The middle of its foot, left of the handle
    const under = a * (x + w * 0.45) + b * (y + h * 0.9) + c
    for (const { id, g } of [mug, steam]) {
        assert.deepEqual(g.slice(0, 2), [0, 0], id)
        assert.ok(Math.abs(g[2] - under) < 5, `${id} moves by ${g[2]}, the bench under it by ${under}`)
    }
})
