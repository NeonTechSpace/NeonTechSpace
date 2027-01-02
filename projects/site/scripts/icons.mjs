// Cuts the site's icons from art-source/logo.png, the picture NeonTechSpace has on GitHub. Run `pnpm run icons` after changing it
import { copyFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"

const site = fileURLToPath(new URL("..", import.meta.url))
const logo = join(site, "art-source/logo.png")
const to = (name) => join(site, "public", name)

// Only the letter, since the star around it is lost at the size of a browser tab
const LETTER = { left: 118, top: 104, width: 224, height: 224 }
const cut = (size, part) => {
    const picture = part ? sharp(logo).extract(part) : sharp(logo)
    return picture.resize(size, size).png({ compressionLevel: 9 }).toBuffer()
}

/** An .ico file is a short table followed by whole PNG files */
export function ico(pictures) {
    const head = Buffer.alloc(6 + pictures.length * 16)
    head.writeUInt16LE(1, 2)
    head.writeUInt16LE(pictures.length, 4)
    let at = head.length
    for (const [i, { size, data }] of pictures.entries()) {
        const entry = 6 + i * 16
        head.writeUInt8(size, entry)
        head.writeUInt8(size, entry + 1)
        head.writeUInt16LE(1, entry + 4)
        head.writeUInt16LE(32, entry + 6)
        head.writeUInt32LE(data.length, entry + 8)
        head.writeUInt32LE(at, entry + 12)
        at += data.length
    }
    return Buffer.concat([head, ...pictures.map(({ data }) => data)])
}

const tabs = await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await cut(size, LETTER) })))
await Promise.all([
    writeFile(to("favicon.ico"), ico(tabs)),
    writeFile(to("apple-touch-icon.png"), await cut(180)),
    writeFile(to("icon-192.png"), await cut(192)),
    copyFile(logo, to("logo.png")),
])
