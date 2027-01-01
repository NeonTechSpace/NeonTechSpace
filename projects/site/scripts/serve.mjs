// Serves dist/ to the browser tests and to scripts/share.mjs, on a free port and with the security policy Cloudflare sends. As there, text
// travels compressed, and a second visit loads nothing again that has not changed.
// `node scripts/serve.mjs 4330 <folder>` keeps serving a copy on that port, for a look from another device
import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { createServer } from "node:http"
import { extname, join, normalize } from "node:path"
import { fileURLToPath } from "node:url"
import { gzipSync } from "node:zlib"

const built = fileURLToPath(new URL("../dist", import.meta.url))
const types = {
    ".avif": "image/avif",
    ".css": "text/css",
    ".html": "text/html; charset=utf-8",
    ".ico": "image/x-icon",
    ".jpg": "image/jpeg",
    ".js": "text/javascript",
    ".png": "image/png",
    ".txt": "text/plain",
    ".webmanifest": "application/manifest+json",
    ".webp": "image/webp",
    ".woff2": "font/woff2",
    ".xml": "application/xml",
}

/** Without the line that turns http into https, which this server does not speak */
async function policy(dist) {
    const [, found] = (await readFile(join(dist, "_headers"), "utf8")).match(/Content-Security-Policy: (.+)/)
    return found.replace("; upgrade-insecure-requests", "")
}

export async function serve(port = 0, dist = built) {
    const server = createServer(async ({ url, headers: asked }, response) => {
        const path = normalize(decodeURIComponent(new URL(url, "http://localhost").pathname))
        const file = path.endsWith("/") ? `${path}index.html` : path
        try {
            const body = await readFile(join(dist, file))
            const type = types[extname(file)] ?? "application/octet-stream"
            const etag = `"${createHash("sha1").update(body).digest("base64url")}"`
            // Files in _astro carry a hash of what is in them in their name
            const cache = path.startsWith("/_astro/") ? "public, max-age=31536000, immutable" : "no-cache"
            const headers = { "content-type": type, "cache-control": cache, etag }
            if (type === types[".html"]) headers["content-security-policy"] = await policy(dist)
            if (asked["if-none-match"] === etag) return response.writeHead(304, headers).end()
            const small = /^text|xml/.test(type) && /\bgzip\b/.test(asked["accept-encoding"] ?? "")
            if (small) Object.assign(headers, { "content-encoding": "gzip", vary: "accept-encoding" })
            response.writeHead(200, headers).end(small ? gzipSync(body) : body)
        } catch {
            response.writeHead(404, { "content-type": types[".html"] }).end(await readFile(join(dist, "404.html")))
        }
    })
    await new Promise((ready) => server.listen(port, "127.0.0.1", ready))
    return { url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const { url } = await serve(Number(process.argv[2]) || 0, process.argv[3])
    console.log(`Serving at ${url}`)
}
