// Takes the pictures that stand for the site elsewhere from the built opening itself. Run `pnpm run build && pnpm run share` after changing
// the opening. One is what link previews show, one is for the settings of the repository on GitHub, where it has to be uploaded by hand, and
// the banner and the two figures are for docs/README.md. All are often seen small, so the words are larger than on the page.
// `camp` is the one that search engines are told to show: the fire, the black hole and the free seat, without words, and without the two at the
// fire, since they stand for two projects and not for the whole organization. A name after the command, such as `camp`, makes that one alone
import { fileURLToPath } from "node:url"
import { chromium } from "playwright"
import sharp from "sharp"
import { serve } from "./serve.mjs"

const pictures = [
    { file: "public/og-image.jpg", width: 1200, height: 630 },
    { file: "art-source/github-social.jpg", width: 1280, height: 640 },
    { file: "../../docs/assets/banner.jpg", width: 1800, height: 905 },
    // `cut` is the part of the screen that it shows
    { file: "public/camp.jpg", width: 1200, height: 1200, cut: { left: 190, top: 225, width: 820, height: 820 } },
].filter(({ file }) => process.argv.length < 3 || process.argv.slice(2).some((name) => file.includes(name)))
// The scene moves down as far as the painted sky reaches, and the black hole stands a little further away, to make room for them
const css = `
.scene{--unit:calc(100cqh / 2110)!important;--line:52.2cqh!important;--hole-size:.8!important;--moon-size:0!important;--bench-size:.9!important;--bench-low:60!important}
.opening{top:3.2cqh!important}
.opening h1{font-size:14.6cqh!important}
.opening p{font-size:5.1cqh!important;margin-top:.16em!important;white-space:nowrap}
.motion,.seat{visibility:hidden!important}
html{scrollbar-width:none}`
// Nobody sits there, and their shadows are gone with them
const emptyCss = `
.scene{--conductor-size:.0001!important;--robot-size:.0001!important}
.opening,.guest-1,.guest-2,.motion,.seat{visibility:hidden!important}
html{scrollbar-width:none}`

/** The two at the fire, each alone and without a background */
async function figures(page) {
    await page.addStyleTag({
        content: `html,body,.scene{background:none!important}.painting,.opening,.label,.scene::after,main>:not(.camp),.foot{display:none!important}
.figure{filter:none!important;outline:0!important}`,
    })
    for (const [name, selector, room] of [
        ["fluxerly", ".guest-1 .figure", [10, 10]],
        ["neonflux", ".guest-2 .figure", [150, 10]],
    ]) {
        const other = selector.includes("1") ? ".guest-2" : ".guest-1"
        const style = await page.addStyleTag({ content: `${other}{visibility:hidden!important}` })
        const box = await page.locator(selector).boundingBox()
        const clip = {
            x: box.x - room[0],
            y: box.y - 10,
            width: box.width + room[0] + 30,
            height: box.height + 20,
        }
        await sharp(await page.screenshot({ clip, omitBackground: true }))
            .trim()
            .resize({ height: 360 })
            .webp({ quality: 88, alphaQuality: 95 })
            .toFile(fileURLToPath(new URL(`../../../docs/assets/${name}.webp`, import.meta.url)))
        await style.evaluate((element) => element.remove())
    }
}

const { url, close } = await serve()
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] })
try {
    // One after the other, since each takes all a machine without a graphics card has
    for (const { file, width, height, cut } of pictures) {
        const context = await browser.newContext({
            viewport: { width, height },
            deviceScaleFactor: 2,
            reducedMotion: "reduce",
        })
        const page = await context.newPage()
        page.setDefaultTimeout(40_000)
        // In the page itself, so that it counts before the script reads the layout
        await page.route(url, async (route) => {
            const response = await route.fetch()
            const body = (await response.text()).replace(
                "</head>",
                () => `<style>${cut ? emptyCss : css}</style></head>`,
            )
            await route.fulfill({ response, body })
        })
        await page.goto(url)
        await page.waitForSelector(".scene.alive", { state: "attached" })
        await page.waitForLoadState("networkidle")
        // Only the opening is in the picture. Pictures further down load when somebody scrolls there, so waiting for them would never end
        await page.evaluate(() =>
            Promise.all([
                document.fonts.ready,
                ...[...document.querySelectorAll(".camp img")].map((image) => image.decode()),
            ]),
        )
        // Enough wood to light up the sky, at the last moment since it burns down
        for (let i = 0; i < (cut ? 0 : 8); i++) await page.locator("#fire").dispatchEvent("click", { detail: 0 })
        await page.waitForTimeout(700)
        // Some apps leave out a preview picture of more than a few hundred kilobytes
        const { left, top, ...size } = cut ?? { left: 0, top: 0, width, height }
        await sharp(await page.screenshot({ clip: { x: left, y: top, ...size } }))
            .resize(width, height, { kernel: "lanczos3" })
            .jpeg({ quality: 86, mozjpeg: true, chromaSubsampling: "4:4:4" })
            .toFile(fileURLToPath(new URL(`../${file}`, import.meta.url)))
        if (/banner/.test(file)) await figures(page)
        await context.close()
    }
} finally {
    await browser.close()
    close()
}
