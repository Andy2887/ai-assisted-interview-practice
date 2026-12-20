import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// API requests are proxied to the Django dev server.
export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    proxy: {
      "/api": "http://127.0.0.1:8000",
    },
  },
});
