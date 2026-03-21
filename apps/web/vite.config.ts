import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    allowedHosts: true,
    proxy: {
      "/sessions": { target: "http://localhost:5000", changeOrigin: true },
      "/models": { target: "http://localhost:5000", changeOrigin: true },
      "/chat": { target: "http://localhost:5000", changeOrigin: true },
      "/usage": { target: "http://localhost:5000", changeOrigin: true },
      "/entitlements": { target: "http://localhost:5000", changeOrigin: true },
      "/health": { target: "http://localhost:5000", changeOrigin: true }
    }
  }
});
