import { defineConfig } from "vite";

export default defineConfig({
  build: {
    outDir: "dist",
    emptyOutDir: true,

    lib: {
      entry: "src/ha-vega-card.js",
      formats: ["es"],
      fileName: () => "ha-vega-card.js"
    },

    rollupOptions: {
      output: {
        inlineDynamicImports: true
      }
    }
  }
});
