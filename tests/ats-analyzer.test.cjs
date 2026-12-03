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
const { analyzeCV } = require("../src/features/ats/ats-analyzer.ts");
const { compareKeywordCoverage } = require("../src/features/ats/ats-keywords.ts");

const clone = value => structuredClone(value);
const complete = () => {
  const cv = clone(emptyCV);
  cv.personal = { ...cv.personal, name: "Alex Morgan", email: "alex@example.com", phone: "+421 900 123 456" };
  cv.profile = "Software engineer with five years of experience building accessible web applications and mentoring product teams.";
  cv.experience = [{ id: "job-1", position: "Engineer", company: "Example", start: "2021", end: "2025", description: "Built a customer portal used by 20,000 monthly users and reduced page load time by 35 percent." }];
  cv.education = [{ id: "edu-1", institution: "Example University", degree: "Computer Science", start: "2017", end: "2021" }];
  cv.skills = [{ id: "skill-1", name: "TypeScript", category: "programming", level: "advanced" }, { id: "skill-2", name: "React", category: "frameworks", level: "advanced" }];
  return cv;
};

test("empty CV produces bounded, actionable findings", () => {
  const result = analyzeCV(clone(emptyCV));
  assert.equal(result.score, 68);
  assert.ok(result.findings.some(item => item.ruleId === "name_missing"));
  assert.ok(result.findings.some(item => item.ruleId === "contact_missing"));
  assert.equal(result.categories.length, 5);
});

test("personal-only and student CVs are analyzed without requiring work history", () => {
  const cv = clone(emptyCV); cv.personal.name = "Sam Lee"; cv.personal.email = "sam@example.com"; cv.education = [{ id: "e", institution: "School", degree: "Design", start: "2024" }];
  assert.ok(analyzeCV(cv).findings.some(item => item.ruleId === "work_optional"));
  assert.ok(!analyzeCV(cv).findings.some(item => item.ruleId === "work_description_missing"));
});

test("complete work and education entries avoid missing-content findings", () => {
  const findings = analyzeCV(complete()).findings;
  assert.ok(!findings.some(item => ["work_description_missing", "education_incomplete"].includes(item.ruleId)));
});

test("invalid email, empty descriptions, long tokens and hidden sections are detected appropriately", () => {
  const cv = complete(); cv.personal.email = "bad"; cv.experience[0].description = ""; cv.visibility.education = false; cv.personal.website = "x".repeat(60);
  const findings = analyzeCV(cv).findings;
  assert.ok(findings.some(item => item.ruleId === "email_invalid"));
  assert.ok(findings.some(item => item.ruleId === "work_description_missing"));
  assert.ok(findings.some(item => item.ruleId === "long_unbroken_string"));
  assert.ok(!findings.some(item => item.sectionRef === "education"));
});

test("strong profile avoids generic and short profile findings", () => {
  const cv = complete(); cv.profile = "Product designer with seven years of experience improving onboarding conversion through user research and iterative experiments.";
  const findings = analyzeCV(cv).findings;
  assert.ok(!findings.some(item => item.ruleId === "profile_generic" || item.ruleId === "profile_short"));
});

test("scoring and findings are deterministic and respect weighted categories", () => {
  const cv = complete();
  assert.deepEqual(analyzeCV(cv), analyzeCV(clone(cv)));
  assert.equal(Math.round(analyzeCV(cv).categories.reduce((sum, item) => sum + item.score * ({ structure: 25, completeness: 25, content: 20, readability: 20, keywords: 10 })[item.id], 0) / 100), analyzeCV(cv).score);
});

test("language changes and analysis do not mutate CV data", () => {
  const cv = complete(), before = clone(cv); cv.language = "sk";
  const result = analyzeCV(cv);
  assert.deepEqual(cv, { ...before, language: "sk" });
  assert.ok(result.findings.length > 0);
});

test("hidden optional skills are excluded and keyword comparison remains local and pure", () => {
  const cv = complete(); cv.visibility.skills = false;
  const before = clone(cv);
  assert.ok(!analyzeCV(cv).findings.some(item => item.ruleId === "skills_missing"));
  const comparison = compareKeywordCoverage(cv, "React, Python and SQL experience");
  assert.ok(comparison.missing.some(item => item.term === "React"));
  assert.deepEqual(cv, before);
});
