import { describe, expect, it } from "vitest";

import { isForeignException } from "./foreign-errors";

const error = (...filenames: (string | undefined)[]) => ({
  type: "Error",
  value: "Error invoking postMessage: Java object is gone",
  stacktrace: {
    type: "raw",
    frames: filenames.map((filename) => ({ filename, lineno: 1, colno: 9 })),
  },
});

describe("errors that are not ours", () => {
  it("drops Facebook and Instagram's in-app browser loggers", () => {
    expect(
      isForeignException({
        $exception_list: [
          error(
            "iabjs://navigation_performance_logger_android",
            "iabjs://navigation_performance_logger_android",
          ),
        ],
      }),
    ).toBe(true);
  });

  it("drops a browser extension's own error", () => {
    expect(
      isForeignException({
        $exception_list: [error("chrome-extension://abc/content.js")],
      }),
    ).toBe(true);
  });

  it("keeps an error with one frame of ours", () => {
    expect(
      isForeignException({
        $exception_list: [
          error(
            "iabjs://navigation_performance_logger_android",
            "https://driverush.ke/assets/entry.client-abc.js",
          ),
        ],
      }),
    ).toBe(false);
  });

  it("keeps an error with nothing to judge by", () => {
    expect(isForeignException({ $exception_list: [error()] })).toBe(false);
    expect(isForeignException({ $exception_list: [error(undefined)] })).toBe(
      false,
    );
    expect(isForeignException({ $exception_list: [] })).toBe(false);
    expect(isForeignException({})).toBe(false);
    expect(isForeignException(undefined)).toBe(false);
  });

  it("keeps a chain whose cause is ours", () => {
    expect(
      isForeignException({
        $exception_list: [
          error("iabjs://navigation_performance_logger_android"),
          error("https://driverush.ke/assets/board-abc.js"),
        ],
      }),
    ).toBe(false);
  });
});
