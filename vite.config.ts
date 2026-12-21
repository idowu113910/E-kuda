import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // While developing, calls to /api/... are forwarded to the Render backend,
    // so the browser never calls Render directly (no CORS problem).
    proxy: {
      "/api": {
        target: "https://kuda-backend-icfy.onrender.com",
        changeOrigin: true,
        secure: true,
        timeout: 90000,
        proxyTimeout: 90000,
      },
    },
  },
});
