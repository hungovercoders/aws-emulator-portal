import assert from "node:assert/strict";
import { test } from "node:test";
import { parseItem } from "./item.ts";

test("accepts an item", () => assert.deepEqual(parseItem('{"person": " Sam ", "day": "2027-01-01"}'), { item: { person: "Sam", day: "2027-01-01" } }));

for (const body of [undefined, "{", "null", "{}", '{"person":"Sam"}', '{"person":" ","day":"2027-01-01"}', '{"person":"Sam","day":"Friday"}', '{"person":"Sam","day":"2027-02-31"}']) {
  test(`refuses ${body}`, () => assert.ok("error" in parseItem(body)));
}
