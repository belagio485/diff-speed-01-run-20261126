import { setFlagsFromString } from "node:v8";
import { readFileSync, writeFileSync } from "node:fs";

setFlagsFromString("--no-incremental-marking");

const { run } = await import("./solve.js");

const inputDir = process.env.MAKEFUN_INPUT_DIR ?? "/input";
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const cases = JSON.parse(readFileSync(inputDir + "/cases.json", "utf8"));
const answers: unknown[] = new Array(cases.length);
for (let i = 0; i < cases.length; i++) {
  answers[i] = run(cases[i].input);
}
writeFileSync(outputDir + "/answers.json", JSON.stringify(answers));
