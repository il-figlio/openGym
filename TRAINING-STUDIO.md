# BodyBeast

BodyBeast is maintained on the `bodybeast` branch of `il-figlio/openGym`. It uses the OpenGym frontend by Duarte Santos at `e4a68a94c42a3c17cbd560d66ce2e46a7048ab99` with its own branding, programme, and procedural character tools. [Fork source](https://github.com/il-figlio/openGym/tree/bodybeast) · [Upstream base](https://github.com/DuarteSantos8/openGym/tree/e4a68a94c42a3c17cbd560d66ce2e46a7048ab99) · [License](LICENSE) · [Third-party notices](NOTICE.md)

The first launch seeds 13 editable routines and puts one session on today’s calendar. The adapter preserves the order of the 399 programme prescriptions and uses OpenGym’s pyramid rows for consecutive sets of the same exercise. Timed per-side prescriptions display a row for each side. Rest values identified as unspecified or manual in the programme have no automatic countdown in the port. OpenGym keeps its own workout history and plan.

The bundled data was adapted from a local 2019 exercise plan. It records exercise names, sets, rep and time targets, sides, and rests. BodyBeast is an independently maintained training tracker. BODi publishes the original Body Beast program and official workout materials. [BODi program overview](https://www.bodi.com/products/body-beast) · [Official workout materials](https://www.bodi.com/blog/workout-logs-and-schedules)

Exercises from Training Studio play procedural demonstrations in OpenGym’s exercise sheet. React components render directly into canvases and use OpenGym’s sliders, buttons, and picker sheets. The Locker uses OpenGym’s cards, grouped rows, and theme tokens for the five character rigs, outfits, and accessory sets. Completing a workout credits the active Locker profile. The training rings read from OpenGym’s saved workouts. Upstream exercise clips and stills are excluded from this build.

Open **Locker** from the character button on Home or from Settings → Personalization. **Match character color** applies the equipped character’s accent across BodyBeast. Turn it off to choose a separate app accent in Settings. Each character has a palette you can restore after trying other colors.

**Import look** and **Export look** share a JSON preset for a character, accent, outfit, gear, and the theme preference. Looks use the built-in catalog, and importing a look leaves any gear you have yet to unlock locked.

Open **Rewards** in the Locker to browse 24 accessories. The five characters each have a complete four-piece collection, and Training has four additional pieces. All gear fits all five characters. Filter by slot, collection and ownership. The catalog and the rotatable item reveal draw the same accessory mesh as the avatar. **On your avatar** frames the attachment and briefly highlights it. [Accessory art and prompts](BODYBEAST-ART.md)

The first fully logged workout each day earns 20 points. Training on three distinct days in the same Monday-to-Sunday week earns another 30. Redeem any unowned piece at its listed price. A 70-point accessory box draws uniformly from unowned items priced at 70 points or more. Its preview lists every possible draw before purchase. The procedural opening has a skip control and supports reduced motion. Earlier unlocks carry over.

Choose a gear slot in the Locker to equip an owned piece or preview a locked one at its redemption price. Rewards can show the full catalog, owned gear, or pieces you can redeem with your balance. Rotate the preview with a swipe, arrow keys, or the on-screen controls. Reset the angle to return to the item’s featured view.

Use **Save current look** to keep up to five named combinations of character, outfit, color and gear per local profile. Saved looks are included in **Export profile backup**. **Restore profile backup** brings a backup in as a new profile and accepts original Training Studio backups. **Import workout history** copies logged sets without adding duplicate workouts. An unfinished legacy workout is still available in the legacy app.

## Optional training cycles

Open **Plan → Training cycles** and choose a start date. **Build** has four weeks of split lifting, **Beast** progresses through twelve weeks of Build, Bulk, and full-body work, and **Lean** has eight weeks of lifting and easy walking. These are original calendar arrangements using the editable routines in this fork. The date-specific schedule appears on Home and in the existing workout calendar. The cycle screen counts logged sessions and lets you move an upcoming session to an available rest day. Ending a cycle restores earlier calendar entries and keeps workout history and later calendar edits.

To bring your own calendar, use **Download JSON template** and import the edited file. A `bodybeast.calendar` version 1 file has a `name` and `weeks`. Each week contains seven entries starting from your chosen date. Use an existing routine's name or ID for a workout and `null` for a rest day. The app reads the file on your device. [Official BODi program](https://www.bodi.com/products/body-beast)

## Build and preview

With Node 22.13 or later, run from `frontend` in a checkout of the `bodybeast` branch:

```sh
npm ci
npm run build:studio
npm run preview -- --host 127.0.0.1 --port 61173
```

The build stages the checked-in programme data and character portraits from `frontend/studio-source` and writes the web build to `dist`. The renderer is an ES module under `frontend/src/lib/studio-engine` and is compiled with the OpenGym frontend. The Studio-specific service worker caches the build, programme and portraits on HTTPS and secure loopback.
