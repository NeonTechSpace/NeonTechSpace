# Website guide

The website is in [projects/site](/projects/site/). Astro builds it into plain files, and Cloudflare serves them

## How the page works

The page is one way. At the top is the camp: a fire by a lake at night, with the projects sitting at it and one seat free. Further down it passes painted places of their own. No picture comes twice, and nobody stands on the page twice

- **The painting:** the camp is one picture of 3840 x 2160, cut into more than a hundred pieces, and its sky and ground go on far beyond that for wide and tall screens. [stage.js](/projects/site/src/scripts/stage.js) lays them over each other on two canvases, one behind the living figures and one in front of them, from the list in `src/scene.json`. Nothing in it is placed in any other way, or it would float. [camp.css](/projects/site/src/styles/camp.css) says how the painting lies on each screen, and moves whole groups of things nearer or further away on phones and foldables
- **Light and shadow:** everything the fire shines on is painted five times, from the small fire to the largest, as `name@0` to `name@4`. One step goes over into the next as the fire grows, and all of it breathes with one beat. Shadows are mixed and never laid over each other. The stack has one shadow for each number of pieces that lie there. Light makes things brighter and never changes their color
- **Depth:** everything in the camp moves with one camera, which follows the pointer or a tilted phone, sideways and up and down, and goes down a little as the page scrolls. Each picture has the numbers for that in the list, so the names and the seat move with the ground they stand on. The camera also sways a little by itself, which the words leave out, since letters that drift slowly jump from pixel to pixel. The title and the line under it never move
- **The fire:** the stack of wood is the button. Each piece flies into the fire and sends one light into the disk of the black hole, and the ninth lights up the whole sky. The flames are 16 drawings in three sizes, with a short blaze of their own when a piece lands. An empty fire is only embers, and otherwise exactly the pieces lie in it that were thrown, up to nine. They burn down one after the other, the oldest first: as one falls to ash, its light goes, a new piece comes to the stack, the fire gets weaker and what lay on it sinks down. After about twenty seconds all is as before. How long everything takes is in [fuel.js](/projects/site/src/scripts/fuel.js), how the wood lies in [pile.js](/projects/site/src/scripts/pile.js), and the rest in [camp.js](/projects/site/src/scripts/camp.js) and [sparks.js](/projects/site/src/scripts/sparks.js)
- **The lake:** one painting that [stage.js](/projects/site/src/scripts/stage.js) keeps flowing, and a rope of water that the black hole pulls out of it, see [lake.js](/projects/site/src/scripts/lake.js). Without wood in the fire no water goes up. The first piece barely lifts it, and a thin rope finds its way to the hole. Every further piece makes it stronger. Over the edge of the hole it first takes one wide turn along the rim, then it winds closer and closer and comes apart into strands on the way. The stronger it is, the more the eye rests on it: the deep of the hole and the near and far edge of the disk go out of focus. Once the last one has burned down, the rope falls back and splashes
- **The black holes:** in both of them, the large one and the small one in the conductor's glass, the disk turns and everything inside winds inward on the same spirals, see [swirl.js](/projects/site/src/scripts/swirl.js)
- **The places further down:** each is several painted sheets one behind the other, which [place.js](/projects/site/src/scripts/place.js) lays on one canvas. The nearer a sheet is, the more it moves with the scrolling page and with the pointer, sideways and up and down. What touches two of them, such as the bridge, moves with each of them where it touches it, and every light moves with its lamp. A flat picture shows first, and nothing of it loads before somebody comes near. Where words lie on a place, [ground.css](/projects/site/src/styles/ground.css) darkens it
- **What lives there:** wind in the reeds, fireflies, dust on its way to the black hole, seeds, moths and glints on the crystals are in [life.js](/projects/site/src/scripts/life.js). All of it follows from the time alone
- **First visit:** one picture of the whole camp comes with the page, made for the shape of the screen, see [shapes.js](/projects/site/src/shapes.js). The living camp takes its place in one step once it is ready, exactly where the picture had everything. Nothing may fade in, pop in or move for that
- **Packs:** the pictures come in a few packs instead of hundreds of files, see [pack.js](/projects/site/src/scripts/pack.js). `camp` is the camp with a small fire, `fed` what a larger fire needs, and `figures` the light on the two at the fire. Each is there in three sizes, and [packs.js](/projects/site/src/scripts/packs.js) loads the one that fits. In each pack comes last what nobody sees before wood burns, and the camp comes to life without waiting for it. The larger fire and the places further down load once the conductor's face lives, or as soon as somebody throws wood or scrolls
- **Weak devices:** the canvases get fewer pixels until frames come in time, but never so few that the painting gets blurry
- **The robot:** he is put together from the pieces of his painting and acts by himself ([robot.js](/projects/site/src/scripts/robot.js)). He minds how strong the fire is. [robot-drawing.js](/projects/site/src/scripts/robot-drawing.js) draws him, each part with the light that falls on it, and his glass mirrors the flame. His key is seen from every side as it turns, in the 48 pictures that [key.mjs](/projects/site/scripts/key.mjs) makes of it
- **The light on the two at the fire:** it was painted over them at rest. So each part that moves takes its own light along, and none of it lies on the conductor's face, which shines by itself. Otherwise a second outline would stay behind as they blink or swing
- **One canvas each:** the robot and the conductor are drawn whole, see [drawn.js](/projects/site/src/scripts/drawn.js). As many pictures on top of each other they fell apart on a phone that was zoomed in
- **The free seat:** it leads to the part right below the camp, so nobody who presses it skips anything
- **The painted objects:** each is put together from the parts of its painting, which move through one spring engine ([toys.js](/projects/site/src/scripts/toys.js)). Whoever points at one or at its guide, also with the keyboard, sees it ready to do what it is there for, with its own light on. The light is painted as well, in `lit` beside the parts, and never a glow behind them. A press adds speed and never starts a movement over
- **Without script and in Still:** everything is there and stands still, with the same painted sky. Feeding the fire works in Still too, and it burns down a little every second
- **Links and buttons:** a spark runs along the line under a link and leaves it lit, and water or fire rises in a button, see [site.css](/projects/site/src/styles/site.css). Whatever leaves the site opens in a new tab, which [middleware.js](/projects/site/src/middleware.js) takes care of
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

The originals are in [art-source](/projects/site/art-source/), and the site only serves what the scripts cut from them. Neonsy sees every new picture before it goes on the site. The camp is in `art-source/scene/steps`, with the same pictures in `small`, `normal` and `sharp`, and [steps.json](/projects/site/art-source/scene/steps/steps.json) says where each lies. Light on things standing in open space, as in the conductor's glass, never throws a shadow

| Command, from `projects/site/`     | What it makes                                                                                                                                                                                          |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm run art`                     | Every painted picture, and where the moving parts sit. A name after it, such as `seat` or `toys`, makes that one alone                                                                                 |
| `pnpm run scene`                   | The packs of the camp, from `art-source/scene`, and their list. It takes a minute                                                                                                                      |
| `pnpm run places`                  | The places further down, from `art-source/places`                                                                                                                                                      |
| `pnpm run build && pnpm run glass` | What is in the conductor's glass in his first living moment, for the picture of him at rest. Run `scene` and `still` afterwards                                                                        |
| `pnpm run build && pnpm run still` | The camp at rest, which shows first and where there is no script. Build again afterwards                                                                                                               |
| `pnpm run icons`                   | The icons for browser tabs and home screens, from the logo                                                                                                                                             |
| `pnpm run build && pnpm run share` | The picture that link previews show, `public/camp.jpg` that search engines are told to show, `art-source/github-social.jpg` for the repository's settings on GitHub, and the pictures in `docs/assets` |

The campfire, the robot, the conductor and the objects come from Fluxerly.js and NeonFlux. The conductor's living face in [conductor-face.js](/projects/site/src/scripts/conductor-face.js) is NeonFlux's, with other colors for its sparks and an idle look toward the fire

## Check

From `projects/`:

| Command                                              | When                                                                                                                                            |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm run check`                                     | Before every commit. Formatting, build and the tests of the built files                                                                         |
| `pnpm --filter @neontechspace/site run test:browser` | After a visual change. The opening on every screen size, the proportions of every picture, presses, the fire, Still and the page without script |
| `pnpm --filter @neontechspace/site run preview`      | To see the build as Cloudflare serves it, with its headers and its page for missing addresses                                                   |

## Deploy

The [Deploy site](/.github/workflows/site.yml) workflow is started by hand on `main`. It stops unless [CI](/.github/workflows/ci.yml) has passed for that commit. Then it checks the site, deploys it, deploys the small worker that sends `www.neontechspace.com` to `neontechspace.com`, and waits until the new version answers

Before the first run:

1. Add the repository secret `CLOUDFLARE_API_TOKEN`. The token needs `Workers Scripts: Edit` and `Account Settings: Read` for the account, and `Workers Routes: Edit` and `Zone: Read` for the zone `neontechspace.com`
2. Add the repository variable `CLOUDFLARE_ACCOUNT_ID`

The workflow runs in the environment `website`, which GitHub creates on the first run

Cloudflare creates the DNS records and certificates for both addresses during the first deployment. It refuses if `neontechspace.com` or `www` already has a record

After the first deployment, add `https://neontechspace.com/` to Google Search Console and Bing Webmaster Tools and submit `https://neontechspace.com/sitemap.xml`
