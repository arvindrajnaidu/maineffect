import path from "path";
import sinon from "sinon";
import { parseFnStr, Stubs } from "../maineffect";

// The path has to be inside the project for istanbul to instrument the source.
const parse = (source, sandbox) =>
  parseFnStr(path.join(__dirname, "inline.js"), source, sandbox);

describe("find() with istanbul", () => {
  test.each(["start", "end", "path", "name", "f", "s"])(
    "should find a function named %s",
    (name) => {
      expect(parse(`const ${name} = () => 1`).find(name).callWith()).toBe(1);
    }
  );
});

describe("stub() on the same root", () => {
  const source = `
    const log = () => { logger.info('a'); logger.error('b') }
    const chain = () => [logger().info('a'), logger().error('b')]
    const mixed = () => logger().stream.info('a')
  `;

  it("should keep earlier members of an object", () => {
    const stubs = Stubs(jest.fn);
    parse(source)
      .find("log")
      .stub("logger.info()", stubs.createStub)
      .stub("logger.error()", stubs.createStub)
      .callWith();
    expect(stubs.getStubs().info).toHaveBeenCalledWith("a");
    expect(stubs.getStubs().error).toHaveBeenCalledWith("b");
  });

  test.each([["jest", () => jest.fn()], ["sinon", () => sinon.stub()]])(
    "should keep earlier members of a returned object with %s",
    (_, create) => {
      const stubs = Stubs(create);
      const fn = parse(source)
        .find("chain")
        .stub("logger().info()", stubs.createStub)
        .stub("logger().error()", stubs.createStub);
      expect(() => fn.callWith()).not.toThrow();
    }
  );

  it("should support an object after a sinon stub", () => {
    const stubs = Stubs(() => sinon.stub());
    parse(source)
      .find("mixed")
      .stub("logger().stream.info()", stubs.createStub)
      .callWith();
    expect(stubs.getStubs().info.calledWith("a")).toBe(true);
  });

  it("should use new stubs when given another creator", () => {
    const parsed = parse(source);
    const first = Stubs(jest.fn);
    parsed.find("chain").stub("logger().info()", first.createStub);
    const second = Stubs(jest.fn);
    parsed
      .find("chain")
      .stub("logger().info()", second.createStub)
      .stub("logger().error()", second.createStub)
      .callWith();
    expect(first.getStubs().logger).not.toHaveBeenCalled();
    expect(second.getStubs().logger).toHaveBeenCalledTimes(2);
  });

  it("should not modify a provided object", () => {
    const logger = { info: () => {} };
    const stubs = Stubs(jest.fn);
    parse(source, { logger }).find("log").stub("logger.error()", stubs.createStub);
    expect(Object.keys(logger)).toEqual(["info"]);
  });
});

describe("reset()", () => {
  it("should restore initial values, including falsy ones", () => {
    const parsed = parse("const get = () => [a, b]", { a: 1, b: 0 });
    parsed.find("get").provide({ a: 2, b: 2 });
    parsed.reset();
    expect(parsed.find("get").callWith()).toEqual([1, 0]);
  });

  it("should remove provided values", () => {
    const parsed = parse("const get = () => typeof a");
    parsed.find("get").provide("a", 1);
    parsed.reset();
    expect(parsed.find("get").callWith()).toBe("undefined");
  });
});

describe("require", () => {
  it("should remove top level requires", () => {
    const result = parse(`
      require('side-effect')
      require('dotenv').config()
      const { a } = require('nope'), kept = 1
      const b = require('nope').b
      const debug = require('debug')('app')
      const get = () => [a, b, debug]
    `)
      .find("get")
      .provide({ a: 1, b: 2, debug: 3 })
      .callWith();
    expect(result).toEqual([1, 2, 3]);
  });

  it("should allow a required value used at the top level to be provided", () => {
    const express = jest.fn();
    parse(
      "const express = require('express'); const app = express(); const get = () => 1",
      { express }
    );
    expect(express).toHaveBeenCalledTimes(1);
  });

  it("should leave a require inside a function to be provided", () => {
    const result = parse("const get = () => require('x').y")
      .find("get")
      .provide("require", () => ({ y: 1 }))
      .callWith();
    expect(result).toBe(1);
  });
});

describe("getFn()", () => {
  const source = "const routes = { handler: wrap(() => 1) }";

  it("should throw when the code can not be evaluated", () => {
    const parsed = parseFnStr("/outside/inline.js", source).find("handler");
    expect(() => parsed.getFn()).toThrow("wrap is not defined");
    expect(() => parsed.callWith()).toThrow("wrap is not defined");
  });

  it("should return the function once its dependencies are provided", () => {
    const fn = parse(source, { wrap: (inner) => inner }).find("handler").getFn();
    expect(fn()).toBe(1);
  });
});

describe("getProvisions()", () => {
  it("should only contain provided values after a call", () => {
    const parsed = parseFnStr("/outside/inline.js", "const get = () => a", { a: 1 });
    parsed.find("get").callWith(2);
    expect(parsed.getProvisions()).toEqual({ a: 1 });
  });
});

describe("find() after providing a value with the same name", () => {
  it.each([
    ["an arrow function", "const get = () => 1"],
    ["a function expression", "const get = function () { return 1 }"],
    ["a function declaration", "function get() { return 1 }"],
  ])("should find %s", (_, source) => {
    const parsed = parse(source);
    parsed.provide("get", () => 2);
    expect(parsed.find("get").callWith()).toBe(1);
  });

  it("should let a recursive function call itself", () => {
    const parsed = parse("const factorial = (n) => (n < 2 ? 1 : n * factorial(n - 1))");
    expect(parsed.find("factorial").callWith(5)).toBe(120);
    parsed.provide("factorial", () => 0);
    expect(parsed.find("factorial").callWith(5)).toBe(120);
  });

  it("should keep the name of the function", () => {
    expect(parse("const get = () => 1").find("get").getFn().name).toBe("get");
  });
});

describe.each([
  ["with istanbul", "inline.js"],
  ["without istanbul", "inline.test.js"],
  ["in TypeScript", "inline.ts"],
])("exports of an import %s", (_, fileName) => {
  const parseFile = (source) =>
    parseFnStr(path.join(__dirname, fileName), `${source}; const get = () => a`);

  it.each([
    "import { a } from './a'; export { a }",
    "import a from './a'; export { a as b }",
    "import * as a from './a'; export { a }",
    "import a from './a'; export default a",
    "const a = require('./a'); export { a }",
    "const { a } = require('./a'); export { a }",
    "export { a } from './a'",
    "export { default } from './a'",
    "export * from './a'",
    "export * as a from './a'",
  ])("should be removed: %s", (source) => {
    const get = parseFile(source).find("get");
    expect(() => get.callWith()).toThrow("a is not defined");
    expect(get.provide("a", 1).callWith()).toBe(1);
  });

  it("should keep the other exports of the same statement", () => {
    const parsed = parseFile("import a from './a'; const b = () => 2; export { a, b }");
    expect(parsed.source()).toMatch(/exports\.b = /);
    expect(parsed.find("b").callWith()).toBe(2);
  });
});
