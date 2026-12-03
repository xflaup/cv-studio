/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
require.extensions[".ts"] = (mod, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  mod._compile(output, filename);
};
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith("@/")) request = path.join(__dirname, "..", "src", request.slice(2));
  return originalResolve.call(this, request, parent, isMain, options);
};
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { emptyCV, SUPPORTED_LANGUAGES } = require("../src/lib/cv-types.ts");
const { languageLabels, t, aiCopy, getATSCopy, getJobMatchingCopy } = require("../src/lib/i18n.ts");
const { AI_PROVIDERS, validateProviderConfig } = require("../src/features/ai/core/ai-registry.ts");
const { testAIConnection } = require("../src/features/ai/core/ai-service.ts");
const { translateCV, collectTranslatableFields } = require("../src/features/ai/translation/cv-translation.ts");
const { loadApplicationLanguage, saveApplicationLanguage } = require("../src/lib/app-preferences.ts");
const { normalizeCV, DOCUMENT_STORAGE_KEY } = require("../src/lib/document-storage.ts");

const config = (provider = "openai") => ({ provider, model: "test-model", apiKey: "", endpoint: "http://localhost:11434", proxyEndpoint: "" });
const cvFixture = () => {
  const cv = structuredClone(emptyCV);
  cv.language = "sk"; cv.personal.name = "Alex Novak"; cv.personal.email = "filip@example.com";
  cv.personal.photo = "data:image/jpeg;base64,photofixture";
  cv.profile = "Som vývojár v Example Labs. Používam TypeScript a React od roku 2021.";
  cv.experience = [{ id: "work-a", company: "Example Labs", position: "Engineer", start: "2021", end: "2025", description: "Vyvíjal som aplikáciu React pre 12 000 používateľov.", achievements: "Znížil som čas načítania o 30 %." }];
  cv.education = [{ id: "school-a", institution: "Univerzita Komenského", degree: "Informatika", start: "2017", end: "2021", description: "Štúdium softvérového inžinierstva." }];
  cv.skills = [{ id: "skill-a", name: "TypeScript", category: "programming", level: "advanced" }];
  cv.awards = [{ id: "award-a", name: "Design prize", organizer: "Example Labs", result: "Winner", year: "2024", description: "Ocenenie za prístupný dizajn." }];
  cv.interests = [{ id: "interest-a", name: "Turistika" }];
  return cv;
};

test("14 native language names and stable dictionary fallback are available", () => {
  assert.equal(SUPPORTED_LANGUAGES.length, 14);
  for (const locale of SUPPORTED_LANGUAGES) {
    assert.ok(languageLabels[locale].native);
    assert.ok(t(locale).brand);
    assert.ok(aiCopy[locale].settingsTitle);
    assert.ok(aiCopy[locale].translateTitle);
    assert.ok(getATSCopy(locale).title);
    assert.ok(getJobMatchingCopy(locale).title);
  }
  assert.equal(languageLabels.ru.native, "Русский");
  assert.equal(languageLabels.uk.native, "Українська");
});

test("provider registry exposes all four adapters and rejects missing credentials", async () => {
  assert.deepEqual(Object.keys(AI_PROVIDERS).sort(), ["anthropic", "gemini", "ollama", "openai"]);
  await assert.rejects(() => testAIConnection(config("openai")), error => error.code === "missing-key");
  assert.throws(() => validateProviderConfig({ ...config("ollama"), endpoint: "not a URL" }), error => error.code === "invalid-config");
  assert.ok(AI_PROVIDERS.ollama.capabilities.textGeneration);
  assert.equal(AI_PROVIDERS.anthropic.capabilities.structuredJson, false);
});

test("Ollama model availability is checked through a mock fetch", async () => {
  const oldFetch = global.fetch;
  global.fetch = async () => new Response(JSON.stringify({ models: [{ name: "test-model" }] }), { status: 200, headers: { "content-type": "application/json" } });
  try { await testAIConnection(config("ollama")); } finally { global.fetch = oldFetch; }
});

test("application language preference is separate and old CV records remain readable", () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  saveApplicationLanguage(storage, "de");
  assert.equal(loadApplicationLanguage(storage), "de");
  const old = normalizeCV({ language: "sk", personal: { name: "Filip" }, profile: "Pôvodný text" });
  assert.equal(old.language, "sk"); assert.equal(old.personal.name, "Filip"); assert.equal(old.profile, "Pôvodný text");
  assert.equal(data.has("cvmaker-app-language"), true);
  assert.equal(data.has(DOCUMENT_STORAGE_KEY), false);
});

test("provider failures never return API keys or provider response bodies", async () => {
  const oldFetch = global.fetch; const secret = "sk-test-sensitive-key";
  global.fetch = async url => { assert.equal(String(url).includes(secret), false); return new Response(`rejected ${secret}`, { status: 401 }); };
  try {
    await assert.rejects(() => testAIConnection({ ...config("openai"), apiKey: secret }), error => !error.message.includes(secret) && !error.message.includes(`rejected ${secret}`));
  } finally { global.fetch = oldFetch; }
});

test("translation inventory includes all natural-language fields but excludes protected fields", () => {
  const fields = collectTranslatableFields(cvFixture());
  assert.deepEqual(fields.map(field => field.id), [
    "profile", "experience.0.position", "experience.0.description", "experience.0.achievements",
    "education.0.degree", "education.0.description", "awards.0.result", "awards.0.description", "interests.0.name",
  ]);
  assert.ok(!fields.some(field => /personal|company|institution|skills|certifications|start|end|year|url|idNumber|language\./.test(field.id)));
});

test("translation preserves protected values, structure, design and source object", async () => {
  const source = cvFixture();
  const snapshot = structuredClone(source);
  const output = await translateCV(source, {
    targetLanguage: "ru", config: config("ollama"),
    generate: async (_config, request) => {
      const fields = JSON.parse(request.prompt.split("Fields:\n")[1]);
      return JSON.stringify({ translations: fields.map(field => ({ id: field.id, text: `Перевод ${field.text}` })) });
    },
  });
  assert.equal(source.language, snapshot.language);
  assert.deepEqual(source, snapshot);
  assert.equal(output.cv.language, "ru");
  assert.equal(output.cv.personal.name, "Alex Novak");
  assert.equal(output.cv.personal.email, "filip@example.com");
  assert.equal(output.cv.experience[0].company, "Example Labs");
  assert.match(output.cv.experience[0].position, /^Перевод /);
  assert.match(output.cv.education[0].degree, /^Перевод /);
  assert.match(output.cv.awards[0].result, /^Перевод /);
  assert.equal(output.cv.education[0].institution, "Univerzita Komenského");
  assert.equal(output.cv.skills[0].name, "TypeScript");
  assert.equal(output.cv.template, source.template);
  assert.deepEqual(output.cv.design, source.design);
  assert.deepEqual(output.cv.visibility, source.visibility);
  assert.equal(output.cv.personal.photo, source.personal.photo);
  assert.deepEqual(Object.keys(output.cv), Object.keys(source));
  assert.deepEqual(Object.keys(output.cv.experience[0]), Object.keys(source.experience[0]));
  assert.notEqual(output.cv, source);
  assert.notEqual(output.cv.experience, source.experience);
  assert.match(output.cv.profile, /Example Labs/);
  assert.match(output.cv.profile, /2021/);
  assert.match(output.cv.experience[0].description, /React/);
});

test("translation rejects missing, duplicate and unexpected response fields", async () => {
  const source = cvFixture();
  for (const response of [
    JSON.stringify({ translations: [] }),
    JSON.stringify({ translations: [{ id: "profile", text: "ok" }, { id: "profile", text: "again" }] }),
    JSON.stringify({ translations: [{ id: "profile", text: "ok" }], extra: true }),
  ]) {
    await assert.rejects(() => translateCV(source, { targetLanguage: "de", config: config("ollama"), generate: async () => response }), error => error.code === "invalid-response");
  }
});

test("cancelled translation does not produce a result", async () => {
  const controller = new AbortController(); controller.abort();
  await assert.rejects(() => translateCV(cvFixture(), { targetLanguage: "en", config: config("ollama"), signal: controller.signal, generate: async () => "{}" }), error => error.code === "cancelled");
});
