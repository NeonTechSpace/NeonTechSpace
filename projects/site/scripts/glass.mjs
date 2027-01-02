// Takes the picture of what is in the conductor's glass from the living one, in the very moment in which it begins to move. His picture at rest
// gets it, so that nothing changes when he comes to life. Run `pnpm run build && pnpm run glass && pnpm run scene` after changing
// src/scripts/conductor-face.js, and then make the first pictures anew, see scripts/still.mjs
import { fileURLToPath } from "node:url"
import { chromium } from "playwright"
import sharp from "sharp"
import { serve } from "./serve.mjs"

const { url, close } = await serve()
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] })
try {
    // As large as the painting
    const page = await browser.newPage({ viewport: { width: 3840, height: 2160 } })
    page.setDefaultTimeout(60_000)
    await page.addInitScript(() => {
        // Until the camp is shown he waits in his first moment, so here it never is
        const add = DOMTokenList.prototype.add
        DOMTokenList.prototype.add = function (...names) {
            add.apply(
                this,
                names.filter((name) => name !== "alive"),
            )
        }
        const context = HTMLCanvasElement.prototype.getContext
        window.drawn = []
        HTMLCanvasElement.prototype.getContext = function (kind, options) {
            if (kind === "webgl2") window.drawn.push(this)
            return context.call(this, kind, { ...options, preserveDrawingBuffer: true })
        }
    })
    await page.goto(url)
    // The canvas of the face stands nowhere in the page
    const face = () => window.drawn.find((canvas) => !canvas.isConnected && canvas.width > 900)
    await page.waitForFunction(face)
    await page.waitForFunction(() =>
        document.querySelector(
            ".fx-conductor .drawn:not([hidden]) ~ .drawn, .fx-conductor .drawn[hidden] ~ .drawn:not([hidden])",
        ),
    )
    await page.waitForTimeout(500)
    const taken = await page.evaluate(`(${face})().toDataURL("image/png")`)
    await sharp(Buffer.from(taken.split(",")[1], "base64"))
        .resize(992, 815, { fit: "fill" })
        .webp({ quality: 95, alphaQuality: 100 })
        .toFile(fileURLToPath(new URL("../art-source/conductor/glass-at-rest.webp", import.meta.url)))
} finally {
    await browser.close()
    close()
}
