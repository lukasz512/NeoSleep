import { loadFont } from "@remotion/google-fonts/Inter";
import { brandColors } from "../../brand/colors";

export const { fontFamily } = loadFont("normal", { weights: ["400", "600", "800"], subsets: ["latin"] });

export const c = {
  bg: brandColors.primaryDark,
  teal: brandColors.primaryOnDark,
  mint: brandColors.primaryLight,
  logoTeal: "#009383",
  white: "#FFFFFF",
  ink: "#0B1F1D",
  warn: "#F2A93B",
  alert: "#E5534B",
} as const;
