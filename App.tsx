import {
  DarkTheme,
  DefaultTheme,
  type StaticParamList,
  createStaticNavigation,
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { StatusBar } from "expo-status-bar";
import { Linking, useColorScheme } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import HomeScreen from "./src/screens/HomeScreen";
import KalimbaScreen from "./src/screens/KalimbaScreen";
import LibrariesScreen from "./src/screens/LibrariesScreen";
import LibraryScreen from "./src/screens/LibraryScreen";
import LicensesScreen from "./src/screens/LicensesScreen";
import PlayScreen from "./src/screens/PlayScreen";
import SettingsScreen from "./src/screens/SettingsScreen";
import SongScreen from "./src/screens/SongScreen";
import TunerScreen from "./src/screens/TunerScreen";
import { SITE } from "./src/links";
import { FONTS, usePalette } from "./src/theme";

const PAGE = {
  headerTitleStyle: { fontFamily: FONTS.text, fontWeight: "700" },
  headerBackButtonDisplayMode: "minimal",
  headerShadowVisible: false,
} as const;

const RootStack = createNativeStackNavigator({
  screens: {
    Songs: {
      screen: HomeScreen,
      options: {
        title: "Kalimbook",
        // iOS puts the page behind a large title, or behind any bar with a search field. The card
        // and tabs on this page are outside the lists, so nothing would move them below it.
        headerTransparent: false,
        headerShadowVisible: false,
        headerTitleStyle: {
          fontFamily: FONTS.text,
          fontWeight: "700",
        },
      },
    },
    Song: {
      screen: SongScreen,
      options: {
        headerBackButtonDisplayMode: "minimal",
        headerShadowVisible: false,
      },
    },
    Play: {
      screen: PlayScreen,
      // iOS 26 goes back on a swipe from anywhere, which takes the sliders' drags.
      options: { ...PAGE, title: "Play along", fullScreenGestureEnabled: false },
    },
    Settings: {
      screen: SettingsScreen,
      options: { ...PAGE, title: "Settings" },
    },
    Kalimba: {
      screen: KalimbaScreen,
      options: { ...PAGE, title: "My kalimba" },
    },
    Libraries: {
      screen: LibrariesScreen,
      linking: { path: "add", parse: { url: String } },
      options: { ...PAGE, title: "Playlists" },
    },
    Library: {
      screen: LibraryScreen,
      // The screen puts the library's name here.
      options: { ...PAGE, title: "" },
    },
    Licenses: {
      screen: LicensesScreen,
      options: { ...PAGE, title: "Licenses" },
    },
    Tuner: {
      screen: TunerScreen,
      options: { ...PAGE, title: "Tuner" },
    },
  },
});

const Navigation = createStaticNavigation(RootStack);

const LINKING = {
  prefixes: ["kalimbook://", SITE],
  // Keeps Songs under a page opened by a link, so Back works.
  config: { initialRouteName: "Songs" },
  // The default gives up after 150 ms, so a slow start would open Home and lose the link.
  getInitialURL: () => Linking.getInitialURL(),
};

type RootStackParamList = StaticParamList<typeof RootStack>;
declare global {
  namespace ReactNavigation {
    // Empty on purpose: merges the static param list into React Navigation's global type.
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface RootParamList extends RootStackParamList {}
  }
}

export default function App() {
  const c = usePalette();
  const isDark = useColorScheme() === "dark";
  const base = isDark ? DarkTheme : DefaultTheme;
  const theme = {
    ...base,
    fonts: {
      regular: { fontFamily: FONTS.text, fontWeight: "400" },
      medium: { fontFamily: FONTS.text, fontWeight: "500" },
      bold: { fontFamily: FONTS.text, fontWeight: "600" },
      heavy: { fontFamily: FONTS.text, fontWeight: "700" },
    } as const,
    colors: {
      ...base.colors,
      primary: c.accent,
      background: c.bg,
      card: c.bg,
      text: c.text,
      border: c.border,
      notification: c.accent,
    },
  };
  return (
    <GestureHandlerRootView>
      <SafeAreaProvider>
        <Navigation theme={theme} linking={LINKING} />
        <StatusBar style={isDark ? "light" : "dark"} />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
