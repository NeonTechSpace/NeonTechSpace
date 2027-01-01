/** The same address without the www in front, always over https */
export function withoutWww(address) {
    const url = new URL(address)
    url.protocol = "https:"
    url.port = ""
    url.hostname = url.hostname.replace(/^www\./, "")
    return url.href
}

export default {
    fetch: (request) => Response.redirect(withoutWww(request.url), 301),
}
