import { defineConfig } from "@playwright/test";

// Needs a loaded DATABASE_URL and a finished `npm run build`.
export default defineConfig({
  testDir: "e2e",
  use: { baseURL: "http://localhost:3210", channel: process.env.PW_CHANNEL },
  projects: [
    { name: "phone", use: { viewport: { width: 390, height: 844 } } },
    { name: "desktop", use: { viewport: { width: 1280, height: 900 } } },
  ],
  webServer: { command: "npm start -- -p 3210", url: "http://localhost:3210", reuseExistingServer: true },
});
