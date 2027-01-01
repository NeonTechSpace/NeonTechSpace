// Draws the painted camp. src/scene.json lists its pictures from back to front, all on one artboard of 3840 x 2160, and this lays them over
// each other as the painting does and moves them with one camera, so that nothing can slide on the ground it stands on.
// The living figures stand between two canvases: everything behind them is on the first, everything in front of them on the second
import camp from "../packs/camp.pack?url"
import light from "../packs/light.pack?url"
import sharp from "../packs/sharp.pack?url"
import scene from "../scene.json"
import { clamp } from "./light.js"
import { unpack } from "./pack.js"

// The artboard: the line of the horizon and the middle of the fire, from which every distance counts
export const HORIZON = 1050
export const MIDDLE = 1912
// Where the flames stand, and the black hole: its middle, the width of the pictures of its disk and its ball, how flat that is seen and how far it leans
const FOOT = [1912, 1496]
export const HOLE = { x: 1912, y: 672, wide: 2194, ball: 578, flat: 0.245, lean: (-11 * Math.PI) / 180 }

const PICTURE_VERTEX = `#version 300 es
uniform mat3 uPlace;  // From the artboard to the screen
uniform vec4 uBox;    // Where the picture lies on the artboard: left, top, width and height
uniform vec4 uRoom;   // How much further it goes on to the left, the top, the right and the bottom
out vec2 at;
void main(){
  vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1);
  vec2 p=mix(uBox.xy-uRoom.xy,uBox.xy+uBox.zw+uRoom.zw,corner);
  at=(p-uBox.xy)/uBox.zw;
  gl_Position=vec4((uPlace*vec3(p,1.)).xy,0,1);
}`

const PICTURE = `#version 300 es
precision highp float;
uniform sampler2D uPicture;
uniform float uStrength;
uniform float uHue;    // How far the colors are turned
uniform int uKind;     // 1: light on a clear canvas, 2: shade on a clear canvas
uniform float uDawn;   // For the sky alone: how much the hole lights it up
uniform vec3 uHole;    // The middle of the hole in this picture, and how many times as wide as high the picture is
in vec2 at;
out vec4 color;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
// The lit sky is cut into broad triangles like everything painted in this house, and light falls on each a little differently
float facet(vec2 p){vec2 s=p+(p.x+p.y)*.36603;vec2 i=floor(s),f=fract(s);return hash(i*1.7+(f.x>f.y?.31:.77));}
float strand(vec2 p,float at,float wide,float phase,float time){
  float sway=sin(p.x*1.6+phase+time*.05)*.075+sin(p.x*3.7-phase*1.7-time*.08)*.028;
  float d=(p.y-at-p.x*.16-sway)/wide;return exp(-d*d*(d>0.?.55:2.6))+.9*exp(-d*d*95.);
}
uniform float uTime;
uniform bool uGoesOn;  // The ground goes on below the painting with its last stretch, or the place of the fire would come again
uniform bool uEnds;    // Light and shadow end below the painting, where only the dark ground goes on
void main(){
  vec2 from=uEnds?vec2(at.x,min(at.y,.998)):at;
  if(uGoesOn&&at.y>1.)from.y=1.-.24*(1.-abs(fract((at.y-1.)/.48)*2.-1.));
  vec4 c=texture(uPicture,from);
  if(uEnds)c*=smoothstep(1.5,1.,at.y);
  if(uHue!=0.){
    vec3 k=vec3(.57735);float s=sin(uHue),o=cos(uHue);
    c.rgb=clamp(c.rgb*o+cross(k,c.rgb)*s+k*dot(k,c.rgb)*(1.-o),0.,c.a);
  }
  if(uDawn>0.){
    vec2 p=vec2((at.x-uHole.x)*uHole.z,clamp(at.y,0.,1.));
    float cut=facet(p*4.4)*.6+facet(p*8.1+3.1)*.4;
    vec3 d=mix(vec3(.085,.075,.36),vec3(.31,.14,.70),smoothstep(0.,.42,p.y));
    d=mix(d,vec3(.80,.27,.72),smoothstep(.34,.80,p.y));d=mix(d,vec3(1.,.60,.47),smoothstep(.72,1.,p.y));
    d*=.84+.30*cut;
    d+=mix(vec3(.16,.72,.95),vec3(.95,.32,.80),smoothstep(-.9,.9,p.x))*strand(p,.34,.15,.7,uTime)*.34;
    d+=mix(vec3(.55,.30,1.),vec3(.25,.75,1.),smoothstep(-.4,1.,p.x))*strand(p,.60,.10,2.9,uTime)*.24;
    d+=vec3(.95,.50,.42)*exp(-length((p-vec2(0.,uHole.y))*vec2(1.5,2.6))*3.2)*.5;
    // The painted clouds and stars stay in it
    float night=dot(c.rgb,vec3(.3,.5,.2));
    c.rgb=mix(c.rgb,d*(.74+1.1*night)+c.rgb*.34,uDawn);
  }
  c*=uStrength;
  // The second canvas is clear, so light and shade can't count with what lies under it. This comes very close
  if(uKind==1)c.a=dot(c.rgb,vec3(.3,.5,.2));
  if(uKind==2)c=vec4(vec3(0.),c.a-dot(c.rgb,vec3(.3,.5,.2)));
  color=c;
}`

const DISK = `#version 300 es
precision highp float;
uniform sampler2D uPicture;
uniform float uStrength; // How strongly it shines
uniform float uTurn;
uniform int uHalf;       // 1: the half behind the ball, 2: the half in front
in vec2 at;
out vec4 color;
void main(){
  // It is painted from straight above. Turned first, then seen flat and leaning
  vec2 p=(at-.5)*2.*vec2(1.,${(0.42).toFixed(2)});
  float s=${Math.sin(HOLE.lean).toFixed(5)},o=${Math.cos(HOLE.lean).toFixed(5)};
  p=vec2(p.x*o+p.y*s,(p.y*o-p.x*s)/${HOLE.flat});
  float half_=fwidth(p.y);
  float side=uHalf==1?smoothstep(half_,0.,p.y):smoothstep(-half_,0.,p.y);
  float r=length(p);
  float S=sin(uTurn),O=cos(uTurn);
  vec2 q=vec2(p.x*O+p.y*S,p.y*O-p.x*S)*.5+.5;
  vec4 c=textureGrad(uPicture,q,dFdx(q),dFdy(q)*.55)*step(r,1.)*side;
  // Its own light lies in the disk, so that the ball stays dark
  vec3 glow=mix(mix(vec3(.88,.99,1.),vec3(.34,.86,1.),smoothstep(.27,.46,r)),mix(vec3(.60,.40,1.),vec3(1.,.46,.86),smoothstep(.72,1.,r)),smoothstep(.42,.74,r));
  glow*=smoothstep(.24,.29,r)*c.a*uStrength;
  color=vec4(c.rgb+glow*(1.-c.rgb),c.a);
}`

const INSIDE = `#version 300 es
precision highp float;
uniform sampler2D uPicture;
uniform float uDown; // How far everything in it has fallen in
in vec2 at;
out vec4 color;
void main(){
  // The dark of the painted ball stands a little to the right in it. The same night as in the box of NeonFlux, see flux/box.js there
  vec2 ball=(at-.5)*2.,p=(ball-vec2(.07,0.))/.74;
  float from=length(p);vec3 night=vec3(0);
  // It winds itself inward, the faster the nearer to the middle. Two pictures of that take turns, so it never ends
  for(int i=0;i<2;i++){
    float f=fract(uDown+float(i)*.5),wind=(f-.5)*(1.1+2.6*(1.-min(from,1.)));
    vec2 q=mat2(cos(wind),sin(wind),-sin(wind),cos(wind))*p*.86*exp(1.1*(f-.5));
    night+=textureLod(uPicture,q*.488/max(1.,length(q)*1.02)+.5,0.).rgb*(1.-abs(2.*f-1.));
  }
  night*=mix(.35,1.55,smoothstep(.02,.42,from))*mix(1.,.5,smoothstep(.55,1.,from));
  float there=smoothstep(.80,.76,length(ball-vec2(0.,-.02)));
  color=vec4(night*there,there);
}`

const SPARK_VERTEX = `#version 300 es
layout(location=0)in vec4 aSpark; // Where it is on the screen, its size in pixels and how bright it is
layout(location=1)in vec3 aColor;
out vec4 tint;
void main(){gl_Position=vec4(aSpark.xy,0,1);gl_PointSize=aSpark.z;tint=vec4(aColor,aSpark.w);}`
const SPARK = `#version 300 es
precision highp float;
in vec4 tint;
out vec4 color;
void main(){
  float r=length(gl_PointCoord-.5)*2.;
  float core=smoothstep(.30,.10,r),halo=exp(-r*r*7.)*smoothstep(1.,.7,r);
  vec3 c=(mix(tint.rgb,vec3(1),.72)*core+tint.rgb*halo*.75)*tint.a;
  color=vec4(c,0);
}`

const link = (gl, vertex, fragment) => {
    const program = gl.createProgram()
    const shaders = [
        [gl.VERTEX_SHADER, vertex],
        [gl.FRAGMENT_SHADER, fragment],
    ].map(([type, source]) => {
        const shader = gl.createShader(type)
        gl.shaderSource(shader, source)
        gl.compileShader(shader)
        gl.attachShader(program, shader)
        return shader
    })
    gl.linkProgram(program)
    const places = {}
    return {
        /** Resolves once the driver has built it. Asking earlier would hold the page up */
        async built() {
            const parallel = gl.getExtension("KHR_parallel_shader_compile")
            while (parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR))
                await new Promise((next) => setTimeout(next, 8))
            if (!gl.getProgramParameter(program, gl.LINK_STATUS))
                throw new Error(shaders.map((shader) => gl.getShaderInfoLog(shader)).join(" "))
        },
        use: () => gl.useProgram(program),
        u: (name) => (places[name] ??= gl.getUniformLocation(program, name)),
    }
}

/** One canvas with its pictures */
function createSheet(canvas, clear) {
    const gl = canvas.getContext("webgl2", {
        alpha: clear,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "high-performance",
    })
    if (!gl) return null
    const picture = link(gl, PICTURE_VERTEX, PICTURE)
    const spark = link(gl, SPARK_VERTEX, SPARK)
    const disk = clear ? null : link(gl, PICTURE_VERTEX, DISK)
    const inside = clear ? null : link(gl, PICTURE_VERTEX, INSIDE)
    const buffer = gl.createBuffer()
    const plain = gl.createVertexArray()
    const points = gl.createVertexArray()
    gl.bindVertexArray(points)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16)
    gl.enable(gl.BLEND)
    const textures = new Map()
    const over = {
        // All colors carry their alpha already
        normal: () => gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA),
        screen: () => gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ONE, gl.ONE_MINUS_SRC_ALPHA),
        multiply: () =>
            clear
                ? gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
                : gl.blendFuncSeparate(gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE),
    }

    return {
        gl,
        canvas,
        built: () => Promise.all([picture, spark, disk, inside].map((program) => program?.built())),
        add(name, source) {
            // A finer picture takes the place of the first one
            gl.deleteTexture(textures.get(name) ?? null)
            const texture = gl.createTexture()
            gl.bindTexture(gl.TEXTURE_2D, texture)
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
            gl.generateMipmap(gl.TEXTURE_2D)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
            // The far view goes on beyond the painting, mirrored at its edges
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, name === "disk" ? gl.CLAMP_TO_EDGE : gl.MIRRORED_REPEAT)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, name === "disk" ? gl.CLAMP_TO_EDGE : gl.MIRRORED_REPEAT)
            textures.set(name, texture)
        },
        begin(width, height) {
            if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height })
            gl.viewport(0, 0, width, height)
            gl.bindVertexArray(plain)
            if (!clear) return
            gl.clearColor(0, 0, 0, 0)
            gl.clear(gl.COLOR_BUFFER_BIT)
        },
        /** Lays one picture on the canvas. `place` takes artboard pixels to the screen, as nine numbers, column by column */
        lay(
            name,
            { place, box, room = NO_ROOM, blend = "normal", strength = 1, hue = 0, dawn = 0, time = 0, ends = false },
        ) {
            if (strength <= 0.003 || !textures.has(name)) return
            picture.use()
            over[blend]()
            gl.bindTexture(gl.TEXTURE_2D, textures.get(name))
            gl.uniformMatrix3fv(picture.u("uPlace"), false, place)
            gl.uniform4fv(picture.u("uBox"), box)
            gl.uniform4fv(picture.u("uRoom"), room)
            gl.uniform1f(picture.u("uStrength"), strength)
            gl.uniform1i(picture.u("uEnds"), Number(ends))
            gl.uniform1i(picture.u("uGoesOn"), Number(name === "ground"))
            gl.uniform1f(picture.u("uHue"), hue)
            gl.uniform1f(picture.u("uDawn"), dawn)
            gl.uniform1i(picture.u("uKind"), clear ? (blend === "screen" ? 1 : blend === "multiply" ? 2 : 0) : 0)
            if (dawn) {
                gl.uniform1f(picture.u("uTime"), time)
                gl.uniform3f(
                    picture.u("uHole"),
                    (HOLE.x - box[0]) / box[2],
                    (HOLE.y - box[1]) / box[3],
                    box[2] / box[3],
                )
            }
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        },
        disk(place, half, turn, strength) {
            disk.use()
            over.normal()
            gl.bindTexture(gl.TEXTURE_2D, textures.get("disk"))
            const high = HOLE.wide * 0.42
            gl.uniformMatrix3fv(disk.u("uPlace"), false, place)
            gl.uniform4f(disk.u("uBox"), HOLE.x - HOLE.wide / 2, HOLE.y - high / 2, HOLE.wide, high)
            gl.uniform4fv(disk.u("uRoom"), NO_ROOM)
            gl.uniform1i(disk.u("uHalf"), half)
            gl.uniform1f(disk.u("uTurn"), turn)
            gl.uniform1f(disk.u("uStrength"), strength)
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        },
        inside(place, down) {
            inside.use()
            over.normal()
            gl.bindTexture(gl.TEXTURE_2D, textures.get("inside"))
            gl.uniformMatrix3fv(inside.u("uPlace"), false, place)
            gl.uniform4f(inside.u("uBox"), HOLE.x - HOLE.ball / 2, HOLE.y - HOLE.ball / 2, HOLE.ball, HOLE.ball)
            gl.uniform4fv(inside.u("uRoom"), NO_ROOM)
            gl.uniform1f(inside.u("uDown"), down)
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        },
        /** Sparks as seven numbers each: where, how large, how bright and the color */
        sparks(numbers) {
            if (!numbers.length) return
            spark.use()
            over.screen()
            gl.bindVertexArray(points)
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(numbers), gl.DYNAMIC_DRAW)
            gl.drawArrays(gl.POINTS, 0, numbers.length / 7)
            gl.bindVertexArray(plain)
        },
    }
}
const NO_ROOM = [0, 0, 0, 0]

// ---------- what never changes about the pictures ----------
const [TOP, BOTTOM] = [-55, 2212]
const layers = scene.layers.map((layer) => {
    const { group } = layer
    const [x, y, w, h] = layer.box
    const whole = x <= -80 && x + w >= 3900
    const bottom = y + h >= BOTTOM - 20 && !group.startsWith("leaves")
    return {
        ...layer,
        // What fills the painting from side to side goes on beyond it, since screens have other shapes than the artboard
        room: [whole ? 4000 : 0, whole && y <= TOP ? 3000 : 0, whole ? 4000 : 0, bottom ? 3000 : 0],
        wood: layer.wood ?? 0,
        flame: Number(/^flame-(\d)$/.exec(layer.role)?.[1] ?? 0),
        embers: layer.id.startsWith("embers-far") || layer.id.startsWith("embers-near"),
        steam: /^(steam|smoke)/.test(layer.id),
    }
})
const EXTRA = { back: ["disk", "hole-empty", "hole-rim", "inside", "log", "log-burnt"], front: ["log"] }

const multiply = (a, b) => [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
]
/** Turned and sized around a point */
const around = ([x, y], [a, b, c, d]) => [a, b, c, d, x - a * x - c * y, y - b * x - d * y]
const turned = (angle, sizeX = 1, sizeY = sizeX) => [
    Math.cos(angle) * sizeX,
    Math.sin(angle) * sizeX,
    -Math.sin(angle) * sizeY,
    Math.cos(angle) * sizeY,
]

/** What stands at a place in the camp, in units of its own space, is seen here on the artboard: x, y, its size and how far the camera
 *  moves it */
export function seen(x, y, z) {
    const size = 1900 / z
    return [1920 + x * size, HORIZON + (543 - y) * size, size, 543 * size]
}

/**
 * Starts the camp on its two canvases. Returns null where WebGL2 is missing.
 * `layout()` tells how the painting lies on the screen now, in CSS pixels: `{ width, height, x, y, unit, groups }`, with the place of the fire's
 * middle and the horizon, the size of one artboard pixel, and for every group of things `[size, right, down]`, where it stands on this screen
 */
export function createStage(canvases, layout, onReady, onLost) {
    const back = createSheet(canvases[0], false)
    const front = back && createSheet(canvases[1], true)
    if (!front) return null
    let ready = false
    let lost = false
    let detail = 1
    let now = layout()
    for (const canvas of canvases)
        canvas.addEventListener("webglcontextlost", () => {
            lost = true
            onLost()
        })

    /** Puts every picture of a pack on the canvases that show it, as they come in */
    const sheets = new Map()
    for (const { id, front: near } of layers) sheets.set(id, [near ? front : back])
    for (const id of EXTRA.back) sheets.set(id, [back])
    for (const id of EXTRA.front) sheets.set(id, [...(sheets.get(id) ?? []), front])
    const bring = async (pack) => {
        const pictures = []
        await unpack(pack, (id, file) =>
            pictures.push([id, createImageBitmap(file, { premultiplyAlpha: "premultiply" })]),
        )
        let since = performance.now()
        for (const [id, opening] of pictures) {
            const picture = await opening
            if (lost) return
            for (const sheet of sheets.get(id) ?? []) sheet.add(id, picture)
            picture.close()
            // The page stays quick while the pictures go to the graphics chip
            if (performance.now() - since < 7) continue
            await new Promise((next) => setTimeout(next))
            since = performance.now()
        }
    }
    const load = async () => {
        await Promise.all([bring(camp), back.built(), front.built()])
        if (lost) return
        ready = true
        onReady()
        // What only a fed fire shows, and finer pictures where the screen has the pixels for them
        await bring(light)
        if (now.unit * Math.min(devicePixelRatio || 1, 2) > 0.6) await bring(sharp)
        if (!lost) onReady()
    }
    load().catch((error) => console.error(error.message))

    return {
        get ready() {
            return ready && !lost
        },
        measure() {
            now = layout()
        },
        /** Fewer pixels for weak graphics */
        coarser() {
            if (detail <= 0.4) return false
            detail = Math.max(0.4, detail * 0.8)
            return true
        },
        /**
         * Draws one frame. `camera` is how far the camera is moved, `heat` how strongly the fire burns, 0 to 3, `flicker` its restlessness,
         * `dawn` how much the hole lights the sky, `left` how many pieces of wood lie in the stack, `lift` and `wiggle` what its top piece does,
         * and `logs` those that are in the air or burn. `sparks` and `orbits` are glowing points
         */
        draw({
            time,
            moving,
            camera: [k, u],
            heat,
            flicker,
            hue,
            dawn,
            left,
            lift,
            wiggle,
            turn,
            down,
            shine,
            logs,
            sparks,
            orbits,
        }) {
            if (!ready || lost) return false
            const { width, height, x: middle, y: horizon, unit, groups } = now
            const wanted = Math.min(devicePixelRatio || 1, 2) * detail
            const scale = Math.min(wanted, Math.sqrt(5_200_000 / (width * height)))
            const [wide, high] = [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))]
            for (const sheet of [back, front]) sheet.begin(wide, high)

            /** From the artboard to the canvas, for a thing of this group */
            const screenOf = (group) => {
                const [size, right, low] = groups[group]
                const s = size * unit
                return [s, 0, 0, s, middle + (right - MIDDLE * size) * unit, horizon + (low - HORIZON * size) * unit]
            }
            const clip = [2 / width, 0, 0, -2 / height, -1, 1]
            const placeOf = (group, inner) => {
                const m = multiply(clip, multiply(screenOf(group), inner))
                return [m[0], m[1], 0, m[2], m[3], 0, m[4], m[5], 1]
            }
            const moved = ([A, B, C], addX = 0, addY = 0) => [
                1 + k * A,
                u * A,
                k * B,
                1 + u * B,
                k * C + addX,
                u * C + addY,
            ]
            const pointOf = (group, x, y, far) => {
                const m = screenOf(group)
                return [m[0] * (x + k * far) + m[4], m[3] * (y + u * far) + m[5], m[0]]
            }
            const seconds = time

            const layLog = (log, sheet) => {
                const {
                    at: [x, y, size, far],
                    from,
                    to,
                    share,
                    angle,
                    burnt = 0,
                    gone = 0,
                    grow = 1,
                } = log
                const a = pointOf(from, x, y, far)
                const b = pointOf(to, x, y, far)
                const mid = a.map((part, i) => part + (b[i] - part) * share)
                const s = size * grow * mid[2]
                const inner = [
                    Math.cos(angle) * s,
                    Math.sin(angle) * s,
                    -Math.sin(angle) * s,
                    Math.cos(angle) * s,
                    mid[0],
                    mid[1],
                ]
                const m = multiply(clip, inner)
                const place = [m[0], m[1], 0, m[2], m[3], 0, m[4], m[5], 1]
                const box = [-220, -73, 460, 300]
                sheet.lay("log", { place, box, strength: (1 - burnt) * (1 - gone) })
                if (burnt && sheet === back)
                    sheet.lay("log-burnt", { place, box, strength: Math.min(1, burnt * 1.6) * (1 - gone) })
            }

            const SKY_MOVES = [0, 0, 10.4]
            for (const layer of layers) {
                const { id, group, box, blend, opacity, g, role, room, depth = 0 } = layer
                const sheet = layer.front ? front : back
                if (id === "cyan-light-of-the-disk") {
                    // The hole lies between the air around it and its own light
                    const place = placeOf("hole", moved(SKY_MOVES))
                    const ball = [HOLE.x - HOLE.ball / 2, HOLE.y - HOLE.ball / 2, HOLE.ball, HOLE.ball]
                    const light = 0.1 + 0.5 * Math.min(1, heat / 2.6) + 0.5 * shine
                    sheet.disk(place, 1, turn, light)
                    sheet.lay("hole-empty", { place, box: ball })
                    sheet.inside(place, down)
                    sheet.lay("hole-rim", { place, box: ball })
                    sheet.disk(place, 2, turn, light)
                    sheet.sparks(
                        orbits.flatMap(({ x, y, size, bright, color }) => {
                            const [X, Y, s] = pointOf("hole", HOLE.x + x * HOLE.wide, HOLE.y + y * HOLE.wide, 10.4)
                            return [(X / width) * 2 - 1, 1 - (Y / height) * 2, size * s * scale, bright, ...color]
                        }),
                    )
                }
                if (id === "stones-in-front-of-the-fire-left") for (const log of logs) if (log.inside) layLog(log, back)
                // Wood that is in the air passes in front of the bench and the stack
                if (id === "leaves-on-the-left") for (const log of logs) if (!log.inside) layLog(log, front)
                if (!groups[group]) continue
                let inner
                let strength = opacity
                let turnHue = 0
                if (group === "grade") {
                    // The last light and shade always fill the screen
                    inner = null
                } else if (layer.flame) {
                    const n = layer.flame - 1
                    const w = moving
                        ? Math.sin(seconds / (0.52 - n * 0.11) + n * 1.7) * 0.6 +
                          Math.sin(seconds / (0.233 - n * 0.04) + n) * 0.4
                        : 0
                    const beat = moving ? Math.sin(seconds / (0.3 - n * 0.06) + n * 2) * 0.018 * (1 + n * 0.5) : 0
                    const wideOf = 1 + heat * 0.13 + w * 0.008
                    const tall = 1 + heat * (0.2 + n * 0.035) + beat
                    inner = multiply(moved(g), around(FOOT, [wideOf, 0, w * (0.022 + n * 0.012) * tall, tall]))
                    if (n === 0) turnHue = hue
                } else if (role === "wave") {
                    const run = moving ? Math.sin(seconds / (2.6 + depth * 9) + depth * 30) * 160 * depth : 0
                    const swell = moving ? Math.sin(seconds / 2.3 - depth * 8) * 52 * depth : 0
                    inner = moved(g, run, swell)
                } else inner = moved(g)

                if (role === "firelight-big")
                    strength *= Math.min(1, (Math.max(0, heat) / 2.3) ** 0.8) * (0.95 + 0.05 * flicker)
                else if (role === "firelight")
                    strength = Math.min(1, strength * (0.9 + 0.1 * Math.min(heat, 1.5) + 0.07 * flicker))
                else if (role?.startsWith("firewood-shadow"))
                    strength *= [left / 4, (left - 4) / 3, left - 7].map((share) => Math.min(1, Math.max(0, share)))[
                        role.at(-1) - 1
                    ]
                else if (role === "shadow") {
                    // The flames dance, so the shadow sways around the feet it starts from, and a large fire throws a darker one
                    strength *= Math.min(1, 0.84 + 0.08 * heat + 0.05 * flicker)
                    const [foot, ground] = [group === "robot" ? 2700 : 1154, 1585]
                    const sway = moving ? 0.1 * flicker + 0.05 * Math.sin(seconds / 0.9) : 0
                    const long = 1 + 0.02 * flicker
                    // Who is drawn small stands further back, beside the fire, and there the shadow leads to the side
                    const flat = clamp(1 - (1 - groups[group][0]) * 1.9, 0.45, 1)
                    inner = multiply(inner, around([foot, ground], [long, 0, sway, flat]))
                }
                if (layer.steam && moving) strength *= 0.8 + 0.3 * Math.sin(seconds / 1.4)
                if (layer.embers && moving)
                    inner = multiply(inner, [
                        1,
                        0,
                        0,
                        1,
                        Math.sin(seconds / 2.1 + depth * 9) * 18,
                        -20 * Math.sin(seconds / 3.1 + depth * 5),
                    ])

                if (role === "water-ring") {
                    // Slow rings that the hole pulls in over the lake
                    for (let n = 0; n < 5; n++) {
                        const q = ((moving ? seconds / 11.5 : 0.35) + n / 5) % 1
                        const size = 1.12 - 0.98 * q ** 1.25
                        sheet.lay(id, {
                            place: placeOf(
                                group,
                                multiply(
                                    inner,
                                    around([1912, 1122], turned(Math.sin(n * 2.1) * 0.0105, size, 0.35 + 0.65 * size)),
                                ),
                            ),
                            box,
                            strength: 0.8 * Math.sin(Math.PI * Math.min(1, q * 1.06)) ** 1.2,
                        })
                    }
                    continue
                }
                if (layer.wood) {
                    if (layer.wood > left) continue
                    if (layer.wood === left)
                        inner = multiply(
                            inner,
                            multiply(
                                [1, 0, 0, 1, -6 * lift, -18 * lift - Math.abs(wiggle) * 4],
                                around(
                                    [box[0] + box[2] / 2, box[1] + box[3] / 2],
                                    turned(((-4 * lift + wiggle) * Math.PI) / 180),
                                ),
                            ),
                        )
                }
                const sky = id === "night-sky"
                sheet.lay(id, {
                    place: inner ? placeOf(group, inner) : [2 / 3840, 0, 0, 0, -2 / 2160, 0, -1, 1, 1],
                    box,
                    room: inner ? room : NO_ROOM,
                    blend,
                    strength,
                    hue: turnHue,
                    ends: room[3] > 0 && id !== "ground",
                    dawn: sky ? dawn : 0,
                    time: seconds,
                })
                // A dark planet would stand on the lit sky like a sticker, so it takes on its light
                if (id === "ringed-planet" || id === "gem-moon")
                    sheet.lay(id, { place: placeOf(group, inner), box, blend: "screen", strength: dawn * 0.62 })
                if (id === "embers-near")
                    sheet.sparks(
                        sparks.flatMap(({ x, y, size, bright, color, aim, share, bend }) => {
                            let [X, Y, s] = pointOf("fire", x, y, 475)
                            if (aim) {
                                // On its way from the fire to its place at the hole
                                const [toX, toY] = pointOf(
                                    "hole",
                                    HOLE.x + aim[0] * HOLE.wide,
                                    HOLE.y + aim[1] * HOLE.wide,
                                    10.4,
                                )
                                const side = Math.sin(share * Math.PI) * bend * (toY - Y)
                                X += (toX - X) * share + side
                                Y += (toY - Y) * share
                            }
                            return [
                                (X / width) * 2 - 1,
                                1 - (Y / height) * 2,
                                Math.max(3 * scale, size * s * scale),
                                bright,
                                ...color,
                            ]
                        }),
                    )
            }
            return true
        },
    }
}
export { scene }
