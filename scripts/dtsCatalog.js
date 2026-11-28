/*
 * Turns TypeScript declarations into a catalog the library nodes can read.
 *
 *   node scripts/dtsCatalog.js <name> <entry.d.ts>          exports of a module
 *   node scripts/dtsCatalog.js <name> --global <A,B,...>    globals of the language and the browser
 */
const ts = require('typescript');
const fs = require('fs');
const path = require('path');

const { SymbolFlags, ModifierFlags, TypeFlags } = ts;
// module level members; not an identifier, so no class can clash
const ROOT = '*';

function packageRoot (file) {
  let directory = path.dirname(file);
  while (!fs.existsSync(path.join(directory, 'package.json')) && directory !== path.dirname(directory)) {
    directory = path.dirname(directory);
  }
  return directory;
}

function createCatalog (name, { entry, globals = [] }) {
  // not strict, so `T | undefined` collapses to T
  const options = {
    target: ts.ScriptTarget.ES2020,
    lib: ['lib.es2020.d.ts', 'lib.dom.d.ts'],
    moduleResolution: ts.ModuleResolutionKind.NodeJs,
    types: [],
  };
  // a lib file as the only root would be read without the others
  const libs = options.lib.map(file => path.join(path.dirname(require.resolve('typescript')), file));
  const program = ts.createProgram(entry ? [entry] : libs, options);
  const checker = program.getTypeChecker();
  const classes = {};
  const queue = [];
  const seen = new Set();
  const names = new Map();
  // options objects, referred to by index because many parameters share them
  const fields = [];
  const fieldIndexes = new Map();

  const resolve = symbol =>
    symbol.flags & SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;

  const root = entry && packageRoot(entry);
  const isExternal = symbol => symbol.declarations.every(declaration => {
    const relative = path.relative(root, declaration.getSourceFile().fileName);
    return relative.startsWith('..') || relative.split(path.sep).includes('node_modules');
  });

  // aliases such as `type Seconds = number` are only visible in the written type
  function writtenAlias (node) {
    if (!node || !ts.isTypeReferenceNode(node)) return null;
    const symbol = checker.getSymbolAtLocation(node.typeName);
    return symbol && resolve(symbol).flags & SymbolFlags.TypeAlias ? node.getText() : null;
  }

  function enqueue (symbol) {
    if (seen.has(symbol)) return;
    seen.add(symbol);
    queue.push(symbol);
  }

  function isHidden (symbol, hidden = ModifierFlags.Private | ModifierFlags.Protected | ModifierFlags.Static) {
    if (/^(_|#)/.test(symbol.getName())) return true;
    return (symbol.declarations || []).some(declaration =>
      ts.getCombinedModifierFlags(declaration) & hidden);
  }

  function typeName (type, node, reachable) {
    const symbol = type.getSymbol();
    if (symbol && symbol.getName() === 'Promise') {
      // the `call` node awaits results
      const written = node && ts.isTypeReferenceNode(node) && node.typeArguments;
      return typeName(checker.getTypeArguments(type)[0], written ? written[0] : null, reachable);
    }

    if (symbol && (type.isClassOrInterface() || isReferenceToClass(type))) {
      if (reachable && entry && !isExternal(symbol)) enqueue(symbol);
      return names.get(symbol) || symbol.getName();
    }

    return writtenAlias(node) || (type.aliasSymbol ? type.aliasSymbol.getName() : checker.typeToString(type));
  }

  function isReferenceToClass (type) {
    const target = type.target;
    return !!target && target.isClassOrInterface() && !checker.isArrayType(type) && !checker.isTupleType(type);
  }

  // plain data such as `{ volume: number }`, not an instance with methods
  function isOptions (type) {
    const symbol = type.getSymbol();
    if (!(type.flags & TypeFlags.Object) || symbol && symbol.flags & SymbolFlags.Class) return false;
    if (isReferenceToClass(type) && type.target.symbol.flags & SymbolFlags.Class) return false;
    if (checker.isArrayType(type) || checker.isTupleType(type) || type.getCallSignatures().length) return false;
    const properties = checker.getPropertiesOfType(type);
    return properties.length > 0 && !properties.some(property => property.flags & SymbolFlags.Method);
  }

  // what is left of a callback in types such as Partial<T>
  const isEmpty = type => type.flags & TypeFlags.Object && !checker.isArrayType(type)
    && !checker.getPropertiesOfType(type).length && !checker.getIndexInfosOfType(type).length;

  // several alternatives, as in `Sine | Square`, are merged into one list
  function fieldsIndex (types, location) {
    const key = types.map(type => type.id).join();
    if (!fieldIndexes.has(key)) {
      // set before the fields are read, a type can contain itself
      fieldIndexes.set(key, fields.length);
      const list = [];
      fields.push(list);
      const byName = new Map();
      for (const property of types.flatMap(type => checker.getPropertiesOfType(type))) {
        const type = checker.getTypeOfSymbolAtLocation(property, location);
        if (isHidden(property) || type.getCallSignatures().length || isEmpty(type)) continue;
        byName.set(property.getName(), [...(byName.get(property.getName()) || []), type]);
      }
      for (const [fieldName, [type, ...others]] of byName) {
        list.push({ name: fieldName, type: typeName(type), ...valueTypes([type, ...others], location) });
      }
    }
    return fieldIndexes.get(key);
  }

  // the kinds of value an editor has to offer, e.g. ['text', 'number'] for `string | number`
  function valueTypes (type, location) {
    // `K extends keyof Events` accepts the names of the events
    const limited = [].concat(type).map(part =>
      part.flags & TypeFlags.TypeParameter && checker.getBaseConstraintOfType(part) || part);
    const parts = [...new Set(limited.flatMap(part => part.isUnion() ? part.types : [part]))];
    const types = parts.map(part => {
      if (part.flags & TypeFlags.StringLike) return 'text';
      if (part.flags & TypeFlags.NumberLike) return 'number';
      if (part.flags & TypeFlags.BooleanLike) return 'boolean';
      if (part.flags & (TypeFlags.Any | TypeFlags.Unknown | TypeFlags.TypeParameter)) return 'unknown';
      if (part.flags & (TypeFlags.Void | TypeFlags.Undefined | TypeFlags.Null)) return null;
      return checker.isArrayType(part) || checker.isTupleType(part) ? 'list' : 'object';
    });
    const order = ['text', 'number', 'boolean', 'list', 'object', 'unknown'];
    const value = { types: order.filter(name => types.includes(name)) };
    if (parts.length > 1 && parts.every(part => part.isStringLiteral())) value.options = parts.map(part => part.value);
    const alternatives = location ? parts.filter(isOptions) : [];
    if (alternatives.length) value.fields = fieldsIndex(alternatives, location);
    return value;
  }

  // nothing when the caller has no use for a value
  function callbackReturns (signature) {
    const type = signature.getReturnType();
    const parts = type.isUnion() ? type.types : [type];
    const isPromise = part => /^Promise(Like)?$/.test(part.getSymbol()?.getName());
    const { types } = valueTypes(parts.map(part => isPromise(part) ? checker.getTypeArguments(part)[0] : part));
    const isAsync = parts.some(isPromise);
    return types.length || isAsync ? { types, async: isAsync || undefined } : undefined;
  }

  function returnTypes (type) {
    const symbol = type.getSymbol();
    const isPromise = symbol && symbol.getName() === 'Promise';
    return valueTypes(isPromise ? checker.getTypeArguments(type)[0] : type).types;
  }

  function returnName (signature) {
    const { declaration } = signature;
    const node = declaration && declaration.type;
    if (node && node.kind === ts.SyntaxKind.ThisType) return 'this';
    return typeName(signature.getReturnType(), node, true);
  }

  const serializeParam = (symbol) => {
    const declaration = symbol.valueDeclaration;
    const type = checker.getTypeOfSymbolAtLocation(symbol, declaration);
    const [callback] = type.getCallSignatures();
    const param = { name: symbol.getName(), type: typeName(type, declaration.type), ...valueTypes(type, declaration) };

    if (declaration.questionToken || declaration.initializer) param.optional = true;
    if (declaration.dotDotDotToken) param.rest = true;
    if (callback) {
      param.callback = callback.parameters.map(arg => {
        const argType = checker.getTypeOfSymbolAtLocation(arg, arg.valueDeclaration);
        return {
          name: arg.getName(),
          type: typeName(argType, arg.valueDeclaration.type, true),
          types: valueTypes(argType).types,
        };
      });
      param.callbackReturns = callbackReturns(callback);
    }
    return param;
  };

  function serializeSignatures (label, signatures, returns = returnName) {
    const result = [];
    for (const signature of signatures) {
      const params = signature.parameters.map(serializeParam);
      const format = describe => `${label}(${params.map(describe).join(', ')})`;
      const isTaken = value => result.some(other => other.label === value);
      let unique = format(param => param.name);
      if (isTaken(unique)) unique = format(param => `${param.name}: ${param.type}`);
      if (!isTaken(unique)) {
        const returned = returns(signature);
        const types = returned === 'this' ? ['object'] : returnTypes(signature.getReturnType());
        result.push({ label: unique, params, returns: returned, returnTypes: types });
      }
    }
    return result;
  }

  function serializeMember (symbol, memberName = symbol.getName()) {
    const [declaration] = symbol.declarations;
    const type = checker.getTypeOfSymbolAtLocation(symbol, declaration);
    const signatures = type.getCallSignatures();
    const member = {};

    if (signatures.length) member.signatures = serializeSignatures(memberName, signatures);

    // function-typed properties are both callable and writable
    if (!(symbol.flags & (SymbolFlags.Method | SymbolFlags.Function))) {
      const isGetter = symbol.flags & SymbolFlags.GetAccessor && !(symbol.flags & SymbolFlags.SetAccessor);
      const isConst = ts.isVariableDeclaration(declaration);
      const node = symbol.flags & SymbolFlags.GetAccessor
        ? symbol.declarations.find(ts.isGetAccessor).type
        : declaration.type;
      Object.assign(member, { type: typeName(type, node, true) }, valueTypes(type, declaration));
      if (isGetter || isConst || ts.getCombinedModifierFlags(declaration) & ModifierFlags.Readonly) {
        member.readonly = true;
      }
    }
    return member;
  }

  function serializeClass (symbol, exported) {
    const type = checker.getDeclaredTypeOfSymbol(symbol);
    const baseTypes = checker.getBaseTypes(type);
    const isNamed = base => base.getSymbol()?.flags & (SymbolFlags.Class | SymbolFlags.Interface);
    const bases = baseTypes.filter(isNamed).map(base => base.getSymbol());
    // types such as Omit<T, K> have no name to extend, so their members count as own
    const unnamed = baseTypes.filter(base => !isNamed(base)).flatMap(base => checker.getPropertiesOfType(base));
    bases.forEach(enqueue);

    const result = { extends: bases.map(base => names.get(base) || base.getName()), members: {} };
    for (const member of [...unnamed, ...(symbol.members || new Map()).values()]) {
      if (member.flags & (SymbolFlags.Property | SymbolFlags.Method | SymbolFlags.Accessor) && !isHidden(member)) {
        result.members[member.getName()] = serializeMember(member);
      }
    }

    const declaration = symbol.valueDeclaration;
    if (exported && declaration && ts.isClassDeclaration(declaration)
      && !(ts.getCombinedModifierFlags(declaration) & ModifierFlags.Abstract)) {
      const constructorType = checker.getTypeOfSymbolAtLocation(symbol, declaration);
      const className = names.get(symbol);
      result.constructors = serializeSignatures(className, constructorType.getConstructSignatures(), () => className);
    }
    return result;
  }

  function serializeStatics (className, symbol) {
    const statics = [...symbol.exports.values()].filter(member =>
      member.flags & (SymbolFlags.Property | SymbolFlags.Method | SymbolFlags.Accessor)
      && !(member.flags & SymbolFlags.Prototype)
      && !isHidden(member, ModifierFlags.Private | ModifierFlags.Protected));
    return Object.fromEntries(statics.map(member => {
      const name = `${className}.${member.getName()}`;
      return [name, serializeMember(member, name)];
    }));
  }

  const exported = new Set();
  if (entry) {
    const moduleMembers = {};
    const source = program.getSourceFile(entry);
    const all = checker.getExportsOfModule(checker.getSymbolAtLocation(source))
      .map(symbol => [symbol.getName(), resolve(symbol)]);

    for (const [exportName, symbol] of all) {
      if (symbol.flags & SymbolFlags.Class && !names.has(symbol)) {
        names.set(symbol, exportName);
        exported.add(symbol);
        enqueue(symbol);
      }
    }
    for (const [exportName, symbol] of all) {
      if (symbol.flags & (SymbolFlags.Function | SymbolFlags.Variable)) {
        moduleMembers[exportName] = serializeMember(symbol, exportName);
      }
    }
    // last, a new node starts with the first member
    for (const symbol of exported) Object.assign(moduleMembers, serializeStatics(names.get(symbol), symbol));
    classes[ROOT] = { extends: [], members: moduleMembers };
  } else {
    for (const globalName of globals) {
      const symbol = checker.resolveName(globalName, undefined, SymbolFlags.Type, false);
      if (!symbol) throw new Error(`Global type "${globalName}" not found`);
      enqueue(symbol);
    }
  }

  while (queue.length) {
    const symbol = queue.shift();
    const className = names.get(symbol) || symbol.getName();
    if (classes[className]) {
      console.error(`Skipping a second type named "${className}"`);
      continue;
    }
    classes[className] = serializeClass(symbol, exported.has(symbol));
  }

  return { name, classes, fields };
}

module.exports = createCatalog;

if (require.main === module) {
  const [name, entry, list] = process.argv.slice(2);
  if (!name || !entry || (entry === '--global' && !list)) {
    console.error('Usage: node scripts/dtsCatalog.js <name> <entry.d.ts> | <name> --global <A,B>');
    process.exit(1);
  }
  const source = entry === '--global' ? { globals: list.split(',') } : { entry: path.resolve(entry) };
  console.log(JSON.stringify(createCatalog(name, source)));
}
