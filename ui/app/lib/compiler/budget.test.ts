import { lookupBudget, processorBudget } from "./budget";
import type { CompileStats } from "./types";

const stats = (over: Partial<CompileStats> = {}): CompileStats => ({
  processorCount: 10,
  exceptionProcessorCount: 0,
  defaultGroupCount: 1,
  defaultLookupBytes: 0,
  lookupEntryCount: 0,
  longestLookupKeys: [],
  ...over,
});

describe("lookupBudget", () => {
  it("has no average or room estimate without rules", () => {
    const b = lookupBudget(stats());
    expect(b.averageBytes).toBeNull();
    expect(b.roomForMore).toBeNull();
    expect(b.level).toBe("ok");
    expect(b.showAdvice).toBe(false);
  });

  it("estimates how many more rules of the average size fit", () => {
    // 100 rules in 10,000 bytes is 100 B each; 90,000 B are left, so 900 more.
    const b = lookupBudget(
      stats({ defaultLookupBytes: 10_000, lookupEntryCount: 100 }),
    );
    expect(b.percent).toBe(10);
    expect(b.averageBytes).toBe(100);
    expect(b.roomForMore).toBe(900);
  });

  it("warns above the same 80 KB the compiler warns at, and is full above 100 KB", () => {
    expect(lookupBudget(stats({ defaultLookupBytes: 80_000 })).level).toBe(
      "ok",
    );
    expect(lookupBudget(stats({ defaultLookupBytes: 80_001 })).level).toBe(
      "warn",
    );
    expect(lookupBudget(stats({ defaultLookupBytes: 100_000 })).level).toBe(
      "warn",
    );
    expect(lookupBudget(stats({ defaultLookupBytes: 100_001 })).level).toBe(
      "full",
    );
  });

  it("never reports negative room", () => {
    const b = lookupBudget(
      stats({ defaultLookupBytes: 120_000, lookupEntryCount: 1000 }),
    );
    expect(b.roomForMore).toBe(0);
  });

  it("starts suggesting savings from 60 percent", () => {
    expect(lookupBudget(stats({ defaultLookupBytes: 59_000 })).showAdvice).toBe(
      false,
    );
    expect(lookupBudget(stats({ defaultLookupBytes: 60_000 })).showAdvice).toBe(
      true,
    );
  });
});

describe("processorBudget", () => {
  it("uses the 1,000 limit and the 800 warning", () => {
    expect(processorBudget(stats({ processorCount: 800 })).level).toBe("ok");
    expect(processorBudget(stats({ processorCount: 801 })).level).toBe("warn");
    expect(processorBudget(stats({ processorCount: 1001 })).level).toBe("full");
    expect(processorBudget(stats({ processorCount: 250 })).percent).toBe(25);
  });
});
