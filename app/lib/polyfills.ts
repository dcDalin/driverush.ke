/**
 * The few newer built-ins the browser code leans on, for phones whose
 * browser predates them (2026-12-11). Opera 64 on Android (Chrome 91) threw
 * "t.at is not a function" on every page: `useMatches().at(-1)` in the
 * root's old Vercel Insights and the offer banner's countdown. Kenya's phones
 * keep old browsers (Opera, Opera Mini's Chrome mode, old Samsung Internet,
 * iOS before 15.4), and the KES 10 ads bring them here.
 *
 *   `.at()`            Chrome 92, Safari 15.4 (arrays, strings, typed arrays)
 *   `Object.hasOwn`    Chrome 93, Safari 15.4
 *   `structuredClone`  Chrome 98, Safari 15.4 (plain data only, here: the
 *                      board referee's state and Lottie files)
 *
 * Imported first by `entry.client.tsx`, so it runs before any other module
 * of the page. Each is installed only where missing, as the standard's own
 * shape (non-enumerable), so a browser that has it keeps its own.
 */

/** `Array.prototype.at` and its siblings, per the standard. */
export function at<T>(this: ArrayLike<T>, index: number): T | undefined {
  const length = this.length;
  const n = Math.trunc(index) || 0;
  const k = n >= 0 ? n : length + n;
  return k < 0 || k >= length ? undefined : this[k];
}

/** `Object.hasOwn`. */
export function hasOwn(object: object, key: PropertyKey): boolean {
  return Object.prototype.hasOwnProperty.call(Object(object), key);
}

/**
 * `structuredClone` for plain data: objects, arrays, Map, Set, Date and
 * primitives, with shared and circular references kept. Anything else (a
 * function, a DOM node) is refused, as the real one does.
 */
export function cloneData<T>(value: T): T {
  const seen = new Map<unknown, unknown>();
  const copy = (v: unknown): unknown => {
    if (v === null || typeof v !== "object") {
      if (typeof v === "function" || typeof v === "symbol")
        throw new DOMException(
          `${String(v)} could not be cloned.`,
          "DataCloneError",
        );
      return v;
    }
    if (seen.has(v)) return seen.get(v);
    if (v instanceof Date) return new Date(v.getTime());
    if (v instanceof Map) {
      const out = new Map();
      seen.set(v, out);
      v.forEach((val, key) => out.set(copy(key), copy(val)));
      return out;
    }
    if (v instanceof Set) {
      const out = new Set();
      seen.set(v, out);
      v.forEach((val) => out.add(copy(val)));
      return out;
    }
    if (Array.isArray(v)) {
      const out: unknown[] = [];
      seen.set(v, out);
      v.forEach((item, i) => {
        out[i] = copy(item);
      });
      return out;
    }
    const proto: unknown = Object.getPrototypeOf(v);
    if (proto !== Object.prototype && proto !== null)
      throw new DOMException(
        "That object could not be cloned.",
        "DataCloneError",
      );
    const out: Record<string, unknown> = {};
    seen.set(v, out);
    for (const key of Object.keys(v))
      out[key] = copy((v as Record<string, unknown>)[key]);
    return out;
  };
  return copy(value) as T;
}

function define(target: object, name: string, value: unknown) {
  if (name in target) return;
  Object.defineProperty(target, name, {
    value,
    writable: true,
    configurable: true,
    enumerable: false,
  });
}

/** Puts whatever is missing in place. Safe to call more than once. */
export function installPolyfills(global: typeof globalThis = globalThis) {
  define(global.Array.prototype, "at", at);
  define(global.String.prototype, "at", at);
  const TypedArray = Object.getPrototypeOf(global.Int8Array) as {
    prototype: object;
  } | null;
  if (TypedArray?.prototype) define(TypedArray.prototype, "at", at);
  define(global.Object, "hasOwn", hasOwn);
  define(global, "structuredClone", cloneData);
}

installPolyfills();
