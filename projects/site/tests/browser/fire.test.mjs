// The fire, fed by mouse, finger and keyboard. Run after `pnpm run build`
import assert from "node:assert/strict"
import { describe, test } from "node:test"
import { ALL, campOf, open, press, screens } from "./page.mjs"

// One at a time: what moves here needs frames, and a machine without a graphics card has few
describe("The fire", { concurrency: 1 }, () => {
    test("Holding it lights up the sky", async () => {
        const { page, problems, close } = await open(screens.phone)
        const box = await page.locator(".flames").boundingBox()
        await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.6)
        await page.mouse.down()
        await page.waitForFunction(() => document.querySelector("#told").textContent.includes("whole sky"), null, {
            timeout: 45_000,
        })
        await page.mouse.up()
        await page.waitForFunction(
            () => Number(getComputedStyle(document.querySelector(".scene")).getPropertyValue("--dawn")) > 0.9,
            null,
            { timeout: 45_000 },
        )
        assert.deepEqual(problems, [])
        await close()
    })
    test("In Still each press counts at once, and it burns down to what it was", async () => {
        const context = { still: true, clock: true }
        const { page, close } = await open(screens.phone, context)
        const before = await campOf(page)
        assert.deepEqual(before, { fuel: 0, dawn: 0 })
        await press(page, 4)
        const halfway = await campOf(page)
        assert.ok(halfway.fuel > 0.3 && halfway.fuel < 0.5)
        await press(page, ALL - 4)
        // The fire's clock runs on between the presses of a slow computer
        const full = await campOf(page)
        assert.ok(full.fuel > 0.95 && full.dawn > 0.9, JSON.stringify(full))
        await page.clock.runFor(15_000)
        const later = await campOf(page)
        assert.ok(later.fuel > 0 && later.fuel < 1 && later.dawn < 1, JSON.stringify(later))
        await page.clock.runFor(60_000)
        assert.deepEqual(await campOf(page), before)
        // And it can be fed again
        await press(page, ALL)
        assert.ok((await campOf(page)).fuel > 0.95)
        await close()
    })
    test("A finger that only scrolls past leaves it alone, and a tap feeds it", async () => {
        const { page, close } = await open(screens.phone)
        // While the page is still busy with its start, a finger that leaves at once could count as one that stays
        await page.waitForSelector(".scene.alive", { state: "attached" })
        const touch = (type) =>
            page.locator("#fire").dispatchEvent(type, { pointerType: "touch", isPrimary: true, button: 0 })
        await touch("pointerdown")
        await touch("pointercancel")
        await page.waitForTimeout(900)
        assert.equal((await campOf(page)).fuel, 0)
        await touch("pointerdown")
        await touch("pointerup")
        await page.waitForFunction(
            () => Number(getComputedStyle(document.querySelector(".scene")).getPropertyValue("--fuel")) > 0.05,
            null,
            { timeout: 45_000 },
        )
        await close()
    })
    test("A press on the flames feeds it too, and each piece that burned down comes back to the stack", async () => {
        const { page, close } = await open(screens.laptop, { still: true, clock: true })
        const box = await page.locator(".flames").boundingBox()
        for (let i = 0; i < ALL; i++) await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.7)
        assert.ok((await campOf(page)).fuel > 0.95)
        const empty = () => page.locator("#fire").getAttribute("aria-disabled")
        assert.equal(await empty(), "true", "There is no wood left")
        await page.clock.runFor(60_000)
        assert.equal(await empty(), "false")
        await close()
    })
})

test("A piece of wood in the air waits while somebody looks at another tab, and lands after that", async () => {
    const { page, problems, close } = await open([960, 540])
    await page.waitForSelector(".scene.alive", { state: "attached" })
    await page.evaluate(() => {
        window.landed = 0
        document.querySelector(".scene").addEventListener("wood", () => window.landed++)
        window.look = (hidden) => {
            Object.defineProperty(document, "hidden", { value: hidden, configurable: true })
            document.dispatchEvent(new Event("visibilitychange"))
        }
        // All at once, or a slow machine could let it land before
        document.querySelector("#fire").dispatchEvent(new MouseEvent("click", { detail: 0, bubbles: true }))
        window.look(true)
    })
    await page.waitForTimeout(1500)
    assert.equal(await page.evaluate(() => window.landed), 0)
    await page.evaluate(() => window.look(false))
    await page.waitForFunction(() => window.landed === 1)
    assert.ok((await campOf(page)).fuel > 0)
    assert.deepEqual(problems, [])
    await close()
})

test("Wood can be thrown while another piece is on its way back to the stack", async () => {
    const { page, problems, close } = await open([960, 540], { clock: true })
    await page.evaluate(() => {
        window.landed = 0
        document.querySelector(".scene").addEventListener("wood", () => window.landed++)
    })
    for (let i = 0; i < 400 && !(await page.locator(".scene.alive").count()); i++) await page.clock.runFor(50)
    // Far enough ahead for a busy machine, since the clock runs on until this arrives
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 5000))
    const run = async (ms) => {
        for (let t = 0; t < ms; t += 200) await page.clock.fastForward(200)
    }
    await press(page, 1)
    // It lands, lies there for 2.6 seconds and falls apart a second later. Then the new one comes, which takes a second
    await run(4800)
    for (let i = 0; i < 7; i++) {
        await press(page, 1)
        await run(200)
    }
    await run(1200)
    assert.equal(await page.evaluate(() => window.landed), 8)
    assert.deepEqual(problems, [])
    await close()
})
