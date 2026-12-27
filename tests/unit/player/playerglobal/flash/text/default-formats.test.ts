// A field's default format after a script's edits, selections and HTML, and
// what they are written in: Flash Player 32's traces of DefaultFormatsMain.as,
// but for the HTML after an edit, which is in adl's format.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createCodegen } from "@swf2es/codegen";
import { containerEngine } from "../../../../../../oracle/oracle.ts";
import { Player } from "../../../../../../packages/player/dist/player.js";
import { Scripting } from "../../../../../../packages/player/dist/scripting.js";
import { libraryAbcs } from "../../../../../player/libraries.ts";
import { compileScripts } from "../../../../../player/scripts.ts";
import * as w from "../../../../../swf-writer.ts";

// Its own: node runs test files at once, and a compile writes its job list into `out`.
const out = fileURLToPath(new URL("../../../../out/player-default-formats/", import.meta.url));

let skip: string | false = false;
try {
  containerEngine();
} catch (e) {
  skip = (e as Error).message;
}

const wasm = await WebAssembly.compile(
  await readFile(fileURLToPath(import.meta.resolve("@swf2es/codegen/codegen.wasm"))),
);

/** A blue field of 20 pixels in the font 1. */
const field = (id: number, name: string, html: boolean) => [
  w.editText(id, html ? "<p>ab</p>" : "ab", 2000, 400, 0, {
    html,
    multiline: true,
    color: 0xff0000ff,
    font: 1,
    fontHeight: 400,
    ...(html ? { layout: { leftMargin: 40, rightMargin: 60, indent: 80, leading: 100 } } : {}),
  }),
  w.place({ depth: id, character: id, name }),
];

test("a script's edits, selections and HTML take and leave the default format as Flash's do", {
  skip,
}, async () => {
  const name = "DefaultFormatsMain";
  const source = readFileSync(new URL(`./${name}.as`, import.meta.url), "utf8");
  const [abc] = compileScripts([{ name, source }], out).values();
  const swf = w.swf({
    width: 100,
    height: 50,
    frameCount: 1,
    tags: [
      w.fileAttributes(true),
      w.font3({
        id: 1,
        name: "Probe",
        bold: true,
        ascent: 800,
        descent: 200,
        glyphs: [{ char: "a", advance: 500, boxes: [[50, -500, 450, 0]] }],
      }),
      w.doAbc(abc, name),
      w.symbolClass([[0, name]]),
      ...field(2, "plain", false),
      ...field(3, "html", true),
      w.showFrame(),
      w.end(),
    ],
  });
  const lines: string[] = [];
  const scripting = new Scripting(await createCodegen(wasm), {
    print: (line) => lines.push(line),
  });
  await scripting.loadLibraries(libraryAbcs(`${out}libraries/`));
  await new Player(swf, scripting).start();
  assert.deepEqual(lines, [
    "replaceText 0,0 'x': xABCD 12,20,21,22,23 12",
    "replaceText 0,0 '': ABCD 20,21,22,23 12",
    "replaceText 0,1 'x': xBCD 21,21,22,23 21",
    "replaceText 0,1 '': BCD 21,22,23 21",
    "replaceText 1,1 'x': AxBCD 20,20,21,22,23 20",
    "replaceText 1,1 '': ABCD 20,21,22,23 20",
    "replaceText 1,2 'x': AxCD 20,22,22,23 20",
    "replaceText 1,2 '': ACD 20,22,23 20",
    "replaceText 2,4 'x': ABx 20,21,12 20",
    "replaceText 2,4 '': AB 20,21 20",
    "replaceText 4,4 'x': ABCDx 20,21,22,23,23 20",
    "replaceText 4,4 '': ABCD 20,21,22,23 20",
    "replaceText 0,4 'x': x 12 12",
    "replaceText 0,4 '':   12",
    "appendText '': ABCD 20,21,22,23 20",
    "  same text: ABCD 40,40,40,40 20",
    "appendText 'x': ABCDx 40,40,40,40,40 40",
    "  same text: ABCDx 40,40,40,40,40 40",
    "0,0: ABCD 20,21,22,23 12",
    "  same text: ABCD 40,40,40,40 12",
    "replaced: xABCD 12,40,40,40,40 12",
    "  same text: xABCD 12,12,12,12,12 12",
    "1,1: ABCD 20,21,22,23 20",
    "  same text: ABCD 40,40,40,40 20",
    "replaced: xABCD 20,40,40,40,40 20",
    "  same text: xABCD 20,20,20,20,20 20",
    "1,2: ABCD 20,21,22,23 20",
    "  same text: ABCD 40,40,40,40 20",
    "replaced: xABCD 20,40,40,40,40 20",
    "  same text: xABCD 20,20,20,20,20 20",
    "0,4: ABCD 20,21,22,23 20",
    "  same text: ABCD 40,40,40,40 20",
    "replaced: xABCD 20,40,40,40,40 20",
    "  same text: xABCD 20,20,20,20,20 20",
    "4,4: ABCD 20,21,22,23 20",
    "  same text: ABCD 40,40,40,40 20",
    "replaced: xABCD 20,40,40,40,40 20",
    "  same text: xABCD 20,20,20,20,20 20",
    "focused 0,0: ABCD 20,21,22,23 12",
    "  same text: ABCD 40,40,40,40 12",
    "replaced: xABCD 12,40,40,40,40 12",
    "  same text: xABCD 12,12,12,12,12 12",
    "focused 1,1: ABCD 20,21,22,23 20",
    "  same text: ABCD 20,20,20,20 20",
    "replaced: AxBCD 20,20,20,20,20 20",
    "  same text: AxBCD 20,20,20,20,20 20",
    "focused 1,2: ABCD 20,21,22,23 22",
    "  same text: ABCD 22,22,22,22 22",
    "replaced: AxCD 22,22,22,22 22",
    "  same text: AxCD 22,22,22,22 22",
    "focused 0,4: ABCD 20,21,22,23 12",
    "  same text: ABCD 12,12,12,12 12",
    "replaced: x 12 12",
    "  same text: x 12 12",
    "focused 4,4: ABCD 20,21,22,23 23",
    "  same text: ABCD 23,23,23,23 23",
    "replaced: ABCDx 23,23,23,23,23 23",
    "  same text: ABCDx 23,23,23,23,23 23",
    "html: a 66 66",
    "html after appendText: a 66 66",
    "html after defaultTextFormat: a 50 50",
    "html after setSelection: b 50 50",
    "plain Probe 20 255 true false false   left 0 0 0 0 false 0",
    "html Probe 20 255 false false false   center 5 6 7 8 false 2",
    "html after appendText Probe 20 255 false false false   center 5 6 7 8 false 2",
    "html Probe 20 255 false false false   left 2 3 4 5 false 0",
    "html Probe 20 255 false false false   left 2 3 4 5 false 2",
    "html after appendText Probe 20 255 false false false   left 2 3 4 5 false 2",
    "null null",
    "setTextFormat 2,1: ABCD 20,21,22,23 12",
    "2006",
  ]);
  scripting.destroy();
});
