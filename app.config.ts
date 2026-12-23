import type { ConfigContext, ExpoConfig } from "expo/config";

import { version } from "./package.json";

const [major, minor, patch] = version.split(".").map(Number);

/** The version is set in package.json only. Everything that never changes is in app.json. */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: config.name!,
  slug: config.slug!,
  version,
  android: {
    ...config.android,
    // Android only compares this number: 0.1.0 is 100, 1.2.3 is 10203.
    versionCode: major * 10000 + minor * 100 + patch,
  },
});
