import { createHash } from "node:crypto"
import { readdir, readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

const MARK = "__INLINE_SCRIPT_HASHES__"

/** The hashes of every script a page carries in itself. Data such as JSON-LD never runs and needs none */
export function hashesOf(html) {
    return [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)]
        .filter(([, attributes]) => !/\btype="(?!module|text\/javascript)/.test(attributes))
        .map(([, , code]) => `'sha256-${createHash("sha256").update(code).digest("base64")}'`)
}

/** Writes them into the Content-Security-Policy of the built _headers file, so only the site's own scripts run */
export default function inlineHashes() {
    return {
        name: "inline-hashes",
        hooks: {
            "astro:build:done": async ({ dir }) => {
                const dist = fileURLToPath(dir)
                const pages = (await readdir(dist, { recursive: true })).filter((file) => file.endsWith(".html"))
                const found = await Promise.all(
                    pages.map(async (page) => hashesOf(await readFile(join(dist, page), "utf8"))),
                )
                const headers = await readFile(join(dist, "_headers"), "utf8")
                if (!headers.includes(MARK)) throw new Error(`public/_headers no longer contains ${MARK}`)
                await writeFile(join(dist, "_headers"), headers.replace(MARK, [...new Set(found.flat())].join(" ")))
            },
        },
    }
}
