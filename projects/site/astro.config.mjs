import { defineConfig } from "astro/config"
import inlineHashes from "./scripts/inline-hashes.mjs"

export default defineConfig({
    site: "https://neontechspace.com",
    output: "static",
    trailingSlash: "always",
    compressHTML: true,
    // The page brings its styles with it, or the first picture would wait for another answer
    build: { inlineStylesheets: "always" },
    devToolbar: { enabled: false },
    integrations: [inlineHashes()],
    // Small fonts stay files of their own. Inside a stylesheet the site's security policy would refuse them
    vite: {
        build: { assetsInlineLimit: 0, rollupOptions: { output: { assetFileNames: "_astro/[name].[hash][extname]" } } },
    },
})
