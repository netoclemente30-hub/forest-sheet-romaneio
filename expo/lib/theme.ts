import { DarkTheme, DefaultTheme, type Theme } from "expo-router";
import { colorScheme, useColorScheme } from "nativewind";
import { type ColorValue, DynamicColorIOS, Platform, StyleSheet } from "react-native";

export { innerRadius, radius } from "./radius";

// Spacing steps in pt; the same names as the Tailwind spacing tokens.
export const space = { inline: 4, stack: 8, item: 12, inset: 16, margin: 20, group: 32, pause: 48, hero: 96 } as const;

// One device pixel: the width of every separator line (`border-hairline`, `h-hairline` in classes).
export const hairline = StyleSheet.hairlineWidth;

// Ideia do app: cada tora é reconhecida pela plaqueta azul, como no pátio.
// Hex mirror of the RGB channels in global.css — change a token in both places.
export const palette = {
  light: {
    background: "#f6f8f6",
    foreground: "#14201a",
    card: "#ffffff",
    cardForeground: "#14201a",
    primary: "#1f5a3a",
    primaryForeground: "#ffffff",
    secondary: "#e6ebe7",
    secondaryForeground: "#14201a",
    muted: "#e6ebe7",
    mutedForeground: "#53605a",
    destructive: "#c4001a",
    destructiveForeground: "#ffffff",
    border: "#dfe5e1",
    input: "#e6ebe7",
    plaqueta: "#0b57c2",
    plaquetaForeground: "#ffffff",
  },
  dark: {
    background: "#0e1411",
    foreground: "#f1f5f2",
    card: "#18211c",
    cardForeground: "#f1f5f2",
    primary: "#6fcf97",
    primaryForeground: "#06140c",
    secondary: "#222c26",
    secondaryForeground: "#f1f5f2",
    muted: "#222c26",
    mutedForeground: "#9aa8a0",
    destructive: "#ff5a4f",
    destructiveForeground: "#1a0503",
    border: "#2c3831",
    input: "#222c26",
    plaqueta: "#0b57c2",
    plaquetaForeground: "#ffffff",
  },
} as const;

export type ColorScheme = keyof typeof palette;
export type ThemeColors = (typeof palette)[ColorScheme];

// NativeWind's store is what `dark:` utilities read, so hook colors and utilities cannot disagree.
export function useAppColorScheme(): ColorScheme {
  return useColorScheme().colorScheme === "dark" ? "dark" : "light";
}

export function useThemeColors(): ThemeColors {
  return palette[useAppColorScheme()];
}

/**
 * A color with a light and a dark value, for style props on every platform (`DynamicColorIOS` throws on Android).
 *
 * iOS swaps it natively when the appearance changes. Android and web return the value for the scheme at the time
 * of the call, so call it while rendering a component that re-renders on a scheme change (one using `useThemeColors`).
 */
export function dynamicColor(light: string, dark: string): ColorValue {
  if (Platform.OS === "ios") return DynamicColorIOS({ light, dark });
  return colorScheme.get() === "dark" ? dark : light;
}

function navigationTheme(scheme: ColorScheme, base: Theme): Theme {
  const colors = palette[scheme];
  return {
    ...base,
    colors: {
      primary: colors.primary,
      background: colors.background,
      card: colors.card,
      text: colors.foreground,
      border: colors.border,
      notification: colors.destructive,
    },
  };
}

export const navigationThemes: Record<ColorScheme, Theme> = {
  light: navigationTheme("light", DefaultTheme),
  dark: navigationTheme("dark", DarkTheme),
};
