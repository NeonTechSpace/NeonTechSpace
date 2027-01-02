export const siteUrl = "https://neontechspace.com/"
export const siteName = "NeonTechSpace"
export const repoUrl = "https://github.com/NeonTechSpace/NeonTechSpace"
export const orgUrl = "https://github.com/NeonTechSpace"
export const cafeUrl = "https://git.cafe/neontechspace"
export const sponsorUrl = "https://github.com/sponsors/Neonsy"

export const shareImage = {
    url: new URL("/og-image.jpg", siteUrl).href,
    width: 1200,
    height: 630,
    alt: "NeonTechSpace. A campfire by a lake at night, with the conductor of Fluxerly.js and the robot of NeonFlux sitting at it",
}

/** What search engines are told to show beside a result. It is not on the page itself, and shows the camp of the page */
export const mainImage = {
    url: new URL("/camp.jpg", siteUrl).href,
    width: 1200,
    height: 1200,
    alt: "A campfire by a lake at night under a black hole, with a mug of tea on a free log seat",
}

// The name Fluxerly.js and NeonFlux already use for the organization in their own structured data, so search engines see one
const organizationId = "https://github.com/NeonTechSpace#organization"

/** What search engines read about the site, the organization and its projects */
export function graphOf({ description, projects }) {
    return {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "WebSite",
                "@id": `${siteUrl}#website`,
                url: siteUrl,
                name: siteName,
                description,
                inLanguage: "en",
                publisher: { "@id": organizationId },
            },
            {
                "@type": "WebPage",
                "@id": `${siteUrl}#webpage`,
                url: siteUrl,
                name: siteName,
                description,
                inLanguage: "en",
                isPartOf: { "@id": `${siteUrl}#website` },
                about: { "@id": organizationId },
                primaryImageOfPage: {
                    "@type": "ImageObject",
                    url: mainImage.url,
                    width: mainImage.width,
                    height: mainImage.height,
                    caption: mainImage.alt,
                },
            },
            {
                "@type": "Organization",
                "@id": organizationId,
                name: siteName,
                url: siteUrl,
                logo: { "@type": "ImageObject", url: new URL("/logo.png", siteUrl).href, width: 460, height: 460 },
                founder: { "@type": "Person", name: "Neonsy", url: "https://github.com/Neonsy" },
                sameAs: [orgUrl, cafeUrl, "https://www.npmjs.com/org/neontechspace"],
            },
            {
                "@type": "ItemList",
                name: "Projects of NeonTechSpace",
                itemListElement: projects.map(({ data }, i) => ({
                    "@type": "ListItem",
                    position: i + 1,
                    item: {
                        "@type": "SoftwareSourceCode",
                        "@id": `${data.site}#software`,
                        name: data.name,
                        description: data.description,
                        url: data.site,
                        codeRepository: data.code,
                        author: { "@id": organizationId },
                    },
                })),
            },
        ],
    }
}
