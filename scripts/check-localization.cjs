/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const sourcePath = path.join(root, "src/lib/i18n.ts");
require.extensions[".ts"] = (mod, filename) => {
  const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  mod._compile(output, filename);
};
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith("@/")) request = path.join(root, "src", request.slice(2));
  return originalResolve.call(this, request, parent, isMain, options);
};

const { SUPPORTED_LANGUAGES } = require(path.join(root, "src/lib/cv-types.ts"));
const { storageCopy } = require(path.join(root, "src/lib/storage-copy.ts"));
const { securityCopy } = require(path.join(root, "src/lib/security-copy.ts"));
const { copy, localeOverrides, languageLabels, aiCopy, atsCopy, jobMatchingCopy } = require(sourcePath);
const pdfKeys = ["pdfDocument", "contact", "about", "work", "techSkills", "languagesDoc", "educationDoc", "certificationsDoc", "awardsDoc", "drivingDoc", "interestsDoc", "native", "pdfNamePlaceholder", "skillCategories", "dateOfBirth"];

function flatten(value, prefix = "") {
  if (typeof value === "string") return [[prefix, value]];
  if (Array.isArray(value)) return value.flatMap((item, index) => flatten(item, `${prefix}[${index}]`));
  if (value && typeof value === "object") return Object.entries(value).flatMap(([key, item]) => flatten(item, prefix ? `${prefix}.${key}` : key));
  return [[prefix, value]];
}
function directCopy(locale) {
  return locale === "en" || locale === "sk" ? copy[locale] : localeOverrides[locale];
}
function interpolationVariables(value) {
  return [...value.matchAll(/\{([\w.-]+)\}/g)].map(match => match[1]).sort();
}

const namespaces = {
  app: { canonical: copy.en, direct: directCopy, filter: () => true },
  ats: { canonical: atsCopy.en, direct: locale => atsCopy[locale], filter: () => true },
  jobMatching: { canonical: jobMatchingCopy.en, direct: locale => jobMatchingCopy[locale], filter: () => true },
  ai: { canonical: aiCopy.en, direct: locale => aiCopy[locale], filter: () => true },
  pdf: { canonical: Object.fromEntries(pdfKeys.map(key => [key, copy.en[key]])), direct: locale => directCopy(locale), filter: key => pdfKeys.includes(key.split(/[.[]/, 1)[0]) },
  languageLabels: { canonical: languageLabels.en, direct: locale => languageLabels[locale], filter: () => true },
};

function duplicateKeysInDictionarySource() {
  const source = ts.createSourceFile(sourcePath, fs.readFileSync(sourcePath, "utf8"), ts.ScriptTarget.Latest, true);
  const dictionaryNames = new Set(["copy", "localeOverrides", "languageLabels", "aiCopy", "atsCopy", "jobMatchingCopy"]);
  const duplicates = [];
  function walk(node, scope = "") {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && dictionaryNames.has(node.name.text)) {
      scope = node.name.text;
      if (node.initializer) inspect(node.initializer, scope);
    }
    ts.forEachChild(node, child => walk(child, scope));
  }
  function inspect(node, scope) {
    if (ts.isObjectLiteralExpression(node)) {
      const seen = new Set();
      for (const property of node.properties) {
        if (!ts.isPropertyAssignment(property) && !ts.isMethodDeclaration(property)) continue;
        const key = property.name && (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name) || ts.isNumericLiteral(property.name)) ? property.name.text : null;
        if (key !== null && seen.has(key)) duplicates.push(`${scope}.${key}`);
        if (key !== null) seen.add(key);
      }
    }
    ts.forEachChild(node, child => inspect(child, scope));
  }
  walk(source);
  return duplicates;
}

const canonicalLeaves = Object.fromEntries(Object.entries(namespaces).map(([namespace, spec]) => [namespace, flatten(spec.canonical)]));
const report = { locales: SUPPORTED_LANGUAGES.length, duplicateKeys: duplicateKeysInDictionarySource(), namespaces: {} };
let failures = report.duplicateKeys.length > 0 || SUPPORTED_LANGUAGES.length !== 14;

for (const [namespace, spec] of Object.entries(namespaces)) {
  report.namespaces[namespace] = {};
  for (const locale of SUPPORTED_LANGUAGES) {
    const direct = spec.direct(locale);
    const values = new Map(flatten(direct ?? {}).filter(([key]) => spec.filter(key)));
    const missing = [];
    const empty = [];
    const badInterpolation = [];
    const canonical = canonicalLeaves[namespace].filter(([key]) => spec.filter(key));
    for (const [key, expected] of canonical) {
      if (!values.has(key)) { missing.push(key); continue; }
      const actual = values.get(key);
      if (typeof actual !== "string" || !actual.trim()) empty.push(key);
      else if (namespace !== "languageLabels" && JSON.stringify(interpolationVariables(expected)) !== JSON.stringify(interpolationVariables(actual))) badInterpolation.push(key);
    }
    const status = { required: canonical.length, present: canonical.length - missing.length, missing, empty, badInterpolation };
    report.namespaces[namespace][locale] = status;
    if (missing.length || empty.length || badInterpolation.length) failures = true;
  }
}

const storageKeys = Object.keys(storageCopy.en).sort();
report.storageMessages = {};
for (const locale of SUPPORTED_LANGUAGES) {
  const messages = storageCopy[locale] ?? {};
  const missing = storageKeys.filter(key => !(key in messages));
  const empty = storageKeys.filter(key => typeof messages[key] !== "string" || !messages[key].trim());
  report.storageMessages[locale] = { required: storageKeys.length, present: storageKeys.length - missing.length, missing, empty };
  if (missing.length || empty.length) failures = true;
}

const securityKeys = Object.keys(securityCopy.en).sort();
report.securityMessages = {};
for (const locale of SUPPORTED_LANGUAGES) {
  const messages = securityCopy[locale] ?? {};
  const missing = securityKeys.filter(key => !(key in messages));
  const empty = securityKeys.filter(key => typeof messages[key] !== "string" || !messages[key].trim());
  const badInterpolation = securityKeys.filter(key => typeof messages[key] === "string" && JSON.stringify(interpolationVariables(securityCopy.en[key])) !== JSON.stringify(interpolationVariables(messages[key])));
  report.securityMessages[locale] = { required: securityKeys.length, present: securityKeys.length - missing.length, missing, empty, badInterpolation };
  if (missing.length || empty.length || badInterpolation.length) failures = true;
}

console.log(JSON.stringify(report, null, 2));
if (failures) process.exitCode = 1;
