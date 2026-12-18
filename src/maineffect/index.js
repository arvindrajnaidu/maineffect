import fs from "fs";
import { createRequire } from "module";
import vm from "vm";
import {
  transform,
  transformFromAstSync,
  transformFileSync,
  types,
} from "@babel/core";
import babelTraverse from "@babel/traverse";
import path from "path";

const Sandbox = (fileName, state) => {
  const initialState = { ...state };
  const closures = { ...initialState };
  const sep = (path && path.sep) || "/";
  const namespace = fileName
    .replace(/\./g, "_")
    .replace(/\-/g, "_")
    .split(sep)
    .slice(1)
    .join("_");

  const removedImportNodes = [];
  let constants = new Map();
  return {
    namespace,
    stubs: {},
    set: (key, val) => {
      closures[key] = val;
    },
    reset: () => {
      const closureKeys = Object.keys(closures);
      closureKeys.forEach(key => {
        if (!key.startsWith('cov_')) {
          delete closures[key];
        }
      });
      Object.assign(closures, initialState);
    },
    dump: () => {
      return closures;
    },
    getClosuresCode() {
      return Object.keys(closures).reduce((acc, curr) => {
        return `
${acc}
const ${curr} = getClosureValue("${curr}");
`;
      }, "");
    },
    getClosures() {
      return closures;
    },
    getClosureValue(key) {
      return closures[key];
    },
    getFileName() {
      return fileName;
    },
    addRemovedImportNode(node) {
      removedImportNodes.push(node);
    },
    getRemovedImports () {
      return removedImportNodes;
    },
    setConstants(value) {
      constants = value;
    },
    getConstants() {
      return constants;
    }
  };
};

const getCoverageFnName = (node) => {
  let firstIdentifier = null;
  babelTraverse(node, {
    FunctionDeclaration(path) {
      if (path.node.id.name.indexOf("cov_") === 0) {
        firstIdentifier = path.node.id;
        return;
      }
    },
  });
  return firstIdentifier && firstIdentifier.name;
};

// Matches require('x') and what is commonly read off it at the top of a file:
// require('x').y, require('x')('literal'), require('x').config()
const isRequire = (node) => {
  if (types.isMemberExpression(node)) {
    return isRequire(node.object);
  }
  if (!types.isCallExpression(node) || !node.arguments.every((arg) => types.isLiteral(arg))) {
    return false;
  }
  return types.isIdentifier(node.callee, { name: "require" }) || isRequire(node.callee);
};

// Only top level requires are removed. One inside a function is part of that
// function's behavior, and can be supplied with provide('require', ...).
const removeRequires = (programPath) => {
  programPath.get("body").forEach((statement) => {
    if (statement.isExpressionStatement() && isRequire(statement.node.expression)) {
      statement.remove();
    } else if (statement.isVariableDeclaration()) {
      statement.get("declarations").forEach((declarator) => {
        if (isRequire(declarator.node.init)) {
          declarator.remove();
        }
      });
    }
  });
};

const getImportedNames = (program) => {
  const declarations = program.body.flatMap((node) => {
    if (types.isImportDeclaration(node)) {
      return [node];
    }
    return types.isVariableDeclaration(node)
      ? node.declarations.filter(({ init }) => isRequire(init))
      : [];
  });
  return new Set(
    declarations.flatMap((node) => Object.keys(types.getBindingIdentifiers(node)))
  );
};

// Removes the exports that only pass on an import, because the imports are
// removed as well: export { a }, export default a, export * from './a'
const removeReexports = (programPath) => {
  const imported = getImportedNames(programPath.node);
  const isImported = (node) => types.isIdentifier(node) && imported.has(node.name);

  programPath.get("body").forEach((statement) => {
    const { node } = statement;
    if (statement.isExportAllDeclaration()) {
      statement.remove();
    } else if (statement.isExportDefaultDeclaration()) {
      if (isImported(node.declaration)) {
        statement.remove();
      }
    } else if (statement.isExportNamedDeclaration() && node.specifiers.length > 0) {
      node.specifiers = node.source
        ? []
        : node.specifiers.filter(({ local }) => !isImported(local));
      if (node.specifiers.length === 0) {
        statement.remove();
      }
    }
  });
};

// Type annotations around a value, such as `{ a: 1 } as const`
const TYPE_WRAPPERS = [
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSNonNullExpression",
  "TSTypeAssertion",
  "TypeCastExpression",
];

// Whether an expression is only made of literals, operators, objects, arrays
// and names that isKnown accepts. It never calls anything, so it has no side
// effects and no dependencies.
const isPlain = (node, isKnown) => {
  const check = (child) => isPlain(child, isKnown);
  if (TYPE_WRAPPERS.includes(node.type)) {
    return check(node.expression);
  }
  switch (node.type) {
    case "StringLiteral":
    case "NumericLiteral":
    case "BooleanLiteral":
    case "NullLiteral":
    case "BigIntLiteral":
    case "RegExpLiteral":
      return true;
    case "Identifier":
      return isKnown(node.name);
    case "TemplateLiteral":
      return node.expressions.every(check);
    case "ParenthesizedExpression":
      return check(node.expression);
    case "UnaryExpression":
      return ["+", "-", "!", "~", "typeof", "void"].includes(node.operator)
        && check(node.argument);
    case "BinaryExpression":
    case "LogicalExpression":
      return check(node.left) && check(node.right);
    case "ConditionalExpression":
      return check(node.test) && check(node.consequent) && check(node.alternate);
    case "MemberExpression":
      return check(node.object) && (!node.computed || check(node.property));
    case "ArrayExpression":
      // A hole in an array is null
      return node.elements.every((element) => !element || check(element));
    case "SpreadElement":
      return check(node.argument);
    case "ObjectExpression":
      return node.properties.every(check);
    case "ObjectProperty":
      return (!node.computed || check(node.key)) && check(node.value);
    default:
      return false;
  }
};

const getNames = (node) => {
  const names = new Set();
  types.traverseFast(node, ({ type, name }) => {
    if (type === "Identifier" || type === "JSXIdentifier") {
      names.add(name);
    }
  });
  return names;
};

const getConstantCode = ({ id, init }) => {
  const declaration = types.variableDeclaration("const", [
    types.variableDeclarator(types.identifier(id.name), types.cloneNode(init)),
  ]);
  const unwrapTypes = {
    visitor: {
      Expression(path) {
        while (TYPE_WRAPPERS.includes(path.node.type)) {
          path.replaceWith(path.node.expression);
        }
      },
    },
  };
  return transformFromAstSync(types.program([declaration]), null, {
    configFile: false,
    babelrc: false,
    plugins: [unwrapTypes],
  }).code;
};

// Finds the plain constants at the top of a file, in the order they are
// declared. Maps the name to { code, names }, where names are the ones it uses.
const getPlainConstants = (program) => {
  const constants = new Map();
  const isKnown = (name) =>
    constants.has(name) || ["undefined", "NaN", "Infinity"].includes(name);

  program.body.forEach((node) => {
    const declaration = types.isExportNamedDeclaration(node) ? node.declaration : node;
    if (!types.isVariableDeclaration(declaration, { kind: "const" })) {
      return;
    }
    declaration.declarations.forEach((declarator) => {
      const { id, init } = declarator;
      if (types.isIdentifier(id) && init && isPlain(init, isKnown)) {
        constants.set(id.name, {
          code: getConstantCode(declarator),
          names: getNames(init),
        });
      }
    });
  });
  return constants;
};

const ImportRemover = (onImportRemoved, onConstants) => () => {
  return {
    // Runs before any visitor, because istanbul rewrites the requires and the
    // constants.
    pre(file) {
      // Needs the imports and requires to know what is passed on
      removeReexports(file.path);
      removeRequires(file.path);
      onConstants(getPlainConstants(file.path.node));
    },
    visitor: {
      ImportDeclaration(path, state) {
        onImportRemoved(path.node);
        path.remove();
      },
    },
  };
};

const getIsolatedFn = (init) => {
  return {
    type: "VariableDeclaration",
    declarations: [
      {
        type: "VariableDeclarator",
        id: {
          type: "Identifier",
          name: "__maineffect_evaluated__",
        },
        init: init,
      },
    ],
    kind: "const",
  };
};

const getEvaluatedCode = ({ closureCode, code }) => `
(function () {
    ${closureCode}
    ${code}
    return __maineffect_evaluated__;
})()
`;

// Runs code in which getClosureValue, and any extraGlobals, are global.
const runCode = (code, getClosureValue, extraGlobals = {}) => {
  if (process.env.IS_WEB) {
    global.getClosureValue = getClosureValue;
    try {
      return eval(code);
    } finally {
      delete global.getClosureValue;
    }
  }
  const context = vm.createContext({ ...global, getClosureValue, ...extraGlobals });
  return vm.runInContext(code, context);
};

// Declares the plain constants that the code uses, unless they are provided.
// They are declared again for every evaluation, so a test can not change the
// constants of another one.
const getConstantsCode = (ast, sb) => {
  const constants = sb.getConstants();
  const used = new Set();
  const use = (names) =>
    names.forEach((name) => {
      if (constants.has(name) && !used.has(name) && !Object.keys(sb.getClosures()).includes(name)) {
        used.add(name);
        use(constants.get(name).names);
      }
    });
  use(getNames(ast));
  return [...constants.keys()]
    .filter((name) => used.has(name))
    .map((name) => constants.get(name).code)
    .join("\n");
};

const evaluate = (ast, sb) => {
  const { code } = transformFromAstSync(ast, null, {
    filename: "fake",
  });
  const closureCode = `${sb.getClosuresCode()}\n${getConstantsCode(ast, sb)}`;

  return runCode(getEvaluatedCode({ code, closureCode }), sb.getClosureValue);
};

// Values generated by .stub(), so that later .stub() calls can add to them.
// Maps the value to { isFn, stubCreator, members }, where members is the object
// holding the next items in the chain.
const generatedStubs = new WeakMap();

const setReturnValue = (stub, value) => {
  if (stub.returns) {
    // Sinon
    stub.returns(value);
  } else if (stub.mockReturnValue) {
    // Jest
    stub.mockReturnValue(value);
  } else {
    throw new Error('Unknown stub. Neither Sinon nor Jest');
  }
};

// Matches comments such as /*name:myHandler*/
const hasNameAnnotation = (node, name) =>
  (node.leadingComments || []).some(
    ({ value }) =>
      value.startsWith("name:") && value.replace("name:", "").trim() === name
  );

const isNamed = (node, name) => Boolean(node.id && node.id.name === name);

// Turns `foo = () => {}` into `(() => { const foo = () => {}; return foo })()`.
// In its own scope, foo can call itself and can not clash with a provided foo.
const getScopedFn = (declarator) =>
  types.callExpression(
    types.arrowFunctionExpression(
      [],
      types.blockStatement([
        types.variableDeclaration("const", [declarator]),
        types.returnStatement(types.identifier(declarator.id.name)),
      ])
    ),
    []
  );

const isolate = (node, sb, notFoundMessage) => {
  if (!node) {
    throw new Error(notFoundMessage);
  }
  return CodeFragment(types.program([getIsolatedFn(node)]), sb);
};

const CodeFragment = (ast, sb) => {
  const codeFg = {
    find: (key) => {
      let fn;
      babelTraverse(ast, {
        enter(path) {
          if (fn) {
            path.stop();
          }
        },
        "ArrowFunctionExpression|FunctionExpression": function (path) {
          if (isNamed(path.node, key)) {
            fn = path.node;
          } else if (isNamed(path.parent, key)) {
            fn = types.isVariableDeclarator(path.parent)
              ? getScopedFn(path.parent)
              : path.parent;
          } else if (hasNameAnnotation(path.node, key)) {
            fn = path.node;
          }
          if (fn) {
            path.stop();
          }
        },
        FunctionDeclaration: function (path) {          
          if (path.node.id.name === key) {
            fn = path.node;
            path.stop();
          } else if (path.node.id.name.startsWith("cov_")) {
            // Istanbul's coverage data has keys like start, name and path.
            path.skip();
          }
        },
        ObjectProperty: function (path) {
          if (path.node.key.name === key) {
            fn = path.node.value;
            path.stop();
          }
        },
        "ClassDeclaration|ClassExpression": function (path) {
          if (isNamed(path.node, key) || isNamed(path.parent, key)) {
            fn = path.node.body;
            path.stop();
          }
        },
        Method: function (path) {
          if (path.node.key.name === key) {
            fn = {
              type: "FunctionExpression",
              async: path.node.async,
              params: path.node.params,
              body: path.node.body,
            };
            path.stop();
          }
        },
      });
      return isolate(fn, sb, "Function not found");
    },
    findCallback: (callExpessionName, callbackIndex) => {
      let callback;
      babelTraverse(ast, {
        enter(path) {
          if (callback) {
            path.stop();
          }
        },
        CallExpression: function (path) {
          const callee = path.node.callee;
          if (!callee) return;
          const calleeName = callee.name
            || (callee.type === "MemberExpression"
              && callee.object
              && callee.property
              && `${callee.object.name}.${callee.property.name}`);
          if (calleeName === callExpessionName) {
            callback = path.node.arguments[callbackIndex]
            path.stop();
          }
        },
      });
      return isolate(callback, sb, "Callback or callexpression not found");
    },
    provide: function (key, stub) {
      if (typeof key === "object") {
        Object.keys(key).forEach((k) => {
          sb.set(k, key[k]);
        });
        return CodeFragment(ast, sb);
      }
      sb.set(key, stub);
      return CodeFragment(ast, sb);
    },
    source: () => {
      return transformFromAstSync(ast, null, {
        filename: sb.getFileName(),
        // filename: "fake",
      }).code;
    },
    print: function (logger = console.log) {
      logger(codeFg.source());
      return this;
    },
    callWith(...args) {
      return codeFg.apply(null, ...args);
    },
    apply(thisParam, ...args) {
      return codeFg.getFn().apply(thisParam, args);
    },
    getFn() {
      return evaluate(ast, sb);
    },
    getSandbox() {
      return sb;
    },
    stub: function (key, stubCreator) {
      const items = key.split(".");
      const rootName = items[0].replace("()", "");
      const provision = { [rootName]: sb.getClosureValue(rootName) };
      let members = provision;
      items.forEach((item, index) => {
        const isFn = item.endsWith("()");
        const name = item.replace("()", "");
        const isLast = index === items.length - 1;

        let generated = generatedStubs.get(members[name]);
        const canReuse = generated
          && generated.isFn === isFn
          && generated.stubCreator === stubCreator
          && (!isLast || Object.keys(generated.members).length > 0);
        if (!canReuse) {
          const value = isFn ? stubCreator(name) : {};
          generated = { isFn, stubCreator, members: isFn ? {} : value };
          generatedStubs.set(value, generated);
          members[name] = value;
        }
        if (isFn && !isLast) {
          setReturnValue(members[name], generated.members);
        }
        members = generated.members;
      });
      // console.log(provision);
      this.provide(provision);

      return CodeFragment(ast, sb);
    },
    getAST() {
      return ast;
    },
    getProvisions(){ 
      return sb.dump()
    },
    reset() {      
      sb.reset();
      return CodeFragment(ast, sb);
    }
  };
  codeFg.inject = codeFg.provide;
  return codeFg;
};

const getCodeFragment = ({ ast, code, sb }) => {
  // Let us grab the cov_ function
  const coverageFnName = getCoverageFnName(ast);

  if (coverageFnName) {
    let testCode = `(function(exports, require, module, __filename, __dirname) {
      ${sb.getClosuresCode()}
      ${code}
      return {covFnName: ${coverageFnName}, cov: __coverage__}
      })({}, require, {}, '', '');
    `;

    const { covFnName, cov } = runCode(testCode, sb.getClosureValue, {
      require: global.require ? global.require : () => {},
    });

    global.__coverage__ = cov;
    sb.set(`${coverageFnName}`, covFnName);
  }
  return CodeFragment(ast, sb);
};

// runTransform is given the Babel options, and returns the Babel result.
const parseWith = (fileName, sandbox, options, runTransform) => {
  const sb = Sandbox(fileName, sandbox);
  const { ast, code } = runTransform({
    filename: fileName,
    sourceType: "module",
    ast: true,
    code: true,
    plugins: [ImportRemover(sb.addRemovedImportNode, sb.setConstants), ...options.plugins],
  });
  return getCodeFragment({ ast, code, sb });
};

// The files on the stack, starting with this one.
const getStackFiles = () => {
  const { prepareStackTrace, stackTraceLimit } = Error;
  try {
    Error.stackTraceLimit = Infinity;
    Error.prepareStackTrace = (_, callSites) =>
      callSites.map((callSite) => callSite.getFileName()).filter(Boolean);
    return new Error().stack;
  } finally {
    Error.prepareStackTrace = prepareStackTrace;
    Error.stackTraceLimit = stackTraceLimit;
  }
};

// Resolves ./file and ../file from the file that called parseFn, as require does.
const resolveFile = (fileName) => {
  if (process.env.IS_WEB || !/^\.\.?[\\/]/.test(fileName)) {
    return fileName;
  }
  const [thisFile, ...files] = getStackFiles();
  const caller = files.find((file) => file !== thisFile);
  try {
    return createRequire(caller).resolve(fileName);
  } catch (error) {
    // These used to be relative to the working directory.
    if (fs.existsSync(fileName)) {
      return path.resolve(fileName);
    }
    throw error;
  }
};

export const parseFn = (fileName, sandbox = {}, options = { plugins: [] }) => {
  const fnAbsName = resolveFile(fileName);
  return parseWith(fnAbsName, sandbox, options, (babelOptions) =>
    transformFileSync(fnAbsName, babelOptions)
  );
};

export const parseFnStr = (
  fnAbsName,
  fnStr,
  sandbox = {},
  options = { plugins: [] }
) =>
  parseWith(fnAbsName, sandbox, options, (babelOptions) =>
    transform(fnStr, babelOptions)
  );

export const load = parseFn;
export const parse = parseFn;

export const Stubs = (stubImplementation) => {
  const stubs = {};
  return {
      createStub(stubName){
          stubs[stubName] = stubImplementation();
          return stubs[stubName];
      },
      getStubs() {
          return stubs;
      }
  }
}

export default {
  parseFn,
  load,
  parse: parseFn,
  require: parseFn,
  parseFnStr,
  Stubs,
};
