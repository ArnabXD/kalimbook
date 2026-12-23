import {
  DarkTheme,
  DefaultTheme,
  type StaticParamList,
  createStaticNavigation,
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import HomeScreen from "./src/screens/HomeScreen";
import LibrariesScreen from "./src/screens/LibrariesScreen";
import LicensesScreen from "./src/screens/LicensesScreen";
import SettingsScreen from "./src/screens/SettingsScreen";
import SongScreen from "./src/screens/SongScreen";
import TunerScreen from "./src/screens/TunerScreen";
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
      options: ({ theme }) => ({
        title: "Kalimbook",
        headerLargeTitle: true,
        headerLargeTitleShadowVisible: false,
        // iOS would blur and tint the bar, leaving a seam above the pinned tabs.
        headerStyle: { backgroundColor: theme.colors.card },
        // On iOS 26 a solid background hides the large title.
        headerLargeStyle: { backgroundColor: "transparent" },
        scrollEdgeEffects: { top: "hidden" },
        headerShadowVisible: false,
        headerLargeTitleStyle: {
          color: theme.colors.text,
          fontFamily: FONTS.text,
          fontWeight: "700",
        },
        headerTitleStyle: {
          fontFamily: FONTS.text,
          fontWeight: "700",
        },
      }),
    },
    Song: {
      screen: SongScreen,
      options: {
        headerBackButtonDisplayMode: "minimal",
        headerShadowVisible: false,
      },
    },
    Settings: {
      screen: SettingsScreen,
      options: { ...PAGE, title: "Settings" },
    },
    Libraries: {
      screen: LibrariesScreen,
      options: { ...PAGE, title: "Song libraries" },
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
        <Navigation theme={theme} />
        <StatusBar style={isDark ? "light" : "dark"} />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
