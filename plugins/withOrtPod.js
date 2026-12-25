const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { withDangerousMod } = require("expo/config-plugins");

const { version } = require("onnxruntime-react-native/package.json");
// nuget.org's hash for this version: change both together.
const SHA512 = "brjMic9KUW3XnGlHlDfc2M6RMqUI3Ykzp6pugj+LeidN08GyWPqXUGgSyRk4UdJ6tEMy9+i0AlHqVwNNkdCynA==";

// React Native 0.88 dropped this declaration and onnxruntime-react-native still casts to it
// (microsoft/onnxruntime#34593). The bridge object it gets still answers -runtime.
const COMPAT = `#ifdef __OBJC__
#import <React/RCTBridge.h>
@interface RCTCxxBridge : RCTBridge
@property (nonatomic, readonly) void *runtime;
@end
#endif
`;

const POST_INSTALL = `    installer.pods_project.targets.select { |t| t.name == 'onnxruntime-react-native' }.each do |target|
      target.build_configurations.each do |c|
        c.build_settings['OTHER_CPLUSPLUSFLAGS'] =
          [*(c.build_settings['OTHER_CPLUSPLUSFLAGS'] || '$(inherited)'), '-include', '"$(PODS_ROOT)/../onnxruntime-c/compat.h"']
      end
    end
`;

/**
 * Two things onnxruntime-react-native needs to build for iOS.
 *
 * The host of the onnxruntime-c pod has a broken certificate (microsoft/onnxruntime#34408),
 * so the same framework comes from Microsoft's NuGet package, as a local pod.
 * shortcut: drop this plugin once download.onnxruntime.ai works again.
 */
module.exports = (config) =>
  withDangerousMod(config, [
    "ios",
    (config) => {
      const { projectRoot, platformProjectRoot } = config.modRequest;
      const nupkg = path.join(projectRoot, "node_modules/.cache", `onnxruntime-${version}.nupkg`);
      const matches = () =>
        fs.existsSync(nupkg) &&
        createHash("sha512").update(fs.readFileSync(nupkg)).digest("base64") === SHA512;
      if (!matches()) {
        fs.mkdirSync(path.dirname(nupkg), { recursive: true });
        const url = `https://api.nuget.org/v3-flatcontainer/microsoft.ml.onnxruntime/${version}/microsoft.ml.onnxruntime.${version}.nupkg`;
        execFileSync("curl", ["-fsSL", "--retry", "2", "--speed-limit", "10000", "--speed-time", "60", "-o", nupkg, url], { stdio: "inherit" });
        if (!matches()) throw new Error(`Wrong checksum for ${url}`);
      }

      const pod = path.join(platformProjectRoot, "onnxruntime-c");
      const zip = "runtimes/ios/native/onnxruntime.xcframework.zip";
      fs.rmSync(pod, { recursive: true, force: true });
      execFileSync("unzip", ["-q", nupkg, zip, "LICENSE", "-d", pod]);
      execFileSync("unzip", ["-q", path.join(pod, zip), "-d", pod]);
      fs.rmSync(path.join(pod, "runtimes"), { recursive: true });
      fs.cpSync(
        path.join(pod, "onnxruntime.xcframework/ios-arm64/onnxruntime.framework/Headers"),
        path.join(pod, "Headers"),
        { recursive: true },
      );
      fs.writeFileSync(
        path.join(pod, "onnxruntime-c.podspec.json"),
        JSON.stringify({
          name: "onnxruntime-c",
          version,
          summary: "ONNX Runtime C/C++ library",
          homepage: "https://github.com/microsoft/onnxruntime",
          license: "MIT",
          authors: "Microsoft",
          source: { http: "file:///dev/null" },
          platforms: { ios: "15.1" },
          static_framework: true,
          vendored_frameworks: "onnxruntime.xcframework",
          source_files: "Headers/*.h",
          weak_frameworks: "CoreML",
          libraries: "c++",
        }),
      );

      fs.writeFileSync(path.join(pod, "compat.h"), COMPAT);

      const podfile = path.join(platformProjectRoot, "Podfile");
      let contents = fs.readFileSync(podfile, "utf8");
      const insert = (anchor, text, after) => {
        if (contents.includes(text)) return;
        if (!anchor.test(contents)) throw new Error(`No ${anchor} in the Podfile`);
        contents = contents.replace(anchor, (found) => (after ? found + text : text + found));
      };
      insert(/^[ \t]*use_expo_modules!\n/m, "  pod 'onnxruntime-c', :path => './onnxruntime-c'\n", false);
      insert(/^[ \t]*post_install do \|installer\|\n/m, POST_INSTALL, true);
      fs.writeFileSync(podfile, contents);
      return config;
    },
  ]);
