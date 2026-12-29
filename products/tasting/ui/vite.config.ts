import { federation } from "@module-federation/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./", // its chunks load from wherever this UI is hosted, not from the portal
  plugins: [
    react(),
    federation({
      name: "tasting",
      filename: "remoteEntry.js",
      exposes: { "./App": "./src/App.tsx" },
      shared: { react: { singleton: true }, "react-dom": { singleton: true } },
      dts: false,
    }),
  ],
  build: { target: "esnext" },
});
