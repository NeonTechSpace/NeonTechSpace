// A figure that moves is drawn on one canvas. As a stack of pictures in the page, each with a layer of its own, a phone that is zoomed in runs out
// of room for them and lets some go, so that the figure falls apart

/** How many pixels a canvas needs for each one of the page, also where somebody has zoomed in */
export const density = () => Math.min(devicePixelRatio || 1, 3) * Math.min(2.5, Math.max(1, visualViewport?.scale ?? 1))

/**
 * A canvas over `element` that reaches beyond it by these shares of its size: left, top, right and bottom. `draw` begins a frame and gives the pen, for
 * which the element is `width` x `height` large and begins at 0, 0
 */
export function createDrawn(element, [left, top, right, bottom]) {
    const canvas = document.createElement("canvas")
    canvas.className = "drawn"
    canvas.ariaHidden = "true"
    Object.assign(canvas.style, {
        left: `${-left * 100}%`,
        top: `${-top * 100}%`,
        width: `${(1 + left + right) * 100}%`,
        height: `${(1 + top + bottom) * 100}%`,
    })
    const pen = canvas.getContext("2d")
    let size = [0, 0]
    const watching = new ResizeObserver(([{ contentRect }]) => (size = [contentRect.width, contentRect.height]))
    watching.observe(element)
    return {
        canvas,
        begin() {
            const [width, height] = size
            if (!width || !height) return null
            const [wide, high] = [width * (1 + left + right), height * (1 + top + bottom)]
            // Never fewer than two pixels for each one of the page. The paintings are much larger, and would get jagged edges in one go
            const scale = Math.min(Math.max(2, density()), 2600 / Math.max(wide, high))
            const [w, h] = [Math.round(wide * scale), Math.round(high * scale)]
            if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h })
            pen.setTransform(1, 0, 0, 1, 0, 0)
            pen.globalAlpha = 1
            pen.globalCompositeOperation = "source-over"
            pen.imageSmoothingQuality = "high"
            pen.clearRect(0, 0, w, h)
            pen.setTransform(scale, 0, 0, scale, left * width * scale, top * height * scale)
            return { pen, width, height, scale }
        },
        release() {
            watching.disconnect()
            canvas.remove()
            canvas.width = canvas.height = 0
        },
    }
}

/** A canvas that is never shown, to prepare a picture on */
export function sketch(width, height, draw) {
    const canvas = Object.assign(document.createElement("canvas"), {
        width: Math.max(1, Math.round(width)),
        height: Math.max(1, Math.round(height)),
    })
    draw(canvas.getContext("2d"), canvas.width, canvas.height)
    return canvas
}
