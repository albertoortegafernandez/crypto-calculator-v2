import nextJest from "next/jest.js";

const config = nextJest({ dir: "./" })({
  testEnvironment: "jest-environment-jsdom",
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  moduleNameMapper: { "^@/(.*)$": "<rootDir>/$1" },
  testMatch: ["<rootDir>/__tests__/**/*.test.[jt]s?(x)"],
  collectCoverageFrom: ["app/api/**/*.ts", "components/**/*.{ts,tsx}", "hooks/**/*.ts", "lib/**/*.ts"],
  coverageThreshold: { global: { statements: 85, branches: 78, functions: 80, lines: 90 } },
});

export default config;
