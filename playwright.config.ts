import { defineConfig } from "@playwright/test";

const port = 3270;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./e2e",
  forbidOnly: Boolean(process.env.CI),
  workers: 1,
  use: { baseURL, browserName: "chromium", trace: "retain-on-failure" },
  webServer: {
    command: `node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port ${port}`,
    url: baseURL,
    env: { NEXT_TELEMETRY_DISABLED: "1" },
  },
});
