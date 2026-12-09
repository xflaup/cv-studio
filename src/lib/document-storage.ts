import { defaultDesignSettings, defaultSectionOrder, defaultVisibility, emptyCV, formatBirthDate, isLanguage, type CV, type DesignSettings, type Entry, type Language, type SectionKey, type Skill } from "@/lib/cv-types";
import { t } from "@/lib/i18n";
import { isSupportedProfilePhotoSource, MAX_PROFILE_PHOTO_CHARS } from "@/lib/profile-image";

export const DOCUMENT_STORAGE_KEY = "cvmaker-document-store-v2";
export const LEGACY_STORAGE_KEY = "cv-studio-document";
export const MAX_IMPORT_FILE_BYTES = 8 * 1024 * 1024;
export const MAX_IMPORTED_DOCUMENTS = 100;
export const MAX_ENTRIES_PER_SECTION = 100;
export const MAX_TOTAL_ENTRIES = 500;
export const MAX_IMPORT_FIELD_LENGTH = 20_000;
export const MAX_IMPORT_TEXT_LENGTH = 100_000;
export type CVDocumentRecord = { id: string; name: string; createdAt: string; updatedAt: string; cv: CV };
export type DocumentStore = { version: 2; activeDocumentId: string; documents: CVDocumentRecord[] };
export type DocumentExport = { format: "cvmaker-document"; formatVersion: 2; exportedAt: string; document: { name: string; createdAt: string; updatedAt: string }; cv: CV };
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export type StorageLoadResult =
  | { status: "ready"; store: DocumentStore; rawCurrent: string | null }
  | { status: "corrupt" | "unsupported" | "legacy-corrupt"; store: null; rawCurrent: string | null; rawLegacy: string | null }
  | { status: "unavailable"; store: DocumentStore; rawCurrent: null; rawLegacy: null }
  | { status: "migration-failed"; store: DocumentStore; rawCurrent: string | null; rawLegacy: string };

export class StorageConflictError extends Error {
  constructor(readonly actualRaw: string | null) { super("The stored document changed in another tab."); this.name = "StorageConflictError"; }
}
export type ImportErrorCode = "invalid" | "newer" | "too-large" | "too-many-documents" | "too-many-entries" | "field-too-long" | "photo-too-large" | "photo-invalid" | "too-complex";
export class DocumentImportError extends Error {
  constructor(readonly code: ImportErrorCode) { super(code); this.name = "DocumentImportError"; }
}
export function assertImportFileSize(bytes: number): void {
  if (!Number.isFinite(bytes) || bytes < 0 || bytes > MAX_IMPORT_FILE_BYTES) throw new DocumentImportError("too-large");
}
export function assertImportCapacity(documentCount: number): void {
  if (!Number.isInteger(documentCount) || documentCount >= MAX_IMPORTED_DOCUMENTS) throw new DocumentImportError("too-many-documents");
}

const id = () => globalThis.crypto?.randomUUID?.() ?? `doc-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const validDate = (value: unknown) => typeof value === "string" && Boolean(formatBirthDate(value, "en"));
function isStoredCVShape(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  const personal = value.personal;
  if (!isRecord(personal)) return false;
  const personalFields = ["name", "email", "phone", "location", "linkedin", "website", "photo", "dateOfBirth"];
  if (personalFields.some(key => personal[key] !== undefined && typeof personal[key] !== "string")) return false;
  if (value.profile !== undefined && typeof value.profile !== "string") return false;
  const sections = ["experience", "education", "skills", "languages", "certifications", "awards", "interests"];
  const fields: Record<string, string[]> = {
    experience: ["company", "position", "location", "start", "end", "description", "achievements"], education: ["institution", "degree", "location", "start", "end", "description"],
    skills: ["name", "category", "level"], languages: ["language", "level"], certifications: ["name", "issuer", "location", "date", "url", "idNumber"],
    awards: ["name", "organizer", "location", "result", "year", "description"], interests: ["name"],
  };
  for (const section of sections) {
    const sectionValue = value[section];
    if (sectionValue === undefined) continue;
    if (section === "skills" && isRecord(sectionValue)) {
      if ([sectionValue.technical, sectionValue.soft].some(item => item !== undefined && typeof item !== "string")) return false;
      continue;
    }
    if (!Array.isArray(sectionValue) || sectionValue.some(item => !isRecord(item) || fields[section].some(key => item[key] !== undefined && typeof item[key] !== "string"))) return false;
  }
  if (value.drivingLicense !== undefined && (!Array.isArray(value.drivingLicense) || value.drivingLicense.some(item => typeof item !== "string"))) return false;
  return true;
}
function bounded(value: unknown, fallback: number, min: number, max: number) {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}
function normalizeDesign(raw: unknown): DesignSettings {
  const source = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const weight = [400, 500, 600, 700].includes(Number(source.bodyFontWeight)) ? Number(source.bodyFontWeight) as DesignSettings["bodyFontWeight"] : defaultDesignSettings.bodyFontWeight;
  return {
    fontFamily: source.fontFamily === "system" ? "system" : "noto",
    bodyFontSize: bounded(source.bodyFontSize, defaultDesignSettings.bodyFontSize, 8, 12),
    nameFontSize: bounded(source.nameFontSize, defaultDesignSettings.nameFontSize, 20, 36),
    sectionHeadingSize: bounded(source.sectionHeadingSize, defaultDesignSettings.sectionHeadingSize, 8, 18),
    bodyFontWeight: weight,
    lineHeight: bounded(source.lineHeight, defaultDesignSettings.lineHeight, 1, 1.8),
    letterSpacing: bounded(source.letterSpacing, defaultDesignSettings.letterSpacing, 0, 4),
    density: source.density === "compact" || source.density === "spacious" || source.density === "custom" ? source.density : "balanced",
    pageMargin: bounded(source.pageMargin, defaultDesignSettings.pageMargin, 16, 40),
    sectionSpacing: bounded(source.sectionSpacing, defaultDesignSettings.sectionSpacing, 12, 36),
    entrySpacing: bounded(source.entrySpacing, defaultDesignSettings.entrySpacing, 8, 32),
    paragraphSpacing: bounded(source.paragraphSpacing, defaultDesignSettings.paragraphSpacing, 0, 16),
  };
}
function uniqueId(raw: unknown, fallback: string, used: Set<string>) {
  let value = typeof raw === "string" && raw ? raw : fallback;
  while (used.has(value)) value += "-";
  used.add(value); return value;
}
function entries(raw: unknown, keys: string[], prefix: string, used: Set<string>): Entry[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object").map((item, index) => {
    const result: Record<string, string> = {};
    for (const key of keys) result[key] = typeof item[key] === "string" ? item[key] as string : "";
    result.id = uniqueId(item.id, `${prefix}-${index}-${Math.random().toString(36).slice(2)}`, used);
    return result as Entry;
  });
}
export function normalizeCV(raw: unknown): CV {
  const input = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const personal = input.personal && typeof input.personal === "object" ? input.personal as Record<string, unknown> : {};
  const used = new Set<string>();
  const skills: Skill[] = [];
  if (Array.isArray(input.skills)) input.skills.forEach((item, index) => {
    if (!item || typeof item !== "object") return;
    const value = item as Record<string, unknown>;
    skills.push({ id: uniqueId(value.id, `skill-${index}-${Math.random().toString(36).slice(2)}`, used), name: typeof value.name === "string" ? value.name : "", category: typeof value.category === "string" ? value.category : "", level: typeof value.level === "string" ? value.level : "" });
  });
  else if (input.skills && typeof input.skills === "object") for (const [key, category] of [["technical", "other"], ["soft", "soft"]]) {
    const rawSkills = (input.skills as Record<string, unknown>)[key];
    if (typeof rawSkills === "string") rawSkills.split(/[\n,]/).map(value => value.trim()).filter(Boolean).forEach((name, index) => skills.push({ id: uniqueId(undefined, `legacy-${key}-${index}-${Math.random().toString(36).slice(2)}`, used), name, category, level: "" }));
  }
  const visibility = { ...defaultVisibility };
  if (input.visibility && typeof input.visibility === "object") for (const key of Object.keys(visibility) as (keyof typeof visibility)[]) {
    const value = (input.visibility as Record<string, unknown>)[key]; if (typeof value === "boolean") visibility[key] = value;
  }
  const validSections = new Set<SectionKey>(defaultSectionOrder);
  const order = Array.isArray(input.sectionOrder) ? Array.from(new Set(input.sectionOrder.filter((key): key is SectionKey => typeof key === "string" && validSections.has(key as SectionKey)))) : [];
  const sectionOrder = [...order, ...defaultSectionOrder.filter(key => !order.includes(key))];
  const text = (key: string) => typeof personal[key] === "string" ? personal[key] as string : "";
  return {
    personal: { name: text("name"), email: text("email"), phone: text("phone"), location: text("location"), linkedin: text("linkedin"), website: text("website"), photo: text("photo"), dateOfBirth: validDate(personal.dateOfBirth) ? personal.dateOfBirth as string : "" },
    profile: typeof input.profile === "string" ? input.profile : "",
    experience: entries(input.experience, ["company", "position", "location", "start", "end", "description", "achievements"], "experience", used),
    education: entries(input.education, ["institution", "degree", "location", "start", "end", "description"], "education", used), skills,
    languages: entries(input.languages, ["language", "level"], "language", used),
    certifications: entries(input.certifications, ["name", "issuer", "location", "date", "url", "idNumber"], "certificate", used),
    awards: entries(input.awards, ["name", "organizer", "location", "result", "year", "description"], "award", used),
    drivingLicense: Array.isArray(input.drivingLicense) ? input.drivingLicense.filter((value): value is string => typeof value === "string" && ["AM", "A1", "A2", "A", "B1", "B", "BE", "C", "CE", "D", "DE", "T"].includes(value)) : [],
    interests: entries(input.interests, ["name"], "interest", used), visibility, sectionOrder,
    design: normalizeDesign(input.design),
    accent: typeof input.accent === "string" ? input.accent : emptyCV.accent,
    template: ["modern", "editorial", "creative", "professional"].includes(String(input.template)) ? input.template as CV["template"] : emptyCV.template,
    language: isLanguage(input.language) ? input.language : "en",
  };
}
export function createDocument(name: string, cv: CV = emptyCV): CVDocumentRecord {
  const now = new Date().toISOString();
  return { id: id(), name: name.trim().slice(0, 80) || "Untitled CV", createdAt: now, updatedAt: now, cv: normalizeCV(cv) };
}
export function createStore(documents: CVDocumentRecord[], activeDocumentId = documents[0]?.id): DocumentStore {
  return { version: 2, activeDocumentId: activeDocumentId || "", documents };
}
export function validateStore(raw: unknown): DocumentStore | null {
  if (!isRecord(raw)) return null;
  const value = raw as Record<string, unknown>;
  if (value.version !== 2 || !Array.isArray(value.documents) || value.documents.length === 0) return null;
  const documents: CVDocumentRecord[] = [];
  const ids = new Set<string>();
  for (const item of value.documents) {
    if (!isRecord(item)) return null;
    const doc = item as Record<string, unknown>;
    if (typeof doc.id !== "string" || !doc.id || ids.has(doc.id) || typeof doc.name !== "string" || !isStoredCVShape(doc.cv)) return null;
    ids.add(doc.id);
    const now = new Date().toISOString();
    documents.push({ id: doc.id, name: doc.name.slice(0, 80) || "Untitled CV", createdAt: typeof doc.createdAt === "string" ? doc.createdAt : now, updatedAt: typeof doc.updatedAt === "string" ? doc.updatedAt : now, cv: normalizeCV(doc.cv) });
  }
  const activeId = typeof value.activeDocumentId === "string" && ids.has(value.activeDocumentId) ? value.activeDocumentId : documents[0].id;
  return createStore(documents, activeId);
}
export function parseStoredDocumentStore(raw: string | null): DocumentStore | null {
  if (raw === null) return null;
  try { return validateStore(JSON.parse(raw)); } catch { return null; }
}
export function isDocumentStorageChange(key: string | null, newValue: string | null, lastPersistedRaw: string | null): boolean {
  return (key === null || key === DOCUMENT_STORAGE_KEY) && newValue !== lastPersistedRaw;
}
export function loadDocumentStore(storage: StorageLike, language: Language = "en"): StorageLoadResult {
  const defaultName = t(language).myCV;
  let currentRaw: string | null;
  try { currentRaw = storage.getItem(DOCUMENT_STORAGE_KEY); }
  catch { return { status: "unavailable", store: createStore([createDocument(defaultName, { ...emptyCV, language })]), rawCurrent: null, rawLegacy: null }; }
  if (currentRaw !== null) {
    let parsed: unknown;
    try { parsed = JSON.parse(currentRaw); } catch {
      let rawLegacy: string | null = null; try { rawLegacy = storage.getItem(LEGACY_STORAGE_KEY); } catch { /* the current raw value remains available for export */ }
      return { status: "corrupt", store: null, rawCurrent: currentRaw, rawLegacy };
    }
    const version = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>).version : undefined;
    if (typeof version === "number" && version !== 2) {
      let rawLegacy: string | null = null; try { rawLegacy = storage.getItem(LEGACY_STORAGE_KEY); } catch { /* best effort recovery source */ }
      return { status: "unsupported", store: null, rawCurrent: currentRaw, rawLegacy };
    }
    const store = validateStore(parsed);
    if (store) return { status: "ready", store, rawCurrent: currentRaw };
    let rawLegacy: string | null = null; try { rawLegacy = storage.getItem(LEGACY_STORAGE_KEY); } catch { /* best effort recovery source */ }
    return { status: "corrupt", store: null, rawCurrent: currentRaw, rawLegacy };
  }
  let legacyRaw: string | null;
  try { legacyRaw = storage.getItem(LEGACY_STORAGE_KEY); }
  catch { return { status: "unavailable", store: createStore([createDocument(defaultName, { ...emptyCV, language })]), rawCurrent: null, rawLegacy: null }; }
  if (legacyRaw) {
    let cv: CV;
    try {
      const parsedLegacy: unknown = JSON.parse(legacyRaw);
      if (!isStoredCVShape(parsedLegacy)) throw new Error("legacy-corrupt");
      cv = normalizeCV(parsedLegacy);
    } catch { return { status: "legacy-corrupt", store: null, rawCurrent: null, rawLegacy: legacyRaw }; }
    const store = createStore([createDocument(cv.personal.name || defaultName, cv)]);
    try {
      const savedRaw = saveDocumentStore(storage, store, null);
      const verified = validateStore(JSON.parse(savedRaw));
      if (!verified || verified.documents[0].cv.personal.email !== cv.personal.email) throw new Error("Storage verification failed");
      try { storage.removeItem(LEGACY_STORAGE_KEY); } catch { /* keep the verified current copy and legacy backup */ }
      return { status: "ready", store: verified, rawCurrent: savedRaw };
    } catch {
      let rawCurrentAfterFailure: string | null = null; try { rawCurrentAfterFailure = storage.getItem(DOCUMENT_STORAGE_KEY); } catch { /* preserve migration source in memory */ }
      return { status: "migration-failed", store, rawCurrent: rawCurrentAfterFailure, rawLegacy: legacyRaw };
    }
  }
  const store = createStore([createDocument(defaultName, { ...emptyCV, language })]);
  return { status: "ready", store, rawCurrent: null };
}
export function saveDocumentStore(storage: StorageLike, store: DocumentStore, expectedRaw: string | null): string {
  const actualRaw = storage.getItem(DOCUMENT_STORAGE_KEY);
  if (actualRaw !== expectedRaw) throw new StorageConflictError(actualRaw);
  const serialized = JSON.stringify(store);
  storage.setItem(DOCUMENT_STORAGE_KEY, serialized);
  const verifiedRaw = storage.getItem(DOCUMENT_STORAGE_KEY);
  if (verifiedRaw !== serialized) throw new StorageConflictError(verifiedRaw);
  return serialized;
}
export function makeDocumentExport(document: CVDocumentRecord): DocumentExport {
  return { format: "cvmaker-document", formatVersion: 2, exportedAt: new Date().toISOString(), document: { name: document.name, createdAt: document.createdAt, updatedAt: document.updatedAt }, cv: normalizeCV(document.cv) };
}
export function parseDocumentExport(raw: unknown): Omit<CVDocumentRecord, "id"> {
  if (!isRecord(raw)) throw new DocumentImportError("invalid");
  const value = raw as Record<string, unknown>;
  if (value.format !== "cvmaker-document" || typeof value.formatVersion !== "number") throw new DocumentImportError("invalid");
  if (value.formatVersion > 2) throw new DocumentImportError("newer");
  if ((value.formatVersion !== 1 && value.formatVersion !== 2) || !isRecord(value.document) || !isRecord(value.cv) || !isRecord(value.cv.personal)) throw new DocumentImportError("invalid");
  validateImportedCV(value.cv);
  const metadata = value.document as Record<string, unknown>;
  const now = new Date().toISOString();
  const timestamp = (candidate: unknown) => typeof candidate === "string" && Number.isFinite(Date.parse(candidate)) ? candidate : now;
  return { name: typeof metadata.name === "string" ? metadata.name.trim().slice(0, 80) || "Imported CV" : "Imported CV", createdAt: timestamp(metadata.createdAt), updatedAt: timestamp(metadata.updatedAt), cv: normalizeCV(value.cv) };
}

function validateImportedCV(raw: unknown): void {
  const cv = raw as Record<string, unknown>;
  const sections = ["experience", "education", "skills", "languages", "certifications", "awards", "interests"];
  if (cv.profile !== undefined && typeof cv.profile !== "string") throw new DocumentImportError("invalid");
  if (cv.drivingLicense !== undefined && !Array.isArray(cv.drivingLicense)) throw new DocumentImportError("invalid");
  let totalEntries = 0;
  for (const section of sections) {
    const value = cv[section];
    if (value === undefined) continue;
    if (!Array.isArray(value)) {
      if (section === "skills" && isRecord(value)) {
        const oldSkills = value as Record<string, unknown>;
        if ([oldSkills.technical, oldSkills.soft].some(item => item !== undefined && typeof item !== "string")) throw new DocumentImportError("invalid");
        continue;
      }
      throw new DocumentImportError("invalid");
    }
    if (value.length > MAX_ENTRIES_PER_SECTION) throw new DocumentImportError("too-many-entries");
    if (value.some(item => !isRecord(item))) throw new DocumentImportError("invalid");
    totalEntries += value.length;
  }
  if (totalEntries > MAX_TOTAL_ENTRIES) throw new DocumentImportError("too-complex");
  const personal = cv.personal && typeof cv.personal === "object" ? cv.personal as Record<string, unknown> : {};
  const photo = personal.photo;
  if (photo !== undefined && typeof photo !== "string") throw new DocumentImportError("invalid");
  if (personal.dateOfBirth !== undefined && typeof personal.dateOfBirth !== "string") throw new DocumentImportError("invalid");
  if (typeof photo === "string" && photo) {
    if (photo.length > MAX_PROFILE_PHOTO_CHARS) throw new DocumentImportError("photo-too-large");
    if (!isSupportedProfilePhotoSource(photo)) throw new DocumentImportError("photo-invalid");
  }
  const textValues: string[] = [];
  const addValues = (value: unknown, keys: string[]) => {
    if (!isRecord(value)) return;
    for (const key of keys) {
      const field = value[key];
      if (field !== undefined && typeof field !== "string") throw new DocumentImportError("invalid");
      if (typeof field === "string") textValues.push(field);
    }
  };
  addValues(personal, ["name", "email", "phone", "location", "linkedin", "website"]);
  if (typeof personal.dateOfBirth === "string") textValues.push(personal.dateOfBirth);
  if (typeof cv.profile === "string") textValues.push(cv.profile);
  const sectionFields: Record<string, string[]> = {
    experience: ["company", "position", "location", "start", "end", "description", "achievements"], education: ["institution", "degree", "location", "start", "end", "description"],
    skills: ["name", "category", "level"], languages: ["language", "level"], certifications: ["name", "issuer", "location", "date", "url", "idNumber"],
    awards: ["name", "organizer", "location", "result", "year", "description"], interests: ["name"],
  };
  for (const section of sections) {
    const value = cv[section];
    if (Array.isArray(value)) value.forEach(item => addValues(item, sectionFields[section]));
  }
  if (Array.isArray(cv.drivingLicense)) {
    if (cv.drivingLicense.length > 12) throw new DocumentImportError("too-many-entries");
    cv.drivingLicense.forEach(value => { if (typeof value !== "string") throw new DocumentImportError("invalid"); textValues.push(value); });
  }
  if (textValues.some(value => value.length > MAX_IMPORT_FIELD_LENGTH)) throw new DocumentImportError("field-too-long");
  if (textValues.reduce((sum, value) => sum + value.length, 0) > MAX_IMPORT_TEXT_LENGTH) throw new DocumentImportError("too-complex");
}

export function parseLegacyDocument(raw: string, language: Language = "en"): DocumentStore {
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new Error("legacy-corrupt"); }
  if (!isStoredCVShape(parsed)) throw new Error("legacy-corrupt");
  const cv = normalizeCV(parsed);
  return createStore([createDocument(cv.personal.name || t(language).myCV, cv)]);
}

export function recoverDocumentStore(storage: StorageLike, expectedCurrentRaw: string | null, store: DocumentStore, discardLegacy: boolean): string {
  const actualRaw = storage.getItem(DOCUMENT_STORAGE_KEY);
  if (actualRaw !== expectedCurrentRaw) throw new StorageConflictError(actualRaw);
  const savedRaw = saveDocumentStore(storage, store, expectedCurrentRaw);
  const verified = validateStore(JSON.parse(savedRaw));
  if (!verified) throw new Error("Storage verification failed");
  if (discardLegacy) { try { storage.removeItem(LEGACY_STORAGE_KEY); } catch { /* the verified current copy is safe; retain the legacy backup */ } }
  return savedRaw;
}
export function uniqueDocumentName(name: string, documents: CVDocumentRecord[]) {
  const names = new Set(documents.map(document => document.name.toLocaleLowerCase()));
  if (!names.has(name.toLocaleLowerCase())) return name;
  let suffix = 2;
  while (names.has(`${name} (${suffix})`.toLocaleLowerCase())) suffix++;
  return `${name} (${suffix})`.slice(0, 80);
}
