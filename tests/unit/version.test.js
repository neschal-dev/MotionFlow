import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

describe("version", () => {
  it("is the same in package.json and the CEP manifest", () => {
    const { version } = JSON.parse(read("package.json"));
    const manifest = read("CSXS/manifest.xml");
    expect(manifest).toContain(`ExtensionBundleVersion="${version}"`);
    expect(manifest).toContain(`Id="com.motionflow.cep.panel" Version="${version}"`);
  });
});
