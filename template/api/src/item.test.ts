import assert from "node:assert/strict";
import { test } from "node:test";
import { parseItem } from "./item.ts";

test("accepts an item", () => assert.deepEqual(parseItem('{"text":" hello "}'), { item: { text: "hello" } }));

for (const body of [undefined, "{", "null", "{}", '{"text":" "}']) {
  test(`refuses ${body}`, () => assert.ok("error" in parseItem(body)));
}
