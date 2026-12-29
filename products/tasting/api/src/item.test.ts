import assert from "node:assert/strict";
import { test } from "node:test";
import { parseItem } from "./item.ts";

test("accepts an item", () => assert.deepEqual(parseItem('{"beer": " IPA ", "rating": 4}'), { item: { beer: "IPA", rating: 4 } }));

for (const body of [undefined, "{", "null", "{}", '{"beer":"IPA"}', '{"beer":" ","rating":1}', '{"beer":"IPA","rating":6}', '{"beer":"IPA","rating":2.5}']) {
  test(`refuses ${body}`, () => assert.ok("error" in parseItem(body)));
}
