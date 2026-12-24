import { IdAttributePlugin } from "@11ty/eleventy";

export default (config) => {
  // Gives headings an id to link to.
  config.addPlugin(IdAttributePlugin);
  config.addPassthroughCopy({
    "style.css": "style.css",
    "../docs/*.png": "img",
    "../assets/icon.png": "img/icon.png",
    "../assets/favicon.png": "favicon.png",
    "../assets/fonts": "fonts",
    // The app downloads this address: STARTER_URL in src/storage.ts. Never move it.
    "../src/starter.json": "songs.json",
  });
};
