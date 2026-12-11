import { describe, expect, it } from "vitest";
import { atHalfRate } from "./frameRate";

const run = (gap: number, n = 12) => Array.from({ length: n }, () => gap);

describe("atHalfRate", () => {
  it("says yes for a phone drawing every 33ms", () => {
    expect(atHalfRate(run(33.3))).toBe(true);
  });
  it("says no for 60Hz and 120Hz", () => {
    expect(atHalfRate(run(16.7))).toBe(false);
    expect(atHalfRate(run(8.3))).toBe(false);
  });
  it("is not fooled by a busy frame now and then", () => {
    expect(atHalfRate([16.7, 16.7, 48, 16.7, 16.7, 70, 16.7, 16.7, 16.7, 16.7])).toBe(false);
  });
  it("ignores stalls and hidden pages", () => {
    expect(atHalfRate([...run(33.3, 8), 400, 2500])).toBe(true);
  });
  it("will not guess from too few frames", () => {
    expect(atHalfRate(run(33.3, 5))).toBeNull();
    expect(atHalfRate([300, 300, 300, 300, 300, 300, 300, 300])).toBeNull();
  });
});
