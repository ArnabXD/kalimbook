const { withProjectBuildGradle } = require("expo/config-plugins");
const { version } = require("onnxruntime-react-native/package.json");

// Gradle 9 removed the public VersionNumber that onnxruntime-react-native's build.gradle calls.
const SHIM = "ext.VersionNumber = org.gradle.util.internal.VersionNumber";
// It also asks for latest.integration, which floats ahead of the JS package and iOS.
const PIN = `allprojects { configurations.all { resolutionStrategy.force "com.microsoft.onnxruntime:onnxruntime-android:${version}" } }`;

module.exports = (config) =>
  withProjectBuildGradle(config, (config) => {
    for (const line of [SHIM, PIN])
      if (!config.modResults.contents.includes(line)) config.modResults.contents += `\n${line}\n`;
    return config;
  });
