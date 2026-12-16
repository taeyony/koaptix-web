import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL("../" + path, import.meta.url));
const sheet = read("src/app/pretendard.css").toString();
test("the app loads only self-hosted Pretendard variable subsets, with no full-font preload", () => {
  assert.match(read("src/app/layout.tsx").toString(), /import "\.\/pretendard\.css"/);
  assert.doesNotMatch(["layout.tsx", "globals.css", "design-tokens.css", "pretendard.css"]
    .map(file => read("src/app/" + file)).join("\n"), /PretendardVariable\.woff2|url\(\s*['"]?https?:.*woff/i);
  const paths = [...sheet.matchAll(/url\(([^)]+)\)/g)].map(m => m[1]);
  assert.equal(paths.length, 92);
  assert.equal(new Set(paths).size, paths.length);
  for (const path of paths) {
    assert.match(path, /^\/fonts\/pretendard\/1\.3\.9\/PretendardVariable\.subset\.\d+\.woff2$/);
    assert.equal(read("public" + path).toString("ascii", 0, 4), "wOF2");
  }
  assert.match(read("public/fonts/pretendard/LICENSE").toString(), /SIL OPEN FONT LICENSE/i);
});
test("unicode ranges cover every modern Hangul syllable and the numbers used for rankings", () => {
  const covered = new Set();
  for (const [, start, end] of sheet.matchAll(/U\+([\da-f]+)(?:-([\da-f]+))?/gi)) {
    for (let cp = parseInt(start,16); cp <= parseInt(end ?? start,16); cp++) covered.add(cp);
  }
  for (let cp = 0xac00; cp <= 0xd7a3; cp++) assert.ok(covered.has(cp), String.fromCodePoint(cp));
  for (const ch of "0123456789/.,%㎡") assert.ok(covered.has(ch.codePointAt(0)), ch);
});
