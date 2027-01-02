// Reads the packs of pictures that scripts/scene.mjs makes: the length of a list, the list of names and sizes, then the pictures one after
// the other. Each is handed on as soon as it is here, while the rest still loads

/** Calls `take` with the name and the file of every picture, and resolves once all of them have been handed on. The first picture of the page
 *  goes before all packs */
export async function unpack(url, take) {
    const answer = await fetch(url, { priority: "low" })
    if (!answer.ok) throw new Error(`The pictures at ${url} are missing`)
    const reader = answer.body.getReader()
    let waiting = new Uint8Array(0)
    const bytes = async (count) => {
        const parts = [waiting]
        let have = waiting.length
        while (have < count) {
            const { done, value } = await reader.read()
            if (done) throw new Error(`The pictures at ${url} end too early`)
            parts.push(value)
            have += value.length
        }
        const all = parts.length > 1 ? new Uint8Array(have) : waiting
        if (parts.length > 1) {
            let at = 0
            for (const part of parts) {
                all.set(part, at)
                at += part.length
            }
        }
        waiting = all.subarray(count)
        return all.subarray(0, count)
    }
    const [length] = new Uint32Array((await bytes(4)).slice().buffer)
    const list = JSON.parse(new TextDecoder().decode(await bytes(length)))
    for (const [name, size] of list) take(name, new Blob([await bytes(size)]))
}

/** What nobody can see before wood burns: the pieces in the fire, the blaze as one lands, the rope of water and the light of a larger fire. It
 *  comes last in every pack, and nothing waits for it */
export const LATER = /^(burst|log|strokes)|@[2-4]$/

/** Starts to load a pack and opens each of its pictures as soon as it is here, beside the page. `loaded` resolves once all of it has come in.
 *  `each` hands on the pictures one after the other as they are open, the first ones while the rest still loads, and resolves after the last.
 *  `enough` resolves once it has handed on all but those of LATER */
export function openPack(url, options) {
    const open = []
    const opening = []
    let needed = 0
    let counted = false
    let ended = false
    let wake = () => {}
    let tell
    const enough = new Promise((next) => (tell = next))
    const loaded = unpack(url, (name, file) => {
        if (LATER.test(name)) counted = true
        else needed++
        opening.push(
            createImageBitmap(file, options).then((picture) => {
                open.push([name, picture])
                wake()
            }),
        )
    })
    const all = loaded
        .then(() => Promise.all(opening))
        .finally(() => {
            ended = true
            wake()
        })
    // Whoever takes the pictures hears of what is missing
    for (const promise of [loaded, all]) promise.catch(() => {})
    return {
        loaded,
        enough,
        async each(take) {
            for (;;) {
                while (!open.length && !ended) await new Promise((next) => (wake = next))
                if (!open.length) break
                const [name, picture] = open.shift()
                await take(name, picture)
                if (!LATER.test(name)) needed--
                if (counted && !needed) tell()
            }
            await all
            tell()
        },
    }
}
