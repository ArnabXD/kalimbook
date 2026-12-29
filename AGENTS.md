# Kalimbook

A kalimba tabs and tuner app: Expo, React Native, Bun. The website is in `site/`.

Before you finish, run:

```bash
bun run test
bunx tsc --noEmit
bunx expo lint
```

## App

- Expo changes every version. Read the docs for ours first: `https://docs.expo.dev/versions/v<major>.0.0/`.
- Navigation is React Navigation, in `App.tsx`. Not Expo Router.
- Expo Go does not work. Use `bunx expo run:android` or `run:ios`, and rebuild after adding a native library.
- `android/` and `ios/` are generated. Change `app.json` or a config plugin instead.
- Icons are Lucide SVG paths, in `src/components/Icon.tsx`.
- Tests go in `__tests__/`, next to the code.

## Packages

- Add with `bunx expo install <package>`, never `bun add` (except in `site/`).
- After any package change, run `bun scripts/licenses.ts`.
- Do not add `workspaces` to `package.json`: some native libraries stop building.

## Songs

- Only commit public domain tunes, tests included. Copyrighted songs are fine for local testing and playing: keep them out of git and releases.
- The app's songs are in `src/starter.json`. Never change a song's `id`.
- Tests use `src/__tests__/fixture.ts`. The landing page plays `site/_data/tune.json`.
- Users add other songs as libraries: JSON files, from a URL or their device. The app and the website call them playlists; only the code, the format and the skill say library.
- The library format is `skills/kalimba-library/scripts/library.ts`, explained in `SKILL.md` there. Change both together.
- That skill is installed on its own, so it must not use files outside its folder.

## Website

- Eleventy, with its own `package.json`. In `site/`: `bun install`, then `bun run start`.
- Pushing to `main` deploys it to https://kalimbook.arnabxd.me.
- When a screen changes, update its page in `site/docs/`.

## Never move or rename

- `/songs.json`: the app gets song updates here (from `src/starter.json`).
- `/add/?url=<library>`: people share these links. `site/.well-known/assetlinks.json` makes Android open them in the app.
- `/altstore.json`: AltStore and SideStore get the app here (from `site/altstore.11ty.js`).
- `kalimbook.apk`: the site downloads it from the latest release.

## Release

Change `version` in `package.json` (the only place), commit, and push a tag `v<version>`. GitHub Actions builds the APKs and an unsigned IPA.

New iOS permission? Add it to `site/altstore.11ty.js` too, or AltStore and SideStore refuse to install the app.
