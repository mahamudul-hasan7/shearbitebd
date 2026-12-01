import { spawn } from "node:child_process";
import { once } from "node:events";
const child = spawn(process.execPath, ["--test", "--test-name-pattern=browser QR handover", "tests/auth.integration.test.mjs"], {
  stdio: "inherit", windowsHide: true,
  env: { ...process.env, RUN_QR_BROWSER: "1" },
});
const [code] = await once(child, "exit");
process.exitCode = code ?? 1;
