import { defineConfig } from "vitest/config";
import baseConfig from "./vitest.config";

// Firestore エミュレータを使う結合テスト（pnpm test:emulator から実行する）
export default defineConfig({
  ...baseConfig,
  test: {
    ...baseConfig.test,
    include: ["tests/emulator/**/*.test.ts"],
    // DB ごとに環境変数を変えてモジュールを読み直すので、ファイル単位で直列に実行する
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
