// What the browser tests share. Every file has a browser of its own. They run one after the other, since a machine without a graphics card
// draws the camp so slowly that several at once would run out of time
import { after, before } from "node:test"
import { chromium } from "playwright"
import { serve } from "../../scripts/serve.mjs"

// Heights are what is left between a phone's browser bars
export const screens = {
    "small phone": [360, 560],
    phone: [390, 664],
    "large phone": [412, 780],
    "folded phone": [344, 780],
    "unfolded phone": [720, 800],
    "unfolded phone on its side": [800, 720],
    "phone on its side": [844, 390],
    "small phone on its side": [667, 331],
    laptop: [1440, 900],
    desktop: [1920, 1080],
    "ultrawide screen": [2560, 1080],
    "4K screen": [3840, 2160],
}
export const ALL = 9
let browser
export let server

before(async () => {
    ;[browser, server] = await Promise.all([chromium.launch({ args: ["--enable-unsafe-swiftshader"] }), serve()])
})
after(async () => {
    await browser?.close()
    server?.close()
})

export async function open(
    [width, height],
    { still = false, path = "", noWebGL = false, clock = false, ...options } = {},
) {
    const touch = Math.min(width, height) < 700
    const context = await browser.newContext({
        viewport: { width, height },
        hasTouch: touch,
        isMobile: touch,
        reducedMotion: still ? "reduce" : "no-preference",
        ...options,
    })
    const page = await context.newPage()
    // Without a graphics card it can take long until the camp comes alive, what never becomes ready still fails the test
    page.setDefaultTimeout(45_000)
    if (noWebGL)
        await page.addInitScript(() => {
            const context = HTMLCanvasElement.prototype.getContext
            HTMLCanvasElement.prototype.getContext = function (kind, ...values) {
                return kind.startsWith("webgl") ? null : context.call(this, kind, ...values)
            }
        })
    const problems = []
    page.on("pageerror", ({ message }) => problems.push(message))
    page.on("console", (message) => message.type() === "error" && problems.push(message.text()))
    if (clock) await page.clock.install()
    await page.goto(server.url + path)
    // The camp starts once its first picture is on the screen
    if (options.javaScriptEnabled !== false && (await page.locator("#fire").count()))
        await page.waitForSelector("#fire:enabled", { state: "attached" })
    return { page, problems, close: () => context.close() }
}

/** What the fire did so far */
export const campOf = (page) =>
    page.evaluate(() => {
        const style = getComputedStyle(document.querySelector(".scene"))
        return {
            fuel: Number(style.getPropertyValue("--fuel")),
            dawn: Number(style.getPropertyValue("--dawn")),
        }
    })
export const press = async (page, times) => {
    for (let i = 0; i < times; i++) await page.locator("#fire").press("Enter")
}
