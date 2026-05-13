import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "in.botpe.inc",
  appName: "BotPe INC",
  // No bundled web assets — we render the live Vercel app inside the APK shell.
  webDir: "public",
  android: {
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
  },
  server: {
    url: "https://inc-app-nine.vercel.app",
    androidScheme: "https",
    cleartext: false,
  },
};

export default config;
