// Inherit the outbound network guard in Vitest and its worker processes.
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const guard = path.resolve(__dirname, "test-network-guard.cjs");
const opts = `${process.env.NODE_OPTIONS || ""} --require=${JSON.stringify(guard)}`.trim();
const vitest = path.join(path.dirname(require.resolve("vitest/package.json")), "vitest.mjs");
const result = spawnSync(process.execPath, [vitest, ...process.argv.slice(2)], {
  stdio: "inherit",
  env: { ...process.env, NODE_OPTIONS: opts },
});
if (result.error) throw result.error;
process.exit(result.status ?? 1);
