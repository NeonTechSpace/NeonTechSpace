import { defineCollection } from "astro:content"
import { glob } from "astro/loaders"
import { z } from "astro/zod"

const link = z.object({ name: z.string(), href: z.url() })

/** One Markdown file for each project, with what it is below the fields. The first two also sit at the fire */
const projects = defineCollection({
    loader: glob({ pattern: "*.md", base: "./content/projects" }),
    schema: z.object({
        name: z.string(),
        // Where it stands among the projects
        order: z.number(),
        // What a visitor does with it, in a few words
        role: z.string(),
        // What search engines read about it
        description: z.string(),
        site: z.url(),
        code: z.url(),
        // One more way in, beside the project's website
        start: link,
        // The project's own color as red, green and blue
        color: z.string().regex(/^\d+ \d+ \d+$/),
        // Who sits at the fire for it: conductor, robot or the name of a painted object in src/toys.json
        guest: z.string(),
        // A name written in the project's own typeface, see src/components/Name.astro
        wordmark: z.enum(["fluxerly", "neonflux"]).optional(),
        // What it can do. Each is a painted object with a sentence and the guide that explains it
        things: z.array(z.object({ toy: z.string(), name: z.string(), text: z.string(), href: z.url() })),
    }),
})

/** The words of the page that belong to no project. The first link is the main button */
const words = defineCollection({
    loader: glob({ pattern: "*.md", base: "./content/words" }),
    schema: z.object({ title: z.string(), description: z.string().optional(), links: z.array(link).default([]) }),
})

export const collections = { projects, words }
