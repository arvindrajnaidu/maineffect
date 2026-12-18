import path from "path";
import { parseFn, parseFnStr } from "../maineffect";

// Istanbul runs the whole file once, which calls connect.
const constants = parseFn("./constants", { connect: () => ({}) });
const call = (name, ...args) => constants.find(name).callWith(...args);

// The path has to be inside the project for istanbul to instrument the source.
const evaluate = (declarations, fileName = "inline.js") =>
  parseFnStr(
    path.join(__dirname, fileName),
    `${declarations}; const get = () => VALUE`
  ).find("get");

describe("plain constants", () => {
  afterEach(() => constants.reset());

  it("should be available without providing them", () => {
    expect(call("getWeek")).toBe(604800000);
    expect(call("getRate", "NY")).toBe(0.04);
    expect(call("getStatus")).toBe("open");
  });

  it("should work next to a provided dependency", () => {
    const orders = jest.fn(() => ["order"]);
    constants.provide("db", { orders });
    expect(call("getOrders")).toEqual(["order"]);
    expect(orders).toHaveBeenCalledWith("paid");
  });

  it("should be replaced by a provided value until reset()", () => {
    constants.provide("RATES", { NY: 1 });
    expect(call("getRate", "NY")).toBe(1);
    constants.reset();
    expect(call("getRate", "NY")).toBe(0.04);
  });

  it("should let a falsy value replace them", () => {
    constants.provide("WEEK", undefined);
    expect(call("getWeek")).toBe(undefined);
  });

  it("should use provided values in the constants that depend on them", () => {
    constants.provide("DAY", 1);
    expect(call("getWeek")).toBe(7);
  });

  it("should be fresh for every call", () => {
    expect(call("addRate", "CA", 1)).toEqual(["NY", "OR", "CA"]);
    expect(call("getRate", "CA")).toBe(undefined);
  });

  it("should not hide a parameter with the same name", () => {
    expect(call("shadow", 1)).toBe(1);
  });

  it("should not be listed as provided", () => {
    call("getWeek");
    expect(constants.getProvisions()).not.toHaveProperty("WEEK");
  });

  it.each([
    ["getOrders", "db"],
    ["getRegion", "region"],
    ["getCount", "count"],
  ])("should not provide what %s needs", (name, missing) => {
    expect(() => call(name)).toThrow(`${missing} is not defined`);
  });

  it("should only evaluate the constants that are used", () => {
    // Evaluating DEFAULT_STATUS would throw
    constants.provide("STATUS", undefined);
    expect(call("getWeek")).toBe(604800000);
    expect(() => call("getStatus")).toThrow();
  });
});

describe.each([
  ["with istanbul", "inline.js"],
  ["without istanbul", "inline.test.js"],
])("plain values %s", (_, fileName) => {
  it.each([
    ["const VALUE = -1", -1],
    ["const VALUE = null", null],
    ["const VALUE = undefined", undefined],
    ["const VALUE = 10n", 10n],
    ["const VALUE = [1, , ...[2]]", [1, undefined, 2]],
    ["const A = { a: 1 }, VALUE = { ...A, ['b']: 2 }", { a: 1, b: 2 }],
    ["const A = 'a'; const VALUE = `${A}b`", "ab"],
    ["const A = 1; const VALUE = A > 1 ? 'x' : A && 'y'", "y"],
    ["const A = { b: { c: 1 } }; const VALUE = A['b'].c", 1],
  ])("should provide %s", (source, value) => {
    expect(evaluate(source, fileName).callWith()).toEqual(value);
  });

  it("should provide a regular expression", () => {
    expect(evaluate("const VALUE = /a+/i", fileName).callWith().test("A")).toBe(true);
  });

  it.each([
    "const VALUE = create()",
    "const VALUE = new Map()",
    "const VALUE = { a: create() }",
    "const VALUE = () => 1",
    "const VALUE = { make() { return 1 } }",
    "const VALUE = Math.PI",
    "const A = create(), VALUE = [A]",
    "const { VALUE } = { VALUE: 1 }",
    "var VALUE = 1",
  ])("should not provide %s", (source) => {
    // Istanbul runs the whole file, so what it uses has to exist there.
    const sandbox = { create: () => 1 };
    const get = parseFnStr(
      path.join(__dirname, fileName),
      `${source}; const get = () => VALUE`,
      sandbox
    ).find("get");
    expect(() => get.callWith()).toThrow("VALUE is not defined");
  });
});

it("should leave out TypeScript types", () => {
  const source = "const A: { b: number } = { b: 1 as const }; const VALUE = (A!).b as number";
  expect(evaluate(source, "inline.ts").callWith()).toBe(1);
});
