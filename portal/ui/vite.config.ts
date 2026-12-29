import { federation } from "@module-federation/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    react(),
    federation({
      name: "portal",
      remotes: {}, // none are known here: src/registry.ts finds them when the page loads
      shared: { react: { singleton: true }, "react-dom": { singleton: true } },
      dts: false,
    }),
  ],
  build: { target: "esnext", chunkSizeWarningLimit: 1000 },
});
