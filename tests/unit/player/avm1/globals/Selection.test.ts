// AVM1's Selection: what getFocus gives as the focus moves, moves made from
// an onKillFocus, and setSelection's arguments, as Flash Player 32's
// projector traced each, alike at SWF 6 and 8.
import assert from "node:assert/strict";
import { test } from "node:test";
import { play, take } from "../network.ts";

/** A log of who hears what and has the focus then, and three clips; `p`'s onKillFocus runs `act` once. */
const FOCUS = `
L = function(s) { trace(s + " | " + Selection.getFocus()); };
mk = function(n, d) {
  var c = _root.createEmptyMovieClip(n, d);
  c.focusEnabled = true;
  c.onSetFocus = function(o) { L(n + " set " + o); };
  c.onKillFocus = function(o) {
    L(n + " kill " + o);
    if (n == "p" && _root.act != null) { var f = _root.act; _root.act = null; f(); L("acted"); }
  };
};
listener = new Object();
listener.onSetFocus = function(o, n) { L("listener " + o + " " + n); };
move = function(to, f) {
  _root.act = null;
  Selection.setFocus(null);
  mk("p", 1); mk("q", 2); mk("r", 3);
  Selection.setFocus(p);
  _root.act = f;
  Selection.addListener(listener);
  L(Selection.setFocus(to));
  Selection.removeListener(listener);
};
`;

for (const version of [6, 8]) {
  const moved = async (to: string, act = "null") => {
    const played = await play(`${FOCUS}move(${to}, ${act});`, {}, version);
    const lines = take(played).map((line) => line.replaceAll("_level0.", ""));
    return lines.slice(lines.indexOf("p set null | p") + 1);
  };

  test(`SWF ${version}: what loses the focus has it still as it hears onKillFocus`, async () => {
    assert.deepEqual(await moved(`"q"`), [
      "p kill q | p",
      "q set p | q",
      "listener p q | q",
      "true | q",
    ]);
    assert.deepEqual(await moved("null"), [
      "p kill null | p",
      "listener p null | null",
      "true | null",
    ]);
  });

  test(`SWF ${version}: a move made in an onKillFocus is made, and then the one under way`, async () => {
    const inner = ["p kill r | p", "r set p | r", "listener p r | r", "acted | r"];
    const act = `function() { Selection.setFocus("r"); }`;
    assert.deepEqual(await moved(`"q"`, act), [
      "p kill q | p",
      ...inner,
      "q set p | q",
      "listener p q | q",
      "true | q",
    ]);
    assert.deepEqual(await moved("null", act), [
      "p kill null | p",
      ...inner,
      "listener p null | null",
      "true | null",
    ]);
    assert.deepEqual(await moved(`"q"`, "function() { Selection.setFocus(p); }"), [
      "p kill q | p",
      "acted | p",
      "q set p | q",
      "listener p q | q",
      "true | q",
    ]);
  });

  test(`SWF ${version}: an onKillFocus that clears the focus, or removes what it goes to, leaves none`, async () => {
    const cleared = ["p kill null | p", "listener p null | null", "acted | null"];
    assert.deepEqual(await moved(`"q"`, "function() { Selection.setFocus(null); }"), [
      "p kill q | p",
      ...cleared,
      "listener p null | null",
      "true | null",
    ]);
    assert.deepEqual(await moved(`"q"`, "function() { q.removeMovieClip(); }"), [
      "p kill q | p",
      "acted | p",
      "listener p null | null",
      "true | null",
    ]);
    // What it removes itself is null to what comes next, which gets the focus all the same.
    assert.deepEqual(await moved(`"q"`, "function() { p.removeMovieClip(); }"), [
      "p kill q | p",
      ...cleared,
      "q set null | q",
      "listener null q | q",
      "true | q",
    ]);
  });

  test(`SWF ${version}: hiding a clip takes the focus on its way to it, not the one it is losing`, async () => {
    assert.deepEqual(await moved(`"q"`, "function() { p._visible = false; }"), [
      "p kill q | p",
      "acted | p",
      "q set p | q",
      "listener p q | q",
      "true | q",
    ]);
    assert.deepEqual(await moved(`"q"`, "function() { q._visible = false; }"), [
      "p kill q | p",
      "p kill null | p",
      "listener p null | null",
      "acted | null",
      "q set p | q",
      "listener p q | q",
      "true | q",
    ]);
  });

  test(`SWF ${version}: setSelection takes two arguments, and nothing less or more`, async () => {
    const played = await play(
      `createTextField("t", 1, 0, 0, 100, 20);
var t = _root.t;
t.type = "input";
t.text = "ABCDE";
t.onKillFocus = function() { trace("kill " + Selection.getFocus() + " " + Selection.getBeginIndex()); };
Selection.setFocus(t);
function show(what) {
  t.replaceSel("X");
  trace(what + " " + t.text);
  t.text = "ABCDE";
  Selection.setSelection(0, 1);
}
Selection.setSelection(0, 1);
Selection.setSelection(2); show("one");
Selection.setSelection(); show("none");
Selection.setSelection(2, undefined); show("undefined");
Selection.setSelection(2, 5); show("two");
Selection.setSelection(3, 4, 5); show("three");
Selection.setFocus(null);`,
      {},
      version,
    );

    assert.deepEqual(take(played), [
      "one XBCDE",
      "none XBCDE",
      "undefined XCDE",
      "two ABX",
      "three XBCDE",
      "kill _level0.t -1",
    ]);
  });
}
