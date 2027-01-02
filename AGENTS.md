# Repository navigation

| Task                                                    | Read                                  |
| ------------------------------------------------------- | ------------------------------------- |
| Change words, add a project, art, checks and deployment | [Website guide](/docs/WEBSITE.md)     |
| What this repository is                                 | [README](/docs/README.md)             |
| How others take part                                    | [Contributing](/docs/CONTRIBUTING.md) |
| Vulnerabilities                                         | [Security policy](/docs/SECURITY.md)  |

Run shared commands from [projects/](/projects/): `pnpm run dev`, `pnpm run check` for formatting, build and tests, and `pnpm --filter @neontechspace/site run test:browser` for the browser tests

Documents that GitHub also finds in [docs/](/docs/), such as the README, belong there and not in the root

# Keep

- NeonTechSpace is Neonsy's personal organization, a place for projects that are for them and for others too. Never write that it is about one platform or product
- The page is one way: a camp by a lake at night, and below it painted places that each appear once. Nobody stands on the page twice, and no picture is used twice. A change that would fit any other website is a step back
- The first paintings are the measure for every new picture: calm shapes cut from paper, clear colors, warm light. Hold a new piece next to the old one at the size people see it
- The camp is one painting with one camera. Everything in it keeps its place in `src/scene.json`, and a thing that stands on the ground moves with the ground
- No Fluxer signs or design beyond the two mascots, and no blur made by the page
- The far view is the world of Fluxerly.js and NeonFlux: a black hole, a ringed planet, nebula sky and paper waves. No mountains and no ordinary sun
- The fire and the hole make things brighter and never change a color
- The magic is at the fire, which feeds the black hole until it lights up the sky. Everything below stays short and useful
- The free seat leads to the part right below the camp, so nothing is skipped
- A press adds to a movement and never starts it or its light over
- The page has to hold enough true text and ordinary links for search engines
- Phones come first. The opening fits one screen on every size in [the browser tests](/projects/site/tests/browser/screens.test.mjs), with the fire and the seat in reach of a thumb
- Everything is in the HTML without script and complete in Still. Motion is an extra
- The painted art comes from the family of Fluxerly.js and NeonFlux, and Neonsy sees every new picture before it goes on the site
- Words are plain, warm and short, in the first person where it helps. No em dashes, no semicolons and no period at the end of a paragraph, item or line
- Class names of painted parts carry the name of their figure, such as `campfire-ground`. Two bugs came from short names that a style for something else also used

# Checks

Run `pnpm run check` and the browser tests before reporting a change done, and look at the rendered page on a phone, a foldable and a desktop. Look at the built version, not only at the dev server, since they can differ. Say what could not be checked
