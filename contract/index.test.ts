import assert from "node:assert/strict";
import { test } from "node:test";
import { groupsIn } from "./index.ts";

test("reads groups in every form they arrive in", () => {
  assert.deepEqual(groupsIn({ "cognito:groups": "[cellar tasting]" }), ["cellar", "tasting"]);
  assert.deepEqual(groupsIn({ "cognito:groups": '["cellar","tasting"]' }), ["cellar", "tasting"]);
  assert.deepEqual(groupsIn({ "cognito:groups": ["cellar"] }), ["cellar"]);
  assert.deepEqual(groupsIn({ "cognito:groups": "[]" }), []);
  assert.deepEqual(groupsIn({}), []);
  assert.deepEqual(groupsIn(undefined), []);
});
