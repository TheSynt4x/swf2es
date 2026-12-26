// Places as Flash's own matrices give them, to the twip and the single
// float, for what scripts read of them: ported from Ruffle
// (https://github.com/ruffle-rs/ruffle), render/src/matrix.rs, MIT OR
// Apache-2.0, Copyright (c) 2018-2022 Ruffle LLC and Ruffle contributors.
import type { Matrix } from "@swf2es/format";
import type { DisplayObject } from "./display.js";
import { halfEven, type Rect } from "./geometry.js";

/**
 * A matrix as Flash keeps one: a, b, c and d single floats, the
 * translation in whole twips.
 */
export interface TwipsMatrix {
  a: number;
  b: number;
  c: number;
  d: number;
  tx: number;
  ty: number;
}

const f32 = Math.fround;

/** `m`, in pixels, as Flash keeps it. */
export const twipsMatrix = (m: Matrix): TwipsMatrix => ({
  a: f32(m.a),
  b: f32(m.b),
  c: f32(m.c),
  d: f32(m.d),
  tx: Math.round(m.tx * 20),
  ty: Math.round(m.ty * 20),
});

/** A single float rounded to an int, a half to the even one, out of range -2^31, NaN 0. */
function roundInt(n: number): number {
  if (!Number.isFinite(n)) {
    return 0;
  }

  return n < 2147483648 ? halfEven(n) | 0 : -2147483648;
}

/** `m` then `n`, a child's matrix then its parent's, as Flash concatenates them. */
export function concatTwips(n: TwipsMatrix, m: TwipsMatrix): TwipsMatrix {
  return {
    a: f32(f32(n.a * m.a) + f32(n.c * m.b)),
    b: f32(f32(n.b * m.a) + f32(n.d * m.b)),
    c: f32(f32(n.a * m.c) + f32(n.c * m.d)),
    d: f32(f32(n.b * m.c) + f32(n.d * m.d)),
    tx: roundInt(f32(f32(n.a * m.tx) + f32(n.c * m.ty))) + n.tx,
    ty: roundInt(f32(f32(n.b * m.tx) + f32(n.d * m.ty))) + n.ty,
  };
}

/** `d`'s matrix to the stage's space, as Flash's local_to_global_matrix. */
export function toStageTwips(d: DisplayObject, stage: DisplayObject | null): TwipsMatrix {
  let m = twipsMatrix(d.placed);
  for (let p = d.parent; p !== null && p !== stage; p = p.parent) {
    m = concatTwips(twipsMatrix(p.placed), m);
  }

  return m;
}

/** The inverse of `m`, null for a singular one. */
export function invertTwips(m: TwipsMatrix): TwipsMatrix | null {
  const det = f32(f32(m.a * m.d) - f32(m.b * m.c));
  if (!(Math.abs(det) > 1.1920929e-7)) {
    return null;
  }

  return {
    a: f32(m.d / det),
    b: f32(m.b / -det),
    c: f32(m.c / -det),
    d: f32(m.a / det),
    tx: roundInt(f32(f32(f32(m.d * m.tx) - f32(m.c * m.ty)) / -det)),
    ty: roundInt(f32(f32(f32(m.b * m.tx) - f32(m.a * m.ty)) / det)),
  };
}

/** A point in twips through `m`, rounded to twips as Flash's matrices do. */
export function transformTwips(m: TwipsMatrix, x: number, y: number): [number, number] {
  return [
    roundInt(f32(f32(m.a * x) + f32(m.c * y))) + m.tx,
    roundInt(f32(f32(m.b * x) + f32(m.d * y))) + m.ty,
  ];
}

/**
 * `r`, in pixels, in twips: its own (`m` null), or the box around its
 * corners through `m`, each rounded to twips.
 */
export function rectTwips(r: Rect, m: TwipsMatrix | null): Rect {
  const xMin = Math.round(r.xMin * 20);
  const yMin = Math.round(r.yMin * 20);
  const xMax = Math.round(r.xMax * 20);
  const yMax = Math.round(r.yMax * 20);
  if (m === null) {
    return { xMin, yMin, xMax, yMax };
  }

  const [x0, y0] = transformTwips(m, xMin, yMin);
  const [x1, y1] = transformTwips(m, xMin, yMax);
  const [x2, y2] = transformTwips(m, xMax, yMin);
  const [x3, y3] = transformTwips(m, xMax, yMax);
  return {
    xMin: Math.min(x0, x1, x2, x3),
    yMin: Math.min(y0, y1, y2, y3),
    xMax: Math.max(x0, x1, x2, x3),
    yMax: Math.max(y0, y1, y2, y3),
  };
}
