// Reads the packs of pictures that scripts/scene.mjs makes: the length of a list, the list of names and sizes, then the pictures one after
// the other. Each is handed on as soon as it is here, while the rest still loads

/** Calls `take` with the name and the file of every picture, and resolves once all of them have been handed on */
export async function unpack(url, take) {
    const answer = await fetch(url)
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
