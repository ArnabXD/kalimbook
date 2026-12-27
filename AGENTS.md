Kalimbook, a kalimba tabs and tuner app: Expo, React Native, bun.

- Expo changes every SDK. Before using an Expo or React Native API, read the docs for the `expo` version in `package.json`: `https://docs.expo.dev/versions/v<major>.0.0/` (index: https://docs.expo.dev/llms.txt).
- Navigation is React Navigation, set up in `App.tsx`. Not Expo Router.
- The only songs in the app are the public domain tunes in `src/starter.json`. The site publishes that file as `/songs.json`, where the app gets updates: never move the address or change a song's `id`. Never commit a copyrighted song, tests included: only public domain tunes may be in this repo, and tests use `src/__tests__/fixture.ts`. The landing page plays its own tune, `site/_data/tune.json`. All other songs come from libraries, JSON files the user adds by URL or imports from their device. The format is `skills/kalimba-library/scripts/library.ts`, described in the `SKILL.md` there; the private `kalimba-library` repo has a copy, so change both.
- `skills/kalimba-library/` is installed without the rest of the repo, so it must not use files outside its folder.
- `site/` is the website, https://kalimbook.arnabxd.me: Eleventy, with its own `package.json`. Run `bun install` and `bun run start` in it. A push to `main` deploys it. When a screen changes, update the page in `site/docs/` that describes it.
- Share links are `https://kalimbook.arnabxd.me/add/?url=<library>`: people post them, so never move the page or rename `url`. Android opens them in the app because `site/.well-known/assetlinks.json` holds the release key's fingerprint.
- Do not add `workspaces` to `package.json`: Bun would switch to isolated installs, which some React Native libraries cannot build with.
- `ios/` and `android/` are generated and gitignored. Never edit them; use `app.json` and config plugins.
- To release: change `version` in `package.json` (the only place), commit, and push a tag `v<version>`. `.github/workflows/release.yml` builds the APKs and an unsigned IPA. The site downloads `kalimbook.apk` from the latest release: never rename it.
- `site/altstore.11ty.js` makes `/altstore.json`, where AltStore and SideStore get the app: never move that address. If the app gets a new iOS permission, add it there, or they refuse to install it.
- Expo Go does not work here. After adding a native library, rebuild with `bunx expo run:ios` or `run:android`.
- Add packages with `bunx expo install <package>`, never `bun add` (except in `site/`).
- After adding, updating or removing a package, run `bun scripts/licenses.ts`: it writes the texts on the Licenses page.
- Icons are SVG paths in `src/components/Icon.tsx`, copied from Lucide.
- Tests go in `__tests__/` in the folder of the code they cover.

Before calling a task done:

```bash
bun run test
bunx tsc --noEmit
bunx expo lint
```
