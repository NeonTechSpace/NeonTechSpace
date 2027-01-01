// Takes the two pictures of the camp that show before the living one is there, and where there is no script, from the built page itself.
// Run `pnpm run build && pnpm run still && pnpm run build` after changing the scene. Each has a picture of what is behind the figures and one
// of what is in front of them, for wide and for tall screens. src/styles/camp.css says which part of the painting they show
import { fileURLToPath } from "node:url"
import { chromium } from "playwright"
import sharp from "sharp"
import { serve } from "./serve.mjs"

const { url, close } = await serve()
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] })
const shapes = {
    wide: { viewport: { width: 2916, height: 1080 }, css: "" },
    tall: {
        viewport: { width: 1000, height: 1500 },
        css: ".scene{--unit:0.375px!important;--x:500px!important;--line:625px!important;--leaves-left-size:0!important;--leaves-right-size:0!important}",
    },
}
try {
    await Promise.all(
        Object.entries(shapes).map(async ([shape, { viewport, css }]) => {
            const context = await browser.newContext({ viewport, reducedMotion: "reduce" })
            const page = await context.newPage()
            page.setDefaultTimeout(40_000)
            // Before the script reads the layout
            await page.route("**/_astro/*.css", async (route) => {
                const answer = await route.fetch()
                await route.fulfill({
                    response: answer,
                    body: `${await answer.text()}${css}html,body,.scene{background:none!important}html{scrollbar-width:none}.painting picture,.scene>:not(.painting,.ruler),main>:not(.camp){visibility:hidden!important}`,
                })
            })
            await page.goto(url)
            await page.waitForSelector(".scene.painted", { state: "attached" })
            await page.waitForTimeout(600)
            for (const side of ["back", "front"]) {
                const other = side === "back" ? "front" : "back"
                await page.addStyleTag({
                    content: `.painting-${side}{visibility:visible!important}.painting-${other}{visibility:hidden!important}`,
                })
                const shot = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, ...viewport } })
                await sharp(shot)
                    .resize({ width: shape === "tall" ? viewport.width : Math.round(viewport.width * 0.66) })
                    .avif({ quality: side === "back" ? 50 : 45, effort: 5 })
                    .toFile(fileURLToPath(new URL(`../public/art/still/${side}-${shape}.avif`, import.meta.url)))
            }
            await context.close()
        }),
    )
} finally {
    await browser.close()
    close()
}
