const assert = require("node:assert/strict");
const { test } = require("node:test");
const { parseCatalog, isRangeFile } = require("../src/app/training/catalog.js");

test("parses cosmetic markdown variations and sorts modules by id", () => {
  const readme = [
    "| Module | Goal | Platform |",
    "| --- | --- | --- |",
    "  |  [02  Memory  ]( training/02-memory.md )  |  Spot corruption  |  Emulator  |  ",
    "[00 Start](training/00-start.md) | Get started | Hardware",
    "| [01 Stack](training/01-stack.md) | Read the stack | Emulator",
    "",
    "## Setup and first boot",
    "Install the tools.",
    "### Verify",
    "Run the checks.",
    "## Next steps",
    "Not setup content.",
  ].join("\r\n");
  assert.deepEqual(parseCatalog(readme), {
    modules: [
      { id: "00", title: "Start", file: "training/00-start.md", goal: "Get started", platform: "Hardware" },
      { id: "01", title: "Stack", file: "training/01-stack.md", goal: "Read the stack", platform: "Emulator" },
      { id: "02", title: "Memory", file: "training/02-memory.md", goal: "Spot corruption", platform: "Emulator" },
    ],
    setup: "Install the tools.\n### Verify\nRun the checks.",
  });
});

test("keeps the module id and file path allowlist strict", () => {
  const readme = [
    "| [00 Valid](training/00-valid.md) | Goal | Platform |",
    "| [08 Too high](training/08-too-high.md) | Goal | Platform |",
    "| [01 Mismatch](training/00-valid.md) | Goal | Platform |",
    "| [01 Traversal](training/01-../secret.md) | Goal | Platform |",
    "| [01 Absolute](/training/01-absolute.md) | Goal | Platform |",
    "| [01 Upper](training/01-Upper.md) | Goal | Platform |",
    "| [01 Underscore](training/01-under_score.md) | Goal | Platform |",
    "| [01 Script](training/01-script.js) | Goal | Platform |",
    "| [01 Extra](training/01-extra.md) | Goal | Platform | Extra |",
    "| [01 Missing](training/01-missing.md) | Goal |",
    "| [01 Empty](training/01-empty.md) |  | Platform |",
    "| [01](training/01-no-title.md) | Goal | Platform |",
    "| [02 Valid](training/02-valid.md) | Goal | Platform |",
  ].join("\n");
  const { modules } = parseCatalog(readme);
  assert.deepEqual(modules.map(({ id }) => id), ["00", "02"]);
});

test("missing and duplicate modules do not throw or hide the rest", () => {
  const readme = [
    "| [03 Third](training/03-third.md) | Goal | Platform |",
    "| [03 Again](training/03-again.md) | Goal | Platform |",
    "| [00 First](training/00-first.md) | Goal | Platform |",
  ].join("\n");
  const { modules, setup } = parseCatalog(readme);
  assert.deepEqual(modules.map(({ id, title }) => [id, title]), [["00", "First"], ["03", "Third"]]);
  assert.equal(setup, null);
});

test("setup is null when missing or empty", () => {
  assert.equal(parseCatalog("| [00 First](training/00-first.md) | Goal | Platform |").setup, null);
  assert.equal(parseCatalog("## Setup and first boot\r\n\r\n").setup, null);
  assert.equal(parseCatalog("##  Setup  and first boot\nLine one\n## Other\nline").setup, "Line one");
});

test("range file allowlist accepts only README and module paths", () => {
  assert.equal(isRangeFile("README.md"), true);
  assert.equal(isRangeFile("training/00-intro.md"), true);
  assert.equal(isRangeFile("training/08-intro.md"), false);
  assert.equal(isRangeFile("training/00-../x.md"), false);
  assert.equal(isRangeFile("../README.md"), false);
  assert.equal(isRangeFile("training/00-Intro.md"), false);
  assert.equal(isRangeFile("docs/README.md"), false);
});
