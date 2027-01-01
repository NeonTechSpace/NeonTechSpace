# Website guide

The website is in [projects/site](/projects/site/). Astro builds it into plain files, and Cloudflare serves them

## How the page works

The page is one place. At the top is the camp: a fire by a lake at night, with the projects sitting at it and one seat free. Below it there is only ground, the same soil as around the fire. The sky and the lake never come up again further down, and nobody stands on the page twice

- **The painting:** the camp is one picture of 3840 x 2160, cut into more than a hundred layers. [stage.js](/projects/site/src/scripts/stage.js) lays them over each other on two canvases, one behind the living figures and one in front of them, from the list in `src/scene.json`. Nothing in it is placed in any other way, or it would float. [camp.css](/projects/site/src/styles/camp.css) says how the painting lies on each screen, and moves whole groups of things nearer or further away on phones and foldables
- **Depth:** everything moves with one camera, which follows the pointer or a tilted phone. Each layer has the numbers for that in the list, so the names and the seat move with the ground they stand on. The title and the line under it never move
- **The fire:** the stack of wood is the button. Each piece flies into the fire, makes everything around it brighter in its own colors, and sends one spark into the disk of the black hole. The eighth lights up the whole sky. Then it burns down: after a while the sky goes dark, the hole swallows the sparks one by one, and a new piece of wood is tossed onto the stack for each. After about 80 seconds all is as before. How long everything takes is in [fuel.js](/projects/site/src/scripts/fuel.js), and the rest in [camp.js](/projects/site/src/scripts/camp.js) and [sparks.js](/projects/site/src/scripts/sparks.js)
- **Shadows:** those of the two at the fire are worked out by [shadows.mjs](/projects/site/scripts/shadows.mjs) as the light of the flames falls past them, so they lead away from the fire. They sway with the flames
- **First visit:** the pictures come in a few packs instead of two hundred files. `camp.pack` is all the first look needs, and until it is there the still camp shows. The light of a fed fire, the conductor's face and the finer pictures for large screens follow. [pack.js](/projects/site/src/scripts/pack.js) reads them
- **Weak devices:** the canvases get fewer pixels until frames come in time
- **The robot:** he is put together from the pieces of his painting and acts by himself ([robot.js](/projects/site/src/scripts/robot.js)). He minds how strong the fire is. His key is seen from every side as it turns, in the 48 pictures that [key.mjs](/projects/site/scripts/key.mjs) makes of it
- **The free seat:** it leads to the part right below the camp, so nobody who presses it skips anything
- **The painted objects:** they react to a press through one spring engine ([toys.js](/projects/site/src/scripts/toys.js)). A press adds speed and never starts a movement or its light over
- **Without script and in Still:** everything is there and stands still, with the same painted sky. Feeding the fire works in Still too, and it burns down a little every second
- **Links:** whatever leaves the site opens in a new tab, which [middleware.js](/projects/site/src/middleware.js) takes care of
- **Off screen:** the camp rests, and the conductor gives his graphics memory back after a few seconds

## Change words

Every text is in a Markdown file under [content](/projects/site/content/)

| Files              | What they hold                                                      |
| ------------------ | ------------------------------------------------------------------- |
| `words/opening.md` | The title, the line under it and the description for search results |
| `words/seat.md`    | Who is behind this and why the organization exists                  |
| `words/join.md`    | How to join in. Its first link is the main button                   |
| `projects/`        | One file for each project                                           |
| `words/lost.md`    | The page for an address that does not exist                         |

## Add a project

Add one file to [content/projects](/projects/site/content/projects/), named as the project should be called in the address, such as `my-project.md` for `neontechspace.com/#my-project`. The fields and their meaning are in [content.config.mjs](/projects/site/src/content.config.mjs), and the build stops with a message when one is missing. Projects stand beside each other as far as there is room and below each other on phones. The first two also sit at the fire

- `guest` is who sits there: `conductor`, `robot` or a painted object from [toys.json](/projects/site/src/toys.json)
- `things` are what the project can do, each with an object, a sentence and the guide that explains it. Every sentence has to be true in that guide
- A name in its own typeface needs an entry in [Name.astro](/projects/site/src/components/Name.astro). Without `wordmark` the site's typeface is used

## Art

The originals are in [art-source](/projects/site/art-source/), and the site only serves what the scripts cut from them. Neonsy sees every new picture before it goes on the site

| Command, from `projects/site/`     | What it makes                                                                                                          |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `pnpm run art`                     | Every painted picture, and where the moving parts sit. A name after it, such as `seat` or `toys`, makes that one alone |
| `pnpm run scene`                   | The packs of the camp, from `art-source/scene`, and their list. It takes a minute                                      |
| `pnpm run build && pnpm run still` | The camp at rest, which shows first and where there is no script. Build again afterwards                               |
| `pnpm run icons`                   | The icons for browser tabs and home screens, from the logo                                                             |
| `pnpm run build && pnpm run share` | The picture that link previews show, taken from the opening itself                                                     |

The campfire, the robot, the conductor and the objects come from Fluxerly.js and NeonFlux. The conductor's living face in [conductor-face.js](/projects/site/src/scripts/conductor-face.js) is NeonFlux's, with other colors for its sparks and an idle look toward the fire

## Check

From `projects/`:

| Command                                              | When                                                                                                                                            |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm run check`                                     | Before every commit. Formatting, build and the tests of the built files                                                                         |
| `pnpm --filter @neontechspace/site run test:browser` | After a visual change. The opening on every screen size, the proportions of every picture, presses, the fire, Still and the page without script |
| `pnpm --filter @neontechspace/site run preview`      | To see the build as Cloudflare serves it, with its headers and its page for missing addresses                                                   |

## Deploy

The [Deploy site](/.github/workflows/site.yml) workflow is started by hand on `main`. It checks the site, deploys it, deploys the small worker that sends `www.neontechspace.com` to `neontechspace.com`, and waits until the new version answers

Before the first run:

1. Add the repository secret `CLOUDFLARE_API_TOKEN`. The token needs `Workers Scripts: Edit` and `Account Settings: Read` for the account, and `Workers Routes: Edit` and `Zone: Read` for the zone `neontechspace.com`
2. Add the repository variable `CLOUDFLARE_ACCOUNT_ID`

The workflow runs in the environment `website`, which GitHub creates on the first run

Cloudflare creates the DNS records and certificates for both addresses during the first deployment. It refuses if `neontechspace.com` or `www` already has a record

After the first deployment, add `https://neontechspace.com/` to Google Search Console and Bing Webmaster Tools and submit `https://neontechspace.com/sitemap.xml`
