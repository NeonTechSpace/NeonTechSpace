// What the built site must hold for readers without script, search engines and Cloudflare. Run after `pnpm run build`
import assert from "node:assert/strict"
import { access, readdir, readFile } from "node:fs/promises"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import sharp from "sharp"
import { hashesOf } from "../scripts/inline-hashes.mjs"
import { withoutWww } from "../www/worker.js"

const site = fileURLToPath(new URL("..", import.meta.url))
const read = (...parts) => readFile(join(site, ...parts), "utf8")
const [home, lost, headers] = await Promise.all(
    ["index.html", "404.html", "_headers"].map((file) => read("dist", file)),
)
const all = (html, pattern) => [...html.matchAll(pattern)].map(([, found]) => found)
const markdown = (await readdir(join(site, "content"), { recursive: true })).filter((file) => file.endsWith(".md"))

test("Search engines find one title, one description and the site's one address", () => {
    assert.equal(all(home, /<h1[^>]*>([^<]+)/g).length, 1)
    assert.deepEqual(all(home, /<link rel="canonical" href="([^"]+)"/g), ["https://neontechspace.com/"])
    const [description] = all(home, /<meta name="description" content="([^"]+)"/g)
    assert.ok(
        description.length >= 70 && description.length <= 165,
        `The description has ${description.length} characters`,
    )
    assert.match(home, /<meta name="robots" content="max-image-preview:large"/)
    assert.doesNotMatch(home, /noindex/)
    assert.match(lost, /<meta name="robots" content="noindex/)
})

test("Every project and its guides are ordinary links in the page itself", async () => {
    const files = markdown.filter((file) => file.startsWith("projects"))
    assert.ok(files.length)
    const links = new Set(all(home, /<a\b[^>]*\bhref="([^"]+)"/g))
    for (const file of files) {
        const text = await read("content", file)
        for (const address of all(text, /(https:\/\/\S+)/g))
            assert.ok(links.has(address), `${file}: ${address} is not on the page`)
        const id = file.replace(/^projects[\\/]|\.md$/g, "")
        assert.match(home, new RegExp(`<article[^>]*id="${id}"`))
    }
})

test("There is enough to read for people and search engines, in an order that skips nothing", () => {
    const main = home.slice(home.indexOf("<main"), home.indexOf("</main>"))
    const words = main
        .replace(/<[^>]+>/g, " ")
        .split(/\s+/)
        .filter(Boolean)
    assert.ok(words.length > 420, `Only ${words.length} words`)
    // The free seat is what most people press first, so it has to lead to what comes right after the camp
    const sections = all(main, /<section[^>]*\bid="([^"]+)"/g)
    assert.deepEqual(sections.slice(0, 2), ["camp", "seat"])
    assert.equal(sections.at(-1), "join")
})

test("Every address inside the site leads somewhere", async () => {
    for (const html of [home, lost]) {
        const ids = new Set(all(html, /\bid="([^"]+)"/g))
        for (const target of all(html, /href="#([^"]+)"/g)) assert.ok(ids.has(target), `#${target} is missing`)
        const files = [
            ...all(html, /(?:href|src)="(\/[^"#]*)"/g),
            ...all(html, /srcset="([^"]+)"/g).flatMap((set) => set.split(", ").map((one) => one.split(" ")[0])),
        ]
        await Promise.all(files.filter((file) => !file.endsWith("/")).map((file) => access(join(site, "dist", file))))
    }
})

test("The structured data names the organization as Fluxerly.js and NeonFlux do", () => {
    const [json] = all(home, /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)
    const graph = JSON.parse(json)["@graph"]
    const organization = graph.find((node) => node["@type"] === "Organization")
    assert.equal(organization["@id"], "https://github.com/NeonTechSpace#organization")
    assert.equal(organization.url, "https://neontechspace.com/")
})

test("Search engines are told which picture to show, and it is there in the size they are told", async () => {
    const [json] = all(home, /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)
    const page = JSON.parse(json)["@graph"].find((node) => node["@type"] === "WebPage")
    const { url, width, height } = page.primaryImageOfPage
    const real = await sharp(join(site, "dist", new URL(url).pathname)).metadata()
    assert.deepEqual([real.width, real.height], [width, height])
    assert.ok((await read("dist", "sitemap.xml")).includes(`<image:loc>${url}</image:loc>`))
})

test("Cloudflare lets only the site's own scripts run", () => {
    assert.doesNotMatch(headers, /__INLINE_SCRIPT_HASHES__/)
    const hashes = [...hashesOf(home), ...hashesOf(lost)]
    assert.ok(hashes.length)
    for (const hash of hashes) assert.ok(headers.includes(hash), `${hash} is missing from _headers`)
})

test("The key for IndexNow is the one the deployment sends", async () => {
    const [file] = (await readdir(join(site, "public"))).filter((name) => /^[a-f0-9]{32}\.txt$/.test(name))
    const key = file.replace(".txt", "")
    assert.equal((await read("public", file)).trim(), key)
    assert.ok((await read("../../.github/workflows/site.yml")).includes(`"key":"${key}"`))
    assert.ok(headers.includes(`/${file}`))
})

test("The address with www leads to the same page without it", () => {
    assert.equal(withoutWww("http://www.neontechspace.com/"), "https://neontechspace.com/")
    assert.equal(withoutWww("https://www.neontechspace.com:8443/a/b?c=d"), "https://neontechspace.com/a/b?c=d")
})

test("The words keep the house style", async () => {
    for (const file of markdown) {
        const text = await read("content", file)
        assert.doesNotMatch(text, /[—;]/, `${file} has an em dash or a semicolon`)
        for (const line of text.split("\n"))
            assert.doesNotMatch(line, /[^.]\.$/, `${file} ends a line with a period: ${line}`)
    }
})

test("The opening has the letters of all its words with it, so its typeface never changes in front of anybody", () => {
    const has = new Set(" ,-.BFIMNORSTabcdeghijklmnoprstuvxy")
    const camp = home.slice(home.indexOf('<section class="camp"'), home.indexOf("</section>"))
    const words = camp.replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, "")
    const missing = [...new Set(words.replace(/\s/g, ""))].filter((letter) => !has.has(letter))
    // See src/layouts/Page.astro for how src/fonts/outfit-opening.woff2 is made
    assert.deepEqual(missing, [])
})
