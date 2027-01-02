// What moves, what stands still, and what is left without script or WebGL. Run after `pnpm run build`
import assert from "node:assert/strict"
import { describe, test } from "node:test"
import { ALL, open, screens, server } from "./page.mjs"

describe("Nothing floats", () => {
    test("Words stand still while nobody moves the camera, and come to rest on a whole pixel", async () => {
        const { page, close } = await open(screens.laptop)
        await page.waitForSelector(".scene.alive", { state: "attached" })
        const words = [".guest-1 .label", ".guest-2 .label", ".seat"]
        const places = () =>
            page.evaluate(
                (all) =>
                    all.map((selector) => {
                        const { e, f } = new DOMMatrix(getComputedStyle(document.querySelector(selector)).transform)
                        return [e, f]
                    }),
                [".guest-1 .figure", ...words],
            )
        const [figure, ...before] = await places()
        await page.waitForTimeout(2500)
        const [moved, ...after] = await places()
        assert.notDeepEqual(moved, figure, "The camera does not sway")
        assert.deepEqual(after, before)
        assert.deepEqual(after.flat().map(Math.abs), [0, 0, 0, 0, 0, 0])

        await page.mouse.move(331, 217)
        await page.waitForFunction(
            (all) => {
                const now = all.map((selector) => document.querySelector(selector).style.transform).join()
                const same = now === window.last && !/0px, 0/.test(now)
                window.last = now
                return same
            },
            words,
            { polling: 500 },
        )
        const [, ...rest] = await places()
        for (const length of rest.flat()) assert.ok(Math.abs(length - Math.round(length)) < 0.02, JSON.stringify(rest))
        await close()
    })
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
        // The figure sways a little with the camera, the words do not
        assert.ok(Math.abs(after.name / after.seat - 665 / 1002) < 0.03, JSON.stringify(after))
        assert.ok(Math.abs(after.name / after.figure - 665 / 543) < 0.2, JSON.stringify(after))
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
                    (image) => image.src && !image.matches(".place img"),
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
            await page.waitForSelector(".scene.painted", { state: "attached" })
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
    test("The two at the fire are drawn whole on one canvas each, and stand still where nothing moves", async () => {
        const { page, problems, close } = await open(screens.phone)
        await page.waitForSelector(".scene.alive", { state: "attached" })
        // His living face comes a little after the camp. Until then he rests
        await page.waitForFunction(() => document.querySelector(".fx-conductor").style.transform)
        // They begin softly
        await page.waitForTimeout(1500)
        const look = () =>
            page.evaluate(() =>
                [".robot", ".fx-conductor"].map((who) => {
                    const canvas = document.querySelector(`${who} > .drawn:not([hidden])`)
                    const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height)
                    let filled = 0
                    for (let i = 3; i < data.length; i += 4) filled += data[i] > 200
                    return { filled: filled / (data.length / 4), sum: data.reduce((sum, part) => sum + part, 0) }
                }),
            )
        const before = await look()
        await page.waitForTimeout(700)
        const after = await look()
        for (const i of [0, 1]) {
            assert.ok(before[i].filled > 0.2, `${before[i].filled} of it is there`)
            assert.notEqual(before[i].sum, after[i].sum, "It stands still")
        }
        await page.locator("#motion").click()
        await page.waitForTimeout(300)
        const [resting, later] = [await look(), await page.waitForTimeout(500).then(look)]
        assert.deepEqual(resting, later, "Nobody moves in Still")
        for (const { filled } of resting) assert.ok(filled > 0.2, `${filled} of it is there`)
        assert.deepEqual(problems, [])
        await close()
    })
    test("The first picture is the whole camp, and the living one takes its place in one step without a visible change", async () => {
        for (const name of ["phone", "laptop"]) {
            const { page, close } = await open(screens[name], { still: true })
            // Nothing of the camp may ever be half there: before it lives, the picture shows, and after that all the rest
            const states = await page.evaluate(async () => {
                const camp = document.querySelector(".scene")
                const seen = (selector) => getComputedStyle(camp.querySelector(selector)).opacity !== "0"
                const states = []
                for (const end = performance.now() + 9000; performance.now() < end;) {
                    const first = getComputedStyle(camp.querySelector(".first")).display !== "none"
                    states.push(
                        [first, seen(".painting-back"), seen(".guest-1 .figure"), seen(".guest-2 .figure")].join(),
                    )
                    if (!first) break
                    await new Promise((next) => requestAnimationFrame(next))
                }
                return [...new Set(states)]
            })
            assert.deepEqual(states.at(-1), "false,true,true,true")
            assert.ok(
                states.length <= 2 && (states.length === 1 || states[0] === "true,false,false,false"),
                states.join(" | "),
            )
            const bytes = await page.evaluate(
                () => performance.getEntriesByType("resource").filter(({ name }) => /\/first-/.test(name)).length,
            )
            assert.equal(bytes, 1, "Only the picture for this screen loads")
            await close()
        }
    })
    test("A first visit shows the living camp after few files", async () => {
        const { page, problems, close } = await open(screens.laptop, { path: "robots.txt" })
        const files = []
        page.on("request", (request) => files.push(new URL(request.url()).pathname))
        await page.goto(server.url)
        await page.waitForSelector(".scene.painted", { state: "attached" })
        // One that is asked for again comes from the browser's own store
        const different = new Set(files).size
        assert.ok(different < 58, `${different} files`)
        const early = files.filter((file) => file.endsWith(".pack"))
        assert.match(early[0], /camp/)
        assert.deepEqual(problems, [])
        await close()
    })
    test("Quick taps add to a movement and never start it over, and a tap lights the thing for a while", async () => {
        const { page, close } = await open(screens.laptop)
        const toy = page.locator('.toy[data-toy="balloon"]')
        await toy.scrollIntoViewIfNeeded()
        const seen = await toy.evaluate(async (element) => {
            const body = element.querySelector(".toy-body")
            const height = () => Math.abs(new DOMMatrix(getComputedStyle(body).transform).f)
            // Long enough for the page to draw a few frames, also on a busy computer
            const pause = async () => {
                for (let frame = 0; frame < 5; frame++) await new Promise((next) => requestAnimationFrame(next))
            }
            // The toys move only while they are seen, which the page learns a moment after scrolling
            element.dispatchEvent(new PointerEvent("pointerdown", { button: 0 }))
            for (const end = performance.now() + 10_000; !height() && performance.now() < end;) await pause()
            const presses = []
            for (let press = 0; press < 5; press++) {
                const before = height()
                element.dispatchEvent(new PointerEvent("pointerdown", { button: 0 }))
                presses.push({ before, after: height(), lit: element.classList.contains("lit") })
                await pause()
            }
            return presses
        })
        for (const { before, after } of seen) assert.equal(after, before, "A press moved it at once")
        // How strongly presses add up is tested on the springs themselves, in tests/toys.test.mjs
        assert.ok(seen.every(({ before, lit }) => before > 0 && lit))
        await page.waitForFunction(() => !document.querySelector(".toy.lit"))
        await close()
    })
    test("A finger that scrolls past a thing leaves it alone, and a tap plays it", async () => {
        const { page, close } = await open(screens.phone)
        const toy = page.locator('.toy[data-toy="rocket"]')
        await toy.scrollIntoViewIfNeeded()
        const touch = (type) => toy.dispatchEvent(type, { pointerType: "touch", isPrimary: true, button: 0 })
        const lit = () => toy.evaluate((element) => element.classList.contains("lit"))
        await touch("pointerdown")
        await touch("pointercancel")
        await touch("pointerup")
        assert.equal(await lit(), false)
        await touch("pointerdown")
        await touch("pointerup")
        assert.equal(await lit(), true)
        await close()
    })
    test("The places further down follow the pointer sideways and up and down", async () => {
        const { page, problems, close } = await open(screens.laptop)
        const place = page.locator("[data-place=bridge]")
        await place.scrollIntoViewIfNeeded()
        await page.locator("[data-place=bridge] canvas").waitFor({ state: "attached" })
        // Where the near sheet, which moves the most, is laid on the canvas
        await page.evaluate(() => {
            const draw = CanvasRenderingContext2D.prototype.setTransform
            CanvasRenderingContext2D.prototype.setTransform = function (...m) {
                if (this.canvas.matches?.(".place-live") && m[0] !== 1) window.near = [m[4], m[5]]
                return draw.apply(this, m)
            }
        })
        const at = async (x, y) => {
            await page.mouse.move(1440 * x, 900 * y)
            await page.waitForTimeout(2500)
            return page.evaluate(() => window.near)
        }
        const [left, right] = [await at(0.02, 0.5), await at(0.98, 0.5)]
        const [high, low] = [await at(0.5, 0.02), await at(0.5, 0.98)]
        assert.ok(left[0] - right[0] > 40, `${left} and ${right}`)
        assert.ok(high[1] - low[1] > 25, `${high} and ${low}`)
        assert.deepEqual(problems, [])
        await close()
    })
    test("A phone that is turned on its side gets the whole width of a place", async () => {
        const { page, problems, close } = await open(screens.phone)
        const place = page.locator("[data-place=bridge]")
        await place.scrollIntoViewIfNeeded()
        const live = page.locator("[data-place=bridge] canvas:not([hidden])")
        await live.waitFor({ state: "attached" })
        await page.setViewportSize({ width: 844, height: 390 })
        // The small one goes, and the large one comes
        await page.waitForFunction(() => document.querySelector("[data-place=bridge] canvas").hidden)
        await place.scrollIntoViewIfNeeded()
        await live.waitFor({ state: "attached" })
        // At both edges there is paint and not only night
        const edges = await live.evaluate((canvas) =>
            [0.02, 0.98].map((x) => {
                const [column, rows] = [Math.floor(canvas.width * x), canvas.height]
                const { data } = canvas.getContext("2d").getImageData(column, 0, 1, rows)
                let painted = 0
                for (let i = 3; i < data.length; i += 4) painted += data[i] > 200
                return painted / rows
            }),
        )
        assert.ok(
            edges.every((share) => share > 0.6),
            edges.join(),
        )
        assert.deepEqual(problems, [])
        await close()
    })
    test("A thing answers to its guide: pointed at, it is lit and ready, and it goes back to rest after", async () => {
        const { page, problems, close } = await open(screens.laptop)
        const row = page.locator(".things li").first()
        await row.scrollIntoViewIfNeeded()
        const state = () =>
            row.evaluate((element) => ({
                light: Number(getComputedStyle(element.querySelector(".toy-lit")).opacity),
                moved: [...element.querySelectorAll(".toy-part")].some((part) => part.style.transform),
                line: Number(getComputedStyle(element.querySelector("h3 a")).getPropertyValue("--run")),
            }))
        const until = async (wanted) => {
            for (let i = 0; i < 100; i++) {
                const now = await state()
                if (Object.entries(wanted).every(([name, value]) => now[name] === value)) return now
                await page.waitForTimeout(100)
            }
            return state()
        }
        const [rest, ready] = [
            { light: 0, moved: false, line: 0 },
            { light: 1, moved: true, line: 1 },
        ]
        assert.deepEqual(await state(), rest)
        // The link of the row lies over its sentence
        await row.locator("p").hover({ force: true })
        assert.deepEqual(await until(ready), ready)
        await page.mouse.move(2, 2)
        assert.deepEqual(await until(rest), rest)
        // The same with the keyboard
        await row.locator("h3 a").focus()
        await page.keyboard.press("Shift+Tab")
        await page.keyboard.press("Tab")
        assert.deepEqual(await until(ready), ready)
        assert.deepEqual(problems, [])
        await close()
    })
    for (const name of ["laptop", "phone"])
        test(`The whole row of a guide leads to it, only the thing in it is there to play with, ${name}`, async () => {
            const { page, problems, close } = await open(screens[name], { still: true })
            const missed = await page.evaluate(() =>
                [...document.querySelectorAll(".things li")].flatMap((row) => {
                    row.scrollIntoView({ block: "center", behavior: "instant" })
                    const [link, toy, box] = [
                        row.querySelector("h3 a"),
                        row.querySelector(".toy"),
                        row.getBoundingClientRect(),
                    ]
                    const found = []
                    for (let x = 0.01; x < 1; x += 0.07)
                        for (let y = 0.03; y < 1; y += 0.13) {
                            const hit = document.elementFromPoint(box.left + box.width * x, box.top + box.height * y)
                            if (hit !== link && hit !== toy) found.push(`${link.textContent}: ${hit?.tagName}`)
                        }
                    return found
                }),
            )
            assert.deepEqual(missed, [])
            // A click on the sentence counts as one on its title
            const row = page.locator(".things li").first()
            await row.scrollIntoViewIfNeeded()
            const pressed = row.evaluate(
                (element) =>
                    new Promise((done) => {
                        addEventListener(
                            "click",
                            (event) => {
                                event.preventDefault()
                                done(event.target === element.querySelector("h3 a"))
                            },
                            { once: true },
                        )
                    }),
            )
            const sentence = await row.locator("p").boundingBox()
            await page.mouse.click(sentence.x + sentence.width / 2, sentence.y + sentence.height / 2)
            assert.equal(await pressed, true)
            assert.deepEqual(problems, [])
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
            ".first img",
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
    test("The words at the free seat are never cut through while the page scrolls", async () => {
        const { page, close } = await open(screens.laptop)
        await page.waitForSelector(".scene.alive", { state: "attached" })
        for (const share of [0, 0.2, 0.3, 0.38, 0.46, 0.6]) {
            await page.evaluate((to) => scrollTo({ top: to * innerHeight, behavior: "instant" }), share)
            await page.waitForTimeout(700)
            const { over, shown } = await page.evaluate(() => {
                const words = document.querySelector(".seat")
                const camp = document.querySelector(".scene").getBoundingClientRect()
                const { bottom, height } = words.getBoundingClientRect()
                return { over: (bottom - camp.bottom) / height, shown: Number(getComputedStyle(words).opacity) }
            })
            if (!share) assert.equal(shown, 1)
            // The line is a little higher than its letters
            assert.ok(over < 0.08 || shown < 0.05, `At ${share} they stand out by ${over} and are ${shown} there`)
        }
        // Reached with the keyboard they stay whole
        await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }))
        for (let i = 0; i < 12 && !(await page.evaluate(() => document.activeElement.matches(".seat"))); i++)
            await page.keyboard.press("Tab")
        await page.evaluate(() => scrollTo({ top: 0.44 * innerHeight, behavior: "instant" }))
        await page.waitForTimeout(900)
        const { room, shown } = await page.evaluate(() => {
            const words = document.activeElement
            return {
                room:
                    document.querySelector(".scene").getBoundingClientRect().bottom -
                    words.getBoundingClientRect().bottom,
                shown: words.matches(".seat:focus-visible") && getComputedStyle(words).opacity,
            }
        })
        assert.equal(shown, "1")
        assert.ok(room > 4, `Only ${room} pixels are left for the line around them`)
        await close()
    })

    test("Below the camp the sky rests, and it wakes again on the way back", async () => {
        const { page, close } = await open(screens.phone)
        await page.waitForSelector(".scene.painted", { state: "attached" })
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
        // The page learns a moment later that the camp is out of sight
        let drawn = await draws()
        for (let i = 0; i < 6 && drawn; i++) drawn = await draws()
        assert.equal(drawn, 0)
        await jump(0)
        await page.waitForTimeout(200)
        assert.ok((await draws()) > 0)
        await close()
    })
    test("Without WebGL the painting is still there, and the fire can be fed", async () => {
        const { page, close } = await open(screens.phone, { noWebGL: true })
        for (let i = 0; i < ALL; i++) await page.locator("#fire").press("Enter")
        await page.waitForFunction(() => document.querySelector("#told").textContent.includes("whole sky"), null, {
            timeout: 45_000,
        })
        const whole = await page.locator(".first img").evaluate((image) => image.complete && image.naturalWidth > 0)
        assert.ok(whole && (await page.locator(".first").isVisible()), "The first picture is missing")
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
