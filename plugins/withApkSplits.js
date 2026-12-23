const { withAppBuildGradle } = require("expo/config-plugins");

/** With -PsplitApks=true, a release build makes one APK per processor type and a universal one. */
module.exports = (config) =>
  withAppBuildGradle(config, (config) => {
    if (!config.modResults.contents.includes("splitApks")) {
      config.modResults.contents += `
android.splits.abi {
    enable findProperty('splitApks') == 'true'
    reset()
    include(*reactNativeArchitectures.split(','))
    universalApk true
}
`;
    }
    return config;
  });
