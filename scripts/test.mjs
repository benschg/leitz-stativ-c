// Starts Vitest from the canonical project path. On Windows a lowercase drive letter
// in the working directory (c:\ instead of C:\) otherwise loads Vitest twice and every
// suite fails with "Cannot read properties of undefined (reading 'config')".
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import path from "node:path";

const root = realpathSync.native(process.cwd());
const bin = path.join(root, "node_modules", "vitest", "vitest.mjs");
const args = process.argv.length > 2 ? process.argv.slice(2) : ["run"];
const { status } = spawnSync(process.execPath, [bin, ...args], { cwd: root, stdio: "inherit" });
process.exit(status ?? 1);
