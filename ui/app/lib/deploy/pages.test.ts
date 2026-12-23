import { fetchAllPages } from "./pages";

describe("fetchAllPages", () => {
  it("returns a single page when there is no next key", async () => {
    const fetchPage = jest.fn().mockResolvedValue({ items: [1, 2] });
    expect(await fetchAllPages(fetchPage)).toEqual([1, 2]);
    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(fetchPage).toHaveBeenCalledWith(undefined);
  });

  it("follows next keys, sending each key alone", async () => {
    const pages: Record<string, { items: number[]; nextPageKey?: string }> = {
      first: { items: [1], nextPageKey: "k1" },
      k1: { items: [2], nextPageKey: "k2" },
      k2: { items: [3] },
    };
    const fetchPage = jest.fn(async (key?: string) => pages[key ?? "first"]);
    expect(await fetchAllPages(fetchPage)).toEqual([1, 2, 3]);
    expect(fetchPage.mock.calls.map((c) => c[0])).toEqual([
      undefined,
      "k1",
      "k2",
    ]);
  });

  it("treats a null key as the last page", async () => {
    const fetchPage = jest
      .fn()
      .mockResolvedValue({ items: [1], nextPageKey: null });
    expect(await fetchAllPages(fetchPage)).toEqual([1]);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it("stops on a repeated key", async () => {
    const fetchPage = jest
      .fn()
      .mockResolvedValue({ items: [1], nextPageKey: "same" });
    expect(await fetchAllPages(fetchPage)).toEqual([1, 1]);
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  it("stops after maxPages", async () => {
    let n = 0;
    const fetchPage = jest.fn(async () => ({
      items: [n],
      nextPageKey: `k${++n}`,
    }));
    expect(await fetchAllPages(fetchPage, 3)).toEqual([0, 1, 2]);
  });

  it("propagates a failure", async () => {
    await expect(
      fetchAllPages(async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
  });
});
