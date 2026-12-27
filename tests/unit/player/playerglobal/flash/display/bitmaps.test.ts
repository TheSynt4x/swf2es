// A displacement map's rect: Flash Player 32's traces of Bitmaps.as.
import assert from "node:assert/strict";
import { test } from "node:test";
import { as3Traces, skip } from "../../../../as3-traces.ts";

test("a displacement grows a rect as far as its map moves a pixel", { skip }, async () => {
  assert.deepEqual(await as3Traces(import.meta.url, "Bitmaps"), [
    "(x=0, y=5, w=100, h=70)",
    "(x=-9, y=5, w=118, h=70)",
    "(x=40, y=30, w=20, h=20)",
    "(x=36, y=-32737, w=28, h=65554)",
    "(x=40, y=30, w=20, h=20) [object BitmapData]",
    "a disposed map's width Error #2015: Invalid BitmapData.",
  ]);
});
