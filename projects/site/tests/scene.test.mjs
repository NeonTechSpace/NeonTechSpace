import assert from "node:assert/strict"
import { readdir, readFile } from "node:fs/promises"
import { test } from "node:test"
import { shadowOf } from "../scripts/shadows.mjs"
import { unpack } from "../src/scripts/pack.js"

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

test("Every pack gives back whole pictures, however the connection cuts it", async () => {
    for (const name of (await readdir(packs)).filter((file) => file.endsWith(".pack"))) {
        const bytes = new Uint8Array(await readFile(new URL(name, packs)))
        for (const step of [1013, 200_000, bytes.length]) {
            const files = await bring(bytes, step)
            assert.ok(files.size > 10, name)
            for (const [picture, file] of files) {
                const head = new TextDecoder("latin1").decode(await file.slice(0, 12).arrayBuffer())
                assert.match(head, /ftypavif|^RIFF....WEBP/s, `${name}: ${picture}`)
            }
        }
    }
    const camp = new Uint8Array(await readFile(new URL("camp.pack", packs)))
    await assert.rejects(bring(camp.subarray(0, 5000), 1000), /end too early/)
})

test("The camp has every picture of its list", async () => {
    const { layers } = JSON.parse(await readFile(new URL("../src/scene.json", import.meta.url), "utf8"))
    const names = []
    for (const pack of ["camp", "light"])
        names.push(...(await bring(new Uint8Array(await readFile(new URL(`${pack}.pack`, packs))), 1e6)).keys())
    for (const { id } of layers) assert.ok(names.includes(id), `${id} is in no pack`)
    assert.equal(new Set(names).size, names.length)
})

test("The shadows of the two at the fire lead away from it and grow fainter", () => {
    for (const [name, way] of [
        ["conductor", -1],
        ["robot", 1],
    ]) {
        const { data, width, height, box } = shadowOf(name, 32)
        const darkest = (x) => {
            const column = Math.round(((x - box[0]) / box[2]) * width)
            return Math.max(...Array.from({ length: height }, (_, row) => data[(row * width + column) * 4 + 3]))
        }
        const foot = name === "robot" ? 2800 : 1154
        const [near, far] = [darkest(foot + way * 350), darkest(foot + way * 1100)]
        assert.ok(near > far && far > 20, `${name}: ${near} near, ${far} far`)
        assert.ok(darkest(foot - way * 420) < 30, `${name} throws a shadow toward the fire`)
    }
})
