import path from "path";
import maineffect, { load, parse, parseFn } from "../maineffect";

describe("parseFn with a relative path", () => {
  it.each([
    ["without an extension", "./calculator"],
    ["with an extension", "./calculator.js"],
    ["in another folder", "../examples/calculator"],
    ["that is absolute", require.resolve("./calculator")],
    ["relative to the working directory", "./src/examples/calculator.js"],
  ])("should find a file %s", (_, file) => {
    expect(parseFn(file).getSandbox().getFileName()).toBe(
      path.join(__dirname, "calculator.js")
    );
  });

  it("should find a TypeScript file", () => {
    const parsed = parseFn("./typescript/useAccounts");
    expect(parsed.getSandbox().getFileName()).toMatch(/useAccounts\.ts$/);
  });

  it("should work with the aliases", () => {
    [load, parse, maineffect.require].forEach((alias) => {
      expect(alias("./basic/basic").find).toBeInstanceOf(Function);
    });
  });

  it("should say which file is missing", () => {
    expect(() => parseFn("./nope")).toThrow("Cannot find module './nope'");
  });

  it("should leave error stacks as they were", () => {
    const { prepareStackTrace, stackTraceLimit } = Error;
    parseFn("./calculator");
    expect(Error.prepareStackTrace).toBe(prepareStackTrace);
    expect(Error.stackTraceLimit).toBe(stackTraceLimit);
  });
});
