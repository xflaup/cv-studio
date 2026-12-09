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
const { executeProviderRequest } = require("../src/features/ai/core/ai-request.ts");
const { getAIDestination, formatAIDestination, switchAIProvider } = require("../src/features/ai/core/ai-destination.ts");
const { translateCV, collectTranslatableFields } = require("../src/features/ai/translation/cv-translation.ts");
const { loadApplicationLanguage, saveApplicationLanguage } = require("../src/lib/app-preferences.ts");
const { normalizeCV, DOCUMENT_STORAGE_KEY, makeDocumentExport, createDocument } = require("../src/lib/document-storage.ts");
const { securityCopy } = require("../src/lib/security-copy.ts");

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

test("translation masks personal contact details in the actual remote request and restores them locally", async () => {
  const source = cvFixture();
  source.profile = "Email alex.novak@example.net or call +421 (900) 123-456. Visit https://alex.example.net/profile. Email alex.novak@example.net again. Led a team of 12 since 2021.";
  const original = structuredClone(source);
  const oldFetch = global.fetch; const secret = "sk-test-sensitive-key"; let captured;
  global.fetch = async (url, init) => {
    captured = { url: String(url), init };
    const body = JSON.parse(String(init.body));
    const prompt = body.input?.[1]?.content?.[0]?.text ?? body.messages?.[0]?.content ?? body.contents?.[0]?.parts?.[0]?.text;
    const fields = JSON.parse(prompt.split("Fields:\n")[1]);
    return new Response(JSON.stringify({ output_text: JSON.stringify({ translations: fields.map(field => ({ id: field.id, text: `Переклад ${field.text}` })) }) }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const output = await translateCV(source, { targetLanguage: "uk", config: { ...config("openai"), apiKey: secret } });
    const serialized = JSON.stringify(captured.init.body);
    const requestBody = JSON.parse(String(captured.init.body));
    assert.equal(captured.url, "https://api.openai.com/v1/responses");
    assert.equal(captured.init.headers.Authorization, `Bearer ${secret}`);
    assert.equal(serialized.includes("alex.novak@example.net"), false);
    assert.equal(serialized.includes("+421 (900) 123-456"), false);
    assert.equal(serialized.includes("https://alex.example.net/profile"), false);
    assert.match(serialized, /ZXQPROTECTED[A-Z0-9]+QXZ/);
    assert.match(JSON.stringify(requestBody), /12 since 2021/);
    assert.match(output.cv.profile, /alex\.novak@example\.net/);
    assert.match(output.cv.profile, /\+421 \(900\) 123-456/);
    assert.match(output.cv.profile, /https:\/\/alex\.example\.net\/profile/);
    assert.deepEqual(source, original);
  } finally { global.fetch = oldFetch; }
});

test("translation rejects a provider response that alters a protected placeholder", async () => {
  const source = cvFixture(); source.profile = "Contact alex@example.net for details.";
  await assert.rejects(() => translateCV(source, { targetLanguage: "fr", config: config("ollama"), generate: async (_cfg, request) => {
    const fields = JSON.parse(request.prompt.split("Fields:\n")[1]);
    const text = fields[0].text.replace(/ZXQPROTECTED[A-Z0-9]+QXZ/u, "missing");
    return JSON.stringify({ translations: [{ id: fields[0].id, text }] });
  } }), error => error.code === "invalid-response");
});

test("proxy routing sends CV prompt only to configured proxy and never forwards provider credentials", async () => {
  const secret = "sk-proxy-test-secret"; const oldFetch = global.fetch; let captured;
  global.fetch = async (url, init) => { captured = { url: String(url), init }; return new Response(JSON.stringify({ text: "ok" }), { status: 200 }); };
  const cfg = { ...config("anthropic"), apiKey: secret, proxyEndpoint: "https://proxy.example.net/translate" };
  try {
    await executeProviderRequest(cfg, { system: "system", prompt: "CV details", json: true }, { provider: "anthropic", url: "https://api.anthropic.com/v1/messages", headers: { "x-api-key": secret } });
    assert.equal(captured.url, cfg.proxyEndpoint);
    assert.equal(captured.init.headers["x-api-key"], undefined);
    assert.equal(captured.init.headers.Authorization, undefined);
    assert.equal(String(captured.init.body).includes(secret), false);
    assert.deepEqual(JSON.parse(captured.init.body), { provider: "anthropic", model: "test-model", system: "system", prompt: "CV details", responseFormat: "json" });
  } finally { global.fetch = oldFetch; }
});

test("Ollama proxy configurations are invalid and blocked before any request", async () => {
  const oldFetch = global.fetch; let requested = false;
  global.fetch = async () => { requested = true; return new Response("{}", { status: 200 }); };
  try {
    const cfg = { ...config("ollama"), proxyEndpoint: "https://proxy.example.net" };
    assert.equal(getAIDestination(cfg).valid, false);
    await assert.rejects(() => executeProviderRequest(cfg, { system: "s", prompt: "p" }, { provider: "ollama", url: "http://localhost:11434/api/generate" }), error => error.code === "invalid-config");
    assert.equal(requested, false);
  } finally { global.fetch = oldFetch; }
});

test("AI destinations disclose actual hosts and provider changes clear credentials and proxy", () => {
  const copy = securityCopy.de;
  const local = { ...config("ollama"), endpoint: "http://localhost:11434" };
  const remote = { ...config("ollama"), endpoint: "https://ollama.example.net/api" };
  assert.equal(getAIDestination(local).isLocal, true);
  assert.equal(getAIDestination(remote).isLocal, false);
  assert.match(formatAIDestination(local, copy), /localhost/);
  assert.match(formatAIDestination(remote, copy), /ollama\.example\.net/);
  const proxy = { ...config("openai"), proxyEndpoint: "https://proxy.example.net/api" };
  assert.match(formatAIDestination(proxy, copy), /proxy\.example\.net/);
  const switched = switchAIProvider({ ...proxy, apiKey: "sensitive" }, "ollama");
  assert.equal(switched.apiKey, ""); assert.equal(switched.proxyEndpoint, ""); assert.equal(switched.model, proxy.model);
});

test("AI credentials are not included in local CV storage or document exports", () => {
  const secret = "sk-never-persist-this";
  const stored = new Map();
  saveApplicationLanguage({ getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) }, "en");
  const serializedCV = JSON.stringify(createDocument("CV", cvFixture()));
  const exportedCV = JSON.stringify(makeDocumentExport(createDocument("CV", cvFixture())));
  assert.equal(serializedCV.includes(secret), false); assert.equal(exportedCV.includes(secret), false);
  assert.equal([...stored.values()].some(value => value.includes(secret)), false);
});
