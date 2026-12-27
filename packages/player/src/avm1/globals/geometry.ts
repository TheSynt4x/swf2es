// flash.geom's Point, Rectangle and Matrix, which Flash wrote in
// ActionScript: plain objects whose methods read and write their
// properties, and call each other and Math, by name, so a script's own
// take their place, and strings are joined where `+` meets one. Each
// method here does what Flash's does in its order, as Flash Player 32's
// traces of getters, setters and replaced methods tell (the corpus's
// `point`, `rectangle` and `matrix`). ActionScript puts a call's arguments
// on the stack from the last to the first, so that is how they are read.
import { avm1 } from "@swf2es/runtime";

type Value = avm1.Value;
type Obj = avm1.Avm1Object;

const { get, set, toNumber: num } = avm1;

export const read = (o: Value, name: string, version: number): Value =>
  o instanceof avm1.Avm1Object ? get(o, name, version) : undefined;

/** `a + b`: joined where either is a string. */
const plus = (a: Value, b: Value, v: number): Value => avm1.add2(b, a, v);
const minus = (a: Value, b: Value, v: number): number => num(a, v) - num(b, v);
const times = (a: Value, b: Value, v: number): number => num(a, v) * num(b, v);

/** `a >= b` as ActionScript has it, not less, so true of a NaN too; `a <= b` is atLeast(b, a). */
const atLeast = (a: Value, b: Value, v: number): boolean => !avm1.lessThan(a, b, v);

/** `o.name(...args)`, a method found as code calls it; undefined where there is none. */
const callMethod = (o: Value, name: string, args: Value[], version: number): Value =>
  o instanceof avm1.Avm1Object ? avm1.callMember(o, name, args, version) : undefined;

/** `_global.flash.geom[name]`, as the realm has it now: undefined where there is none. */
function geomClass(realm: avm1.Realm, name: string, version: number): Value {
  const geom = read(read(realm.global, "flash", version), "geom", version);
  return read(geom, name, version);
}

/** A new `name` of `args`, by the class `flash.geom` has now; -1 where it has none (Ruffle). */
export function makeGeom(realm: avm1.Realm, name: string, args: Value[], version: number): Value {
  const constr = geomClass(realm, name, version);
  return constr instanceof avm1.Avm1Function ? realm.construct(constr, args, version) : -1;
}

/** `(a=1, b=2)`: each value as AVM1 makes it a string. */
export function described(o: Obj, names: string[], version: number, short?: string[]): string {
  const parts = names.map(
    (n, i) => `${short?.[i] ?? n}=${avm1.stringOf(get(o, n, version), version)}`,
  );
  return `(${parts.join(", ")})`;
}

/** A getter, and a setter if given, on `o` as `name`. */
export function accessor(
  realm: avm1.Realm,
  o: Obj,
  name: string,
  getter: avm1.Native,
  setter: avm1.Native | null,
  flags = 0,
): void {
  const p = o.add(name, undefined, flags);
  p.get = realm.method(getter);
  if (setter !== null) {
    p.set = realm.method(setter);
  }
}

/** `Math[name](...args)`, a script's own where it replaced it. */
const math = (realm: avm1.Realm, name: string, args: Value[], v: number): Value =>
  callMethod(get(realm.global, "Math", v), name, args, v);

/** Whether `a` is a `name`, and each of `names` equal in both, read until one is not. */
function sameGeom(
  realm: avm1.Realm,
  name: string,
  names: string[],
  self: Obj,
  other: Value,
  v: number,
): boolean {
  return (
    avm1.instanceOf(realm, other, geomClass(realm, name, v), v) &&
    names.every((n) => avm1.looselyEquals(read(other, n, v), read(self, n, v), v))
  );
}

export function pointClass(realm: avm1.Realm): Obj {
  const NAMES = ["x", "y"];
  const proto = new avm1.Avm1Object(realm.objectProto);
  const constr = realm.classOf(proto, (self, args, v) => {
    if (args.length === 0) {
      set(self, "y", 0, v);
      set(self, "x", 0, v);
    } else {
      set(self, "x", args[0], v);
      set(self, "y", args[1], v);
    }

    return self;
  });
  const point = (x: Value, y: Value, v: number) => makeGeom(realm, "Point", [x, y], v);
  const method = (name: string, f: avm1.Native) => proto.define(name, realm.method(f), 0);

  accessor(
    realm,
    proto,
    "length",
    (self, _, v) => {
      const x = times(get(self, "x", v), get(self, "x", v), v);
      const y = times(get(self, "y", v), get(self, "y", v), v);
      return math(realm, "sqrt", [x + y], v);
    },
    null,
  );
  method("add", (self, args, v) => {
    const y = plus(get(self, "y", v), read(args[0], "y", v), v);
    return point(plus(get(self, "x", v), read(args[0], "x", v), v), y, v);
  });
  method("subtract", (self, args, v) => {
    const y = minus(get(self, "y", v), read(args[0], "y", v), v);
    return point(minus(get(self, "x", v), read(args[0], "x", v), v), y, v);
  });
  method("equals", (self, args, v) => sameGeom(realm, "Point", NAMES, self, args[0], v));
  method("normalize", (self, args, v) => {
    const length = get(self, "length", v);
    if (avm1.lessThan(0, length, v)) {
      const k = num(args[0], v) / num(length, v);
      set(self, "x", times(get(self, "x", v), k, v), v);
      set(self, "y", times(get(self, "y", v), k, v), v);
    }

    return undefined;
  });
  method("offset", (self, args, v) => {
    set(self, "x", plus(get(self, "x", v), args[0], v), v);
    set(self, "y", plus(get(self, "y", v), args[1], v), v);
    return undefined;
  });
  method("clone", (self, _, v) => {
    const y = get(self, "y", v);
    return point(get(self, "x", v), y, v);
  });
  method("toString", (self, _, v) => described(self, NAMES, v));

  const statics = (name: string, f: avm1.Native) => constr.define(name, realm.method(f), 0);
  statics("distance", (_, args, v) =>
    read(callMethod(args[0], "subtract", [args[1]], v), "length", v),
  );
  statics("interpolate", (_, args, v) => {
    const [a, b, f] = args;
    const between = (n: string) => {
      const from = read(b, n, v);
      const way = minus(read(a, n, v), read(b, n, v), v);
      return plus(from, times(f, way, v), v);
    };
    const y = between("y");
    return point(between("x"), y, v);
  });
  statics("polar", (_, args, v) => {
    const [length, angle] = args;
    const y = times(length, math(realm, "sin", [angle], v), v);
    return point(times(length, math(realm, "cos", [angle], v), v), y, v);
  });
  return constr;
}

export function rectangleClass(realm: avm1.Realm): Obj {
  const NAMES = ["x", "y", "width", "height"];
  const proto = new avm1.Avm1Object(realm.objectProto);
  const constr = realm.classOf(proto, (self, args, v) => {
    if (args.length === 0) {
      callMethod(self, "setEmpty", [], v);
    } else {
      for (let i = 0; i < NAMES.length; i++) {
        set(self, NAMES[i], args[i], v);
      }
    }

    return self;
  });
  const method = (name: string, f: avm1.Native) => proto.define(name, realm.method(f), 0);
  const pair = (self: Obj, x: string, y: string, v: number) => {
    const second = get(self, y, v);
    return makeGeom(realm, "Point", [get(self, x, v), second], v);
  };
  /** The far edge on an axis, `o[at] + o[size]`. */
  const end = (o: Value, at: string, size: string, v: number) =>
    plus(read(o, at, v), read(o, size, v), v);
  /** `self[name] += by`, by a number. */
  const grow = (self: Obj, name: string, by: () => Value, v: number) =>
    set(self, name, plus(get(self, name, v), by(), v), v);

  method("clone", (self, _, v) => {
    const args: Value[] = [];
    for (let i = NAMES.length - 1; i >= 0; i--) {
      args[i] = get(self, NAMES[i], v);
    }

    return makeGeom(realm, "Rectangle", args, v);
  });
  method("setEmpty", (self, _, v) => {
    for (let i = NAMES.length - 1; i >= 0; i--) {
      set(self, NAMES[i], 0, v);
    }

    return undefined;
  });
  method(
    "isEmpty",
    (self, _, v) => atLeast(0, get(self, "width", v), v) || atLeast(0, get(self, "height", v), v),
  );

  const nearEdge = (name: string, at: string, size: string) =>
    accessor(
      realm,
      proto,
      name,
      (self, _, v) => get(self, at, v),
      (self, args, v) => {
        grow(self, size, () => minus(get(self, at, v), args[0], v), v);
        set(self, at, args[0], v);
        return undefined;
      },
    );
  const farEdge = (name: string, at: string, size: string) =>
    accessor(
      realm,
      proto,
      name,
      (self, _, v) => end(self, at, size, v),
      (self, args, v) => {
        set(self, size, minus(args[0], get(self, at, v), v), v);
        return undefined;
      },
    );
  nearEdge("left", "x", "width");
  farEdge("right", "x", "width");
  nearEdge("top", "y", "height");
  farEdge("bottom", "y", "height");
  accessor(
    realm,
    proto,
    "topLeft",
    (self, _, v) => pair(self, "x", "y", v),
    (self, args, v) => {
      const [p] = args;
      grow(self, "width", () => minus(get(self, "x", v), read(p, "x", v), v), v);
      grow(self, "height", () => minus(get(self, "y", v), read(p, "y", v), v), v);
      set(self, "x", read(p, "x", v), v);
      set(self, "y", read(p, "y", v), v);
      return undefined;
    },
  );
  accessor(
    realm,
    proto,
    "bottomRight",
    (self, _, v) => {
      const y = end(self, "y", "height", v);
      return makeGeom(realm, "Point", [end(self, "x", "width", v), y], v);
    },
    (self, args, v) => {
      set(self, "width", minus(read(args[0], "x", v), get(self, "x", v), v), v);
      set(self, "height", minus(read(args[0], "y", v), get(self, "y", v), v), v);
      return undefined;
    },
  );
  accessor(
    realm,
    proto,
    "size",
    (self, _, v) => pair(self, "width", "height", v),
    (self, args, v) => {
      set(self, "width", read(args[0], "x", v), v);
      set(self, "height", read(args[0], "y", v), v);
      return undefined;
    },
  );

  // What each takes by an x and a y, given alone or read from a point each time.
  type Read = () => Value;
  const both = (
    name: string,
    pointName: string,
    f: (self: Obj, x: Read, y: Read, v: number) => Value,
  ) => {
    method(name, (self, args, v) =>
      f(
        self,
        () => args[0],
        () => args[1],
        v,
      ),
    );
    method(pointName, (self, args, v) =>
      f(
        self,
        () => read(args[0], "x", v),
        () => read(args[0], "y", v),
        v,
      ),
    );
  };
  both("inflate", "inflatePoint", (self, x, y, v) => {
    set(self, "x", minus(get(self, "x", v), x(), v), v);
    grow(self, "width", () => 2 * num(x(), v), v);
    set(self, "y", minus(get(self, "y", v), y(), v), v);
    grow(self, "height", () => 2 * num(y(), v), v);
    return undefined;
  });
  both("offset", "offsetPoint", (self, x, y, v) => {
    grow(self, "x", x, v);
    grow(self, "y", y, v);
    return undefined;
  });
  // A NaN is at least anything, and less than nothing: undefined, neither in nor out.
  both(
    "contains",
    "containsPoint",
    (self, x, y, v) =>
      atLeast(x(), get(self, "x", v), v) &&
      avm1.lessThan(x(), end(self, "x", "width", v), v) &&
      atLeast(y(), get(self, "y", v), v) &&
      avm1.lessThan(y(), end(self, "y", "height", v), v),
  );
  method("containsRectangle", (self, args, v) => {
    const [r] = args;
    const right = end(r, "x", "width", v);
    const bottom = end(r, "y", "height", v);
    const ownRight = end(self, "x", "width", v);
    const ownBottom = end(self, "y", "height", v);
    return (
      atLeast(read(r, "x", v), get(self, "x", v), v) &&
      avm1.lessThan(read(r, "x", v), ownRight, v) &&
      atLeast(read(r, "y", v), get(self, "y", v), v) &&
      avm1.lessThan(read(r, "y", v), ownBottom, v) &&
      avm1.lessThan(get(self, "x", v), right, v) &&
      atLeast(ownRight, right, v) &&
      avm1.lessThan(get(self, "y", v), bottom, v) &&
      atLeast(ownBottom, bottom, v)
    );
  });

  const isEmpty = (o: Value, v: number) => avm1.toBoolean(callMethod(o, "isEmpty", [], v), v);
  /** `made`, a new Rectangle, from the `near` of self's and `other`'s near edges to the `far` of their far ones. */
  const between = (made: Value, self: Obj, other: Value, near: string, far: string, v: number) => {
    if (!(made instanceof avm1.Avm1Object)) {
      return made;
    }

    const edge = (at: string, name: string) => {
      const theirs = read(other, at, v);
      set(made, at, math(realm, name, [get(self, at, v), theirs], v), v);
    };
    const size = (at: string, name: string) => {
      const theirs = end(other, at, name, v);
      const reached = math(realm, far, [end(self, at, name, v), theirs], v);
      set(made, name, minus(reached, get(made, at, v), v), v);
    };
    edge("x", near);
    edge("y", near);
    size("x", "width");
    size("y", "height");
    return made;
  };
  method("intersection", (self, args, v) => {
    const made = makeGeom(realm, "Rectangle", [], v);
    if (isEmpty(self, v) || isEmpty(args[0], v)) {
      callMethod(made, "setEmpty", [], v);
      return made;
    }

    between(made, self, args[0], "max", "min", v);
    if (atLeast(0, read(made, "width", v), v) || atLeast(0, read(made, "height", v), v)) {
      callMethod(made, "setEmpty", [], v);
    }

    return made;
  });
  method("intersects", (self, args, v) => {
    const shared = callMethod(self, "intersection", [args[0]], v);
    return !isEmpty(shared, v);
  });
  method("union", (self, args, v) => {
    if (isEmpty(self, v)) {
      return callMethod(args[0], "clone", [], v);
    }

    return isEmpty(args[0], v)
      ? callMethod(self, "clone", [], v)
      : between(makeGeom(realm, "Rectangle", [], v), self, args[0], "min", "max", v);
  });
  method("equals", (self, args, v) => sameGeom(realm, "Rectangle", NAMES, self, args[0], v));
  method("toString", (self, _, v) => described(self, NAMES, v, ["x", "y", "w", "h"]));
  return constr;
}

export const MATRIX_NAMES = ["a", "b", "c", "d", "tx", "ty"];

export function matrixClass(realm: avm1.Realm): Obj {
  const proto = new avm1.Avm1Object(realm.objectProto);
  const constr = realm.classOf(proto, (self, args, v) => {
    if (args.length === 0) {
      callMethod(self, "identity", [], v);
    } else {
      for (let i = 0; i < MATRIX_NAMES.length; i++) {
        set(self, MATRIX_NAMES[i], args[i], v);
      }
    }

    return self;
  });
  const method = (name: string, f: avm1.Native) => proto.define(name, realm.method(f), 0);
  /** `self.concat(new flash.geom.Matrix(a, b, c, d, 0, 0))`. */
  const concat = (self: Obj, a: Value, b: Value, c: Value, d: Value, v: number) =>
    callMethod(self, "concat", [makeGeom(realm, "Matrix", [a, b, c, d, 0, 0], v)], v);
  const turned = (o: Value, name: string, v: number) => !avm1.looselyEquals(read(o, name, v), 0, v);

  method("concat", (self, args, v) => {
    const [m] = args;
    const by = (own: string, other: string) => times(get(self, own, v), read(m, other, v), v);
    let a = by("a", "a");
    let d = by("d", "d");
    let tx = plus(by("tx", "a"), read(m, "tx", v), v);
    let ty = plus(by("ty", "d"), read(m, "ty", v), v);
    let b = 0;
    let c = 0;
    if (turned(self, "b", v) || turned(self, "c", v) || turned(m, "b", v) || turned(m, "c", v)) {
      a += by("b", "c");
      d += by("c", "b");
      b += by("a", "b") + by("b", "d");
      c += by("c", "a") + by("d", "c");
      tx = plus(tx, by("ty", "c"), v);
      ty = plus(ty, by("tx", "b"), v);
    }

    set(self, "a", a, v);
    set(self, "b", b, v);
    set(self, "c", c, v);
    set(self, "d", d, v);
    set(self, "tx", tx, v);
    set(self, "ty", ty, v);
    return undefined;
  });
  method("invert", (self, _, v) => {
    // Without a turn or skew each axis is inverted alone, and one flattened to 0 leaves the other be.
    if (!turned(self, "b", v) && !turned(self, "c", v)) {
      set(self, "a", 1 / num(get(self, "a", v), v), v);
      set(self, "d", 1 / num(get(self, "d", v), v), v);
      set(self, "c", 0, v);
      set(self, "b", 0, v);
      set(self, "tx", -times(get(self, "a", v), get(self, "tx", v), v), v);
      set(self, "ty", -times(get(self, "d", v), get(self, "ty", v), v), v);
      return undefined;
    }

    const a = num(get(self, "a", v), v);
    const b = num(get(self, "b", v), v);
    const c = num(get(self, "c", v), v);
    const d = num(get(self, "d", v), v);
    const det = a * d - b * c;
    if (det === 0) {
      return callMethod(self, "identity", [], v);
    }

    const k = 1 / det;
    set(self, "a", d * k, v);
    set(self, "b", -b * k, v);
    set(self, "c", -c * k, v);
    set(self, "d", a * k, v);
    const ty = get(self, "ty", v);
    const place = makeGeom(realm, "Point", [get(self, "tx", v), ty], v);
    const moved = callMethod(self, "deltaTransformPoint", [place], v);
    set(self, "tx", -num(read(moved, "x", v), v), v);
    set(self, "ty", -num(read(moved, "y", v), v), v);
    return undefined;
  });
  // A rotation not given is NaN; a translation not given is 0.
  method("createBox", (self, args, v) => {
    callMethod(self, "identity", [], v);
    callMethod(self, "rotate", [args[2]], v);
    callMethod(self, "scale", [args[0], args[1]], v);
    set(self, "tx", args.length > 3 ? args[3] : 0, v);
    set(self, "ty", args.length > 4 ? args[4] : 0, v);
    return undefined;
  });
  method("createGradientBox", (self, args, v) => {
    const [width, height] = args;
    const angle = args.length > 2 ? args[2] : 0;
    const ty = plus(args.length > 4 ? args[4] : 0, num(height, v) / 2, v);
    const tx = plus(args.length > 3 ? args[3] : 0, num(width, v) / 2, v);
    const sy = num(height, v) / 1638.4;
    return callMethod(self, "createBox", [num(width, v) / 1638.4, sy, angle, tx, ty], v);
  });
  method("clone", (self, _, v) => {
    const args: Value[] = [];
    for (let i = MATRIX_NAMES.length - 1; i >= 0; i--) {
      args[i] = get(self, MATRIX_NAMES[i], v);
    }

    return makeGeom(realm, "Matrix", args, v);
  });
  method("identity", (self, _, v) => {
    set(self, "d", 1, v);
    set(self, "a", 1, v);
    set(self, "c", 0, v);
    set(self, "b", 0, v);
    set(self, "ty", 0, v);
    set(self, "tx", 0, v);
    return undefined;
  });
  method("rotate", (self, args, v) => {
    const cos = math(realm, "cos", [args[0]], v);
    const sin = math(realm, "sin", [args[0]], v);
    concat(self, cos, sin, -num(sin, v), cos, v);
    return undefined;
  });
  method("translate", (self, args, v) => {
    set(self, "tx", plus(get(self, "tx", v), args[0], v), v);
    set(self, "ty", plus(get(self, "ty", v), args[1], v), v);
    return undefined;
  });
  method("scale", (self, args, v) => {
    concat(self, args[0], 0, 0, args[1], v);
    return undefined;
  });
  method("deltaTransformPoint", (self, args, v) => {
    const by = (own: string, other: string) => times(get(self, own, v), read(args[0], other, v), v);
    const y = by("d", "y") + by("b", "x");
    return makeGeom(realm, "Point", [by("a", "x") + by("c", "y"), y], v);
  });
  method("transformPoint", (self, args, v) => {
    const by = (own: string, other: string) => times(get(self, own, v), read(args[0], other, v), v);
    const y = plus(by("d", "y") + by("b", "x"), get(self, "ty", v), v);
    const x = plus(by("a", "x") + by("c", "y"), get(self, "tx", v), v);
    return makeGeom(realm, "Point", [x, y], v);
  });
  method("toString", (self, _, v) => described(self, MATRIX_NAMES, v));
  return constr;
}
