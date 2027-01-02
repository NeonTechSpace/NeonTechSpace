// Brings the page to life: the painted camp, the fire that burns what visitors throw in, the black hole it feeds, the figures and the
// painted objects. The page is whole without any of it
import { mountFluxerlyMascot } from "./conductor-face.js"
import { createFuel } from "./fuel.js"
import { clamp, firelight, mix, smooth } from "./light.js"
import { createSparks, ORBITS } from "./sparks.js"
import { between, createStage, flameOf, HOLE, HORIZON, MIDDLE, scene, seen, STEPS, surfaceOf } from "./stage.js"
import { middleOf, nextPlace, settle } from "./pile.js"
import { mountPlaces } from "./place.js"
import { mountRobot } from "./robot.js"
import { motionFor, mountToys, spring } from "./toys.js"

/** How many seconds all that moves by itself takes to begin. It begins softly, and soon enough to be seen at once */
const WAKES = 0.5
/** Lets the browser draw and answer before the next piece of work */
const breath = () => new Promise((next) => setTimeout(next))

/** Called once the first picture is on the screen, so that nothing here can hold it up */
export function start() {
    const root = document.documentElement
    const camp = document.querySelector(".scene")
    const find = (selector) => camp.querySelector(selector)
    const fire = find("#fire")
    const told = find("#told")
    const seat = find(".seat span")
    const ruler = find(".ruler")
    const mirrored = find(".robot-flame")
    const isStill = () => root.hasAttribute("data-still")

    /** What a visitor chose or did, kept in this browser only */
    const kept = {
        read: (key) => {
            try {
                return localStorage.getItem(`nts.${key}`)
            } catch {
                return null
            }
        },
        write: (key, value) => {
            try {
                localStorage.setItem(`nts.${key}`, value)
            } catch {}
        },
    }

    // ---------- how the painting lies on this screen, which src/styles/camp.css decides ----------
    const GROUPS = [...new Set(scene.layers.map(({ group }) => group)), "conductor", "robot"]
    // Every thing that is not on the canvases moves with the ground under it: its group and how far away that is, as in scene.json.
    // The title and the line under it stand still
    const STANDING = [
        [".guest-1 .figure", "conductor", 543],
        [".guest-2 .figure", "robot", 525],
        [".guest-1 .label", "conductor", 665, "words"],
        [".guest-2 .label", "robot", 665, "words"],
        [".seat", "bench", 1002, "words"],
        ["#fire", "wood", 760],
        [".flames", "fire", 475],
    ].map(([selector, group, far, words]) => ({
        element: find(selector),
        group,
        far,
        // Letters are drawn on whole pixels, so words that drift slowly jump from one to the next. They leave out the camera's own sway and
        // come to rest on a whole pixel. `goal` is that place, `off` how far it is from where the camera alone would bring them
        words: words && { goal: [0, 0], off: [0, 0] },
    }))
    let layout
    function measureLayout() {
        const base = camp.getBoundingClientRect()
        const { left, top, width } = ruler.getBoundingClientRect()
        const style = getComputedStyle(camp)
        const read = (name, fallback) => {
            const value = parseFloat(style.getPropertyValue(name))
            return Number.isNaN(value) ? fallback : value
        }
        const unit = width / 1000
        const groups = Object.fromEntries(
            GROUPS.map((name) => [
                name,
                read(`--${name}-size`, 1) && [
                    read(`--${name}-size`, 1),
                    read(`--${name}-right`, 0),
                    read(`--${name}-low`, 0),
                ],
            ]),
        )
        const x = left - base.left
        // What frames the camp stands where the first picture of this shape of screen has it, whatever the exact size of the screen is. So
        // nothing has to move when the camp comes to life, and the paintings reach far enough beyond the edges
        const [toLeft, toRight, below] = ["left", "right", "below"].map((side) => read(`--first-${side}`, 0))
        const spread = (room) => (room > 0 ? room * 0.8 : room * 0.6)
        const [roomLeft, roomRight] = [spread(toLeft - MIDDLE), spread(toRight - (3840 - MIDDLE))]
        for (const [name, side] of [
            ["shore-left", -roomLeft],
            ["shore-right", roomRight],
        ])
            if (groups[name]) groups[name][1] += side
        // The leaves hang in the two lower corners
        for (const [name, corner] of [
            ["leaves-left", (size) => MIDDLE * size - toLeft],
            ["leaves-right", (size) => toRight - (3840 - MIDDLE) * size],
        ]) {
            const group = groups[name]
            if (!group) continue
            group[1] += corner(group[0])
            group[2] += below - (2160 - HORIZON) * group[0]
        }
        // The dark rim lies where the first picture has it as well, and around the whole screen where that is larger
        const y = top - base.top
        const [stillLeft, stillTop, wide, high] = ["left", "top", "wide", "high"].map((name) =>
            read(`--still-${name}`, 0),
        )
        const rim = [
            Math.min(0, x + (stillLeft - MIDDLE) * unit),
            Math.min(0, y + (stillTop - HORIZON) * unit),
            Math.max(base.width, x + (stillLeft + wide - MIDDLE) * unit),
            Math.max(base.height, y + (stillTop + high - HORIZON) * unit),
        ]
        // It is centered on its place
        const { offsetTop, offsetHeight } = seat.closest(".seat")
        return {
            width: base.width,
            height: base.height,
            x,
            y,
            unit,
            groups,
            rim,
            seat: [offsetTop + offsetHeight / 2, offsetHeight],
        }
    }

    // ---------- the camera: everything moves with this one, which follows the pointer or the tilted phone softly ----------
    // How far it goes sideways, and up and down
    const REACH = [0.44, 0.22]
    // Scrolling lowers it as well, `lag` is how many pixels what is far away stays behind the page
    const camera = { aim: [0, 0], now: [0, 0], at: [0, 0], look: 0, held: null, lag: 0, woke: 0 }
    camp.addEventListener(
        "pointermove",
        ({ clientX, clientY, pointerType }) => {
            if (pointerType !== "touch") camera.aim = [clientX / innerWidth - 0.5, clientY / innerHeight - 0.5]
        },
        { passive: true },
    )
    camp.addEventListener("pointerleave", () => (camera.aim = [0, 0]))
    addEventListener("deviceorientation", ({ beta, gamma }) => {
        if (beta === null || gamma === null) return
        // How the phone is held counts as straight, and follows slowly when somebody shifts on the sofa
        camera.held ??= { beta, gamma }
        camera.held.beta += (beta - camera.held.beta) * 0.01
        camera.held.gamma += (gamma - camera.held.gamma) * 0.01
        camera.aim = [
            clamp((gamma - camera.held.gamma) / 32, -0.5, 0.5),
            clamp((beta - camera.held.beta) / 32, -0.5, 0.5),
        ]
    })
    function moveCamera(step) {
        const soft = 1 - Math.exp(-step * 3.7)
        for (const i of [0, 1]) camera.now[i] += (camera.aim[i] - camera.now[i]) * soft
        // It also sways a little by itself
        // It begins exactly as the first picture has it, wherever the page was scrolled to by then, and glides to its place from there
        if (alive) camera.woke = Math.min(1, camera.woke + step / 1.6)
        const scrolled = clamp(scrollY / layout.height, 0, 1) * smooth(0, 1, camera.woke)
        camera.lag = scrolled * layout.height * 0.2
        camera.look = -(camera.now[1] + Math.sin(time / 6.7) * 0.04) * REACH[1]
        camera.at = [-(camera.now[0] + Math.sin(time / 5.2) * 0.05) * REACH[0], camera.look - scrolled * 0.3]
        for (const { words, group, far } of STANDING) {
            if (!words) continue
            const way = far * layout.groups[group][0] * layout.unit
            for (const i of [0, 1]) {
                const rest = -camera.aim[i] * REACH[i] * way
                // A hand that trembles a little does not move them
                if (Math.abs(rest - words.goal[i]) * devicePixelRatio > 0.75) words.goal[i] = whole(rest)
                words.off[i] += (words.goal[i] - rest - words.off[i]) * soft
            }
        }
    }
    const whole = (length) => Math.round(length * devicePixelRatio) / devicePixelRatio
    function placeStanding() {
        for (const { element, group, far, words } of STANDING) {
            const way = far * layout.groups[group][0] * layout.unit
            let [x, y] = [camera.at[0] * way, camera.at[1] * way + camera.lag]
            let look = camera.look * way
            if (words) {
                const scrolled = whole(y - look)
                x = -camera.now[0] * REACH[0] * way + words.off[0]
                look = -camera.now[1] * REACH[1] * way + words.off[1]
                y = look + scrolled
            }
            if (element.contains(seat)) {
                // Its words go down with the ground as the page scrolls, and are gone before the edge of the camp would cut through them
                const [bottom, height] = layout.seat
                // Looking up alone never pushes them out
                y += Math.min(0, whole(Math.max(0, layout.height - bottom - 0.7 * height)) - look)
                // Whoever came to it with the keyboard has to see it, so it stays above the edge then
                if (element.matches(":focus-visible")) y = Math.min(y, layout.height - bottom - 0.4 * height)
                const there = smooth(-0.05 * height, 0.3 * height, layout.height - bottom - y)
                element.style.opacity = there < 1 ? there.toFixed(2) : ""
            }
            element.style.transform = x || y ? `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)` : ""
        }
    }

    // ---------- the fire and what it brings ----------
    const ALL = ORBITS.length
    const fuel = createFuel({ all: ALL })
    const sparks = createSparks({ ...HOLE, ball: HOLE.ball / HOLE.wide }, onSpark)
    // What is seen follows what burns a little later. `roar` is the flame answering a piece of wood
    const roar = spring(11, 0.3, { forward: true, kick: 1.1, limit: 2.2 })
    const shown = { heat: 0, dawn: 0, speed: 1, turn: 0, down: 0.3, stack: 0 }
    let ignited = false
    /** The pictures of the two at the fire are there, and the living camp has taken the place of the first picture */
    let dressed = false
    let alive = false
    /** What is not needed yet waits for the camp and the conductor's face, or it would take the line and the processor from them: the larger fire and
     *  the places further down. Whoever scrolls or throws wood before gets them at once */
    let calm
    const settled = new Promise((next) => (calm = next))
    const living = new Promise((next) => camp.addEventListener("living", next, { once: true }))
    addEventListener("scroll", () => calm(), { once: true, passive: true })
    setTimeout(() => calm(), 12_000)
    let stage
    let visible = true
    let frame = 0
    let before = 0
    let time = 0
    let drawnAt = -1
    let slow = 0
    let finishedAt = -Infinity
    let toldAll = false

    const dawnGoal = () => (ignited ? fuel.day : 0.1 * smooth(0.45, 1, fuel.count / ALL))

    /** Writes what the styles and the figures need to know. `--fuel` is how strongly the fire burns, `--dawn` how much the hole lights the sky,
     *  both 0 to 1 */
    const written = {}
    function write(name, value) {
        if (Math.abs(value - (written[name] ?? -1)) < 0.004 && value !== 0 && value !== 1) return
        if (written[name] === value) return
        written[name] = value
        camp.style.setProperty(`--${name}`, value.toFixed(3))
        if (name === "fuel") camp.dispatchEvent(new CustomEvent("fuel", { detail: { fuel: value } }))
    }
    function show() {
        write("fuel", shown.heat)
        write("dawn", shown.dawn)
        // The glass of the robot mirrors the flame: it stands where it stands, and slides a little as we move past it
        // src/scripts/robot-drawing.js draws it from these
        mirrored.pose = {
            slide: camera.now[0] * 40,
            scale: 1 + 0.16 * stepOf() + 0.05 * beatOf(),
            frame: Math.floor(time * 12),
            strength: 0.42 + 0.1 * stepOf(),
        }
        // The two at the fire stand in the same light as all around them
        Object.assign(firelight, between(levelOf()))
        if (!frame) camp.dispatchEvent(new CustomEvent("light"))
        fire.setAttribute("aria-disabled", String(pieces() === 0))
    }
    /** How much the hole gets to eat, 0 to 3 */
    const heatOf = () => shown.heat * 2.5 + Math.max(0, roar.position) * 0.35
    /** At which step of the painting the fire is, from 0 to the last. The steps are painted for 0, 2, 4, 6 and all pieces of wood in the fire */
    const AT = [0, 2, 4, 6, ALL].map((count) => createFuel({ all: ALL }).shareOf(count))
    function stepOf() {
        const next = AT.findIndex((share) => shown.heat < share)
        if (next < 0) return STEPS - 1
        return next - 1 + (shown.heat - AT[next - 1]) / (AT[next] - AT[next - 1])
    }
    /** The one beat of the fire, -1 to 1: the flames, the light and the shadows all go with it. It begins softly */
    const beatOf = () =>
        frame
            ? smooth(0, WAKES, time) *
              (0.5 * Math.sin(time / 0.41) + 0.3 * Math.sin(time / 0.173 + 1.3) + 0.2 * Math.sin(time / 0.097 + 0.4))
            : 0
    /** How strongly the light shines now, in steps. It breathes with the fire, and the pictures of a large fire come a little after the others */
    function levelOf() {
        const step = stepOf() + Math.max(0, roar.position) * 0.3
        const breath = frame ? smooth(0, WAKES, time) * mix(0.22, 0.3, Math.min(1, step)) * (beatOf() - 0.35) : 0
        return clamp(step + breath, 0, stage?.whole ? STEPS - 1 : 1)
    }

    /** The disk is full: it flashes once, everybody looks up, and then it lights the sky */
    function finish() {
        if (ignited) return
        ignited = true
        if (!toldAll) told.textContent = "The black hole is fed, and it lights up the whole sky"
        toldAll = true
        if (!frame) return
        finishedAt = performance.now()
        camp.classList.add("whole")
        setTimeout(() => camp.classList.remove("whole"), 2400)
        // The conductor is glad about it. Not a real click, which would follow the link he sits in
        find("[data-fx-conductor]")?.dispatchEvent(new MouseEvent("click", { detail: 0 }))
    }
    function onSpark() {
        if (fuel.count === ALL) finish()
        else told.textContent = `${fuel.count} of ${ALL} sparks circle the black hole`
    }
    /** Time passes for the fire, also while nobody looks */
    function burn(seconds) {
        fuel.burn(seconds)
        if (ignited && fuel.day === 0) ignited = toldAll = false
        sparks.keep(fuel.count, Boolean(frame))
    }

    // ---------- wood: a piece flies from the stack into the fire, and as one burns down a new one is tossed onto the stack ----------
    const FLY = 0.8
    const RETURN = 0.62
    // When a piece last landed, and which of the two blazes it made
    let blazeAt = -Infinity
    let blazes = 0
    let thrown = []
    /** What lies in the fire, the oldest first. Each piece is there exactly as long as the fire has it to burn, so the fire gets weaker with it */
    let burning = []
    let returning = []
    /** How many pieces lie in the stack, and how far each is lifted toward a pointer */
    let stacked = ALL
    const lifts = new Array(ALL).fill(0)
    const pieces = () => stacked
    function throwWood() {
        calm()
        // One that has just come down counts as lying there
        returning = returning.filter(({ age }) => age < RETURN || !++stacked)
        if (!stacked) return
        const number = stacked--
        // What is still on its way comes down one place lower
        for (const piece of returning) piece.number--
        // Those before it that are still in the air will lie there as well
        const { place, at } = nextPlace([...burning, ...thrown])
        thrown.push({ age: 0, number, place, at, gone: 0, lifted: lifts[number - 1] })
        lifts[number - 1] = 0
    }
    function land() {
        fuel.feed()
        blazeAt = time
        blazes++
        roar.push()
        camp.dispatchEvent(new CustomEvent("wood"))
        navigator.vibrate?.(10)
        sparks.flare(fuel.count - 1)
        stage?.gulp()
    }
    const radians = (degrees) => (degrees * Math.PI) / 180
    /** The wood in the fire, as stage.js draws it. It catches fire and glows, and as its time comes it falls to ash, breaks down and what lay on it sinks */
    function smoulder(step) {
        const last = burning.length - 1
        burning = burning.filter((piece, i) => {
            piece.age += step
            piece.left = Math.min(piece.left ?? 1, clamp(fuel.level - (last - i), 0, 1))
            piece.gone = smooth(0.3, 0, piece.left)
            // It breaks, and sparks fly out of it
            if (piece.left < 0.3 && !piece.broke) {
                piece.broke = true
                if (frame) sparks.crack()
            }
            return piece.left > 0
        })
        if (step) settle(burning, step)
        return burning.map(({ place, at: height, age, gone, left }) => {
            const ash = 1 - smooth(0.25, 0.85, left)
            // It hops once as it lands
            const hop = Math.abs(Math.sin(age * 13)) * 16 * Math.exp(-age * 8)
            const at = seen(place.x, middleOf({ at: height }) + hop, place.z)
            at[1] += gone * 22
            return {
                at,
                from: "wood",
                to: "fire",
                share: 1,
                angle: radians(place.angle + 6 * Math.sin(age * 16) * Math.exp(-age * 7)),
                mirrored: place.mirrored,
                kind: place.kind,
                burnt: mix(0.64 * smooth(0, 5, age), 1, ash),
                gone: gone ** 2,
                grow: 1 - 0.25 * gone,
                inside: true,
            }
        })
    }
    /** Everything that is in the air or burns */
    function fly(step) {
        const flying = []
        thrown = thrown.filter((piece) => {
            piece.age += step
            const t = Math.min(1, piece.age / FLY)
            if (t === 1) {
                burning.push({ place: piece.place, at: piece.at, age: piece.age - FLY, gone: 0 })
                land()
                return false
            }
            const { x: x1, z: z1, angle: rest } = piece.place
            const y1 = middleOf(piece)
            const [x0, y0, z0] = scene.wood[piece.number - 1]
            // It is lifted first, then thrown
            const share = t < 0.14 ? 0 : (t - 0.14) / 0.86
            const lift = t < 0.14 ? 9 * Math.sin((t / 0.14) * (Math.PI / 2)) : 9 * (1 - share)
            const at = seen(
                x0 + (x1 - x0) * share,
                y0 + (y1 - y0) * share + 660 * share * (1 - share) + lift,
                z0 + (z1 - z0) * share,
            )
            // It leaves from where a pointer has lifted it to
            const held = piece.lifted * (1 - smooth(0, 0.3, t))
            at[0] -= 6 * held
            at[1] -= 18 * held
            // Once it has passed the edge of the ring it is behind the stones in front
            piece.inside ||= at[0] < 2156
            const angle = radians((rest - 360) * share - 4 * held)
            // On its way it turns from its own picture in the stack into the one that lies in the fire
            const own = { number: piece.number, strength: 1 - smooth(0.25, 0.6, share) }
            const { mirrored, kind } = piece.place
            flying.push({ at, from: "wood", to: "fire", share, angle, mirrored, kind, own, inside: piece.inside })
            return true
        })
        const logs = [...smoulder(step), ...flying]
        // New wood is tossed from the front, where nobody's name is in the way, one piece for each that falls apart
        if (stacked + returning.length + thrown.length + fuel.count < ALL)
            returning.push({ age: 0, number: stacked + returning.length + 1 })
        returning = returning.filter((piece) => {
            piece.age += step
            if (piece.age < 0) return true
            const home = scene.wood[piece.number - 1]
            piece.home = (piece.home ?? home).map((from, i) => from + (home[i] - from) * (1 - Math.exp(-step * 14)))
            const [x, y, z] = piece.home
            const left = 1 - Math.min(1, piece.age / RETURN)
            // The higher it will lie, the flatter it flies, or it would pass a name
            const arc = (560 - 3 * y) * left * (1 - left)
            const after = Math.max(0, piece.age - RETURN)
            const hop = Math.abs(Math.sin(after * 15)) * 13 * Math.exp(-after * 11)
            logs.push({
                at: seen(x + left * (110 - x), y - left * left * 460 + arc + hop, z - left * 720),
                from: "wood",
                to: "wood",
                share: 0,
                // Its own picture all the way, so that it lies where it lands
                own: { number: piece.number, strength: 1 },
                angle: radians(left * -250 + 5 * Math.sin(after * 19) * Math.exp(-after * 9)),
            })
            if (after < 0.42) return true
            stacked++
            return false
        })
        return logs
    }

    // ---------- one frame ----------
    function paint(step, logs, shine) {
        const moving = Boolean(frame)
        const heat = heatOf()
        const points = sparks.step(step, { moving, heat, turn: shown.turn, shine })
        if (!stage) return
        // The top piece lifts toward a pointer, and wiggles now and then so that somebody finds it
        const over = fire.matches(":hover, :focus-visible")
        for (let i = 0; i < ALL; i++)
            lifts[i] += ((over && i === stacked - 1 ? 1 : 0) - lifts[i]) * (moving ? 1 - Math.exp(-step * 12) : 1)
        // The shadow on the ground is there when a piece lands, not after it
        const landing = returning.reduce((sum, { age }) => sum + smooth(RETURN - 0.35, RETURN - 0.05, age), 0)
        const shades = stacked + landing - shown.stack
        shown.stack += shades * (moving ? 1 - Math.exp(-step * (shades > 0 ? 24 : 7)) : 1)
        const since = time % 9
        const wiggle = moving && !over && !logs.length && since < 0.7 ? Math.sin(since * 27) * (0.7 - since) * 1.6 : 0
        const beat = beatOf()
        const drawn = stage.draw({
            step,
            time,
            // Everything begins to move softly
            moving: moving ? smooth(0, WAKES, time) : 0,
            camera: camera.at,
            lag: camera.lag,
            heat,
            fed: shown.heat,
            wood: fuel.level / ALL,
            level: levelOf(),
            sway: 0.5 + 0.5 * beat,
            flame: flameOf(
                Math.min(stepOf(), stage.whole ? STEPS - 1 : 1),
                time,
                beat + 1.5 * Math.max(0, roar.position),
                moving ? time - blazeAt : Infinity,
                blazes % 2,
            ),

            dawn: shown.dawn,
            left: pieces(),
            shade: shown.stack,
            lifts,
            wiggle,
            turn: shown.turn,
            down: shown.down,
            shine,
            logs,
            ...points,
        })
        camp.classList.toggle("painted", drawn)
        if (drawn && dressed && !alive) {
            alive = true
            camp.classList.add("alive")
            camp.dispatchEvent(new CustomEvent("alive"))
            // His face may be missing, and in Still it always is
            Promise.race([living, new Promise((next) => setTimeout(next, isStill() ? 0 : 1500))]).then(calm)
        }
    }
    function tick(now) {
        frame = requestAnimationFrame(tick)
        const real = before ? (now - before) / 1000 : 0
        // Until it shows, the living camp waits exactly as the first picture has it. Without WebGL it never does, and only the fire burns
        const step = alive || stage === null ? Math.min(0.25, real) : 0
        before = now
        time += step
        // On the same clock as the wood that flies, or a slow device could never fill the fire
        burn(step)
        const logs = fly(step)
        moveCamera(step)
        placeStanding()
        roar.step(step)
        shown.heat += (fuel.share - shown.heat) * (1 - Math.exp(-step * 2.4))
        // The sky waits until the hole has had its moment
        const age = Math.max(0, (now - finishedAt) / 1000)
        if (age > 0.65) shown.dawn += (dawnGoal() - shown.dawn) * (1 - Math.exp(-step * 1.5))
        const shine = Math.max(0, Math.min(age / 0.4, 1, (1.9 - age) / 1.2))
        // The hungrier the hole, the faster its disk turns and its inside falls in
        // What the water brings makes it faster still
        shown.speed +=
            (1 + 3.2 * shown.heat + 7 * shine + 1.6 * (stage?.pull ?? 0) - shown.speed) * (1 - Math.exp(-step * 1.6))
        shown.turn += step * shown.speed * 0.075
        shown.down = (shown.down + step * (0.17 + 0.05 * (shown.speed - 1))) % 4096
        show()
        paint(time - drawnAt, logs, shine)
        drawnAt = time
        // Frames that keep coming late mean the picture is too much for this device
        // A single long one is only a hitch
        slow += ((step > 0.045 ? 1 : 0) - slow) * Math.min(0.15, real * 1.5)
        if (slow > 0.6 && stage?.coarser()) slow = 0
    }
    /** The same camp where nothing may move. What the fire does still counts, and is simply there */
    function rest() {
        thrown = []
        returning = []
        camera.at = [0, 0]
        camera.now = [0, 0]
        camera.look = 0
        camera.lag = 0
        for (const { words } of STANDING) if (words) Object.assign(words, { goal: [0, 0], off: [0, 0] })
        placeStanding()
        roar.settle()
        sparks.keep(fuel.count, false)
        stacked = ALL - fuel.count
        if (fuel.count === ALL) finish()
        Object.assign(shown, { heat: fuel.share, dawn: dawnGoal(), turn: 0, down: 0.3 })
        while (burning.length < fuel.count) burning.push({ ...nextPlace(burning), age: 60, gone: 0 })
        show()
        paint(0, smoulder(0), 0)
    }

    /** Runs while the camp is on screen. In Still the fire only burns down, a little every second */
    let clock = 0
    let since = performance.now()
    /** Opening a canvas holds the page up for a moment. One after the other, with a breath between them, nobody feels it */
    let opening = false
    async function openStage() {
        if (opening) return
        opening = true
        const canvases = [find(".stage-back"), find(".stage-front")]
        for (const [i, canvas] of canvases.entries()) {
            await breath()
            if (!surfaceOf(canvas, i === 1)) break
        }
        await breath()
        stage = createStage(
            canvases,
            () => layout,
            () => frame || rest(),
            () => camp.classList.remove("painted", "alive"),
            settled,
        )
        // Without WebGL there is nothing to wait for
        if (!stage) calm()
        follow()
    }
    function follow() {
        const here = visible && !document.hidden
        const moves = here && !isStill()
        if (here && stage === undefined) openStage()
        if (moves !== Boolean(frame)) {
            cancelAnimationFrame(frame)
            if (moves) wake((performance.now() - since) / 1000)
            frame = moves ? requestAnimationFrame(tick) : 0
            before = 0
            since = performance.now()
            // Somebody who already holds the fire as the camp begins to move goes on feeding it
            if (!moves) letGo()
        }
        clearInterval(clock)
        // Away from the screen all of it waits as it is, also a piece of wood in the air
        if (moves || asleep()) return
        rest()
        if (here)
            clock = setInterval(() => {
                burn((performance.now() - since) / 1000)
                since = performance.now()
                if (fuel.share > 0 || shown.heat > 0) rest()
            }, 1000)
    }
    const asleep = () => alive && !isStill() && !(visible && !document.hidden)
    /** The time away counts for the fire. After a longer one the stack is simply there again, or all its wood would come flying at once */
    function wake(away) {
        burn(away)
        if (away < 2) return
        returning = []
        burning = burning.slice(burning.length - Math.min(burning.length, Math.ceil(fuel.level)))
        stacked = ALL - fuel.count - thrown.length
    }
    function measure() {
        for (const { element } of STANDING) element.style.transform = ""
        layout = measureLayout()
        stage?.measure()
        if (frame || asleep()) placeStanding()
        else rest()
    }

    // ---------- feeding the fire: a press throws a piece, holding keeps them coming ----------
    let holding = 0
    let touching = 0
    function letGo() {
        clearInterval(holding)
        clearTimeout(touching)
        holding = touching = 0
    }
    function push() {
        if (frame) return throwWood()
        if (fuel.count === ALL) return
        calm()
        fuel.feed()
        since = performance.now()
        if (fuel.count < ALL) told.textContent = `${fuel.count} of ${ALL} sparks circle the black hole`
        rest()
    }
    function feed() {
        letGo()
        holding = setInterval(push, 260)
        push()
    }
    // The stack is the button, and a press on the flames does the same
    fire.disabled = false
    for (const place of [fire, find(".flames")]) {
        place.addEventListener("pointerdown", (event) => {
            if (event.button || !event.isPrimary) return
            letGo()
            // A finger that lands here may only want to scroll on, which the browser reports a moment later
            if (event.pointerType === "touch") touching = setTimeout(feed, 150)
            else feed()
        })
        place.addEventListener("pointerup", () => {
            const tapped = touching && !holding
            letGo()
            if (tapped) push()
        })
        for (const end of ["pointercancel", "pointerleave", "blur"]) place.addEventListener(end, letGo)
        // A long press would open the browser's menu
        place.addEventListener("contextmenu", (event) => event.preventDefault())
    }
    addEventListener("blur", letGo)
    // Keyboards and screen readers click without a pointer
    fire.addEventListener("click", (event) => event.detail === 0 && push())

    // ---------- Motion and Still ----------
    const motion = find("#motion")
    function tell() {
        motion.setAttribute("aria-checked", String(!isStill()))
        follow()
    }
    motion.addEventListener("click", () => {
        root.toggleAttribute("data-still")
        kept.write("motion", isStill() ? "off" : "on")
        tell()
    })
    // The device's own setting counts until a visitor has used the switch
    matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", ({ matches }) => {
        if (kept.read("motion")) return
        root.toggleAttribute("data-still", matches)
        tell()
    })

    new ResizeObserver(measure).observe(camp)
    new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting
        follow()
    }).observe(camp)
    document.addEventListener("visibilitychange", follow)
    // A fold can change where everything stands without changing the size of the page
    for (const fold of ["horizontal", "vertical"])
        matchMedia(`(${fold}-viewport-segments: 2)`).addEventListener("change", () => requestAnimationFrame(measure))
    // The camp lives once the two at the fire are drawn in its light
    const figures = camp.querySelectorAll(".robot, .fx-conductor")
    const dress = () => {
        if (dressed) return
        dressed = true
        if (!frame && stage) rest()
    }
    camp.addEventListener("drawn", () => [...figures].every((one) => one.matches("[data-drawn]")) && dress())
    // Something that is missing should not keep the rest from living
    setTimeout(dress, 12_000)
    for (const place of document.querySelectorAll("[data-conductor]")) mountFluxerlyMascot(place)
    for (const robot of camp.querySelectorAll("[data-robot]")) mountRobot(robot, spring, motionFor)
    measure()
    tell()
    breath().then(() => mountToys())
    settled.then(breath).then(mountPlaces)
}
