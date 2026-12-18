export const colors = {
  background: "#F5F8F6",
  surface: "#FFFFFF",
  ink: "#172A26",
  muted: "#6C7D78",
  border: "#E1E9E5",
  brand: "#0B6B5B",
  brandDark: "#075448",
  brandSoft: "#E7F4EF",
  accent: "#E9A44A",
  danger: "#B94C43",
  dangerSoft: "#FBECEA",
  neutralSoft: "#EFF3F1",
} as const;

export default {
  light: {
    text: colors.ink,
    background: colors.surface,
    tint: colors.brand,
    tabIconDefault: colors.muted,
    tabIconSelected: colors.brand,
  },
  dark: {
    text: colors.surface,
    background: colors.ink,
    tint: colors.surface,
    tabIconDefault: colors.muted,
    tabIconSelected: colors.surface,
  },
};
