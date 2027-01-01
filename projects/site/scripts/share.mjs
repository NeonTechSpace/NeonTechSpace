// Takes the picture link previews show from the built opening itself. Run `pnpm run build && pnpm run share` after changing the opening
import { fileURLToPath } from "node:url"
import { chromium } from "playwright"
import { serve } from "./serve.mjs"

const { url, close } = await serve()
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] })
try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: "reduce" })
    page.setDefaultTimeout(15_000)
    await page.goto(url)
    await page.addStyleTag({ content: ".motion,.seat{visibility:hidden!important}html{scrollbar-width:none}" })
    await page.waitForSelector(".scene.painted", { state: "attached" })
    // Only the opening is in the picture. Pictures further down load when somebody scrolls there, so waiting for them would never end
    await page.evaluate(() =>
        Promise.all([
            document.fonts.ready,
            ...[...document.querySelectorAll(".camp img")].map((image) => image.decode()),
        ]),
    )
    // Enough wood to light up the sky
    for (let i = 0; i < 8; i++) await page.locator("#fire").dispatchEvent("click", { detail: 0 })
    await page.waitForTimeout(1500)
    await page.screenshot({ path: fileURLToPath(new URL("../public/og-image.png", import.meta.url)) })
} finally {
    await browser.close()
    close()
}
