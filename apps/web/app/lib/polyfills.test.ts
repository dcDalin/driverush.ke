import { describe, expect, it } from "vitest";

import { at, cloneData, hasOwn, installPolyfills } from "./polyfills";

describe("built-ins for old phones' browsers", () => {
  it("reads from either end, as .at() does", () => {
    const list = ["a", "b", "c"];
    expect(at.call(list, 0)).toBe("a");
    expect(at.call(list, -1)).toBe("c");
    expect(at.call(list, -3)).toBe("a");
    expect(at.call(list, 3)).toBeUndefined();
    expect(at.call(list, -4)).toBeUndefined();
    expect(at.call(list, 1.7)).toBe("b");
    expect(at.call(list, Number.NaN)).toBe("a");
    expect(at.call([], -1)).toBeUndefined();
    expect(at.call("road", -1)).toBe("d");
    expect(at.call(new Int8Array([4, 5]), -1)).toBe(5);
  });

  it("answers Object.hasOwn", () => {
    expect(hasOwn({ a: 1 }, "a")).toBe(true);
    expect(hasOwn({ a: 1 }, "toString")).toBe(false);
    expect(hasOwn(Object.create(null) as object, "a")).toBe(false);
  });

  it("copies plain data as structuredClone does", () => {
    const shared = { n: 1 };
    const source = {
      list: [1, Infinity, undefined, null, "x"],
      map: new Map([["k", shared]]),
      set: new Set([shared]),
      when: new Date(0),
      shared,
      again: shared,
      nested: { deep: [{ a: true }] },
    };
    const copy = cloneData(source);
    expect(copy).toEqual(source);
    expect(copy).not.toBe(source);
    expect(copy.nested.deep[0]).not.toBe(source.nested.deep[0]);
    expect(copy.when).not.toBe(source.when);
    // One object twice stays one object, as in the real clone.
    expect(copy.again).toBe(copy.shared);
    expect(copy.map.get("k")).toBe(copy.shared);
  });

  it("keeps a loop a loop", () => {
    const loop: { self?: unknown } = {};
    loop.self = loop;
    const copy = cloneData(loop);
    expect(copy.self).toBe(copy);
  });

  it("refuses what the real clone refuses", () => {
    expect(() => cloneData({ run: () => 1 })).toThrow(/could not be cloned/);
    expect(() => cloneData(new (class Car {})())).toThrow(
      /could not be cloned/,
    );
  });

  it("installs only what is missing, hidden like the real ones", () => {
    const typedProto = {};
    const TypedArray = Object.assign(function TypedArray() {}, {
      prototype: typedProto,
    });
    const Int8 = Object.setPrototypeOf(function Int8() {}, TypedArray);
    const ownClone = () => "own";
    const old = {
      Array: { prototype: {} },
      String: { prototype: {} },
      Int8Array: Int8,
      Object: {},
      structuredClone: ownClone,
    } as unknown as typeof globalThis;
    installPolyfills(old);
    installPolyfills(old);
    expect((old.Array.prototype as { at?: unknown }).at).toBe(at);
    expect((old.String.prototype as { at?: unknown }).at).toBe(at);
    expect((typedProto as { at?: unknown }).at).toBe(at);
    expect((old.Object as { hasOwn?: unknown }).hasOwn).toBe(hasOwn);
    expect(old.structuredClone).toBe(ownClone);
    expect(Object.keys(old.Array.prototype)).toEqual([]);
  });
});
