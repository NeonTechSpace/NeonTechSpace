// Takes the first picture of the camp from the built page itself: all of it, with the two at the fire, for every shape of screen. It is there
// with the page, and the living camp takes its place in one step. Where there is no script it stays.
// Run `pnpm run build && pnpm run still && pnpm run build` after changing the scene. What each shape shows is also in src/styles/camp.css
import { readFile, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { chromium } from "playwright"
import sharp from "sharp"
import { serve } from "./serve.mjs"

const here = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url))
/** What src/styles/camp.css says about the camp on a shape of screen. A picture that reaches further than any screen of its shape would
 *  get the numbers of the next one without it */
const styles = await readFile(here("src/styles/camp.css"), "utf8")
const rulesOf = (query, like = /^--/) => {
    const from = query ? styles.indexOf(`@container camp ${query} {`) : 0
    if (from < 0) throw new Error(`There are no styles for ${query}`)
    const block = styles
        .slice(from)
        .match(/\.scene \{([^}]*)\}/)[1]
        .replace(/\/\*[^]*?\*\//g, "")
    return block
        .split(";")
        .map((line) => line.trim())
        .filter((line) => like.test(line))
        .join(";")
}
const FRAME = /^--(still|first)-/
/** Each reaches as far as the widest and highest screen of its shape. `width` is how wide the picture is made */
const shapes = {
    ultra: { viewport: [2916, 1080], width: 2200, large: 4000 },
    wide: { viewport: [2214, 1080], css: rulesOf("", FRAME), width: 2000, large: 3900 },
    desk: { viewport: [1620, 1080], css: rulesOf("(max-aspect-ratio: 3/2)", FRAME), width: 1620, large: 3000 },
    fold: {
        viewport: [1000, 1500],
        css: `${rulesOf("(min-aspect-ratio: 7/10) and (max-aspect-ratio: 27/25)")};--unit:.375px;--x:500px;--line:625px`,
    },
    tall: { viewport: [1000, 1500], css: "--unit:.375px;--x:500px;--line:625px" },
    // Two screens with the hinge between them
    book: { viewport: [1415, 878], hinge: { orientation: "vertical", offset: 700, maskLength: 25 }, width: 1415 },
    table: { viewport: [1320, 1053], hinge: { orientation: "horizontal", offset: 530, maskLength: 25 }, width: 1320 },
    low: { viewport: [936, 390], css: "--x:620px", scale: 2, width: 1500 },
}
const wanted = process.argv.slice(2)
const names = wanted.length ? wanted : Object.keys(shapes)

const { url, close } = await serve()
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] })
const tiny = {}
try {
    const take = async (name) => {
        const { viewport, css = "", hinge, width, large, scale = large ? 2 : 1 } = shapes[name]
        const context = await browser.newContext({
            viewport: { width: viewport[0], height: viewport[1] },
            deviceScaleFactor: scale,
            reducedMotion: "reduce",
        })
        const page = await context.newPage()
        page.setDefaultTimeout(60_000)
        if (hinge)
            await (
                await context.newCDPSession(page)
            ).send("Emulation.setDeviceMetricsOverride", {
                width: viewport[0],
                height: viewport[1],
                deviceScaleFactor: scale,
                mobile: false,
                displayFeature: hinge,
            })
        const own = css && `.scene{${css.replaceAll(";", "!important;")}!important}`
        await page.route(url, async (route) => {
            const response = await route.fetch()
            const extra = `<style>${own}html{scrollbar-width:none}.opening,.label,.seat,.motion,.scene::after,main>:not(.camp),.foot{display:none!important}</style></head>`
            await route.fulfill({ response, body: (await response.text()).replace("</head>", extra) })
        })
        await page.goto(url)
        await page.waitForSelector(".scene.alive", { state: "attached" })
        await page.waitForTimeout(500)
        const shot = await page.screenshot({
            clip: { x: 0, y: 0, width: viewport[0], height: viewport[1] },
        })
        await sharp(shot)
            .resize({ width: width ?? viewport[0] })
            .avif({ quality: 48, effort: 4 })
            .toFile(here(`src/packs/first-${name}.avif`))
        if (large)
            await sharp(shot)
                .resize({ width: large })
                .avif({ quality: 42, effort: 3 })
                .toFile(here(`src/packs/first-${name}-large.avif`))
        const small = await sharp(shot).resize({ width: 28 }).webp({ quality: 40 }).toBuffer()
        tiny[name] = `data:image/webp;base64,${small.toString("base64")}`
        await context.close()
    }
    // One after the other. Without a graphics card each takes several cores
    for (const name of names) await take(name)
} finally {
    await browser.close()
    close()
}
const { default: before } = await import("../src/first.json", { with: { type: "json" } }).catch(() => ({ default: {} }))
await writeFile(here("src/first.json"), `${JSON.stringify({ ...before, ...tiny }, null, 4)}\n`)
