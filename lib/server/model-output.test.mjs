import assert from "node:assert/strict";
import { test } from "node:test";
import { meaningfulText, recallCards } from "./model-output.ts";

test("rejects the live placeholder regression and malformed answers", () => {
  for (const value of [null, undefined, 123, {}, [], "", "  ", "...", "…", "।", "???", "N/A", "TODO", "[answer]"]) {
    assert.equal(meaningfulText(value, 900), null);
  }
});
test("preserves real Indic answers, short answers and page-grounded refusals", () => {
  for (const text of ["शाम को, स्कूल छूटने के बाद।", "हो", "हाँ", "7", "The page does not say."]) {
    assert.equal(meaningfulText(` ${text} `, 900), text);
  }
});
test("does not accept invalid cards or coerce arbitrary model values to text", () => {
  assert.deepEqual(recallCards({}), []);
  assert.deepEqual(recallCards([{ q: "...", a: "..." }, null, { q: {}, a: "Library" }]), []);
  assert.deepEqual(recallCards([{ q: "...", a: "..." }, { q: " कब? ", a: " शाम को। " }]), [{ q: "कब?", a: "शाम को।" }]);
});
test("caps valid cards after filtering, and bounds text", () => {
  assert.equal(recallCards(Array(5).fill({ q: "When?", a: "After school." })).length, 3);
  assert.equal(meaningfulText("a".repeat(1000), 900)?.length, 900);
});
