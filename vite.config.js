import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import fs from "node:fs";
import path from "node:path";

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "preview-photographs",
      writeBundle({ dir }) {
        if (mode === "demo")
          fs.cpSync("sample", path.join(dir, "sample"), { recursive: true });
      },
    },
  ],
  define: { __DEMO__: JSON.stringify(mode === "demo") },
  build: { sourcemap: false },
}));
