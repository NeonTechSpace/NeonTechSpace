// Takes the pictures that stand for the site elsewhere from the built opening itself. Run `pnpm run build && pnpm run share` after changing
// the opening. One is what link previews show. The other is for the repository on GitHub, where it has to be uploaded by hand in the settings.
// Both are often seen small, so the words are larger than on the page
import { fileURLToPath } from "node:url"
import { chromium } from "playwright"
import sharp from "sharp"
import { serve } from "./serve.mjs"

const pictures = [
    { file: "public/og-image.jpg", width: 1200, height: 630 },
    { file: "art-source/github-social.jpg", width: 1280, height: 640 },
]
// The scene moves down as far as the painted sky reaches, and the black hole stands a little further away, to make room for them
const css = `
.scene{--unit:calc(100cqh / 2110)!important;--line:52.2cqh!important;--hole-size:.8!important;--moon-size:0!important;--bench-size:.9!important;--bench-low:60!important}
.opening{top:3.2cqh!important}
.opening h1{font-size:14.6cqh!important}
.opening p{font-size:5.1cqh!important;margin-top:.16em!important;white-space:nowrap}
.motion,.seat{visibility:hidden!important}
html{scrollbar-width:none}`

const { url, close } = await serve()
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] })
try {
    await Promise.all(
        pictures.map(async ({ file, width, height }) => {
            const context = await browser.newContext({
                viewport: { width, height },
                deviceScaleFactor: 2,
                reducedMotion: "reduce",
            })
            const page = await context.newPage()
            page.setDefaultTimeout(40_000)
            // Before the script reads the layout
            await page.route("**/_astro/*.css", async (route) => {
                const response = await route.fetch()
                await route.fulfill({ response, body: `${await response.text()}${css}` })
            })
            await page.goto(url)
            await page.waitForSelector(".scene.painted", { state: "attached" })
            await page.waitForLoadState("networkidle")
            // Only the opening is in the picture. Pictures further down load when somebody scrolls there, so waiting for them would never end
            await page.evaluate(() =>
                Promise.all([
                    document.fonts.ready,
                    ...[...document.querySelectorAll(".camp img")].map((image) => image.decode()),
                ]),
            )
            // Enough wood to light up the sky, at the last moment since it burns down
            for (let i = 0; i < 8; i++) await page.locator("#fire").dispatchEvent("click", { detail: 0 })
            await page.waitForTimeout(700)
            // Some apps leave out a preview picture of more than a few hundred kilobytes
            await sharp(await page.screenshot())
                .resize(width, height, { kernel: "lanczos3" })
                .jpeg({ quality: 86, mozjpeg: true, chromaSubsampling: "4:4:4" })
                .toFile(fileURLToPath(new URL(`../${file}`, import.meta.url)))
            await context.close()
        }),
    )
} finally {
    await browser.close()
    close()
}
