import assert from "node:assert/strict";
import { test } from "node:test";
import { parseItem } from "./item.ts";

test("accepts an item", () => assert.deepEqual(parseItem('{"beer": " IPA ", "kegs": 4}'), { item: { beer: "IPA", kegs: 4 } }));

for (const body of [undefined, "{", "null", "{}", '{"beer":"IPA"}', '{"beer":" ","kegs":1}', '{"beer":"IPA","kegs":-1}', '{"beer":"IPA","kegs":"4"}']) {
  test(`refuses ${body}`, () => assert.ok("error" in parseItem(body)));
}
