"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ApplicationLanguage, CV, Entry, Language, SectionKey, Skill } from "@/lib/cv-types";
import { accentOptions, defaultDesignSettings, defaultSectionOrder, emptyCV, newEntry, newSkill, reorderSections, skillCategoryIds } from "@/lib/cv-types";
import { assertImportCapacity, assertImportFileSize, createDocument, createStore, DOCUMENT_STORAGE_KEY, DocumentImportError, isDocumentStorageChange, LEGACY_STORAGE_KEY, loadDocumentStore, makeDocumentExport, normalizeCV, parseDocumentExport, parseLegacyDocument, parseStoredDocumentStore, recoverDocumentStore, saveDocumentStore, StorageConflictError, uniqueDocumentName, type DocumentStore, type StorageLoadResult } from "@/lib/document-storage";
import { languageLabels, localeList, sectionLabelKeys, t, type TranslationKey } from "@/lib/i18n";
import ResumePreview, { templates } from "@/components/ResumePreview";
import Brand from "@/components/Brand";
import Image from "next/image";
import type { DocumentProps } from "@react-pdf/renderer";
import SectionOrderEditor from "@/components/SectionOrderEditor";
import { CVEditHistory } from "@/lib/edit-history";
import ATSChecker from "@/features/ats/ATSChecker";
import type { ATSSectionReference } from "@/features/ats/ats-types";
import JobMatching from "@/features/job-matching/components/JobMatching";
import { matchingSessionKey } from "@/features/job-matching/matching-session";
import AISettings from "@/features/ai/settings/AISettings";
import CVTranslator from "@/features/ai/translation/CVTranslator";
import type { AIProviderConfig } from "@/features/ai/core/ai-types";
import { loadApplicationLanguage, saveApplicationLanguage } from "@/lib/app-preferences";
import { createDebouncedAutosave, type DebouncedAutosave } from "@/lib/debounced-autosave";
import { getStorageCopy } from "@/lib/storage-copy";
import { getSecurityCopy } from "@/lib/security-copy";
import { isSupportedProfilePhotoSource, PhotoValidationError, validateDecodedPhotoDimensions, validatePhotoUpload } from "@/lib/profile-image";

type FieldDef = { key: string; label: TranslationKey; placeholder?: TranslationKey; area?: boolean; wide?: boolean };
type GroupKey = "experience" | "education" | "languages" | "certifications" | "awards" | "interests";
type Group = { key: GroupKey; section: SectionKey; title: TranslationKey; subtitle: TranslationKey; add: TranslationKey; fields: FieldDef[] };
type StorageStatus = "loading" | "ready" | "recovery" | "volatile" | "migration-failed" | "quota" | "conflict";
type RecoveryData = Extract<StorageLoadResult, { status: "corrupt" | "unsupported" | "legacy-corrupt" }>;
type StorageConflict = { raw: string | null; store: DocumentStore | null };
const groups: Group[] = [
  { key: "experience", section: "experience", title: "experience", subtitle: "experienceHint", add: "addRole", fields: [
    { key: "company", label: "company", placeholder: "company" }, { key: "position", label: "position", placeholder: "position" }, { key: "location", label: "city", placeholder: "location" },
    { key: "start", label: "start", placeholder: "start" }, { key: "end", label: "end", placeholder: "end" }, { key: "description", label: "description", placeholder: "description", area: true, wide: true }, { key: "achievements", label: "achievements", placeholder: "achievements", area: true, wide: true },
  ] },
  { key: "education", section: "education", title: "education", subtitle: "educationHint", add: "addEducation", fields: [
    { key: "institution", label: "institution", placeholder: "institution" }, { key: "degree", label: "degree", placeholder: "degree" }, { key: "location", label: "city", placeholder: "location" },
    { key: "start", label: "start", placeholder: "start" }, { key: "end", label: "end", placeholder: "end" }, { key: "description", label: "description", placeholder: "description", area: true, wide: true },
  ] },
  { key: "languages", section: "languages", title: "languages", subtitle: "languagesHint", add: "addLanguage", fields: [{ key: "language", label: "languageName", placeholder: "languageName" }] },
  { key: "certifications", section: "certifications", title: "certifications", subtitle: "certificationsHint", add: "addCertificate", fields: [
    { key: "name", label: "certificateName", placeholder: "certificateName" }, { key: "issuer", label: "issuer", placeholder: "issuer" }, { key: "location", label: "city", placeholder: "location" },
    { key: "date", label: "obtained", placeholder: "obtained" }, { key: "url", label: "url", placeholder: "url" }, { key: "idNumber", label: "certificateId", placeholder: "certificateId" },
  ] },
  { key: "awards", section: "awards", title: "awards", subtitle: "awardsHint", add: "addAward", fields: [
    { key: "name", label: "awardName", placeholder: "awardName" }, { key: "organizer", label: "organizer", placeholder: "organizer" }, { key: "location", label: "city", placeholder: "location" },
    { key: "result", label: "result", placeholder: "result" }, { key: "year", label: "year", placeholder: "year" }, { key: "description", label: "description", placeholder: "description", area: true, wide: true },
  ] },
  { key: "interests", section: "interests", title: "interests", subtitle: "interestsHint", add: "addInterest", fields: [{ key: "name", label: "interestName", placeholder: "interestName" }] },
];
const drivingCategories = ["AM", "A1", "A2", "A", "B1", "B", "BE", "C", "CE", "D", "DE", "T"];
const levels = ["A1", "A2", "B1", "B2", "C1", "C2", "native"] as const;

function Field({ label, value, placeholder, area, wide, type = "text", onChange }: { label: string; value: string; placeholder?: string; area?: boolean; wide?: boolean; type?: string; onChange: (value: string) => void }) {
  const props = { value, placeholder, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value) };
  return <label className={"field " + (wide || area ? "field-wide" : "")}><span>{label}</span>{area ? <textarea {...props} rows={3} /> : <input {...props} type={type} />}</label>;
}
function SelectField({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void }) {
  return <label className="field"><span>{label}</span><select value={value} onChange={e => onChange(e.target.value)}>{options.map((option, i) => <option key={option.value || "empty-" + i} value={option.value}>{option.label}</option>)}</select></label>;
}
function DesignSlider({ label, value, min, max, step, suffix, onChange }: { label: string; value: number; min: number; max: number; step: number; suffix?: string; onChange: (value: number) => void }) {
  return <label className="design-control"><span>{label}</span><input type="range" min={min} max={max} step={step} value={value} aria-label={label} onChange={event => onChange(Number(event.target.value))} /><output>{value}{suffix || ""}</output></label>;
}
function LanguageSelector({ language, label, onChange, visibleLabel = false }: { language: Language; label: string; onChange: (language: Language) => void; visibleLabel?: boolean }) {
  return <label className="language-select"><span className={visibleLabel ? "language-select-label" : "sr-only"}>{label}</span><select aria-label={label} value={language} onChange={event => onChange(event.target.value as Language)}>{localeList.map(code => <option key={code} value={code}>{languageLabels[code].native}</option>)}</select></label>;
}
function TemplateThumbnail({ id }: { id: string }) { return <div className={"template-thumb thumb-" + id}><span /><i /><b /><em /><small /><strong /></div>; }
const currentTimestamp = () => Date.now();

class PhotoProcessingError extends Error {}
async function compressPhoto(file: File): Promise<string> {
  validatePhotoUpload(file.type, file.size);
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); }
  catch { throw new PhotoProcessingError("decode"); }
  try {
    validateDecodedPhotoDimensions(bitmap.width, bitmap.height);
    const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas"); canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d"); if (!context) throw new PhotoProcessingError("decode");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } catch (error) {
    if (error instanceof PhotoValidationError) throw error;
    throw new PhotoProcessingError("decode");
  } finally { bitmap.close(); }
}

export default function Home() {
  const [store, setStore] = useState<DocumentStore | null>(null), [loaded, setLoaded] = useState(false);
  const [storageStatus, setStorageStatus] = useState<StorageStatus>("loading"), [recoveryData, setRecoveryData] = useState<RecoveryData | null>(null), [storageConflict, setStorageConflict] = useState<StorageConflict | null>(null), [storageMessage, setStorageMessage] = useState("");
  const [appLanguage, setAppLanguage] = useState<ApplicationLanguage>("en");
  const [saved, setSaved] = useState(""), [storeNeedsSave, setStoreNeedsSave] = useState(false), [activeTab, setActiveTab] = useState<"edit" | "preview">("edit");
  const [view, setView] = useState<"editor" | "documents" | "ats" | "jobMatching" | "aiSettings" | "translateCV">("editor"), [docMessage, setDocMessage] = useState("");
  const [navigationMenu, setNavigationMenu] = useState<"tools" | "settings" | null>(null), [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [aiEnabled, setAIEnabled] = useState(false);
  const [aiConfig, setAIConfig] = useState<AIProviderConfig>({ provider: "openai", model: "", apiKey: "", endpoint: "http://localhost:11434", proxyEndpoint: "" });
  const [historyAvailability, setHistoryAvailability] = useState({ undo: false, redo: false });
  const [exportingMode, setExportingMode] = useState<"digital" | "print" | null>(null), [exportMenuOpen, setExportMenuOpen] = useState(false), [photoError, setPhotoError] = useState(""), [exportError, setExportError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null), importRef = useRef<HTMLInputElement>(null);
  const navigationRef = useRef<HTMLElement>(null), toolsTriggerRef = useRef<HTMLButtonElement>(null), settingsTriggerRef = useRef<HTMLButtonElement>(null), mobileMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const storeRef = useRef<DocumentStore | null>(null), historyRef = useRef(new CVEditHistory());
  const lastPersistedRawRef = useRef<string | null>(null), recoveryDataRef = useRef<RecoveryData | null>(null), conflictRef = useRef<StorageConflict | null>(null), migrationLegacyRawRef = useRef<string | null>(null);
  const activeDocument = store?.documents.find(document => document.id === store.activeDocumentId);
  const activeDocumentId = store?.activeDocumentId;
  const cv = activeDocument?.cv ?? emptyCV, labels = useMemo(() => t(appLanguage), [appLanguage]);
  const storageLabels = useMemo(() => getStorageCopy(appLanguage), [appLanguage]);
  const secureLabels = useMemo(() => getSecurityCopy(appLanguage), [appLanguage]);
  const invalidStoredPhoto = Boolean(cv.personal.photo && !isSupportedProfilePhotoSource(cv.personal.photo));
  const labelsRef = useRef(labels), storageStatusRef = useRef(storageStatus), appLanguageRef = useRef(appLanguage);
  const autosaveRef = useRef<DebouncedAutosave<DocumentStore> | null>(null);
  useEffect(() => {
    labelsRef.current = labels; storageStatusRef.current = storageStatus; appLanguageRef.current = appLanguage;
    recoveryDataRef.current = recoveryData; conflictRef.current = storageConflict;
  }, [labels, storageStatus, appLanguage, recoveryData, storageConflict]);
  useEffect(() => {
    const writer = createDebouncedAutosave<DocumentStore>(350, snapshot => {
      if (storageStatusRef.current !== "ready" || conflictRef.current) return;
      try {
        const savedRaw = saveDocumentStore(window.localStorage, snapshot, lastPersistedRawRef.current);
        lastPersistedRawRef.current = savedRaw; setStoreNeedsSave(false); setSaved(labelsRef.current.saved);
      } catch (error) {
        if (error instanceof StorageConflictError) {
          const externalStore = parseStoredDocumentStore(error.actualRaw);
          const conflict = { raw: error.actualRaw, store: externalStore };
          conflictRef.current = conflict; setStorageConflict(conflict); setStorageStatus("conflict"); setSaved(getStorageCopy(appLanguageRef.current).conflict);
        } else {
          setStorageStatus(error instanceof DOMException && error.name === "QuotaExceededError" ? "quota" : "volatile");
          setSaved(labelsRef.current.storageError);
        }
      }
    });
    autosaveRef.current = writer;
    return () => { writer.cancel(); autosaveRef.current = null; };
  }, []);
  const commitStore = (nextStore: DocumentStore) => {
    storeRef.current = nextStore; setStore(nextStore); setStoreNeedsSave(true);
    if (storageStatusRef.current === "ready" && !conflictRef.current) {
      setSaved(labelsRef.current.saving); autosaveRef.current?.schedule(nextStore);
    }
  };
  const navigateToView = (nextView: "editor" | "documents" | "ats" | "jobMatching" | "aiSettings") => {
    setView(nextView); setNavigationMenu(null); setMobileMenuOpen(false); setExportMenuOpen(false);
    if (nextView === "editor") setActiveTab("edit");
  };
  useEffect(() => {
    if (!navigationMenu && !mobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      const wasMobileOpen = mobileMenuOpen;
      setNavigationMenu(null); setMobileMenuOpen(false);
      window.requestAnimationFrame(() => (wasMobileOpen ? mobileMenuTriggerRef.current : navigationMenu === "tools" ? toolsTriggerRef.current : settingsTriggerRef.current)?.focus());
    };
    const handlePointerDown = (event: PointerEvent) => {
      if (!navigationRef.current?.contains(event.target as Node)) { setNavigationMenu(null); setMobileMenuOpen(false); }
    };
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => { document.removeEventListener("keydown", handleKeyDown); document.removeEventListener("pointerdown", handlePointerDown); };
  }, [navigationMenu, mobileMenuOpen]);
  const moveMenuFocus = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[role='menuitem']"));
    if (items.length === 0) return;
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    let nextIndex: number | undefined;
    if (event.key === "ArrowDown") nextIndex = (index + 1) % items.length;
    if (event.key === "ArrowUp") nextIndex = (index - 1 + items.length) % items.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = items.length - 1;
    if (nextIndex !== undefined) { event.preventDefault(); items[nextIndex].focus(); }
  };
  const openMenuFromKeyboard = (event: React.KeyboardEvent<HTMLButtonElement>, menu: "tools" | "settings") => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const menuId = event.currentTarget.getAttribute("aria-controls") || "", focusLast = event.key === "ArrowUp";
    event.preventDefault(); setNavigationMenu(menu);
    window.requestAnimationFrame(() => {
      const menuElement = document.getElementById(menuId);
      const items = menuElement?.querySelectorAll<HTMLButtonElement>("[role='menuitem']");
      (focusLast ? items?.[items.length - 1] : items?.[0])?.focus();
    });
  };
  const navigateToATSSection = (section: ATSSectionReference) => {
    setActiveTab("edit"); setView("editor");
    window.setTimeout(() => document.getElementById(`editor-${section}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  };
  const mainSectionKeys = cv.template === "modern" || cv.template === "creative" ? cv.sectionOrder.filter(key => key !== "skills" && key !== "languages") : cv.sectionOrder;
  const sidebarSectionKeys = cv.template === "modern" || cv.template === "creative" ? cv.sectionOrder.filter(key => key === "skills" || key === "languages") : [];
  useEffect(() => {
    const timer = window.setTimeout(() => {
      let storage: Storage;
      try { storage = window.localStorage; }
      catch {
        const fallback = createStore([createDocument(t("en").myCV, { ...emptyCV, language: "en" })]);
        storeRef.current = fallback; setStore(fallback); setStorageStatus("volatile"); setSaved(getStorageCopy("en").unavailable); setLoaded(true); return;
      }
      let initialLanguage: ApplicationLanguage = "en";
      try { initialLanguage = loadApplicationLanguage(storage); } catch { /* preference is optional; document access is checked below */ }
      setAppLanguage(initialLanguage);
      const result = loadDocumentStore(storage, initialLanguage);
      if (result.status === "corrupt" || result.status === "unsupported" || result.status === "legacy-corrupt") {
        recoveryDataRef.current = result; setRecoveryData(result); setStorageStatus("recovery"); setSaved(result.status === "legacy-corrupt" ? getStorageCopy(initialLanguage).legacyCorrupt : getStorageCopy(initialLanguage)[result.status]);
      } else {
        storeRef.current = result.store; setStore(result.store); lastPersistedRawRef.current = result.rawCurrent;
        setStoreNeedsSave(result.rawCurrent === null && result.status === "ready");
        setStorageStatus(result.status === "unavailable" ? "volatile" : result.status === "migration-failed" ? "migration-failed" : "ready");
        if (result.status === "migration-failed") { migrationLegacyRawRef.current = result.rawLegacy; setSaved(getStorageCopy(initialLanguage).migrationFailed); }
        else if (result.status === "unavailable") setSaved(getStorageCopy(initialLanguage).unavailable);
        else setSaved(result.rawCurrent === null ? t(initialLanguage).saving : t(initialLanguage).saved);
      }
      setLoaded(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => { if (!loaded) return; try { saveApplicationLanguage(localStorage, appLanguage); } catch { /* language preference is nonessential */ } }, [appLanguage, loaded]);
  useEffect(() => { storeRef.current = store; }, [store]);
  useEffect(() => { if (activeDocumentId) setHistoryAvailability(historyRef.current.getAvailability(activeDocumentId)); else setHistoryAvailability({ undo: false, redo: false }); }, [activeDocumentId]);
  useEffect(() => {
    if (!loaded || !store || !storeNeedsSave || storageStatus !== "ready" || storageConflict || autosaveRef.current?.hasPending()) return;
    autosaveRef.current?.schedule(store);
  }, [store, storeNeedsSave, loaded, storageStatus, storageConflict]);
  useEffect(() => {
    const flush = () => { if (document.visibilityState === "hidden") autosaveRef.current?.flush(); };
    const pagehide = () => autosaveRef.current?.flush();
    document.addEventListener("visibilitychange", flush); window.addEventListener("pagehide", pagehide);
    return () => { document.removeEventListener("visibilitychange", flush); window.removeEventListener("pagehide", pagehide); autosaveRef.current?.cancel(); };
  }, []);
  useEffect(() => {
    if (!loaded) return;
    const onStorage = (event: StorageEvent) => {
      if (!isDocumentStorageChange(event.key, event.newValue, lastPersistedRawRef.current)) return;
      autosaveRef.current?.cancel();
      const externalStore = parseStoredDocumentStore(event.newValue);
      const conflict = { raw: event.newValue, store: externalStore };
      conflictRef.current = conflict; setStorageConflict(conflict); setStorageStatus("conflict"); setSaved(getStorageCopy(appLanguageRef.current).conflict);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [loaded]);
  useEffect(() => { document.documentElement.lang = appLanguage; }, [appLanguage]);
  const updateCV = (updater: (current: CV) => CV, historyGroup = "") => {
    const previous = storeRef.current ?? store; if (!previous) return;
    const document = previous.documents.find(item => item.id === previous.activeDocumentId); if (!document) return;
    const nextCV = updater(document.cv); if (nextCV === document.cv) return;
    const now = currentTimestamp();
    historyRef.current.record(document.id, document.cv, historyGroup, now);
    setHistoryAvailability(historyRef.current.getAvailability(document.id));
    const updatedAt = new Date(now).toISOString();
    const nextStore = { ...previous, documents: previous.documents.map(item => item.id === document.id ? { ...item, cv: nextCV, updatedAt } : item) };
    commitStore(nextStore);
  };
  const travelHistory = useCallback((direction: "undo" | "redo") => {
    const previous = storeRef.current; if (!previous) return;
    const document = previous.documents.find(item => item.id === previous.activeDocumentId); if (!document) return;
    const target = direction === "undo" ? historyRef.current.undo(document.id, document.cv) : historyRef.current.redo(document.id, document.cv);
    if (!target) return;
    setHistoryAvailability(historyRef.current.getAvailability(document.id));
    const nextStore = { ...previous, documents: previous.documents.map(item => item.id === document.id ? { ...item, cv: target, updatedAt: new Date().toISOString() } : item) };
    commitStore(nextStore);
  }, []);
  useEffect(() => {
    if (!loaded || view !== "editor") return;
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (!mod || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "z") { event.preventDefault(); travelHistory(event.shiftKey ? "redo" : "undo"); }
      else if (key === "y" && event.ctrlKey) { event.preventDefault(); travelHistory("redo"); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [loaded, view, store?.activeDocumentId, travelHistory]);
  const updatePersonal = (key: keyof CV["personal"], value: string) => updateCV(prev => ({ ...prev, personal: { ...prev.personal, [key]: value } }), `personal.${key}`);
  const updateEntry = (group: GroupKey, id: string, key: string, value: string) => updateCV(prev => ({ ...prev, [group]: (prev[group] as Entry[]).map(entry => entry.id === id ? { ...entry, [key]: value } : entry) }), `${group}.${id}.${key}`);
  const addEntry = (group: Group) => updateCV(prev => ({ ...prev, [group.key]: [...prev[group.key], newEntry(Object.fromEntries(group.fields.map(f => [f.key, ""])))] }));
  const removeEntry = (group: GroupKey, id: string) => updateCV(prev => ({ ...prev, [group]: (prev[group] as Entry[]).filter(e => e.id !== id) }));
  const toggleSection = (section: SectionKey) => updateCV(prev => ({ ...prev, visibility: { ...prev.visibility, [section]: !prev.visibility[section] } }));
  const updateSkill = (id: string, key: keyof Skill, value: string) => updateCV(prev => ({ ...prev, skills: prev.skills.map(skill => skill.id === id ? { ...skill, [key]: value } : skill) }), `skill.${id}.${key}`);
  const addSkill = () => updateCV(prev => ({ ...prev, skills: [...prev.skills, newSkill()] }));
  const updateDesign = <K extends keyof CV["design"],>(key: K, value: CV["design"][K]) => updateCV(prev => ({ ...prev, design: { ...prev.design, [key]: value, ...(["pageMargin", "sectionSpacing", "entrySpacing", "paragraphSpacing"].includes(key) ? { density: "custom" as const } : {}) } }), `design.${key}`);
  const moveSection = (from: SectionKey, to: SectionKey) => updateCV(prev => {
    const sectionOrder = reorderSections(prev.sectionOrder, from, to, prev.template);
    return sectionOrder === prev.sectionOrder ? prev : { ...prev, sectionOrder };
  });
  const setDensity = (density: CV["design"]["density"]) => {
    const values = density === "compact" ? { sectionSpacing: 16, entrySpacing: 10, paragraphSpacing: 3 } : density === "spacious" ? { sectionSpacing: 32, entrySpacing: 26, paragraphSpacing: 10 } : { sectionSpacing: defaultDesignSettings.sectionSpacing, entrySpacing: defaultDesignSettings.entrySpacing, paragraphSpacing: defaultDesignSettings.paragraphSpacing };
    updateCV(prev => ({ ...prev, design: { ...prev.design, density, ...values } }), "design.density");
  };
  const handlePhoto = async (file?: File) => { if (!file) return; setPhotoError(""); try { updatePersonal("photo", await compressPhoto(file)); } catch (error) { setPhotoError(error instanceof PhotoValidationError ? error.code === "unsupported-type" ? labels.chooseImage : error.code === "file-too-large" ? labels.imageTooLarge : secureLabels.photoDimensionsTooLarge : labels.imageError); } if (fileRef.current) fileRef.current.value = ""; };
  const exportPDF = async (mode: "digital" | "print") => {
    setExportingMode(mode); setExportError("");
    try {
      const [{ pdf }, { default: CVDocument }, React] = await Promise.all([import("@react-pdf/renderer"), import("@/components/CVDocument"), import("react")]);
      const document = React.createElement(CVDocument, { cv, mode }) as React.ReactElement<DocumentProps>;
      const blob = await pdf(document).toBlob(), url = URL.createObjectURL(blob);
      const filename = (cv.personal.name.trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "CV") + (mode === "digital" ? "-CV-digital.pdf" : "-CV-print.pdf");
      const link = window.document.createElement("a"); link.href = url; link.download = filename; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportMenuOpen(false);
    } catch (error) { console.error("PDF export failed", error); setExportError(labels.pdfError); } finally { setExportingMode(null); }
  };
  const clear = () => { if (window.confirm(labels.resetConfirm)) updateCV(() => ({ ...emptyCV, language: cv.language })); };
  const updateCVLanguage = (language: Language) => updateCV(prev => ({ ...prev, language }));
  const saveTranslatedDocument = (translatedCV: CV) => {
    const current = storeRef.current; if (!current) return;
    const sourceName = activeDocument?.name || labels.myCV;
    const name = uniqueDocumentName(`${sourceName} — ${languageLabels[translatedCV.language].native}`, current.documents);
    const document = createDocument(name, translatedCV);
    commitStore(createStore([...current.documents, document], document.id));
    setDocMessage(labels.documentCreated);
    setView("editor");
  };
  const createNewDocument = () => {
    const name = window.prompt(labels.newDocumentPrompt, labels.myCV);
    if (!name?.trim()) return;
    const fresh = normalizeCV({ ...emptyCV, language: cv.language });
    const current = storeRef.current;
    const document = createDocument(uniqueDocumentName(name.trim().slice(0, 80), current?.documents ?? []), fresh);
    commitStore(createStore([...(current?.documents ?? []), document], document.id)); setView("editor"); setDocMessage(labels.documentCreated);
  };
  const duplicateDocument = (documentId: string) => {
    const previous = storeRef.current; if (!previous) return;
    const source = previous.documents.find(item => item.id === documentId); if (!source) return;
    const name = uniqueDocumentName(labels.copyPrefix + source.name, previous.documents);
    const copy = createDocument(name, JSON.parse(JSON.stringify(source.cv)) as CV);
    commitStore(createStore([...previous.documents, copy], previous.activeDocumentId));
  };
  const renameDocument = (documentId: string) => {
    const source = store?.documents.find(item => item.id === documentId); if (!source) return;
    const name = window.prompt(labels.renamePrompt, source.name)?.trim().slice(0, 80); if (!name) return;
    const previous = storeRef.current; if (!previous) return;
    commitStore({ ...previous, documents: previous.documents.map(item => item.id === documentId ? { ...item, name, updatedAt: new Date().toISOString() } : item) });
  };
  const deleteDocument = (documentId: string) => {
    if (!store) return;
    const target = store.documents.find(item => item.id === documentId); if (!target || !window.confirm(labels.deleteDocumentConfirm.replace("{name}", target.name))) return;
    historyRef.current.remove(target.id);
    const previous = storeRef.current ?? store;
    if (previous.documents.length === 1) { const replacement = createDocument(labels.myCV, normalizeCV({ ...emptyCV, language: cv.language })); commitStore(createStore([replacement], replacement.id)); setView("editor"); setHistoryAvailability({ undo: false, redo: false }); return; }
    const documents = previous.documents.filter(item => item.id !== documentId);
    commitStore(createStore(documents, previous.activeDocumentId === documentId ? documents[0].id : previous.activeDocumentId));
  };
  const exportJSON = (documentId: string) => {
    const document = store?.documents.find(item => item.id === documentId); if (!document) return;
    const blob = new Blob([JSON.stringify(makeDocumentExport(document), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob), link = window.document.createElement("a");
    link.href = url; link.download = `${document.name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "CV"}.cvmaker.json`; link.click(); URL.revokeObjectURL(url);
  };
  const downloadRecoveryData = (data: { rawCurrent: string | null; rawLegacy: string | null } | null = recoveryData, filename = "cvmaker-recovery.json") => {
    if (!data) return;
    const blob = new Blob([JSON.stringify({ format: "cvmaker-recovery", exportedAt: new Date().toISOString(), currentStore: data.rawCurrent, legacyCV: data.rawLegacy }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob), link = window.document.createElement("a"); link.href = url; link.download = filename; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const installRecoveredStore = (nextStore: DocumentStore, rawCurrent: string) => {
    lastPersistedRawRef.current = rawCurrent; storeRef.current = nextStore; setStore(nextStore); setStoreNeedsSave(false); setRecoveryData(null); recoveryDataRef.current = null;
    conflictRef.current = null; setStorageConflict(null); setStorageStatus("ready"); setStorageMessage(""); setSaved(labels.saved);
  };
  const recoverLegacyData = () => {
    const recovery = recoveryDataRef.current;
    if (!recovery?.rawLegacy || !window.confirm(getStorageCopy(appLanguage).confirmLegacy)) return;
    try {
      const storage = window.localStorage;
      const restored = parseLegacyDocument(recovery.rawLegacy, appLanguage);
      const rawCurrent = recoverDocumentStore(storage, recovery.rawCurrent, restored, true);
      installRecoveredStore(restored, rawCurrent);
    } catch (error) {
      if (error instanceof StorageConflictError) {
        const conflict = { raw: error.actualRaw, store: parseStoredDocumentStore(error.actualRaw) };
        conflictRef.current = conflict; setStorageConflict(conflict); setStorageStatus("conflict");
      } else setStorageMessage(error instanceof Error && error.message === "legacy-corrupt" ? getStorageCopy(appLanguage).legacyCorrupt : getStorageCopy(appLanguage).unavailable);
    }
  };
  const startFreshAfterRecovery = () => {
    const recovery = recoveryDataRef.current;
    if (!recovery || !window.confirm(getStorageCopy(appLanguage).confirmFresh)) return;
    try {
      const fresh = createStore([createDocument(labels.myCV, normalizeCV({ ...emptyCV, language: cv.language || appLanguage }))]);
      const rawCurrent = recoverDocumentStore(window.localStorage, recovery.rawCurrent, fresh, Boolean(recovery.rawLegacy));
      installRecoveredStore(fresh, rawCurrent);
    } catch (error) {
      if (error instanceof StorageConflictError) {
        const conflict = { raw: error.actualRaw, store: parseStoredDocumentStore(error.actualRaw) };
        conflictRef.current = conflict; setStorageConflict(conflict); setStorageStatus("conflict");
      } else setStorageMessage(getStorageCopy(appLanguage).unavailable);
    }
  };
  const retryPersistence = () => {
    const current = storeRef.current;
    if (!current) return;
    try {
      const storage = window.localStorage, actual = storage.getItem(DOCUMENT_STORAGE_KEY);
      if (actual !== lastPersistedRawRef.current) {
        const external = parseStoredDocumentStore(actual);
        const conflict = { raw: actual, store: external }; conflictRef.current = conflict; setStorageConflict(conflict); setStorageStatus("conflict"); return;
      }
      const savedRaw = saveDocumentStore(storage, current, actual);
      if (migrationLegacyRawRef.current) { storage.removeItem(LEGACY_STORAGE_KEY); migrationLegacyRawRef.current = null; }
      lastPersistedRawRef.current = savedRaw; setStoreNeedsSave(false); setStorageStatus("ready"); setSaved(labels.saved); setStorageMessage("");
    } catch (error) {
      if (error instanceof StorageConflictError) {
        const external = parseStoredDocumentStore(error.actualRaw);
        const conflict = { raw: error.actualRaw, store: external }; conflictRef.current = conflict; setStorageConflict(conflict); setStorageStatus("conflict");
      } else { setStorageStatus(error instanceof DOMException && error.name === "QuotaExceededError" ? "quota" : "volatile"); setSaved(labels.storageError); }
    }
  };
  const loadExternalVersion = () => {
    if (!storageConflict?.store || !window.confirm(getStorageCopy(appLanguage).confirmReload)) return;
    storeRef.current = storageConflict.store; lastPersistedRawRef.current = storageConflict.raw; setStore(storageConflict.store); setStoreNeedsSave(false);
    conflictRef.current = null; setStorageConflict(null); setStorageStatus("ready"); setSaved(labels.saved); setStorageMessage("");
  };
  const keepLocalVersion = () => {
    if (!store || !storageConflict || !window.confirm(getStorageCopy(appLanguage).confirmOverwrite)) return;
    try {
      const savedRaw = saveDocumentStore(window.localStorage, store, storageConflict.raw);
      lastPersistedRawRef.current = savedRaw; setStoreNeedsSave(false); conflictRef.current = null; setStorageConflict(null); setStorageStatus("ready"); setSaved(labels.saved); setStorageMessage("");
    } catch (error) {
      if (error instanceof StorageConflictError) {
        const external = parseStoredDocumentStore(error.actualRaw);
        const conflict = { raw: error.actualRaw, store: external }; conflictRef.current = conflict; setStorageConflict(conflict);
      } else setStorageMessage(getStorageCopy(appLanguage).unavailable);
    }
  };
  const importJSON = async (file?: File) => {
    const current = storeRef.current;
    if (!file || !current) return;
    try {
      assertImportFileSize(file.size);
      assertImportCapacity(current.documents.length);
      const record = parseDocumentExport(JSON.parse(await file.text()));
      const currentAfterRead = storeRef.current ?? current;
      assertImportCapacity(currentAfterRead.documents.length);
      const document = { ...record, id: crypto.randomUUID(), name: uniqueDocumentName(record.name, currentAfterRead.documents) };
      commitStore(createStore([...currentAfterRead.documents, document], document.id));
      setView("editor"); setDocMessage(labels.importSuccess);
    } catch (error) {
      const messages = getStorageCopy(appLanguage);
      const code = error instanceof DocumentImportError ? error.code : "invalid";
      setDocMessage(code === "newer" ? labels.importNewerError : code === "too-large" ? messages.importTooLarge : code === "too-many-documents" ? messages.importTooManyDocs : code === "too-many-entries" ? messages.importTooManyEntries : code === "field-too-long" ? messages.importFieldTooLong : code === "photo-too-large" ? messages.importPhotoTooLarge : code === "photo-invalid" ? messages.importPhotoInvalid : code === "too-complex" ? messages.importTooComplex : labels.importError);
    }
    if (importRef.current) importRef.current.value = "";
  };
  const optionalSections: SectionKey[] = ["languages", "certifications", "awards", "drivingLicense", "interests"];
  const sectionHeading = (title: string, subtitle: string, section: SectionKey, toggle: boolean, headingId = `editor-heading-${section}`) => <div className="group-heading group-heading-row"><div><div className="group-heading-title"><h3 id={headingId}>{title}</h3>{optionalSections.includes(section) && <span className="optional-badge">{labels.optional}</span>}</div><p>{subtitle}</p></div>{toggle && <button className="visibility-toggle" type="button" aria-pressed={cv.visibility[section]} onClick={() => toggleSection(section)}>{cv.visibility[section] ? labels.hideSection : labels.showSection}</button>}</div>;
  const renderGroup = (group: Group) => <section id={`editor-${group.section}`} aria-labelledby={`editor-heading-${group.key}`} className="form-section editor-group" key={group.key}>
    {sectionHeading(labels[group.title], labels[group.subtitle], group.section, true, `editor-heading-${group.key}`)}
    {cv[group.key].length === 0 ? <p className="empty-note">{labels.noEntries}</p> : cv[group.key].map((entry, index) => <div className="entry-form" key={entry.id}>
      <div className="entry-caption"><span>{String(index + 1).padStart(2, "0")}</span><button type="button" aria-label={`${labels.removeEntry}: ${labels[group.title]} ${index + 1}`} onClick={() => removeEntry(group.key, entry.id)}>{labels.remove}</button></div>
      <div className="field-grid">{group.fields.map(field => <Field key={field.key} label={labels[field.label]} value={entry[field.key] || ""} placeholder={field.placeholder ? labels[field.placeholder] : undefined} area={field.area} wide={field.wide} type={field.key === "date" ? "date" : "text"} onChange={v => updateEntry(group.key, entry.id, field.key, v)} />)}{group.key === "languages" && <SelectField label={labels.languageLevel} value={entry.level || ""} options={[{ value: "", label: "—" }, ...levels.map(level => ({ value: level, label: level === "native" ? labels.native : level }))]} onChange={v => updateEntry(group.key, entry.id, "level", v)} />}</div>
    </div>)}
    <button className="add-button" type="button" onClick={() => addEntry(group)}>＋ {labels[group.add]}</button>
  </section>;

  if (!loaded) return <main className="app-shell" aria-busy="true" />;
  if (storageStatus === "recovery" && recoveryData) return <main className="app-shell">
    <section className="storage-recovery" aria-labelledby="storage-recovery-title">
      <Brand variant="full" />
      <h1 id="storage-recovery-title">{storageLabels.title}</h1>
      <p role="alert">{recoveryData.status === "legacy-corrupt" ? storageLabels.legacyCorrupt : storageLabels[recoveryData.status]}</p>
      {(recoveryData.rawCurrent !== null || recoveryData.rawLegacy !== null) && <button className="button-secondary" type="button" onClick={() => downloadRecoveryData()}>{storageLabels.exportRecovery}</button>}
      {recoveryData.rawLegacy && recoveryData.status !== "legacy-corrupt" && <button className="button-secondary" type="button" onClick={recoverLegacyData}>{storageLabels.recoverLegacy}</button>}
      <button className="button-primary" type="button" onClick={startFreshAfterRecovery}>{storageLabels.startFresh}</button>
      {storageMessage && <p role="alert">{storageMessage}</p>}
      <LanguageSelector language={appLanguage} label={languageLabels[appLanguage].application} onChange={setAppLanguage} visibleLabel />
    </section>
  </main>;
  if (!store) return <main className="app-shell" aria-busy="true" />;
  return <main className="app-shell">
    <nav className="topbar" ref={navigationRef} aria-label={labels.primaryNavigation}>
      <Brand onClick={event => { if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; navigateToView("editor"); }} />
      <div className="desktop-primary-navigation">
        <button type="button" className="nav-link" aria-current={view === "editor" || view === "translateCV" ? "page" : undefined} onClick={() => navigateToView("editor")}>{labels.editorNav}</button>
        <button type="button" className="nav-link" aria-current={view === "documents" ? "page" : undefined} onClick={() => navigateToView("documents")}>{labels.documents}</button>
        <div className="navigation-dropdown">
          <button ref={toolsTriggerRef} type="button" className="nav-link" aria-haspopup="menu" aria-expanded={navigationMenu === "tools"} aria-controls="tools-navigation-menu" aria-current={view === "ats" || view === "jobMatching" ? "page" : undefined} onKeyDown={event => openMenuFromKeyboard(event, "tools")} onClick={() => setNavigationMenu(open => open === "tools" ? null : "tools")}>{labels.tools}<span className="nav-caret" aria-hidden="true">⌄</span></button>
          <div id="tools-navigation-menu" className="navigation-menu" role="menu" aria-label={labels.tools} hidden={navigationMenu !== "tools"} onKeyDown={moveMenuFocus}>
            <button type="button" role="menuitem" aria-current={view === "ats" ? "page" : undefined} onClick={() => navigateToView("ats")}>{labels.atsChecker}</button>
            <button type="button" role="menuitem" aria-current={view === "jobMatching" ? "page" : undefined} onClick={() => navigateToView("jobMatching")}>{labels.jobMatching}</button>
          </div>
        </div>
      </div>
      <div className="desktop-global-navigation">
        <LanguageSelector language={appLanguage} label={languageLabels[appLanguage].application} onChange={setAppLanguage} visibleLabel />
        <div className="navigation-dropdown">
          <button ref={settingsTriggerRef} type="button" className="nav-link" aria-haspopup="menu" aria-expanded={navigationMenu === "settings"} aria-controls="settings-navigation-menu" aria-current={view === "aiSettings" ? "page" : undefined} onKeyDown={event => openMenuFromKeyboard(event, "settings")} onClick={() => setNavigationMenu(open => open === "settings" ? null : "settings")}>{labels.settings}<span className="nav-caret" aria-hidden="true">⌄</span></button>
          <div id="settings-navigation-menu" className="navigation-menu navigation-menu-right" role="menu" aria-label={labels.settings} hidden={navigationMenu !== "settings"} onKeyDown={moveMenuFocus}>
            <button type="button" role="menuitem" aria-current={view === "aiSettings" ? "page" : undefined} onClick={() => navigateToView("aiSettings")}>{labels.aiSettings}</button>
          </div>
        </div>
      </div>
      <button ref={mobileMenuTriggerRef} className="mobile-menu-toggle" type="button" aria-label={mobileMenuOpen ? labels.closeMenu : labels.openMenu} aria-expanded={mobileMenuOpen} aria-controls="mobile-navigation-menu" onClick={() => { setMobileMenuOpen(open => !open); setNavigationMenu(null); }}><span aria-hidden="true">{mobileMenuOpen ? "×" : "☰"}</span></button>
      <div id="mobile-navigation-menu" className="mobile-navigation-menu" hidden={!mobileMenuOpen}>
        <button type="button" className="mobile-nav-link" aria-current={view === "editor" || view === "translateCV" ? "page" : undefined} onClick={() => navigateToView("editor")}>{labels.editorNav}</button>
        <button type="button" className="mobile-nav-link" aria-current={view === "documents" ? "page" : undefined} onClick={() => navigateToView("documents")}>{labels.documents}</button>
        <div className="mobile-tools-group"><span>{labels.tools}</span><button type="button" className="mobile-nav-link" aria-current={view === "ats" ? "page" : undefined} onClick={() => navigateToView("ats")}>{labels.atsChecker}</button><button type="button" className="mobile-nav-link" aria-current={view === "jobMatching" ? "page" : undefined} onClick={() => navigateToView("jobMatching")}>{labels.jobMatching}</button></div>
        <button type="button" className="mobile-nav-link" aria-current={view === "aiSettings" ? "page" : undefined} onClick={() => navigateToView("aiSettings")}>{labels.aiSettings}</button>
        <LanguageSelector language={appLanguage} label={languageLabels[appLanguage].application} onChange={setAppLanguage} visibleLabel />
      </div>
    </nav>
    {storageStatus !== "ready" && <section className="storage-alert" role="alert" aria-live="assertive">
      <p>{storageStatus === "volatile" ? storageLabels.unavailable : storageStatus === "migration-failed" ? storageLabels.migrationFailed : storageStatus === "quota" ? storageLabels.quota : storageLabels.conflict}</p>
      {storageConflict && <>
        <button className="button-secondary" type="button" onClick={() => downloadRecoveryData({ rawCurrent: storageConflict.raw, rawLegacy: null }, "cvmaker-other-tab-recovery.json")}>{storageLabels.exportRecovery}</button>
        {store && <button className="button-secondary" type="button" onClick={() => downloadRecoveryData({ rawCurrent: JSON.stringify(store), rawLegacy: null }, "cvmaker-this-tab-recovery.json")}>{storageLabels.exportRecovery}</button>}
      </>}
      {storageStatus === "conflict" ? <>
        {storageConflict?.store && <button className="button-secondary" type="button" onClick={loadExternalVersion}>{storageLabels.reloadExternal}</button>}
        <button className="button-primary" type="button" onClick={keepLocalVersion}>{storageLabels.keepLocal}</button>
      </> : <button className="button-secondary" type="button" onClick={retryPersistence}>{storageLabels.retrySave}</button>}
      {storageMessage && <span>{storageMessage}</span>}
    </section>}
    {view === "editor" && <div className="editor-context-toolbar">
      <span className="active-document-name">{labels.editingDocument.replace("{name}", activeDocument?.name ?? labels.myCV)}</span>
      <LanguageSelector language={cv.language} label={languageLabels[appLanguage].cv} onChange={updateCVLanguage} visibleLabel />
      <span className="save-status" role="status" aria-live="polite"><i aria-hidden="true" />{saved}</span>
      <button className="button-secondary reset-button" onClick={clear}>{labels.reset}</button>
      <div className="pdf-export"><button className="button-primary" type="button" aria-expanded={exportMenuOpen} aria-controls="pdf-export-menu" aria-busy={Boolean(exportingMode)} onClick={() => setExportMenuOpen(open => !open)} disabled={Boolean(exportingMode)}>{exportingMode ? (exportingMode === "digital" ? labels.exportingDigital : labels.exportingPrint) : "↓ " + labels.export}</button><div id="pdf-export-menu" className="pdf-export-menu" role="group" aria-label={labels.export} hidden={!exportMenuOpen}><button type="button" className="pdf-export-option" onClick={() => void exportPDF("digital")} disabled={Boolean(exportingMode)}><span><strong>{labels.exportDigital}</strong><small>{labels.exportDigitalDesc}</small></span><em>{exportingMode === "digital" ? labels.exporting : labels.exportDefault}</em></button><button type="button" className="pdf-export-option" onClick={() => void exportPDF("print")} disabled={Boolean(exportingMode)}><span><strong>{labels.exportPrint}</strong><small>{labels.exportPrintDesc}</small></span><em>{exportingMode === "print" ? labels.exporting : "A4"}</em></button></div></div>
    </div>}
    {view === "documents" ? <section className="documents-page"><div className="documents-heading"><p className="kicker">{labels.yourSpace}</p><h1>{labels.documents}</h1><p>{labels.documentsDescription}</p><button className="button-primary" onClick={createNewDocument}>＋ {labels.newDocument}</button><button className="button-secondary" onClick={() => importRef.current?.click()}>{labels.importJSON}</button><input ref={importRef} type="file" accept="application/json,.json,.cvmaker.json" hidden onChange={event => void importJSON(event.target.files?.[0])} /></div>{(docMessage || (saved !== labels.saved && saved !== labels.saving)) && <p role="status">{docMessage || saved}</p>}<div className="document-list">{store.documents.map(document => <article className="document-card" key={document.id}><div><h2>{document.name}{document.id === store.activeDocumentId ? ` · ${labels.active}` : ""}</h2><p>{labels.created}: {new Date(document.createdAt).toLocaleDateString(appLanguage)} · {labels.lastModified}: {new Date(document.updatedAt).toLocaleDateString(appLanguage)} · {labels[document.cv.template]}</p><p>{document.cv.personal.name || labels.noName} · {document.cv.experience.length} {labels.experience.toLowerCase()} · {document.cv.skills.length} {labels.skills.toLowerCase()}</p></div><div className="document-actions"><button onClick={() => { if (storeRef.current) commitStore({ ...storeRef.current, activeDocumentId: document.id }); setView("editor"); }}>{labels.open}</button><button onClick={() => duplicateDocument(document.id)}>{labels.duplicate}</button><button onClick={() => renameDocument(document.id)}>{labels.rename}</button><button onClick={() => exportJSON(document.id)}>{labels.exportJSON}</button><button onClick={() => deleteDocument(document.id)}>{labels.deleteDocument}</button></div></article>)}</div><footer className="editor-footer"><span>{secureLabels.privacyNotice}</span><span className="footer-brand">CVMAKER <i>by</i> <a href="https://github.com/xflaup" target="_blank" rel="noreferrer">xflaup</a></span></footer></section> : view === "ats" ? <ATSChecker cv={cv} appLanguage={appLanguage} onReturnToEditor={() => setView("editor")} onNavigateToSection={navigateToATSSection} /> : view === "jobMatching" ? <JobMatching key={matchingSessionKey(activeDocumentId)} cv={cv} appLanguage={appLanguage} onReturnToEditor={() => setView("editor")} onNavigateToSection={navigateToATSSection} /> : view === "aiSettings" ? <AISettings language={appLanguage} config={aiConfig} enabled={aiEnabled} onConfig={setAIConfig} onEnabled={setAIEnabled} /> : view === "translateCV" ? <CVTranslator key={activeDocumentId} cv={cv} language={appLanguage} config={aiConfig} enabled={aiEnabled} onCancel={() => setView("editor")} onSave={saveTranslatedDocument} /> : <><header className="workspace-heading"><div><p className="kicker">{labels.yourSpace}</p><h1>{labels.headline}</h1><p>{labels.intro}</p></div><div className="workspace-note">{labels.private} <span>·</span> {labels.stored}</div></header>
    {exportError && <p className="error-message" role="alert">{exportError}</p>}
    <div className="mobile-tabs" role="group" aria-label={labels.editorNav}><button type="button" className={activeTab === "edit" ? "selected" : ""} aria-pressed={activeTab === "edit"} onClick={() => setActiveTab("edit")}>{labels.editTab}</button><button type="button" className={activeTab === "preview" ? "selected" : ""} aria-pressed={activeTab === "preview"} onClick={() => setActiveTab("preview")}>{labels.previewTab}</button></div>
    <div className="workspace"><div className={"editor-panel " + (activeTab === "preview" ? "mobile-hidden" : "")}>
      <div className="panel-intro"><div className="panel-intro-top"><div><span className="step-number">01</span><h2>{labels.build}</h2></div><div className="history-actions"><button type="button" className="button-secondary" aria-label={labels.undoHint} title={labels.undoHint} disabled={!historyAvailability.undo} onClick={() => travelHistory("undo")}>↶</button><button type="button" className="button-secondary" aria-label={labels.redoHint} title={labels.redoHint} disabled={!historyAvailability.redo} onClick={() => travelHistory("redo")}>↷</button></div></div><p>{labels.buildHint}</p></div>
      <section id="editor-personal" aria-labelledby="editor-heading-personal" className="form-section editor-group">{sectionHeading(labels.personal, labels.personalHint, "profile", false, "editor-heading-personal")}
        <div className="photo-control">{isSupportedProfilePhotoSource(cv.personal.photo) ? <Image src={cv.personal.photo} alt={labels.photo} width={100} height={100} unoptimized /> : <div className="photo-placeholder" aria-hidden="true">+</div>}<div><strong>{labels.photo}</strong><p>{labels.photoHint}</p>{invalidStoredPhoto && <p role="alert" className="photo-error">{secureLabels.invalidStoredPhoto}</p>}<button type="button" className="text-button" onClick={() => fileRef.current?.click()}>{cv.personal.photo ? labels.replace : labels.upload}</button>{cv.personal.photo && <button type="button" className="text-button remove-photo" onClick={() => updatePersonal("photo", "")}>{labels.remove}</button>}<input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => void handlePhoto(e.target.files?.[0])} />{photoError && <p role="alert" className="photo-error">{photoError}</p>}</div></div>
        <div className="field-grid"><Field label={labels.fullName} value={cv.personal.name} placeholder={labels.fullNamePlaceholder} onChange={v => updatePersonal("name", v)} /><Field label={labels.email} value={cv.personal.email} placeholder={labels.emailPlaceholder} onChange={v => updatePersonal("email", v)} /><Field label={labels.phone} value={cv.personal.phone} placeholder={labels.phonePlaceholder} onChange={v => updatePersonal("phone", v)} /><Field label={labels.location} value={cv.personal.location} placeholder={labels.locationPlaceholder} onChange={v => updatePersonal("location", v)} /><Field label={labels.linkedin} value={cv.personal.linkedin} placeholder={labels.linkedinPlaceholder} onChange={v => updatePersonal("linkedin", v)} /><Field label={labels.website} value={cv.personal.website} placeholder={labels.websitePlaceholder} onChange={v => updatePersonal("website", v)} /><Field label={labels.dateOfBirth} value={cv.personal.dateOfBirth} type="date" onChange={v => updatePersonal("dateOfBirth", v)} /></div>
      </section>
      <section id="editor-profile" aria-labelledby="editor-heading-profile" className="form-section editor-group">{sectionHeading(labels.profile, labels.profileHint, "profile", true, "editor-heading-profile")}<Field label={labels.profile} area wide value={cv.profile} placeholder={labels.profilePlaceholder} onChange={v => updateCV(prev => ({ ...prev, profile: v }), "profile")} /><p className="field-guidance">{labels.profileLength} <span>{cv.profile.length}/700</span></p></section>
      {renderGroup(groups[0])}{renderGroup(groups[1])}
      <section id="editor-skills" aria-labelledby="editor-heading-skills" className="form-section editor-group">
        {sectionHeading(labels.skills, labels.skillsHint, "skills", true, "editor-heading-skills")}
        {cv.skills.length === 0 && <p className="empty-note">{labels.noEntries}</p>}
        {cv.skills.map((skill, index) => <div className="entry-form skill-entry" key={skill.id}>
          <div className="entry-caption"><span>{String(index + 1).padStart(2, "0")}</span><button type="button" aria-label={`${labels.removeEntry}: ${labels.skills} ${index + 1}`} onClick={() => updateCV(prev => ({ ...prev, skills: prev.skills.filter(x => x.id !== skill.id) }))}>{labels.remove}</button></div>
          <div className="field-grid"><Field label={labels.skillName} value={skill.name} placeholder={labels.skillName} onChange={v => updateSkill(skill.id, "name", v)} /><SelectField label={labels.category} value={skill.category} options={[{ value: "", label: "—" }, ...labels.skillCategories.map((x, i) => ({ value: skillCategoryIds[i], label: x }))]} onChange={v => updateSkill(skill.id, "category", v)} /><SelectField label={labels.proficiency} value={skill.level} options={[{ value: "", label: "—" }, ...levels.map(level => ({ value: level, label: level === "native" ? labels.native : level }))]} onChange={v => updateSkill(skill.id, "level", v)} /></div>
        </div>)}
        <button className="add-button" type="button" onClick={addSkill}>＋ {labels.addSkill}</button>
      </section>
      {renderGroup(groups[2])}{renderGroup(groups[3])}{renderGroup(groups[4])}
      <section id="editor-drivingLicense" aria-labelledby="editor-heading-drivingLicense" className="form-section editor-group">{sectionHeading(labels.drivingLicense, labels.drivingHint, "drivingLicense", true, "editor-heading-drivingLicense")}<div className="category-picker">{drivingCategories.map(category => <button type="button" key={category} aria-pressed={cv.drivingLicense.includes(category)} className={cv.drivingLicense.includes(category) ? "category-chip selected" : "category-chip"} onClick={() => updateCV(prev => ({ ...prev, drivingLicense: prev.drivingLicense.includes(category) ? prev.drivingLicense.filter(x => x !== category) : [...prev.drivingLicense, category] }))}>{category}</button>)}</div></section>
      {renderGroup(groups[5])}
      <section className="form-section editor-group">{sectionHeading(labels.accent, labels.accentHint, "skills", false)}<div className="swatches">{accentOptions.map(c => <button key={c.value} className={"swatch " + (cv.accent === c.value || (c.name === "Violet" && cv.accent.toLowerCase() === "#7656a6") ? "active" : "")} style={{ "--swatch": c.value } as React.CSSProperties} aria-label={c.name} title={c.name} onClick={() => updateCV(prev => ({ ...prev, accent: c.value }))} />)}</div></section>
      <section className="form-section editor-group template-picker"><div className="group-heading"><h3>{labels.chooseLayout}</h3><p>{labels.layoutHint}</p></div><div className="template-grid">{templates.map(template => <button key={template.id} className={"template-option " + (cv.template === template.id ? "selected" : "")} onClick={() => updateCV(prev => ({ ...prev, template: template.id }))} aria-pressed={cv.template === template.id}><TemplateThumbnail id={template.id} /><span className="template-name">{labels[template.nameKey]}</span><span className="template-description">{labels[template.descKey]}</span></button>)}</div></section>
      <details className="design-settings"><summary>{labels.design}<span>{labels.designDescription}</span></summary>
        <section className="design-group"><h3>{labels.typography}</h3>
          <label className="design-control"><span>{labels.fontFamily}</span><select value={cv.design.fontFamily} onChange={event => updateDesign("fontFamily", event.target.value as CV["design"]["fontFamily"])}><option value="noto">{labels.notoFont}</option><option value="system">{labels.systemFont}</option></select><output /></label>
          <DesignSlider label={labels.bodyFontSize} value={cv.design.bodyFontSize} min={8} max={12} step={0.5} suffix=" pt" onChange={value => updateDesign("bodyFontSize", value)} />
          <DesignSlider label={labels.nameSize} value={cv.design.nameFontSize} min={20} max={36} step={1} suffix=" pt" onChange={value => updateDesign("nameFontSize", value)} />
          <DesignSlider label={labels.sectionHeadingSize} value={cv.design.sectionHeadingSize} min={8} max={18} step={1} suffix=" pt" onChange={value => updateDesign("sectionHeadingSize", value)} />
          <label className="design-control"><span>{labels.bodyFontWeight}</span><select value={cv.design.bodyFontWeight} onChange={event => updateDesign("bodyFontWeight", Number(event.target.value) as CV["design"]["bodyFontWeight"])}><option value="400">{labels.normalWeight}</option><option value="700">{labels.boldWeight}</option></select><output /></label>
          <DesignSlider label={labels.lineHeight} value={cv.design.lineHeight} min={1} max={1.8} step={0.1} onChange={value => updateDesign("lineHeight", value)} />
          <DesignSlider label={labels.letterSpacing} value={cv.design.letterSpacing} min={0} max={4} step={0.1} suffix=" px" onChange={value => updateDesign("letterSpacing", value)} />
        </section>
        <section className="design-group"><h3>{labels.pageLayout}</h3><p>{labels.pageLayoutHint}</p>
          <div className="density-options" role="group" aria-label={labels.density}>{(["compact", "balanced", "spacious"] as const).map(density => <button type="button" key={density} aria-pressed={cv.design.density === density} onClick={() => setDensity(density)}>{labels[density]}</button>)}{cv.design.density === "custom" && <span>{labels.customDensity}</span>}</div>
          <DesignSlider label={labels.pageMargins} value={cv.design.pageMargin} min={16} max={40} step={1} suffix=" pt" onChange={value => updateDesign("pageMargin", value)} />
          <DesignSlider label={labels.sectionSpacing} value={cv.design.sectionSpacing} min={12} max={36} step={1} suffix=" px" onChange={value => updateDesign("sectionSpacing", value)} />
          <DesignSlider label={labels.entrySpacing} value={cv.design.entrySpacing} min={8} max={32} step={1} suffix=" px" onChange={value => updateDesign("entrySpacing", value)} />
          <DesignSlider label={labels.paragraphSpacing} value={cv.design.paragraphSpacing} min={0} max={16} step={1} suffix=" px" onChange={value => updateDesign("paragraphSpacing", value)} />
        </section>
        <section className="design-group"><h3>{labels.sectionOrder}</h3><p>{labels.dragInstructions}</p>
          <h4>{labels.mainSections}</h4><SectionOrderEditor sections={mainSectionKeys} labels={Object.fromEntries(defaultSectionOrder.map(key => [key, labels[sectionLabelKeys[key]]])) as Record<SectionKey, string>} instructions={labels.dragInstructions} moveLabel={(name, direction) => (direction === "up" ? labels.moveSectionUp : labels.moveSectionDown).replace("{name}", name)} onMove={moveSection} />
          {sidebarSectionKeys.length > 0 && <><h4>{labels.sidebarSections}</h4><SectionOrderEditor sections={sidebarSectionKeys} labels={Object.fromEntries(defaultSectionOrder.map(key => [key, labels[sectionLabelKeys[key]]])) as Record<SectionKey, string>} instructions={labels.dragInstructions} moveLabel={(name, direction) => (direction === "up" ? labels.moveSectionUp : labels.moveSectionDown).replace("{name}", name)} onMove={moveSection} /></>}
        </section>
      </details>
      <footer className="editor-footer"><span>{secureLabels.privacyNotice}</span><span className="footer-brand">CVMAKER <i>by</i> <a href="https://github.com/xflaup" target="_blank" rel="noreferrer">xflaup</a></span></footer>
    </div><section className={"preview-panel " + (activeTab === "edit" ? "mobile-hidden" : "")} aria-label={labels.livePreview}><div className="preview-toolbar"><div><span className="live-dot" aria-hidden="true" />{labels.livePreview}</div><span>{labels[templates.find(item => item.id === cv.template)!.nameKey].toUpperCase()} · {labels.a4}</span></div><div className="paper-wrap"><ResumePreview cv={cv} /></div><div className="preview-footnote">{labels.previewFoot}</div></section></div>
  </>}</main>;
}
