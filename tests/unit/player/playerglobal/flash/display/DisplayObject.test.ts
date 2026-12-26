// flash.display.DisplayObject's hitTestPoint and hitTestObject by bounds,
// as Flash Player 32's projector answers.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createCodegen } from "@swf2es/codegen";
import type { avm2 } from "@swf2es/runtime";
import { Player } from "../../../../../../packages/player/dist/player.js";
import { Scripting } from "../../../../../../packages/player/dist/scripting.js";
import { libraryAbcs } from "../../../../../player/libraries.ts";
import { movie } from "../../../avm1/network.ts";

const wasm = await WebAssembly.compile(
  await readFile(fileURLToPath(import.meta.resolve("@swf2es/codegen/codegen.wasm"))),
);
// This file's own out directory: the other test files compile at the same time.
const out = fileURLToPath(new URL("../../../../out/player-display-object/", import.meta.url));

type Edges = [x0: number, y0: number, x1: number, y1: number];
interface Place {
  x?: number;
  y?: number;
  scaleX?: number;
  scaleY?: number;
  rotation?: number;
}

/** An empty AS3 movie of `version`, and what the tests ask of its objects as AS3 does. */
async function stageOf(version: number) {
  const s = new Scripting(await createCodegen(wasm), { audio: null, realTime: null });
  await s.loadLibraries(libraryAbcs(`${out}libraries/`));
  const player = new Player(movie("", version, true), s);
  await player.start();
  const rt = s.rt;
  const call = (o: unknown, name: string, ...args: unknown[]) =>
    rt.callProperty(o, rt.publicName(name), ...args);
  const place = (o: avm2.AsObject, at: Place) => {
    for (const [name, value] of Object.entries(at)) {
      rt.setProperty(o, rt.publicName(name), value);
    }

    return o;
  };
  const sprite = (at: Place = {}) =>
    place(rt.construct(rt.classNamed("flash.display::Sprite")) as avm2.AsObject, at);
  const box = ([x0, y0, x1, y1]: Edges, at: Place = {}) => {
    const o = sprite(at);
    const graphics = rt.getProperty(o, rt.publicName("graphics"));
    call(graphics, "beginFill", 0);
    call(graphics, "drawRect", x0, y0, x1 - x0, y1 - y0);
    return o;
  };
  const hits = (o: avm2.AsObject, x: number, y: number) => {
    const range = (down: boolean) => {
      const hit: number[] = [];
      for (let i = -400; i < 400; i++) {
        const at = ((down ? y : x) * 20 + i) / 20;
        if (call(o, "hitTestPoint", down ? x : at, down ? at : y)) {
          hit.push(at);
        }
      }

      return hit.length === 0 ? "none" : `${hit[0]} to ${hit[hit.length - 1]}`;
    };
    return `${range(false)}, ${range(true)}`;
  };
  return { s, player, root: player.root.object as avm2.AsObject, call, place, sprite, box, hits };
}

test("hitTestPoint by bounds takes the box on the stage, in whole pixels from SWF 11 on", async () => {
  const answers = async (version: number) => {
    const { player, root, call, place, sprite, box, hits } = await stageOf(version);
    const add = (o: avm2.AsObject, on = root) => call(on, "addChild", o) as avm2.AsObject;
    const lines = [
      hits(add(box([100.85, 50.9, 110.15, 60.95])), 105, 55),
      hits(add(box([-110.85, -60.9, -100.15, -50.95])), -105, -55),
      hits(add(box([0, 0, 10, 10], { x: 100.35, y: 50.95, scaleX: 1.3, rotation: 31 })), 104, 58),
    ];
    // A child of two moved parents, and off the display list.
    const top = sprite({ x: 60.6, y: 40.35, scaleX: 1.1 });
    const child = add(box([0.55, 0.55, 10.4, 10.85], { x: 30.6, y: 10.35, scaleX: 0.9 }), top);
    lines.push(hits(child, 99, 56), hits(add(top), 99, 56));
    // Nothing wide, it is its line all the same.
    lines.push(hits(add(box([100, 50, 110, 60], { x: 105, scaleX: 0 })), 105, 55));

    // The point goes with the main root, what is off the list does not.
    const on = add(box([100, 50, 120, 70]));
    const off = box([100, 50, 120, 70]);
    place(root, { x: 40, y: -20, scaleX: 1.5, rotation: 20 });
    lines.push(hits(on, 110, 60), hits(off, 62, 51));
    player.destroy();
    return lines;
  };

  const exact = [
    "100.85 to 110.15, 50.9 to 60.95",
    "-110.85 to -100.15, -60.9 to -50.95",
    "95.2 to 111.5, 50.95 to 66.2",
    "94.8 to 104.55, 51.25 to 61.55",
    "94.8 to 104.55, 51.25 to 61.55",
    "105 to 105, 50 to 60",
    "97.55 to 122.4, 44.55 to 75.45",
    "54.95 to 69.1, 40.65 to 61.95",
  ];
  const whole = [
    "100 to 110, 51 to 61",
    "-110 to -100, -61 to -51",
    "95 to 111, 51 to 66",
    "94 to 104, 51 to 61",
    "94 to 104, 51 to 61",
    "105 to 105, 50 to 60",
    "97.55 to 122.4, 44.25 to 75.1",
    "54.95 to 69.1, 40.65 to 61.95",
  ];
  assert.deepEqual(await answers(10), exact, "SWF 10");
  assert.deepEqual(await answers(11), whole, "SWF 11");
});

test("hitTestObject touches by boxes in whole pixels from SWF 11 on, each by its own SWF", async () => {
  const pairs: [right: number, left: number][] = [
    [110, 110],
    [110, 110.05],
    [110.85, 110.9],
    [110.9, 110.95],
    [110.85, 111],
    [110.9, 111],
    [110.9, 111.85],
    [110.9, 111.9],
  ];
  for (const [version, expected] of [
    [10, "10000000"],
    [11, "11010110"],
  ] as const) {
    const { player, call, box } = await stageOf(version);
    const touching = pairs.map(([right, left]) =>
      call(box([100, 100, right, 110]), "hitTestObject", box([left, 100, 125, 110])) ? 1 : 0,
    );
    assert.equal(touching.join(""), expected, `SWF ${version}`);
    player.destroy();
  }

  // Of two SWFs, what is in a loaded one's timeline is its own.
  for (const [main, loaded] of [
    [10, 11],
    [11, 10],
  ]) {
    const { s, player, root, call, box } = await stageOf(main);
    const loader = s.rt.construct(s.rt.classNamed("flash.display::Loader")) as avm2.AsObject;
    const bytes = s.rt.construct(s.rt.classNamed("flash.utils::ByteArray")) as avm2.AsObject;
    for (const byte of movie("", loaded, true)) {
      call(bytes, "writeByte", byte);
    }

    call(loader, "loadBytes", bytes);
    call(root, "addChild", loader);
    await s.loads.settled();
    player.tick();
    const content = s.rt.getProperty(loader, s.rt.publicName("content")) as avm2.AsObject;
    const holding = (o: avm2.AsObject, edges: Edges) => call(o, "addChild", box(edges));
    const own = holding(root, [100.5, 50, 110.95, 60]);
    const other = holding(content, [100.5, 50, 110.95, 60]);
    assert.deepEqual(
      [own, other].map((o) => call(o, "hitTestPoint", 100, 55)),
      [main === 11, loaded === 11],
    );
    const right = holding(content, [111, 50, 125, 60]);
    const right2 = holding(root, [111, 50, 125, 60]);
    assert.deepEqual(
      [call(own, "hitTestObject", right), call(right2, "hitTestObject", other)],
      [main === 11, loaded === 11],
    );
    player.destroy();
  }
});
