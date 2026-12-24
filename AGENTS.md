Kalimbook, a kalimba tabs and tuner app: Expo, React Native, bun.

- Expo changes every SDK. Before using an Expo or React Native API, read the docs for the `expo` version in `package.json`: `https://docs.expo.dev/versions/v<major>.0.0/` (index: https://docs.expo.dev/llms.txt).
- Navigation is React Navigation, set up in `App.tsx`. Not Expo Router.
- The only songs in the app are the public domain tunes in `src/starter.json`, a copy of `songs.json` in `kalimba-public-library`: change both. No other songs may be committed, tests included: use `src/__tests__/fixture.ts`. All other songs come from libraries, JSON files the user adds by URL or imports from their device. The format is `src/library.ts`; `kalimba-library` and `kalimba-public-library` have copies, so change all three.
- `ios/` and `android/` are generated and gitignored. Never edit them; use `app.json` and config plugins.
- To release: change `version` in `package.json` (the only place), commit, and push a tag `v<version>`. `.github/workflows/release.yml` builds the APKs.
- Expo Go does not work here. After adding a native library, rebuild with `bunx expo run:ios` or `run:android`.
- Add packages with `bunx expo install <package>`, never `bun add`.
- After adding, updating or removing a package, run `bun scripts/licenses.ts`: it writes the texts on the Licenses page.
- Icons are SVG paths in `src/components/Icon.tsx`, copied from Lucide.
- Tests go in `__tests__/` in the folder of the code they cover.

Before calling a task done:

```bash
bun run test
bunx tsc --noEmit
bunx expo lint
```
