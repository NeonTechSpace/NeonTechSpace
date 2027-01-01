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
        await page.waitForFunction(
            () => document.querySelector(".seat span").textContent === "This seat is yours",
            null,
            { timeout: 45_000 },
        )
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
        assert.deepEqual(before, { fuel: 0, dawn: 0, seat: "I saved you a seat" })
        await press(page, 4)
        const halfway = await campOf(page)
        assert.ok(halfway.fuel > 0.3 && halfway.fuel < 0.5)
        await press(page, ALL - 4)
        // The fire's clock runs on between the presses of a slow computer
        const full = await campOf(page)
        assert.ok(full.fuel > 0.95 && full.dawn > 0.9 && full.seat === "This seat is yours", JSON.stringify(full))
        await page.clock.runFor(50_000)
        const later = await campOf(page)
        assert.ok(later.fuel > 0 && later.fuel < 1 && later.dawn < 1, JSON.stringify(later))
        await page.clock.runFor(60_000)
        assert.deepEqual(await campOf(page), before)
        // And it can be fed again
        await press(page, ALL)
        assert.equal((await campOf(page)).seat, "This seat is yours")
        await close()
    })
    test("A finger that only scrolls past leaves it alone, and a tap feeds it", async () => {
        const { page, close } = await open(screens.phone)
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
