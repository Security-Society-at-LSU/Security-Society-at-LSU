const { spawn } = require("node:child_process");
const { mkdirSync, writeFileSync } = require("node:fs");
const { resolve, join } = require("node:path");

// Exercise the real file loader without requiring a private checkout or GitHub token.
const range = resolve("artifacts/ui/training-range");
mkdirSync(join(range, "training"), { recursive: true });
const catalog = ["| Module | Goal | Platform |", "| --- | --- | --- |"];
for (let i = 0; i < 8; i++) {
  const id = `0${i}`;
  const file = `training/${id}-lesson.md`;
  catalog.push(`| [${id} Lesson ${id}](${file}) | Practice ${id} | Emulator |`);
  writeFileSync(join(range, file), `# Lesson ${id}\nPractice notes for module ${id}.\n`);
}
catalog.push("", "## Setup and first boot", "Prepare your practice workstation.");
writeFileSync(join(range, "README.md"), catalog.join("\n"));

const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    process.env.UI_PRODUCTION === "1" ? "start" : "dev",
    "--port",
    "3100",
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54329",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fixture-key",
      NEXT_PUBLIC_SITE_URL: "http://localhost:3100",
      TRAINING_RANGE_DIR: range,
      TRAINING_RANGE_TOKEN: "",
      VERCEL: "",
      NEXT_PUBLIC_DISCORD_SERVER_ID: "",
      NEXT_PUBLIC_DISCORD_INVITE: "https://discord.gg/fixture",
      NEXT_PUBLIC_UI_TRANSITIONS: process.env.NEXT_PUBLIC_UI_TRANSITIONS || "0",
    },
  },
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => server.kill(signal));
server.on("exit", (code) => process.exit(code ?? 1));
