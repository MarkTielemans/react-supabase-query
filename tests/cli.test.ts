import { describe, it, expect } from "vitest";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const runCli = (args: string[], env?: Record<string, string>, cwd?: string) => {
  const nodeBin = process.execPath;
  const cliArgs = [
    // use tsx to run TS directly in tests
    join(process.cwd(), "node_modules", ".bin", process.platform === "win32" ? "tsx.cmd" : "tsx"),
    join(process.cwd(), "src", "cli.ts"),
    ...args,
  ];
  return spawnSync(nodeBin, cliArgs, {
    cwd: cwd || process.cwd(),
    env: { ...process.env, ...(env || {}) },
    encoding: "utf8",
  });
};

describe("CLI", () => {
  it("writes stub when env vars are missing", () => {
    const tmp = mkdtempSync(join(tmpdir(), "rsq-cli-stub-"));
    const out = join(tmp, "tableMeta.ts");

    const res = runCli(["generate", "--out", out], {
      SUPABASE_URL: "",
      SUPABASE_SERVICE_KEY: "",
      // Ensure .env.local isn't picked up for this test
      NODE_ENV: "test"
    }, tmp);

    expect(res.status).toBe(0);
    expect(existsSync(out)).toBe(true);
    const content = readFileSync(out, "utf8");
    expect(content).toContain("export const tableMeta = {} as const");
  });

  it("exits with error on unknown command", () => {
    const res = runCli(["unknown-cmd"], { NODE_ENV: "test" }, process.cwd());
    expect(res.status).not.toBe(0);
    expect(res.stderr || res.stdout).toMatch(/Unknown command/);
  });
});


