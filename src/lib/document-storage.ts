import { defaultDesignSettings, defaultSectionOrder, defaultVisibility, emptyCV, formatBirthDate, isLanguage, type CV, type DesignSettings, type Entry, type Language, type SectionKey, type Skill } from "@/lib/cv-types";
import { t } from "@/lib/i18n";

export const DOCUMENT_STORAGE_KEY = "cvmaker-document-store-v2";
export const LEGACY_STORAGE_KEY = "cv-studio-document";
export type CVDocumentRecord = { id: string; name: string; createdAt: string; updatedAt: string; cv: CV };
export type DocumentStore = { version: 2; activeDocumentId: string; documents: CVDocumentRecord[] };
export type DocumentExport = { format: "cvmaker-document"; formatVersion: 2; exportedAt: string; document: { name: string; createdAt: string; updatedAt: string }; cv: CV };
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const id = () => globalThis.crypto?.randomUUID?.() ?? `doc-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const validDate = (value: unknown) => typeof value === "string" && Boolean(formatBirthDate(value, "en"));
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
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  if (value.version !== 2 || !Array.isArray(value.documents) || value.documents.length === 0) return null;
  const documents: CVDocumentRecord[] = [];
  const ids = new Set<string>();
  for (const item of value.documents) {
    if (!item || typeof item !== "object") return null;
    const doc = item as Record<string, unknown>;
    if (typeof doc.id !== "string" || !doc.id || ids.has(doc.id) || typeof doc.name !== "string" || !doc.cv || typeof doc.cv !== "object") return null;
    ids.add(doc.id);
    const now = new Date().toISOString();
    documents.push({ id: doc.id, name: doc.name.slice(0, 80) || "Untitled CV", createdAt: typeof doc.createdAt === "string" ? doc.createdAt : now, updatedAt: typeof doc.updatedAt === "string" ? doc.updatedAt : now, cv: normalizeCV(doc.cv) });
  }
  const activeId = typeof value.activeDocumentId === "string" && ids.has(value.activeDocumentId) ? value.activeDocumentId : documents[0].id;
  return createStore(documents, activeId);
}
export function loadDocumentStore(storage: StorageLike, language: Language = "en") {
  const defaultName = t(language).myCV;
  const currentRaw = storage.getItem(DOCUMENT_STORAGE_KEY);
  if (currentRaw) {
    try { const store = validateStore(JSON.parse(currentRaw)); if (store) return { store, warning: "" }; } catch { /* recover from a legacy copy if available */ }
  }
  const legacyRaw = storage.getItem(LEGACY_STORAGE_KEY);
  if (legacyRaw) {
    try {
      const cv = normalizeCV(JSON.parse(legacyRaw));
      const document = createDocument(cv.personal.name || defaultName, cv);
      const store = createStore([document]);
      const serialized = JSON.stringify(store);
      storage.setItem(DOCUMENT_STORAGE_KEY, serialized);
      const verified = validateStore(JSON.parse(storage.getItem(DOCUMENT_STORAGE_KEY) || "null"));
      if (!verified || verified.documents[0].cv.personal.email !== cv.personal.email) throw new Error("Storage verification failed");
      storage.removeItem(LEGACY_STORAGE_KEY);
      return { store: verified, warning: "" };
    } catch {
      const cv = (() => { try { return normalizeCV(JSON.parse(legacyRaw)); } catch { return emptyCV; } })();
      return { store: createStore([createDocument(cv.personal.name || defaultName, cv)]), warning: "storageError" };
    }
  }
  const store = createStore([createDocument(defaultName, { ...emptyCV, language })]);
  try { storage.setItem(DOCUMENT_STORAGE_KEY, JSON.stringify(store)); return { store, warning: "" }; }
  catch { return { store, warning: "storageError" }; }
}
export function saveDocumentStore(storage: StorageLike, store: DocumentStore) {
  storage.setItem(DOCUMENT_STORAGE_KEY, JSON.stringify(store));
}
export function makeDocumentExport(document: CVDocumentRecord): DocumentExport {
  return { format: "cvmaker-document", formatVersion: 2, exportedAt: new Date().toISOString(), document: { name: document.name, createdAt: document.createdAt, updatedAt: document.updatedAt }, cv: normalizeCV(document.cv) };
}
export function parseDocumentExport(raw: unknown): Omit<CVDocumentRecord, "id"> {
  if (!raw || typeof raw !== "object") throw new Error("invalid");
  const value = raw as Record<string, unknown>;
  if (value.format !== "cvmaker-document" || typeof value.formatVersion !== "number") throw new Error("invalid");
  if (value.formatVersion > 2) throw new Error("newer");
  if ((value.formatVersion !== 1 && value.formatVersion !== 2) || !value.document || typeof value.document !== "object" || !value.cv || typeof value.cv !== "object") throw new Error("invalid");
  const metadata = value.document as Record<string, unknown>;
  const now = new Date().toISOString();
  const timestamp = (candidate: unknown) => typeof candidate === "string" && Number.isFinite(Date.parse(candidate)) ? candidate : now;
  return { name: typeof metadata.name === "string" ? metadata.name.trim().slice(0, 80) || "Imported CV" : "Imported CV", createdAt: timestamp(metadata.createdAt), updatedAt: timestamp(metadata.updatedAt), cv: normalizeCV(value.cv) };
}
export function uniqueDocumentName(name: string, documents: CVDocumentRecord[]) {
  const names = new Set(documents.map(document => document.name.toLocaleLowerCase()));
  if (!names.has(name.toLocaleLowerCase())) return name;
  let suffix = 2;
  while (names.has(`${name} (${suffix})`.toLocaleLowerCase())) suffix++;
  return `${name} (${suffix})`.slice(0, 80);
}
