import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const backend = "http://127.0.0.1:8000";

export default defineConfig({
  plugins: [react()],
  server: {
    // In development the frontend talks to the backend through this proxy,
    // so no CORS setup or VITE_API_URL is needed locally.
    proxy: {
      "/issues": backend,
      "/stats": backend,
      "/health": backend,
      "/analyze": backend,
    },
  },
});
