// Links that leave the site open in a new tab, wherever they come from: a component or a Markdown file
import { defineMiddleware } from "astro:middleware"

export const inNewTab = (html) =>
    html.replace(/<a\b(?![^>]*\btarget=)([^>]*\bhref="https?:\/\/[^"]*")/g, '<a target="_blank" rel="noopener"$1')

export const onRequest = defineMiddleware(async (_, next) => {
    const response = await next()
    if (!response.headers.get("content-type")?.includes("text/html")) return response
    return new Response(inNewTab(await response.text()), response)
})
