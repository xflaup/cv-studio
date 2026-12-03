/* eslint-disable @typescript-eslint/no-require-imports */
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  const source = require("node:fs").readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  module._compile(output, filename);
};
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { emptyCV } = require("../src/lib/cv-types.ts");
const { extractRequirements } = require("../src/features/job-matching/requirement-extractor.ts");
const { matchRequirements } = require("../src/features/job-matching/requirement-matcher.ts");
const { calculateMatchingScore } = require("../src/features/job-matching/matching-score.ts");
const { analyzeJobMatch } = require("../src/features/job-matching/matching-engine.ts");
const { matchingSessionKey } = require("../src/features/job-matching/matching-session.ts");
const { jobMatchingCopy } = require("../src/lib/i18n.ts");

const clone = value => structuredClone(value);
const match = (importance, state, id = `${importance}-${state}`) => ({ id, canonical: id, group: "technical", importance, wording: id, sourceExcerpt: id, uncertain: state === "uncertain", state, evidence: [], explanation: state === "uncertain" ? "cannot-assess" : "no-evidence", recommendation: state });

test("empty job description yields no extracted requirements", () => assert.deepEqual(extractRequirements(" \n "), []));
test("technical requirements are extracted with source wording", () => {
  const items = extractRequirements("We need a developer with Python, SQL, React, Node.js and Docker.");
  assert.deepEqual(items.map(item => item.canonical), ["Python", "SQL", "React", "Node.js", "Docker"]);
  assert.ok(items.every(item => item.sourceExcerpt.includes("Python")));
});
test("required and preferred indicators are distinct and never assumed for technical skills", () => {
  const items = extractRequirements("Python is required. React is nice to have. SQL experience.");
  assert.equal(items.find(item => item.canonical === "Python").importance, "required");
  assert.equal(items.find(item => item.canonical === "React").importance, "preferred");
  assert.equal(items.find(item => item.canonical === "SQL").importance, "unspecified");
});
test("Slovak and English importance indicators are recognized", () => {
  const en = extractRequirements("TypeScript is essential. AWS is an advantage.");
  const sk = extractRequirements("Python je podmienkou. Znalosť SQL je výhodou.");
  assert.equal(en.find(item => item.canonical === "TypeScript").importance, "required");
  assert.equal(en.find(item => item.canonical === "AWS").importance, "preferred");
  assert.equal(sk.find(item => item.canonical === "Python").importance, "required");
  assert.equal(sk.find(item => item.canonical === "SQL").importance, "preferred");
});
test("exact skill evidence matches", () => {
  const cv = clone(emptyCV); cv.skills = [{ id: "s", name: "Python", category: "programming", level: "advanced" }];
  const requirement = extractRequirements("Python is required.");
  assert.equal(matchRequirements(cv, requirement)[0].state, "matched");
});
test("common aliases map to canonical skills", () => {
  const cv = clone(emptyCV); cv.skills = [{ id: "s", name: "Postgres", category: "database", level: "" }, { id: "r", name: "ReactJS", category: "frontend", level: "" }, { id: "n", name: "Node", category: "runtime", level: "" }];
  const result = matchRequirements(cv, extractRequirements("Postgre SQL, React.js and Node.js are required."));
  assert.ok(result.every(item => item.state === "matched"));
});
test("Postgre SQL is treated as one alias rather than a separate SQL requirement", () => {
  const items = extractRequirements("Postgre SQL is required.");
  assert.deepEqual(items.map(item => item.canonical), ["PostgreSQL"]);
});
test("Java does not match JavaScript", () => {
  const cv = clone(emptyCV); cv.skills = [{ id: "s", name: "JavaScript", category: "programming", level: "" }];
  const result = matchRequirements(cv, extractRequirements("Java is required."));
  assert.equal(result.find(item => item.canonical === "Java").state, "notFound");
});
test("related JavaScript evidence is partial for TypeScript", () => {
  const cv = clone(emptyCV); cv.skills = [{ id: "s", name: "JavaScript", category: "programming", level: "" }];
  const result = matchRequirements(cv, extractRequirements("TypeScript is required."));
  assert.equal(result[0].state, "partial");
});
test("missing requirement is not found rather than treated as proof of absence", () => {
  const result = matchRequirements(clone(emptyCV), extractRequirements("Kubernetes is required."));
  assert.equal(result[0].state, "notFound");
  assert.equal(result[0].explanation, "no-evidence");
});
test("work authorization is marked uncertain", () => {
  const result = matchRequirements(clone(emptyCV), extractRequirements("Candidates must have work authorization."));
  assert.equal(result[0].state, "uncertain");
});
test("evidence is linked to distinct structured CV sections", () => {
  const cv = clone(emptyCV);
  cv.skills = [{ id: "s", name: "Python", category: "programming", level: "" }];
  cv.experience = [{ id: "e", company: "Acme", position: "Engineer", description: "Built Python tools." }];
  cv.education = [{ id: "d", institution: "School", degree: "Computer Science" }];
  cv.languages = [{ id: "l", language: "English", level: "C1" }];
  const results = matchRequirements(cv, extractRequirements("Python, software engineering, Bachelor's degree and English C1 are required."));
  assert.ok(results.find(item => item.canonical === "Python").evidence.some(item => item.section === "skills"));
  assert.ok(results.find(item => item.canonical === "software engineering").evidence.some(item => item.section === "experience"));
  assert.ok(results.find(item => item.canonical === "Bachelor's degree").evidence.some(item => item.section === "education"));
  assert.ok(results.find(item => item.canonical === "English").evidence.some(item => item.section === "languages"));
});
test("hidden CV sections cannot provide evidence", () => {
  const cv = clone(emptyCV); cv.skills = [{ id: "s", name: "Python", category: "", level: "" }]; cv.visibility.skills = false;
  assert.equal(matchRequirements(cv, extractRequirements("Python required."))[0].state, "notFound");
});
test("aliases and repeated mentions do not duplicate requirements", () => {
  const items = extractRequirements("JS and JavaScript required. Postgre SQL is useful; Postgres is preferred.");
  assert.equal(items.filter(item => item.canonical === "JavaScript").length, 1);
  assert.equal(items.filter(item => item.canonical === "PostgreSQL").length, 1);
});
test("weighted score follows required 70, preferred 20 and unspecified 10", () => {
  assert.equal(calculateMatchingScore([match("required", "matched"), match("preferred", "partial"), match("unspecified", "notFound")]).score, 80);
});
test("uncertain requirements are excluded from the denominator", () => {
  const score = calculateMatchingScore([match("required", "uncertain"), match("preferred", "matched")]);
  assert.equal(score.score, 100);
  assert.equal(score.eligibleRequirements, 1);
  assert.equal(score.excludedUncertain, 1);
});
test("job description with no extractable requirements has no score", () => {
  const report = analyzeJobMatch(clone(emptyCV), "We are a friendly and growing team.");
  assert.equal(report.score.score, null);
  assert.equal(report.score.reason, "no-requirements");
});
test("excessively long input is rejected before parsing", () => {
  assert.throws(() => extractRequirements("x".repeat(30_001)), RangeError);
});
test("matching output is deterministic", () => {
  const cv = clone(emptyCV); cv.skills = [{ id: "s", name: "TypeScript", category: "", level: "" }];
  assert.deepEqual(analyzeJobMatch(cv, "TypeScript required; React preferred."), analyzeJobMatch(clone(cv), "TypeScript required; React preferred."));
});
test("matching does not mutate CV data", () => {
  const cv = clone(emptyCV); cv.skills = [{ id: "s", name: "Python", category: "", level: "" }];
  const before = clone(cv); analyzeJobMatch(cv, "Python required, English preferred.");
  assert.deepEqual(cv, before);
});
test("new active CV document receives a fresh in-memory session key", () => {
  assert.notEqual(matchingSessionKey("doc-a"), matchingSessionKey("doc-b"));
  assert.equal(matchingSessionKey(undefined), "no-active-document");
});
test("language level requirement becomes partial when the CV has a lower level", () => {
  const cv = clone(emptyCV); cv.languages = [{ id: "l", language: "English", level: "B2" }];
  const result = matchRequirements(cv, extractRequirements("English C1 is required."));
  assert.equal(result[0].state, "partial");
});
test("English and Slovak user interfaces have localized matching copy", () => {
  assert.notEqual(jobMatchingCopy.en.title, jobMatchingCopy.sk.title);
  assert.notEqual(jobMatchingCopy.en.analyze, jobMatchingCopy.sk.analyze);
  assert.notEqual(jobMatchingCopy.en.recommendation.notFound, jobMatchingCopy.sk.recommendation.notFound);
});
