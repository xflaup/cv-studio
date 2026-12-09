/* eslint-disable @typescript-eslint/no-require-imports */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const root = path.resolve(__dirname, "..");

require.extensions[".ts"] = (mod, filename) => {
  const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  mod._compile(output, filename);
};
const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith("@/")) request = path.join(root, "src", request.slice(2));
  return resolveFilename.call(this, request, parent, isMain, options);
};

const storageApi = require("../src/lib/document-storage.ts");
const { emptyCV } = require("../src/lib/cv-types.ts");
const { createDebouncedAutosave } = require("../src/lib/debounced-autosave.ts");
const { isSupportedProfilePhotoSource, validateDecodedPhotoDimensions, validatePhotoUpload, PhotoValidationError } = require("../src/lib/profile-image.ts");
const {
  assertImportCapacity, assertImportFileSize, createDocument, createStore, DOCUMENT_STORAGE_KEY,
  isDocumentStorageChange, LEGACY_STORAGE_KEY, loadDocumentStore, parseDocumentExport, parseStoredDocumentStore,
  recoverDocumentStore, saveDocumentStore, DocumentImportError, StorageConflictError,
} = storageApi;

function makeStorage(initial = new Map(), failures = {}) {
  return {
    values: initial,
    getItem(key) { if (failures.get) throw failures.get; return initial.has(key) ? initial.get(key) : null; },
    setItem(key, value) { if (failures.set) throw failures.set; initial.set(key, String(value)); },
    removeItem(key) { if (failures.remove) throw failures.remove; initial.delete(key); },
  };
}
function exportFixture(cv = structuredClone(emptyCV)) {
  return { format: "cvmaker-document", formatVersion: 2, exportedAt: new Date().toISOString(), document: { name: "Sample CV", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }, cv };
}
function quotaError() { return Object.assign(new Error("quota"), { name: "QuotaExceededError" }); }

test("empty storage initializes in memory without claiming it was persisted", () => {
  const storage = makeStorage();
  const result = loadDocumentStore(storage, "en");
  assert.equal(result.status, "ready");
  assert.equal(result.rawCurrent, null);
  assert.equal(result.store.documents.length, 1);
  assert.equal(storage.values.has(DOCUMENT_STORAGE_KEY), false);
});

test("valid existing storage is loaded without changing its raw value", () => {
  const store = createStore([createDocument("Existing", structuredClone(emptyCV))]);
  const raw = JSON.stringify(store), storage = makeStorage(new Map([[DOCUMENT_STORAGE_KEY, raw]]));
  const result = loadDocumentStore(storage);
  assert.equal(result.status, "ready");
  assert.equal(result.rawCurrent, raw);
  assert.equal(result.store.documents[0].name, "Existing");
  assert.equal(storage.values.get(DOCUMENT_STORAGE_KEY), raw);
});

test("corrupted current storage is preserved and never replaced by an empty store", () => {
  const raw = "{broken cv data";
  const storage = makeStorage(new Map([[DOCUMENT_STORAGE_KEY, raw]]));
  const result = loadDocumentStore(storage);
  assert.equal(result.status, "corrupt");
  assert.equal(result.rawCurrent, raw);
  assert.equal(result.store, null);
  assert.equal(storage.values.get(DOCUMENT_STORAGE_KEY), raw);
});

test("unsupported current storage versions are distinguished and preserved", () => {
  const raw = JSON.stringify({ version: 3, documents: [] });
  const storage = makeStorage(new Map([[DOCUMENT_STORAGE_KEY, raw]]));
  const result = loadDocumentStore(storage);
  assert.equal(result.status, "unsupported");
  assert.equal(storage.values.get(DOCUMENT_STORAGE_KEY), raw);
});

test("legacy CV migrates and is removed only after the current copy verifies", () => {
  const legacy = JSON.stringify({ personal: { name: "Alex", email: "alex@example.com" }, profile: "Legacy profile" });
  const storage = makeStorage(new Map([[LEGACY_STORAGE_KEY, legacy]]));
  const result = loadDocumentStore(storage);
  assert.equal(result.status, "ready");
  assert.equal(result.store.documents[0].cv.personal.email, "alex@example.com");
  assert.equal(storage.values.has(LEGACY_STORAGE_KEY), false);
  assert.equal(JSON.parse(storage.values.get(DOCUMENT_STORAGE_KEY)).documents[0].cv.profile, "Legacy profile");
});

test("failed legacy migration keeps the legacy value and returns its CV for export", () => {
  const legacy = JSON.stringify({ personal: { name: "Alex" }, profile: "Keep me" });
  const storage = makeStorage(new Map([[LEGACY_STORAGE_KEY, legacy]]), { set: quotaError() });
  const result = loadDocumentStore(storage);
  assert.equal(result.status, "migration-failed");
  assert.equal(result.store.documents[0].cv.profile, "Keep me");
  assert.equal(storage.values.get(LEGACY_STORAGE_KEY), legacy);
  assert.equal(storage.values.has(DOCUMENT_STORAGE_KEY), false);
});

test("malformed legacy storage is exposed as recoverable raw data without deletion", () => {
  const legacy = "not-json", storage = makeStorage(new Map([[LEGACY_STORAGE_KEY, legacy]]));
  const result = loadDocumentStore(storage);
  assert.equal(result.status, "legacy-corrupt");
  assert.equal(result.rawLegacy, legacy);
  assert.equal(storage.values.get(LEGACY_STORAGE_KEY), legacy);
});

test("stored remote photo values remain recoverable but are not accepted as renderable images", () => {
  const remotePhoto = "https://images.example.test/candidate.jpg";
  const currentStore = createStore([createDocument("Current", { ...structuredClone(emptyCV), personal: { ...emptyCV.personal, photo: remotePhoto } })]);
  const currentRaw = JSON.stringify(currentStore);
  const loadedCurrent = loadDocumentStore(makeStorage(new Map([[DOCUMENT_STORAGE_KEY, currentRaw]])));
  assert.equal(loadedCurrent.status, "ready");
  assert.equal(loadedCurrent.store.documents[0].cv.personal.photo, remotePhoto);
  assert.equal(isSupportedProfilePhotoSource(loadedCurrent.store.documents[0].cv.personal.photo), false);

  const legacyRaw = JSON.stringify({ ...structuredClone(emptyCV), personal: { ...emptyCV.personal, photo: remotePhoto } });
  const storage = makeStorage(new Map([[LEGACY_STORAGE_KEY, legacyRaw]]));
  const loadedLegacy = loadDocumentStore(storage);
  assert.equal(loadedLegacy.status, "ready");
  assert.equal(loadedLegacy.store.documents[0].cv.personal.photo, remotePhoto);
  assert.equal(isSupportedProfilePhotoSource(loadedLegacy.store.documents[0].cv.personal.photo), false);
  assert.equal(storage.values.has(DOCUMENT_STORAGE_KEY), true);
});

test("embedded supported photos pass source validation while remote and unsupported schemes fail", () => {
  assert.equal(isSupportedProfilePhotoSource("data:image/jpeg;base64,AAAA"), true);
  assert.equal(isSupportedProfilePhotoSource("data:image/png;base64,AAAA"), true);
  assert.equal(isSupportedProfilePhotoSource("data:image/webp;base64,AAAA"), true);
  assert.equal(isSupportedProfilePhotoSource("https://example.test/photo.jpg"), false);
  assert.equal(isSupportedProfilePhotoSource("data:image/svg+xml;base64,PHN2Zz4="), false);
  assert.equal(isSupportedProfilePhotoSource(""), false);
});

test("photo upload rejects invalid input types, large files and excessive decoded dimensions", () => {
  assert.doesNotThrow(() => validatePhotoUpload("image/jpeg", 1024));
  assert.throws(() => validatePhotoUpload("image/svg+xml", 1024), error => error instanceof PhotoValidationError && error.code === "unsupported-type");
  assert.throws(() => validatePhotoUpload("image/png", 12 * 1024 * 1024 + 1), error => error.code === "file-too-large");
  assert.doesNotThrow(() => validateDecodedPhotoDimensions(4032, 3024));
  assert.throws(() => validateDecodedPhotoDimensions(6000, 4000), error => error instanceof PhotoValidationError && error.code === "dimensions-too-large");
  assert.throws(() => validateDecodedPhotoDimensions(12000, 100), error => error.code === "dimensions-too-large");
});

test("structurally invalid legacy data is not migrated into a blank CV", () => {
  const legacy = JSON.stringify({ experience: "not-an-array" });
  const storage = makeStorage(new Map([[LEGACY_STORAGE_KEY, legacy]]));
  const result = loadDocumentStore(storage);
  assert.equal(result.status, "legacy-corrupt");
  assert.equal(storage.values.get(LEGACY_STORAGE_KEY), legacy);
  assert.equal(storage.values.has(DOCUMENT_STORAGE_KEY), false);
});

test("denied LocalStorage reads return a safe in-memory store", () => {
  const storage = makeStorage(new Map(), { get: new Error("denied") });
  const result = loadDocumentStore(storage);
  assert.equal(result.status, "unavailable");
  assert.equal(result.store.documents.length, 1);
});

test("quota failures do not claim a save or replace the previous value", () => {
  const previous = "existing raw value", storage = makeStorage(new Map([[DOCUMENT_STORAGE_KEY, previous]]), { set: quotaError() });
  const store = createStore([createDocument("Current edit", structuredClone(emptyCV))]);
  assert.throws(() => saveDocumentStore(storage, store, previous), error => error.name === "QuotaExceededError");
  assert.equal(storage.values.get(DOCUMENT_STORAGE_KEY), previous);
});

test("stale full-store writes are rejected and preserve the newer tab value", () => {
  const external = JSON.stringify(createStore([createDocument("Other tab", structuredClone(emptyCV))]));
  const storage = makeStorage(new Map([[DOCUMENT_STORAGE_KEY, external]]));
  assert.throws(() => saveDocumentStore(storage, createStore([createDocument("Stale", structuredClone(emptyCV))]), null), error => error instanceof StorageConflictError && error.actualRaw === external);
  assert.equal(storage.values.get(DOCUMENT_STORAGE_KEY), external);
  assert.equal(parseStoredDocumentStore(external).documents[0].name, "Other tab");
  assert.equal(parseStoredDocumentStore("invalid"), null);
  assert.equal(parseStoredDocumentStore(null), null);
});

test("multi-tab storage changes are detected without reacting to unrelated or identical values", () => {
  const saved = JSON.stringify(createStore([createDocument("Current", structuredClone(emptyCV))]));
  const changed = JSON.stringify(createStore([createDocument("Other tab", structuredClone(emptyCV))]));
  assert.equal(isDocumentStorageChange(DOCUMENT_STORAGE_KEY, changed, saved), true);
  assert.equal(isDocumentStorageChange(null, null, saved), true);
  assert.equal(isDocumentStorageChange("unrelated-preference", changed, saved), false);
  assert.equal(isDocumentStorageChange(DOCUMENT_STORAGE_KEY, saved, saved), false);
});

test("explicit recovery requires the currently observed raw value to remain unchanged", () => {
  const raw = "damaged", newer = "changed again", storage = makeStorage(new Map([[DOCUMENT_STORAGE_KEY, newer]]));
  assert.throws(() => recoverDocumentStore(storage, raw, createStore([createDocument("Recovered", structuredClone(emptyCV))]), false), StorageConflictError);
  assert.equal(storage.values.get(DOCUMENT_STORAGE_KEY), newer);
});

test("explicit recovery replaces damaged data only after the caller supplies the observed value", () => {
  const raw = "damaged", storage = makeStorage(new Map([[DOCUMENT_STORAGE_KEY, raw], [LEGACY_STORAGE_KEY, "legacy backup"]]));
  const recovered = createStore([createDocument("Recovered", structuredClone(emptyCV))]);
  const saved = recoverDocumentStore(storage, raw, recovered, true);
  assert.equal(storage.values.get(DOCUMENT_STORAGE_KEY), saved);
  assert.equal(storage.values.has(LEGACY_STORAGE_KEY), false);
  assert.equal(parseStoredDocumentStore(saved).documents[0].name, "Recovered");
});

test("pending autosave coalesces updates and flush persists the latest snapshot once", async () => {
  const saved = [];
  const writer = createDebouncedAutosave(30, value => saved.push(value));
  writer.schedule("first"); writer.schedule("latest");
  assert.equal(writer.hasPending(), true);
  writer.flush(); writer.flush();
  assert.deepEqual(saved, ["latest"]);
  assert.equal(writer.hasPending(), false);
  writer.schedule("page hidden"); writer.flush();
  assert.deepEqual(saved, ["latest", "page hidden"]);
});

test("failed import validation leaves existing data untouched", () => {
  const raw = JSON.stringify(createStore([createDocument("Keep", structuredClone(emptyCV))]));
  const storage = makeStorage(new Map([[DOCUMENT_STORAGE_KEY, raw]]));
  assert.throws(() => parseDocumentExport({}), DocumentImportError);
  assert.equal(storage.values.get(DOCUMENT_STORAGE_KEY), raw);
});

test("valid current CV export remains importable", () => {
  const parsed = parseDocumentExport(exportFixture());
  assert.equal(parsed.name, "Sample CV");
  assert.equal(parsed.cv.template, "modern");
});

test("oversized import files are rejected", () => {
  assertImportFileSize(1024);
  assert.throws(() => assertImportFileSize(8 * 1024 * 1024 + 1), error => error.code === "too-large");
});

test("import capacity rejects the 101st stored document", () => {
  assertImportCapacity(99);
  assert.throws(() => assertImportCapacity(100), error => error.code === "too-many-documents");
});

test("section entry limits and aggregate document complexity are enforced", () => {
  const tooManyInOneSection = structuredClone(emptyCV);
  tooManyInOneSection.experience = Array.from({ length: 101 }, () => ({}));
  assert.throws(() => parseDocumentExport(exportFixture(tooManyInOneSection)), error => error.code === "too-many-entries");

  const tooManyOverall = structuredClone(emptyCV);
  tooManyOverall.experience = Array.from({ length: 100 }, () => ({}));
  tooManyOverall.education = Array.from({ length: 100 }, () => ({}));
  tooManyOverall.skills = Array.from({ length: 100 }, () => ({}));
  tooManyOverall.languages = Array.from({ length: 100 }, () => ({}));
  tooManyOverall.certifications = Array.from({ length: 100 }, () => ({}));
  tooManyOverall.awards = Array.from({ length: 1 }, () => ({}));
  assert.throws(() => parseDocumentExport(exportFixture(tooManyOverall)), error => error.code === "too-complex");
});

test("individual text and total text limits are enforced", () => {
  const longField = structuredClone(emptyCV); longField.profile = "x".repeat(20_001);
  assert.throws(() => parseDocumentExport(exportFixture(longField)), error => error.code === "field-too-long");
  const longDocument = structuredClone(emptyCV); longDocument.profile = "x".repeat(20_000); longDocument.experience = Array.from({ length: 5 }, () => ({ description: "y".repeat(19_000) }));
  assert.throws(() => parseDocumentExport(exportFixture(longDocument)), error => error.code === "too-complex");
});

test("profile photos accept embedded supported image data and reject remote or oversized values", () => {
  const valid = structuredClone(emptyCV); valid.personal.photo = "data:image/jpeg;base64,AAAA";
  assert.equal(parseDocumentExport(exportFixture(valid)).cv.personal.photo, valid.personal.photo);
  const remote = structuredClone(emptyCV); remote.personal.photo = "https://example.com/photo.jpg";
  assert.throws(() => parseDocumentExport(exportFixture(remote)), error => error.code === "photo-invalid");
  const oversized = structuredClone(emptyCV); oversized.personal.photo = "data:image/jpeg;base64," + "A".repeat(4_200_001);
  assert.throws(() => parseDocumentExport(exportFixture(oversized)), error => error.code === "photo-too-large");
});

test("malformed document structures are rejected instead of normalized into a blank CV", () => {
  assert.throws(() => parseDocumentExport(exportFixture([])), error => error.code === "invalid");
  assert.throws(() => parseDocumentExport({ ...exportFixture(), cv: { personal: {}, experience: "not-an-array" } }), error => error.code === "invalid");
});
