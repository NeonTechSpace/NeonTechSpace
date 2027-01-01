// What moves, what stands still, and what is left without script or WebGL. Run after `pnpm run build`
import assert from "node:assert/strict"
import { describe, test } from "node:test"
import { ALL, open, screens, server } from "./page.mjs"

describe("Nothing floats", () => {
    test("Names move with the ground they stand on, and the title stands still", async () => {
        const { page, problems, close } = await open(screens.laptop)
        await page.waitForSelector(".scene.painted", { state: "attached" })
        const places = () =>
            page.evaluate(() => {
                const shift = (selector) =>
                    new DOMMatrix(getComputedStyle(document.querySelector(selector)).transform).e
                const { left, top } = document.querySelector("h1").getBoundingClientRect()
                return {
                    title: [left, top],
                    words: document.querySelector(".opening p").getBoundingClientRect().left,
                    figure: shift(".guest-1 .figure"),
                    name: shift(".guest-1 .label"),
                    seat: shift(".seat"),
                }
            })
        const before = await places()
        await page.mouse.move(20, 30)
        await page.waitForFunction(() => {
            const { transform } = getComputedStyle(document.querySelector(".seat"))
            return Math.abs(new DOMMatrix(transform).e) > 12
        })
        const after = await places()
        assert.deepEqual([after.title, after.words], [before.title, before.words], "The title moved")
        // Seen from one camera, a thing moves as far as the ground below it is away from the horizon
        assert.ok(Math.abs(after.name / after.figure - 665 / 543) < 0.02, JSON.stringify(after))
        assert.ok(Math.abs(after.seat / after.figure - 1002 / 543) < 0.02, JSON.stringify(after))
        assert.deepEqual(problems, [])
        await close()
    })
})

describe("The paintings", { concurrency: 2 }, () => {
    for (const name of ["phone", "laptop"])
        test(`Nothing is squeezed or stretched on a ${name}`, async () => {
            const { page, close } = await open(screens[name], { still: true })
            const wrong = await page.evaluate(async () => {
                const pictures = [...document.querySelectorAll("main img")].filter(
                    (image) => image.src && !image.matches(".ledge .step-paint"),
                )
                for (const image of pictures) image.loading = "eager"
                await Promise.all(pictures.map((image) => image.decode()))
                return pictures.flatMap((image) => {
                    const style = getComputedStyle(image)
                    // What is left for the paint, without any padding or border that a style meant for something else adds
                    const wide = image.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
                    const high = image.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
                    // Small parts are rounded to whole pixels, and `contain` keeps its proportions by itself
                    if (!wide || !high || style.objectFit === "contain")
                        return high === image.clientHeight ? [] : [image.src]
                    const off = Math.abs(wide / high / (image.naturalWidth / image.naturalHeight) - 1)
                    return off > 0.03 + 1.5 / Math.min(wide, high) ? [`${image.src} is off by ${off.toFixed(2)}`] : []
                })
            })
            assert.deepEqual(wrong, [])
            await close()
        })
    test("The scene moves by itself, and rests in Still", async () => {
        const changed = async (still) => {
            const { page, close } = await open(screens["small phone"], { still })
            await page.waitForSelector(".scene.painted", { state: "attached", timeout: 20_000 })
            const look = () => page.screenshot({ clip: { x: 100, y: 130, width: 160, height: 90 } })
            await page.waitForTimeout(700)
            const before = await look()
            await page.waitForTimeout(900)
            const after = await look()
            await close()
            return !before.equals(after)
        }
        assert.deepEqual(await Promise.all([changed(false), changed(true)]), [true, false])
    })
    test("The key of the robot turns as a solid thing, and is never pressed flat", async () => {
        const { page, close } = await open(screens.laptop)
        const seen = await page.locator(".robot-key").evaluate(async (key) => {
            const sides = new Set()
            const shapes = new Set()
            for (const end = performance.now() + 4000; performance.now() < end;) {
                sides.add(key.style.backgroundPosition)
                shapes.add(`${key.style.transform}${Math.round((key.offsetWidth / key.offsetHeight) * 10)}`)
                await new Promise((next) => requestAnimationFrame(next))
            }
            return { sides: sides.size, shapes: [...shapes] }
        })
        assert.ok(seen.sides > 2, `It showed ${seen.sides} sides in four seconds`)
        assert.deepEqual(seen.shapes, ["10"])
        await close()
    })
    test("The large fire lights the robot around the same bolts he turns on", async () => {
        const { page, close } = await open(screens.laptop, { still: true })
        const apart = await page.locator(".robot").evaluate((robot) =>
            [...robot.querySelectorAll(".robot-own")].flatMap((own) => {
                const name = own.classList[1]
                const origins = [...robot.querySelectorAll(`.${name}`)].map(
                    (one) => getComputedStyle(one).transformOrigin,
                )
                return new Set(origins).size > 1 ? [name] : []
            }),
        )
        assert.deepEqual(apart, [])
        await close()
    })
    test("A first visit shows the living camp after few files, and the light of a fed fire follows", async () => {
        const { page, problems, close } = await open(screens.laptop, { path: "robots.txt" })
        const files = []
        page.on("request", (request) => files.push(new URL(request.url()).pathname))
        await page.goto(server.url)
        await page.waitForSelector(".scene.painted", { state: "attached" })
        assert.ok(files.length < 60, `${files.length} files`)
        const early = files.filter((file) => file.endsWith(".pack"))
        assert.match(early[0], /camp/)
        await page.waitForFunction(() => document.querySelectorAll("img[data-late]:not([src])").length === 0)
        for (const name of ["light", "robot-blaze", "robot-dance"])
            if (!files.some((file) => file.includes(`/${name}.`)))
                await page.waitForRequest((request) => request.url().includes(`/${name}.`))
        assert.deepEqual(problems, [])
        await close()
    })
    test("Quick taps add to a movement and to its light, and never start it over", async () => {
        const { page, close } = await open(screens.laptop)
        const toy = page.locator('.toy[data-toy="balloon"]')
        await toy.scrollIntoViewIfNeeded()
        const seen = await toy.evaluate(async (element) => {
            const body = element.querySelector(".toy-body")
            const now = () => ({
                light: Number(getComputedStyle(element).getPropertyValue("--toy-light")) || 0,
                height: Math.abs(new DOMMatrix(getComputedStyle(body).transform).f),
            })
            // Long enough for the page to draw a few frames, also on a busy computer
            const pause = async () => {
                for (let frame = 0; frame < 5; frame++) await new Promise((next) => requestAnimationFrame(next))
            }
            const presses = []
            for (let press = 0; press < 5; press++) {
                const before = now()
                element.dispatchEvent(new PointerEvent("pointerdown", { button: 0 }))
                const after = now()
                await pause()
                presses.push({ before, after, later: now() })
            }
            return presses
        })
        for (const { before, after } of seen) assert.deepEqual(after, before, "A press moved it or its light at once")
        // How strongly presses add up is tested on the springs themselves, in tests/toys.test.mjs
        assert.ok(seen.slice(1).every(({ before }) => before.light > 0))
        await close()
    })
})

describe("The page is whole", { concurrency: 2 }, () => {
    test("Without script", async () => {
        const { page, close } = await open(screens.phone, { javaScriptEnabled: false })
        for (const selector of [
            "h1",
            ".guest-1 .figure",
            ".guest-2 .label",
            ".painting-back img",
            ".seat",
            "#seat h2",
            ".project .main",
            ".things .toy",
            "#join .main",
        ])
            assert.ok(await page.locator(selector).first().isVisible(), `${selector} is missing`)
        assert.equal(await page.locator("#motion").isVisible(), false)
        await close()
    })
    test("In Still nothing moves, and the choice is kept", async () => {
        const { page, close } = await open(screens.phone)
        await page.locator("#motion").click()
        const moving = () =>
            page.evaluate(() => document.getAnimations().filter(({ playState }) => playState === "running").length)
        assert.equal(await moving(), 0)
        await page.reload()
        assert.equal(await page.locator("#motion").getAttribute("aria-checked"), "false")
        assert.equal(await moving(), 0)
        await close()
    })
    test("Below the camp the sky rests, and it wakes again on the way back", async () => {
        const { page, close } = await open(screens.phone)
        await page.waitForSelector(".scene.painted", { state: "attached", timeout: 20_000 })
        const draws = () =>
            page.evaluate(async () => {
                let count = 0
                const draw = WebGL2RenderingContext.prototype.drawArrays
                WebGL2RenderingContext.prototype.drawArrays = function (...values) {
                    if (this.canvas.matches(".stage-back")) count++
                    return draw.apply(this, values)
                }
                await new Promise((next) => setTimeout(next, 700))
                WebGL2RenderingContext.prototype.drawArrays = draw
                return count
            })
        const jump = (to) => page.evaluate((top) => scrollTo({ top, behavior: "instant" }), to)
        await jump(1e6)
        await page.waitForTimeout(400)
        assert.equal(await draws(), 0)
        await jump(0)
        await page.waitForTimeout(200)
        assert.ok((await draws()) > 0)
        await close()
    })
    test("Without WebGL the painting is still there, and the fire can be fed", async () => {
        const { page, close } = await open(screens.phone, { noWebGL: true })
        for (let i = 0; i < ALL; i++) await page.locator("#fire").press("Enter")
        await page.waitForFunction(
            () => document.querySelector(".seat span").textContent === "This seat is yours",
            null,
            {
                timeout: 20_000,
            },
        )
        const painting = await page.evaluate(() =>
            [...document.querySelectorAll(".painting img")].map(
                (image) => image.complete && image.naturalWidth >= 1000,
            ),
        )
        assert.deepEqual(painting, [true, true])
        assert.equal(await page.locator(".painted").count(), 0)
        await close()
    })
    test("With text at twice its size nothing scrolls sideways", async () => {
        const { page, close } = await open(screens.phone, { still: true })
        await page.addStyleTag({ content: "html{-webkit-text-size-adjust:200%}body{font-size:200%}" })
        const wide = await page.evaluate(() => document.documentElement.scrollWidth)
        assert.equal(wide, screens.phone[0])
        await close()
    })
    test("On an address that does not exist", async () => {
        const { page, close } = await open(screens.phone, { path: "nothing/here/" })
        await page.getByRole("link", { name: "Back to camp" }).last().click()
        assert.equal(page.url(), server.url)
        await close()
    })
})
