// flash.geom's AS2 classes in node: what a clip keeps of the matrix and the
// colour transform a Transform sets, and Matrix's and ColorTransform's own
// arithmetic, as Flash Player 32 gave them for the same scripts (SWF 8, 10
// and 15 alike).
import assert from "node:assert/strict";
import { test } from "node:test";
import { play, take } from "../network.ts";

test("transform.matrix cuts the translation to twips as _x does, and keeps the rest in single precision", async () => {
  const played = await play(`
var c = _root.createEmptyMovieClip("c", 1);
function kept(at) {
  c.transform.matrix = new flash.geom.Matrix(1, 0, 0, 1, at, -at);
  var m = c.transform.matrix; var r = m.tx + "," + m.ty + " " + c._x + "," + c._y;
  c._x = 0; c._x = at; trace(r + " " + c._x);
}
kept(10.13); kept(-5.08); kept(0.049); kept(-0.049); kept(0.075); kept(-0.075); kept(10.149999); kept(1.15);
kept(107374182.35); kept(107374182.4); kept(-1e10); kept(1/0); kept(0/0);
c.transform.matrix = new flash.geom.Matrix(2.123456789, 0.1, -1e-9, 1e10, "3.129", null); trace(c.transform.matrix);
var d = _root.createEmptyMovieClip("d", 2); d.transform = c.transform; trace(d.transform.matrix);`);

  const least = "-107374182.4";
  assert.deepEqual(take(played), [
    "10.1,-10.1 10.1,-10.1 10.1",
    "-5.05,5.05 -5.05,5.05 -5.05",
    "0,0 0,0 0",
    "0,0 0,0 0",
    "0.05,-0.05 0.05,-0.05 0.05",
    "-0.05,0.05 -0.05,0.05 -0.05",
    "10.1,-10.1 10.1,-10.1 10.1",
    "1.15,-1.15 1.15,-1.15 1.15",
    "107374182.35,-107374182.35 107374182.35,-107374182.35 107374182.35",
    `${least},${least} ${least},${least} ${least}`,
    `${least},${least} ${least},${least} ${least}`,
    `${least},${least} ${least},${least} ${least}`,
    // A NaN goes in as any number that does not fit; _x takes none.
    `${least},${least} ${least},${least} 0`,
    ...Array(2).fill(
      `(a=2.12345671653748, b=0.100000001490116, c=-9.99999971718069e-10, d=10000000000, tx=3.1, ty=${least})`,
    ),
  ]);
});
