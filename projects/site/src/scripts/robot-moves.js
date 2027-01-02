// One clock for the little wind-up robot. He looks first, turns his head, then shifts his weight
const clamp = (x, min, max) => Math.min(max, Math.max(min, x))
const ease = (x) => {
    const t = clamp(x, 0, 1)
    return t * t * (3 - 2 * t)
}
const beat = (t, start, end, rise, fall) => ease((t - start) / rise) * ease((end - t) / fall)
const turn = (degrees) => `rotate(${degrees.toFixed(3)}deg)`
const offset = (x, y) => `translate(${x.toFixed(3)}%, ${y.toFixed(3)}%)`

export function createRobot(spring, motionFor, random = Math.random) {
    const { motion: winding } = motionFor("wind")
    const { motion: light, pose: glow } = motionFor("light")
    const bounce = spring(11, 0.24, { forward: true })
    const greeting = spring(5.2, 1, { forward: true, kick: 2.4 })
    const wrist = spring(19, 0.15)
    const pupilsX = spring(38, 0.88)
    const pupilsY = spring(36, 0.9)
    const head = spring(12, 0.78)
    const body = spring(8, 0.91)
    const elbow = spring(16, 0.72)
    const mast = spring(15, 0.51)
    const star = spring(20, 0.42)
    const heat = spring(7, 1)
    const startle = spring(16, 0.51, { forward: true, kick: 1.15 })
    const lids = spring(28, 0.82, { forward: true, kick: 1.85 })
    let fuel = 0
    let golden = 0
    let fresh = false
    let time = 0
    let heatAt = 2.2
    let glanceAt = 5.3
    let glance = 0
    let blinkAt = 1.5
    let double = false
    let adjustAt = 8.3
    let turns = 0
    let watchUntil = 0
    let watchX = 0
    let watchY = 0
    let ignited = false

    return {
        tend(amount) {
            fuel = clamp(amount, 0, 1)
        },
        wood() {
            lids.push()
            startle.push()
        },
        watch(x, y) {
            watchUntil = time + 1.5
            const reach = Math.max(1, Math.hypot(x, y))
            watchX = x / reach
            watchY = y / reach
        },
        lookUp(on) {
            ignited = on
        },
        press() {
            for (const joint of [winding, light, bounce, greeting, wrist]) joint.push()
        },
        step(seconds) {
            time += seconds
            if (time > heatAt + 3.3) {
                // Change marshmallows only after he has checked the other side
                fresh = golden > 0.72
                turns++
                heatAt = time + 3.4 + random() * 4
            }
            if (time > glanceAt + 1.6) {
                glance = 1 - glance
                glanceAt = time + 4 + random() * 5
            }
            if (time > blinkAt + 0.18) {
                const again = !double && random() < 0.25
                blinkAt = time + (again ? 0.115 : 2.35 + random() * 3.3)
                double = again
            }
            if (time > adjustAt + 1.2) adjustAt = time + 7 + random() * 6
            for (const joint of [winding, light, bounce, greeting, wrist, startle, lids]) joint.step(seconds)
            heat.step(seconds, fuel)
            const warm = heat.position
            const recoil = Math.tanh(startle.position)
            const blink = Math.max(beat(time, blinkAt, blinkAt + 0.18, 0.06, 0.1), ease(lids.position))
            const hot = time - heatAt
            const inspect = beat(hot, 0.08, 2.2, 0.65, 0.65)
            const content = beat(hot, 1.85, 3.2, 0.47, 0.7)
            const lift = beat(hot, 0, 2.88, 0.28, 1.15)
            const adjust = beat(time - adjustAt, 0, 1.2, 0.32, 0.66)

            const cooking = (0.046 + 0.145 * warm) * (1 - 0.55 * lift)
            golden = clamp(golden + (fresh ? -1.32 : cooking) * seconds, 0, 1)
            if (!golden) fresh = false
            // The escapement advances by one tooth and rests. Winding adds whole turns on top
            const clock = time / 0.51
            const tooth = Math.floor(clock) + ease((clock % 1) * 4)
            const angle = tooth / 32 + winding.position
            const drive = (time + winding.position * 0.29 + (tooth - clock) * 0.04) * Math.PI * 2
            const shift = Math.sin(drive / 6.42 + 0.6)
            const breath = Math.sin(drive / 3.76)
            const greet = Math.tanh(1.3 * greeting.position)
            const settle = Math.tanh(bounce.position)
            const wave = Math.tanh(wrist.position)
            const raised = ignited ? 1 : 0

            // Let him watch the marshmallow first. Visitors can catch his eye between turns
            let x = -0.75
            let y = 0.58 - lift * 0.27 - 0.21 * warm
            if (time > glanceAt && !inspect && time < glanceAt + 1.6) {
                x = glance ? 0.15 : -1
                y = glance ? -0.05 : -0.17
            }
            if (time < watchUntil || greet > 0.18) {
                x = time < watchUntil ? watchX : 0
                y = time < watchUntil ? watchY : -0.15
            }
            if (ignited) {
                x = -0.6
                y = -1
            }
            pupilsX.step(seconds, x)
            pupilsY.step(seconds, y)
            const gazeX = clamp(pupilsX.position, -1, 1)
            const gazeY = clamp(pupilsY.position, -1, 1)
            // The short neck still has to meet the collar when several logs land together
            const tilt = -7 * gazeY - 1.8 * gazeX - 2.3 * inspect + 2.8 * content + 4.1 * greet
            head.step(seconds, clamp(tilt + 1.9 * warm + 7 * recoil, -6, 8))
            const lean = -0.75 + 2.8 * warm + 3.6 * recoil - 1.45 * inspect + 1.3 * content
            body.step(seconds, clamp(lean + 0.16 * head.position + 0.98 * shift, -3.1, 3.1))
            const away = 8.5 * warm + 10 * recoil + 16 * raised + 3.5 * greet
            elbow.step(seconds, Math.min(20, 12 * lift + away) - 1.1 * breath)
            mast.step(seconds, -0.4 * head.position - 1.4 * head.speed - 3 * settle)
            star.step(seconds, mast.position + 4 * mast.speed - 2.6 * wave)

            const sway = 0.65 * shift + 0.4 * body.position + 0.8 * recoil
            // Fold and extend his legs instead of stretching the metal of his head
            const dip = 2.8 * Math.max(0, settle) + 0.95 * Math.min(0, settle) + 0.32 * breath
            const hop = 15 * Math.min(0, settle)
            // He begins as the first picture has him, and moves into his pose from there
            const awake = ease(time / 1.4)
            const turnBy = (degrees) => turn(awake * degrees)
            const offsetBy = (right, down) => offset(awake * right, awake * down)
            const scaleTo = (size) => `scaleY(${(1 + awake * (size - 1)).toFixed(3)})`
            const open = (0.96 + 0.13 * warm + 0.05 * greet) * (1 - 0.89 * blink)
            const eyes = `${offsetBy(30 * gazeX, 15 * gazeY + 3 * gazeX)} ${turnBy(8 * blink)} ${scaleTo(open)}`
            const reach = elbow.position
            // All the way round, so that the toasted side faces the fire again
            const roll = 360 * (turns + ease((hot - 0.75) / 0.95))
            const rollTo = (degrees) => `rotate(14.6deg) rotateX(${degrees.toFixed(2)}deg) rotate(-14.6deg)`
            return {
                glow: glow(),
                golden,
                // How far the key has come in half a turn, after which it looks the same again
                key: (angle * 2) % 1,
                side: ease((Math.abs(Math.sin((roll * Math.PI) / 180)) - 0.54) / 0.36),
                joints: {
                    hop: offsetBy(0, hop),
                    leftLeg: `${offsetBy(sway * 3, -2.4 * body.position)} ${turnBy(-3 * shift + 2 * dip)} ${scaleTo(1 - dip * 0.09)}`,
                    rightLeg: `${offsetBy(sway * 3, 2.4 * body.position)} ${turnBy(-3 * shift - 2 * dip)} ${scaleTo(1 - dip * 0.08)}`,
                    hips: offsetBy(sway, dip),
                    chest: turnBy(body.position),
                    neck: offsetBy(0, -0.31 * breath + 0.24 * settle),
                    head: turnBy(head.position),
                    // What his glass mirrors slides against the turn of his head
                    mirror: offsetBy(clamp(-0.4 * head.position, -3, 3), 0),
                    leftEye: eyes,
                    rightEye: eyes,
                    mast: turnBy(mast.position),
                    star: turnBy(star.position),
                    reach: turnBy(0.31 * reach - body.position),
                    elbow: turnBy(0.35 * reach),
                    grip: turnBy(0.34 * reach + 1.2 * content),
                    // The drawing runs diagonally. Turn about the stick, not the picture's edge
                    stick: rollTo(roll),
                    side: rollTo(roll - 90),
                    balance: turnBy(-body.position - 1.3 * shift - 4.5 * adjust - 15 * greet),
                    wave: turnBy(-52 * greet + 13 * wave - 7 * adjust - 5 * recoil),
                    wrist: turnBy(13 * adjust + 24 * wave - 12 * greet + 1.4 * breath),
                },
            }
        },
    }
}
