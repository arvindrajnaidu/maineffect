(function webpackUniversalModuleDefinition(root, factory) {
	if(typeof exports === 'object' && typeof module === 'object')
		module.exports = factory(require("@babel/core"), require("@babel/traverse"));
	else if(typeof define === 'function' && define.amd)
		define(["@babel/core", "@babel/traverse"], factory);
	else if(typeof exports === 'object')
		exports["maineffect"] = factory(require("@babel/core"), require("@babel/traverse"));
	else
		root["maineffect"] = factory(root["@babel/core"], root["@babel/traverse"]);
})(global, (__WEBPACK_EXTERNAL_MODULE__774__, __WEBPACK_EXTERNAL_MODULE__367__) => {
return /******/ (() => { // webpackBootstrap
/******/ 	"use strict";
/******/ 	var __webpack_modules__ = ({

/***/ 154
(module) {

module.exports = require("vm");

/***/ },

/***/ 339
(module) {

module.exports = require("module");

/***/ },

/***/ 367
(module) {

module.exports = __WEBPACK_EXTERNAL_MODULE__367__;

/***/ },

/***/ 774
(module) {

module.exports = __WEBPACK_EXTERNAL_MODULE__774__;

/***/ },

/***/ 896
(module) {

module.exports = require("fs");

/***/ },

/***/ 928
(module) {

module.exports = require("path");

/***/ }

/******/ 	});
/************************************************************************/
/******/ 	// The module cache
/******/ 	var __webpack_module_cache__ = {};
/******/ 	
/******/ 	// The require function
/******/ 	function __webpack_require__(moduleId) {
/******/ 		// Check if module is in cache
/******/ 		var cachedModule = __webpack_module_cache__[moduleId];
/******/ 		if (cachedModule !== undefined) {
/******/ 			return cachedModule.exports;
/******/ 		}
/******/ 		// Create a new module (and put it into the cache)
/******/ 		var module = __webpack_module_cache__[moduleId] = {
/******/ 			// no module.id needed
/******/ 			// no module.loaded needed
/******/ 			exports: {}
/******/ 		};
/******/ 	
/******/ 		// Execute the module function
/******/ 		__webpack_modules__[moduleId](module, module.exports, __webpack_require__);
/******/ 	
/******/ 		// Return the exports of the module
/******/ 		return module.exports;
/******/ 	}
/******/ 	
/************************************************************************/
/******/ 	/* webpack/runtime/compat get default export */
/******/ 	(() => {
/******/ 		// getDefaultExport function for compatibility with non-harmony modules
/******/ 		__webpack_require__.n = (module) => {
/******/ 			var getter = module && module.__esModule ?
/******/ 				() => (module['default']) :
/******/ 				() => (module);
/******/ 			__webpack_require__.d(getter, { a: getter });
/******/ 			return getter;
/******/ 		};
/******/ 	})();
/******/ 	
/******/ 	/* webpack/runtime/define property getters */
/******/ 	(() => {
/******/ 		// define getter functions for harmony exports
/******/ 		__webpack_require__.d = (exports, definition) => {
/******/ 			for(var key in definition) {
/******/ 				if(__webpack_require__.o(definition, key) && !__webpack_require__.o(exports, key)) {
/******/ 					Object.defineProperty(exports, key, { enumerable: true, get: definition[key] });
/******/ 				}
/******/ 			}
/******/ 		};
/******/ 	})();
/******/ 	
/******/ 	/* webpack/runtime/hasOwnProperty shorthand */
/******/ 	(() => {
/******/ 		__webpack_require__.o = (obj, prop) => (Object.prototype.hasOwnProperty.call(obj, prop))
/******/ 	})();
/******/ 	
/************************************************************************/
var __webpack_exports__ = {};
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   "default": () => (maineffect)
/* harmony export */ });
/* unused harmony exports parseFn, parseFnStr, load, parse, Stubs */
/* harmony import */ var fs__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(896);
/* harmony import */ var fs__WEBPACK_IMPORTED_MODULE_0___default = /*#__PURE__*/__webpack_require__.n(fs__WEBPACK_IMPORTED_MODULE_0__);
/* harmony import */ var module__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(339);
/* harmony import */ var module__WEBPACK_IMPORTED_MODULE_1___default = /*#__PURE__*/__webpack_require__.n(module__WEBPACK_IMPORTED_MODULE_1__);
/* harmony import */ var vm__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(154);
/* harmony import */ var vm__WEBPACK_IMPORTED_MODULE_2___default = /*#__PURE__*/__webpack_require__.n(vm__WEBPACK_IMPORTED_MODULE_2__);
/* harmony import */ var _babel_core__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(774);
/* harmony import */ var _babel_core__WEBPACK_IMPORTED_MODULE_3___default = /*#__PURE__*/__webpack_require__.n(_babel_core__WEBPACK_IMPORTED_MODULE_3__);
/* harmony import */ var _babel_traverse__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(367);
/* harmony import */ var _babel_traverse__WEBPACK_IMPORTED_MODULE_4___default = /*#__PURE__*/__webpack_require__.n(_babel_traverse__WEBPACK_IMPORTED_MODULE_4__);
/* harmony import */ var path__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(928);
/* harmony import */ var path__WEBPACK_IMPORTED_MODULE_5___default = /*#__PURE__*/__webpack_require__.n(path__WEBPACK_IMPORTED_MODULE_5__);







const Sandbox = (fileName, state) => {
  const initialState = { ...state };
  const closures = { ...initialState };
  const sep = ((path__WEBPACK_IMPORTED_MODULE_5___default()) && (path__WEBPACK_IMPORTED_MODULE_5___default().sep)) || "/";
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
  _babel_traverse__WEBPACK_IMPORTED_MODULE_4___default()(node, {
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
  if (_babel_core__WEBPACK_IMPORTED_MODULE_3__.types.isMemberExpression(node)) {
    return isRequire(node.object);
  }
  if (!_babel_core__WEBPACK_IMPORTED_MODULE_3__.types.isCallExpression(node) || !node.arguments.every((arg) => _babel_core__WEBPACK_IMPORTED_MODULE_3__.types.isLiteral(arg))) {
    return false;
  }
  return _babel_core__WEBPACK_IMPORTED_MODULE_3__.types.isIdentifier(node.callee, { name: "require" }) || isRequire(node.callee);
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
    if (_babel_core__WEBPACK_IMPORTED_MODULE_3__.types.isImportDeclaration(node)) {
      return [node];
    }
    return _babel_core__WEBPACK_IMPORTED_MODULE_3__.types.isVariableDeclaration(node)
      ? node.declarations.filter(({ init }) => isRequire(init))
      : [];
  });
  return new Set(
    declarations.flatMap((node) => Object.keys(_babel_core__WEBPACK_IMPORTED_MODULE_3__.types.getBindingIdentifiers(node)))
  );
};

// Removes the exports that only pass on an import, because the imports are
// removed as well: export { a }, export default a, export * from './a'
const removeReexports = (programPath) => {
  const imported = getImportedNames(programPath.node);
  const isImported = (node) => _babel_core__WEBPACK_IMPORTED_MODULE_3__.types.isIdentifier(node) && imported.has(node.name);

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
  _babel_core__WEBPACK_IMPORTED_MODULE_3__.types.traverseFast(node, ({ type, name }) => {
    if (type === "Identifier" || type === "JSXIdentifier") {
      names.add(name);
    }
  });
  return names;
};

const getConstantCode = ({ id, init }) => {
  const declaration = _babel_core__WEBPACK_IMPORTED_MODULE_3__.types.variableDeclaration("const", [
    _babel_core__WEBPACK_IMPORTED_MODULE_3__.types.variableDeclarator(_babel_core__WEBPACK_IMPORTED_MODULE_3__.types.identifier(id.name), _babel_core__WEBPACK_IMPORTED_MODULE_3__.types.cloneNode(init)),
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
  return (0,_babel_core__WEBPACK_IMPORTED_MODULE_3__.transformFromAstSync)(_babel_core__WEBPACK_IMPORTED_MODULE_3__.types.program([declaration]), null, {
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
    const declaration = _babel_core__WEBPACK_IMPORTED_MODULE_3__.types.isExportNamedDeclaration(node) ? node.declaration : node;
    if (!_babel_core__WEBPACK_IMPORTED_MODULE_3__.types.isVariableDeclaration(declaration, { kind: "const" })) {
      return;
    }
    declaration.declarations.forEach((declarator) => {
      const { id, init } = declarator;
      if (_babel_core__WEBPACK_IMPORTED_MODULE_3__.types.isIdentifier(id) && init && isPlain(init, isKnown)) {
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
  const context = vm__WEBPACK_IMPORTED_MODULE_2___default().createContext({ ...global, getClosureValue, ...extraGlobals });
  return vm__WEBPACK_IMPORTED_MODULE_2___default().runInContext(code, context);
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
  const { code } = (0,_babel_core__WEBPACK_IMPORTED_MODULE_3__.transformFromAstSync)(ast, null, {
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
  _babel_core__WEBPACK_IMPORTED_MODULE_3__.types.callExpression(
    _babel_core__WEBPACK_IMPORTED_MODULE_3__.types.arrowFunctionExpression(
      [],
      _babel_core__WEBPACK_IMPORTED_MODULE_3__.types.blockStatement([
        _babel_core__WEBPACK_IMPORTED_MODULE_3__.types.variableDeclaration("const", [declarator]),
        _babel_core__WEBPACK_IMPORTED_MODULE_3__.types.returnStatement(_babel_core__WEBPACK_IMPORTED_MODULE_3__.types.identifier(declarator.id.name)),
      ])
    ),
    []
  );

const isolate = (node, sb, notFoundMessage) => {
  if (!node) {
    throw new Error(notFoundMessage);
  }
  return CodeFragment(_babel_core__WEBPACK_IMPORTED_MODULE_3__.types.program([getIsolatedFn(node)]), sb);
};

const CodeFragment = (ast, sb) => {
  const codeFg = {
    find: (key) => {
      let fn;
      _babel_traverse__WEBPACK_IMPORTED_MODULE_4___default()(ast, {
        enter(path) {
          if (fn) {
            path.stop();
          }
        },
        "ArrowFunctionExpression|FunctionExpression": function (path) {
          if (isNamed(path.node, key)) {
            fn = path.node;
          } else if (isNamed(path.parent, key)) {
            fn = _babel_core__WEBPACK_IMPORTED_MODULE_3__.types.isVariableDeclarator(path.parent)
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
      _babel_traverse__WEBPACK_IMPORTED_MODULE_4___default()(ast, {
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
      return (0,_babel_core__WEBPACK_IMPORTED_MODULE_3__.transformFromAstSync)(ast, null, {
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
    return (0,module__WEBPACK_IMPORTED_MODULE_1__.createRequire)(caller).resolve(fileName);
  } catch (error) {
    // These used to be relative to the working directory.
    if (fs__WEBPACK_IMPORTED_MODULE_0___default().existsSync(fileName)) {
      return path__WEBPACK_IMPORTED_MODULE_5___default().resolve(fileName);
    }
    throw error;
  }
};

const parseFn = (fileName, sandbox = {}, options = { plugins: [] }) => {
  const fnAbsName = resolveFile(fileName);
  return parseWith(fnAbsName, sandbox, options, (babelOptions) =>
    (0,_babel_core__WEBPACK_IMPORTED_MODULE_3__.transformFileSync)(fnAbsName, babelOptions)
  );
};

const parseFnStr = (
  fnAbsName,
  fnStr,
  sandbox = {},
  options = { plugins: [] }
) =>
  parseWith(fnAbsName, sandbox, options, (babelOptions) =>
    (0,_babel_core__WEBPACK_IMPORTED_MODULE_3__.transform)(fnStr, babelOptions)
  );

const load = parseFn;
const parse = parseFn;

const Stubs = (stubImplementation) => {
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

/* harmony default export */ const maineffect = ({
  parseFn,
  load,
  parse: parseFn,
  require: parseFn,
  parseFnStr,
  Stubs,
});

__webpack_exports__ = __webpack_exports__["default"];
/******/ 	return __webpack_exports__;
/******/ })()
;
});