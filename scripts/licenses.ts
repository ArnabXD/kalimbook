/**
 * Writes src/licenses.json, the texts on the Licenses page. Run after changing packages:
 *
 *   bun scripts/licenses.ts
 *
 * Packages come from the app's own bundle, so build tools are left out. Native code is not in
 * that bundle: keep NATIVE below up to date by hand.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** Native code the packages bring along, and its license on GitHub. */
const NATIVE: Record<string, string> = {
  "AndroidX and Kotlin": "JetBrains/kotlin/master/license/LICENSE.txt",
  Boost: "boostorg/boost/boost-1.83.0/LICENSE_1_0.txt",
  Brotli: "google/brotli/master/LICENSE",
  concurrentqueue: "cameron314/concurrentqueue/master/LICENSE.md",
  "double-conversion": "google/double-conversion/v1.1.6/COPYING",
  fast_float: "fastfloat/fast_float/v8.0.0/LICENSE-MIT",
  fbjni: "facebookincubator/fbjni/v0.7.0/LICENSE",
  fmt: "fmtlib/fmt/12.1.0/LICENSE",
  Folly: "facebook/folly/main/LICENSE",
  Fresco: "facebook/fresco/v3.7.0/LICENSE",
  glog: "google/glog/v0.3.5/COPYING",
  Hermes: "facebook/hermes/main/LICENSE",
  "libc++": "llvm/llvm-project/main/libcxx/LICENSE.TXT",
  "libjpeg-turbo": "libjpeg-turbo/libjpeg-turbo/main/LICENSE.md",
  libwebp: "webmproject/libwebp/main/COPYING",
  "Lucide icons": "lucide-icons/lucide/main/LICENSE",
  miniaudio: "mackron/miniaudio/master/LICENSE",
  Oboe: "google/oboe/main/LICENSE",
  Ogg: "xiph/ogg/master/COPYING",
  "ONNX Runtime": "microsoft/onnxruntime/v1.24.3/LICENSE",
  // These two packages come without a copy of the license.
  "onnxruntime-common": "microsoft/onnxruntime/v1.24.3/LICENSE",
  "onnxruntime-react-native": "microsoft/onnxruntime/v1.24.3/LICENSE",
  "OkHttp and Okio": "square/okhttp/master/LICENSE.txt",
  Opus: "xiph/opus/main/COPYING",
  opusfile: "xiph/opusfile/master/COPYING",
  // The pitch model the app downloads: weights from RVC, architecture from the paper's code.
  "RMVPE model (architecture)": "Dream-High/RMVPE/main/LICENSE",
  "RMVPE model weights (RVC Project)": "RVC-Project/Retrieval-based-Voice-Conversion-WebUI/main/LICENSE",
  "react-native-audio-api": "software-mansion/react-native-audio-api/main/LICENSE",
  SoLoader: "facebook/SoLoader/main/LICENSE",
  "sqlite-vec": "asg017/sqlite-vec/main/LICENSE-MIT",
  Vorbis: "xiph/vorbis/master/COPYING",
  Zstandard: "facebook/zstd/dev/LICENSE",
};

const packageLicense = (name: string) => {
  const dir = join("node_modules", name);
  const file = readdirSync(dir).find((f) => /^licen[sc]e(\.\w+)?$/i.test(f));
  return file && readFileSync(join(dir, file), "utf8");
};

/** The comment a C file starts with. */
const headerComment = (path: string) => {
  const source = readFileSync(join("node_modules", path), "utf8");
  return source.slice(source.indexOf("/*") + 2, source.indexOf("*/"));
};

/** Joins lines the file wrapped for a wide screen. Only spacing changes, never the words. */
const unwrap = (text: string) =>
  text
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.trim())
    .reduce((joined, line) => {
      const last = joined.slice(joined.lastIndexOf("\n") + 1);
      const startsNew = /^(copyright|[-*=#•]|\(?\w{1,3}[.)] )/i.test(line);
      const wrapped = last.length > 45 && !/^[-=]+$/.test(last) && line && !startsNew;
      return joined + (wrapped ? " " : "\n") + line;
    })
    .trim();

const out = mkdtempSync(join(tmpdir(), "kalimba-licenses-"));
execFileSync("bunx", ["expo", "export", "-p", "ios", "-p", "android", "--source-maps", "--output-dir", out], {
  stdio: ["ignore", "ignore", "inherit"],
});
const packages = new Set(
  Object.keys(JSON.parse(readFileSync("package.json", "utf8")).dependencies),
);
for (const file of readdirSync(out, { recursive: true, encoding: "utf8" })) {
  if (!file.endsWith(".map")) continue;
  for (const source of JSON.parse(readFileSync(join(out, file), "utf8")).sources) {
    const name = [...source.matchAll(/node_modules\/((?:@[^/]+\/)?[^/]+)/g)].at(-1)?.[1];
    if (name && existsSync(join("node_modules", name))) packages.add(name);
  }
}

const found = new Map<string, string | undefined>([
  ["Kalimbook", readFileSync("LICENSE", "utf8")],
  ["Anek Latin and Kalimba Notes fonts", readFileSync("assets/fonts/OFL.txt", "utf8")],
  ["PFFFT", headerComment("react-native-audio-api/common/cpp/audioapi/libs/pffft/pffft.c")],
  ["base64.h", headerComment("react-native-audio-api/common/cpp/audioapi/libs/base64/base64.h")],
]);
for (const name of packages) {
  if (name in NATIVE) continue;
  // React Native's own small packages come without a copy of its license.
  const owner = name.startsWith("@react-native/") ? "react-native" : name;
  found.set(name, packageLicense(name) ?? packageLicense(owner));
}
await Promise.all(
  Object.entries(NATIVE).map(async ([name, path]) => {
    const response = await fetch(`https://raw.githubusercontent.com/${path}`);
    if (!response.ok) throw new Error(`${name}: ${response.status} for ${path}`);
    found.set(name, await response.text());
  }),
);

const texts: string[] = [];
const items = [...found]
  .sort(([a], [b]) =>
    // The app itself comes first.
    a === "Kalimbook" ? -1 : b === "Kalimbook" ? 1 : a.localeCompare(b, "en", { sensitivity: "base" }),
  )
  .map(([name, raw]) => {
    const text = raw && unwrap(raw);
    if (!text) throw new Error(`No license text for ${name}`);
    if (!texts.includes(text)) texts.push(text);
    return { name, text: texts.indexOf(text) };
  });
writeFileSync("src/licenses.json", `${JSON.stringify({ items, texts }, null, 1)}\n`);
console.log(`${items.length} entries, ${texts.length} texts`);
