import { suggestNamePatterns } from "./namePatterns";

const host = (h: string, count = 1) => ({
  eventName: `CPU Custom Alert detected on ${h} :dev-bu1-bronze`,
  count,
});

describe("suggestNamePatterns", () => {
  it("finds the repeated wording before a variable host", () => {
    const patterns = suggestNamePatterns([
      host("tomcat-frontend01", 10),
      host("tomcat-frontend02", 5),
      host("tomcat-backend01", 2),
      { eventName: "Failure rate increase", count: 40 },
    ]);
    expect(patterns).toHaveLength(1);
    expect(patterns[0]).toMatchObject({
      prefix: "CPU Custom Alert detected on ",
      names: 3,
      occurrences: 17,
    });
  });

  it("cuts back to a word boundary, never mid-word", () => {
    const [p] = suggestNamePatterns([
      host("tomcat-frontend01"),
      host("tomcat-frontend02"),
      host("tomcat-frontend03"),
    ]);
    expect(p.prefix).toBe("CPU Custom Alert detected on ");
    expect(p.prefix.endsWith(" ")).toBe(true);
  });

  it("offers nothing for a few names or for a vague prefix", () => {
    expect(suggestNamePatterns([host("a"), host("b")])).toEqual([]);
    expect(
      suggestNamePatterns([
        { eventName: "Disk full on a", count: 1 },
        { eventName: "Disk full on b", count: 1 },
        { eventName: "Disk full on c", count: 1 },
      ]),
    ).toHaveLength(1);
    expect(
      suggestNamePatterns([
        { eventName: "A x1", count: 1 },
        { eventName: "A x2", count: 1 },
        { eventName: "A x3", count: 1 },
      ]),
    ).toEqual([]);
  });

  it("ranks by volume and limits the list", () => {
    const many = ["Alpha service slow on", "Bravo service slow on"].flatMap(
      (stem, i) =>
        ["x", "y", "z"].map((h) => ({
          eventName: `${stem} ${h}`,
          count: (i + 1) * 10,
        })),
    );
    const ps = suggestNamePatterns(many, { limit: 1 });
    expect(ps).toHaveLength(1);
    expect(ps[0].prefix).toBe("Bravo service slow on ");
  });
});
