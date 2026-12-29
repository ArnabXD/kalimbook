import { execFileSync } from "node:child_process";
import { IdAttributePlugin } from "@11ty/eleventy";

export default (config) => {
  // The dev server misses edits with this cache on.
  config.setUseTemplateCache(false);
  config.addPlugin(IdAttributePlugin);
  for (const script of ["kalimba.js", "midi.ts", "playlists.ts", "sound.ts", "sources.ts", "../skills/kalimba-library/scripts"]) config.addWatchTarget(script);
  config.on("eleventy.after", ({ directories }) => execFileSync("bun", ["build", "kalimba.js", "playlists.ts", "--minify", "--outdir", directories.output]));
  config.addPassthroughCopy({
    "kalimba.glb": "kalimba.glb",
    "example.mid": "example.mid",
    "style.css": "style.css",
    img: "img",
    // Lets Android open /add/ links in the app. Holds the fingerprint of the release key.
    ".well-known": ".well-known",
    "../assets/icon.png": "img/icon.png",
    "../assets/favicon.png": "favicon.png",
    "../assets/fonts": "fonts",
    // The app downloads this address. Never move it.
    "../src/starter.json": "songs.json",
  });
};
