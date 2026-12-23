const { AndroidConfig, withAndroidStyles } = require("expo/config-plugins");

const { assignStylesValue, getAppThemeGroup } = AndroidConfig.Styles;

/**
 * Android draws the search field itself, so it gets the app's font from a style.
 * Not from the whole theme: that font would replace the bold one of the header title.
 */
module.exports = (config) =>
  withAndroidStyles(config, (config) => {
    config.modResults = assignStylesValue(config.modResults, {
      add: true,
      parent: { name: "SearchField", parent: "Widget.AppCompat.AutoCompleteTextView" },
      name: "android:fontFamily",
      // The name expo-font gives "Anek Latin".
      value: "@font/xml_anek_latin",
    });
    config.modResults = assignStylesValue(config.modResults, {
      add: true,
      parent: getAppThemeGroup(),
      name: "autoCompleteTextViewStyle",
      value: "@style/SearchField",
    });
    return config;
  });
