import { tagValueExpr } from "./dqlFields";

describe("tagValueExpr", () => {
  it("takes the first element of an array tag, else the string", () => {
    expect(tagValueExpr("primary_tags.bu")).toBe(
      "coalesce(arrayFirst(primary_tags.bu), toString(primary_tags.bu))",
    );
  });
});
