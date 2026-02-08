import { defineConfig } from "vite";

export default defineConfig({
  build: {
    lib: {
      entry: "src/risk-sdk.js",
      name: "RiskSDK",
      fileName: "risk-sdk"
    }
  }
});


