// The opening on the screens people hold. Run after `pnpm run build`
import assert from "node:assert/strict"
import { describe, test } from "node:test"
import { open, screens } from "./page.mjs"

describe("The opening fits every screen", { concurrency: 4 }, () => {
    for (const [name, size] of Object.entries(screens))
        test(name, async () => {
            // Still, so that nothing sways while it is measured
            const { page, problems, close } = await open(size, { still: true })
            await page.evaluate(() => document.fonts.ready)
            const found = await page.evaluate(() => {
                const boxOf = (element) => {
                    const { left, top, right, bottom } = element.getBoundingClientRect()
                    return { left, top, right, bottom }
                }
                const parts = {
                    title: "h1",
                    line: ".opening p",
                    "first name": ".guest-1 .label",
                    "second name": ".guest-2 .label",
                    fire: ".flames",
                    wood: "#fire",
                    "seat's words": ".seat span",
                    switch: "#motion",
                }
                return {
                    parts: Object.entries(parts).map(([part, selector]) => [
                        part,
                        boxOf(document.querySelector(selector)),
                    ]),
                    wide: document.documentElement.scrollWidth,
                    small: [...document.querySelectorAll("main .ways a, .foot nav a, #fire, #motion")]
                        .filter((element) => element.getBoundingClientRect().height < 44)
                        .map((element) => element.textContent.trim() || element.id),
                }
            })
            const [width, height] = size
            assert.equal(found.wide, width, "The page scrolls sideways")
            assert.deepEqual(found.small, [], "Too small to press")
            for (const [part, box] of found.parts)
                assert.ok(
                    box.left >= 0 && box.top >= 0 && box.right <= width && box.bottom <= height,
                    `The ${part} is cut off: ${JSON.stringify(box)}`,
                )
            for (const [i, [part, a]] of found.parts.entries())
                for (const [other, b] of found.parts.slice(i + 1)) {
                    const over = Math.min(a.right, b.right) - Math.max(a.left, b.left)
                    const under = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
                    assert.ok(over <= 2 || under <= 2, `The ${part} and the ${other} overlap by ${over} x ${under}`)
                }
            assert.deepEqual(problems, [])
            await close()
        })
})

describe("No painted layer covers words", { concurrency: 4 }, () => {
    for (const name of ["phone", "folded phone", "unfolded phone", "phone on its side", "laptop", "4K screen"])
        test(name, async () => {
            const { page, close } = await open(screens[name], { still: true })
            const over = await page.evaluate(() => {
                const levelOf = (element) => Number(getComputedStyle(element).zIndex) || 0
                const words = ["h1", ".opening p", ".guest-1 .label", ".guest-2 .label", ".feed", ".seat span"]
                const top = (selector) => levelOf(document.querySelector(selector).closest(".opening, .circle"))
                const layers = [...document.querySelectorAll(".scene > .layer")]
                return words.flatMap((word) =>
                    layers
                        .filter((layer) => levelOf(layer) >= top(word))
                        .map((layer) => `${layer.className} over ${word}`),
                )
            })
            assert.deepEqual(over, [])
            await close()
        })
})

describe("Every press lands where it should", { concurrency: 4 }, () => {
    for (const [name, size] of Object.entries(screens))
        test(name, async () => {
            const { page, close } = await open(size, { still: true })
            const hit = await page.evaluate(() => {
                const targets = {
                    ".guest-1 .figure": "#fluxerly",
                    ".guest-1 .mark": "#fluxerly",
                    ".guest-1 .role": "#fluxerly",
                    ".guest-2 .figure": "#neonflux",
                    ".guest-2 .mark": "#neonflux",
                    ".guest-2 .role": "#neonflux",
                    "#fire": "fire",
                    ".seat span": "#seat",
                }
                return Object.entries(targets).flatMap(([selector, wanted]) => {
                    const { left, top, right, bottom } = document.querySelector(selector).getBoundingClientRect()
                    // The middle and a little inside every edge
                    return [0.5, 0.08, 0.92].flatMap((x) =>
                        [0.5, 0.15, 0.85].flatMap((y) => {
                            const found = document.elementFromPoint(left + (right - left) * x, top + (bottom - top) * y)
                            const control = found?.closest("a, button")
                            const got = control?.id || control?.getAttribute("href")
                            // The figures are not square, so a corner of their box may belong to a neighbor
                            const corner = x !== 0.5 && y !== 0.5 && /figure|flames|img/.test(selector)
                            return got === wanted || corner ? [] : [`${selector} at ${x}, ${y} leads to ${got}`]
                        }),
                    )
                })
            })
            assert.deepEqual(hit, [])
            await close()
        })
})

describe("Links", () => {
    test("What leaves the site opens in a new tab, what stays does not", async () => {
        const { page, close } = await open(screens.phone, { still: true })
        const wrong = await page.evaluate(() =>
            [...document.querySelectorAll("a[href]")]
                .filter((link) => (link.origin !== location.origin) !== (link.target === "_blank"))
                .map((link) => link.href),
        )
        assert.deepEqual(wrong, [])
        await close()
    })
})
