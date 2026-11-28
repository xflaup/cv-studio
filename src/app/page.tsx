"use client";

import { useEffect, useRef, useState } from "react";
import type { CV, Entry, Language, SectionKey, Skill } from "@/lib/cv-types";
import { defaultVisibility, emptyCV, formatBirthDate, newEntry, newSkill, skillCategoryIds } from "@/lib/cv-types";
import { t, type TranslationKey } from "@/lib/i18n";
import ResumePreview, { templates } from "@/components/ResumePreview";
import Image from "next/image";
import type { DocumentProps } from "@react-pdf/renderer";

const colors = [{ name: "Violet", value: "#7656a6" }, { name: "Blue", value: "#426b9b" }, { name: "Teal", value: "#397d78" }, { name: "Terracotta", value: "#b4654c" }, { name: "Green", value: "#547b56" }];
type FieldDef = { key: string; label: TranslationKey; placeholder?: TranslationKey; area?: boolean; wide?: boolean };
type GroupKey = "experience" | "education" | "languages" | "certifications" | "awards" | "interests";
type Group = { key: GroupKey; section: SectionKey; title: TranslationKey; subtitle: TranslationKey; add: TranslationKey; fields: FieldDef[] };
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
const sectionKeys: SectionKey[] = ["profile", "experience", "education", "skills", "languages", "certifications", "awards", "drivingLicense", "interests"];

function Field({ label, value, placeholder, area, wide, type = "text", onChange }: { label: string; value: string; placeholder?: string; area?: boolean; wide?: boolean; type?: string; onChange: (value: string) => void }) {
  const props = { value, placeholder, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value) };
  return <label className={"field " + (wide || area ? "field-wide" : "")}><span>{label}</span>{area ? <textarea {...props} rows={3} /> : <input {...props} type={type} />}</label>;
}
function SelectField({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void }) {
  return <label className="field"><span>{label}</span><select value={value} onChange={e => onChange(e.target.value)}>{options.map((option, i) => <option key={option.value || "empty-" + i} value={option.value}>{option.label}</option>)}</select></label>;
}
function TemplateThumbnail({ id }: { id: string }) { return <div className={"template-thumb thumb-" + id}><span /><i /><b /><em /><small /><strong /></div>; }

function uniqueId(raw: unknown, fallback: string, used: Set<string>) {
  const candidate = typeof raw === "string" && raw ? raw : fallback;
  if (!used.has(candidate)) { used.add(candidate); return candidate; }
  let unique = fallback;
  while (used.has(unique)) unique += "-";
  used.add(unique); return unique;
}
function normalizeEntries(raw: unknown, defaults: Record<string, string>, used: Set<string>, key: string): Entry[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(x => x && typeof x === "object").map((item, i) => {
    const entry = item as Record<string, unknown>;
    const values = Object.fromEntries(Object.keys(defaults).filter(k => k !== "id").map(k => [k, typeof entry[k] === "string" ? entry[k] : ""]));
    return { ...values, id: uniqueId(entry.id, key + "-" + i + "-" + Math.random().toString(36).slice(2), used) };
  });
}
function normalizeCV(raw: unknown): CV {
  if (!raw || typeof raw !== "object") return emptyCV;
  const input = raw as Record<string, unknown>;
  const personal = input.personal && typeof input.personal === "object" ? input.personal as Record<string, unknown> : {};
  const used = new Set<string>();
  const oldSkills = input.skills;
  let skills: Skill[] = [];
  if (Array.isArray(oldSkills)) skills = oldSkills.filter(x => x && typeof x === "object").map((x, i) => {
    const item = x as Record<string, unknown>;
    return { id: uniqueId(item.id, "skill-" + i + "-" + Math.random().toString(36).slice(2), used), name: typeof item.name === "string" ? item.name : "", category: typeof item.category === "string" ? item.category : "", level: typeof item.level === "string" ? item.level : "" };
  });
  else if (oldSkills && typeof oldSkills === "object") {
    const legacy = oldSkills as Record<string, unknown>;
    for (const [key, category] of [["technical", "other"], ["soft", "soft"]]) {
      if (typeof legacy[key] === "string") String(legacy[key]).split(/[,\n]/).map(s => s.trim()).filter(Boolean).forEach((name, i) => skills.push({ id: uniqueId(undefined, "legacy-" + key + "-" + i + "-" + Math.random().toString(36).slice(2), used), name, category, level: "" }));
    }
  }
  const visibilityRaw = input.visibility && typeof input.visibility === "object" ? input.visibility as Record<string, unknown> : {};
  const visibility = { ...defaultVisibility };
  for (const key of sectionKeys) if (typeof visibilityRaw[key] === "boolean") visibility[key] = visibilityRaw[key] as boolean;
  const dob = typeof personal.dateOfBirth === "string" && formatBirthDate(personal.dateOfBirth, "en") ? personal.dateOfBirth : "";
  return {
    personal: { ...emptyCV.personal, name: typeof personal.name === "string" ? personal.name : "", email: typeof personal.email === "string" ? personal.email : "", phone: typeof personal.phone === "string" ? personal.phone : "", location: typeof personal.location === "string" ? personal.location : "", linkedin: typeof personal.linkedin === "string" ? personal.linkedin : "", website: typeof personal.website === "string" ? personal.website : "", photo: typeof personal.photo === "string" ? personal.photo : "", dateOfBirth: dob },
    profile: typeof input.profile === "string" ? input.profile : "",
    experience: normalizeEntries(input.experience, { company: "", position: "", location: "", start: "", end: "", description: "", achievements: "" }, used, "experience"),
    education: normalizeEntries(input.education, { institution: "", degree: "", location: "", start: "", end: "", description: "" }, used, "education"),
    skills, languages: normalizeEntries(input.languages, { language: "", level: "" }, used, "language"),
    certifications: normalizeEntries(input.certifications, { name: "", issuer: "", location: "", date: "", url: "", idNumber: "" }, used, "certificate"),
    awards: normalizeEntries(input.awards, { name: "", organizer: "", location: "", result: "", year: "", description: "" }, used, "award"),
    drivingLicense: Array.isArray(input.drivingLicense) ? input.drivingLicense.filter((x): x is string => typeof x === "string" && drivingCategories.includes(x)) : [],
    interests: normalizeEntries(input.interests, { name: "" }, used, "interest"), visibility,
    accent: typeof input.accent === "string" ? input.accent : emptyCV.accent,
    template: ["modern", "editorial", "creative", "professional"].includes(String(input.template)) ? input.template as CV["template"] : emptyCV.template,
    language: input.language === "sk" || input.language === "en" ? input.language : "en",
  };
}
async function compressPhoto(file: File, labels: ReturnType<typeof t>): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error(labels.chooseImage);
  if (file.size > 12 * 1024 * 1024) throw new Error(labels.imageTooLarge);
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas"); canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d"); if (!context) throw new Error(labels.imageError);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.82);
}

export default function Home() {
  const [cv, setCV] = useState<CV>(emptyCV), [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState("Saved on this device"), [activeTab, setActiveTab] = useState<"edit" | "preview">("edit");
  const [exporting, setExporting] = useState(false), [photoError, setPhotoError] = useState(""), [exportError, setExportError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null), labels = t(cv.language);
  useEffect(() => { const timer = window.setTimeout(() => { try { const raw = localStorage.getItem("cv-studio-document"); if (raw) setCV(normalizeCV(JSON.parse(raw))); } catch { localStorage.removeItem("cv-studio-document"); } setLoaded(true); }, 0); return () => window.clearTimeout(timer); }, []);
  useEffect(() => { if (!loaded) return; const timer = window.setTimeout(() => { setSaved(labels.saving); try { localStorage.setItem("cv-studio-document", JSON.stringify(cv)); setSaved(labels.saved); } catch { setSaved(labels.storageFull); } }, 350); return () => window.clearTimeout(timer); }, [cv, loaded, labels]);
  const updatePersonal = (key: keyof CV["personal"], value: string) => setCV(prev => ({ ...prev, personal: { ...prev.personal, [key]: value } }));
  const updateEntry = (group: GroupKey, id: string, key: string, value: string) => setCV(prev => ({ ...prev, [group]: (prev[group] as Entry[]).map(entry => entry.id === id ? { ...entry, [key]: value } : entry) }));
  const addEntry = (group: Group) => setCV(prev => ({ ...prev, [group.key]: [...prev[group.key], newEntry(Object.fromEntries(group.fields.map(f => [f.key, ""])))] }));
  const removeEntry = (group: GroupKey, id: string) => setCV(prev => ({ ...prev, [group]: (prev[group] as Entry[]).filter(e => e.id !== id) }));
  const toggleSection = (section: SectionKey) => setCV(prev => ({ ...prev, visibility: { ...prev.visibility, [section]: !prev.visibility[section] } }));
  const updateSkill = (id: string, key: keyof Skill, value: string) => setCV(prev => ({ ...prev, skills: prev.skills.map(skill => skill.id === id ? { ...skill, [key]: value } : skill) }));
  const addSkill = () => setCV(prev => ({ ...prev, skills: [...prev.skills, newSkill()] }));
  const handlePhoto = async (file?: File) => { if (!file) return; setPhotoError(""); try { updatePersonal("photo", await compressPhoto(file, labels)); } catch (error) { setPhotoError(error instanceof Error ? error.message : labels.imageError); } if (fileRef.current) fileRef.current.value = ""; };
  const exportPDF = async () => {
    setExporting(true); setExportError("");
    try {
      const [{ pdf }, { default: CVDocument }, React] = await Promise.all([import("@react-pdf/renderer"), import("@/components/CVDocument"), import("react")]);
      const document = React.createElement(CVDocument, { cv }) as React.ReactElement<DocumentProps>;
      const blob = await pdf(document).toBlob(), url = URL.createObjectURL(blob);
      const filename = (cv.personal.name.trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "CV") + "-CV.pdf";
      const link = window.document.createElement("a"); link.href = url; link.download = filename; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { console.error("PDF export failed", error); setExportError(labels.pdfError); } finally { setExporting(false); }
  };
  const clear = () => { if (window.confirm(labels.resetConfirm)) { setCV(emptyCV); localStorage.removeItem("cv-studio-document"); } };
  const updateLanguage = (language: Language) => setCV(prev => ({ ...prev, language }));
  const sectionHeading = (title: string, subtitle: string, section: SectionKey, toggle: boolean) => <div className="group-heading group-heading-row"><div><h3>{title}</h3><p>{subtitle}</p></div>{toggle && <button className="visibility-toggle" type="button" aria-pressed={cv.visibility[section]} onClick={() => toggleSection(section)}>{cv.visibility[section] ? labels.hideSection : labels.showSection}</button>}</div>;
  const renderGroup = (group: Group) => <section className="form-section editor-group" key={group.key}>{sectionHeading(labels[group.title], labels[group.subtitle], group.section, true)}{cv[group.key].length === 0 ? <p className="empty-note">{labels.noEntries}</p> : cv[group.key].map((entry, index) => <div className="entry-form" key={entry.id}><div className="entry-caption"><span>{String(index + 1).padStart(2, "0")}</span><button aria-label={labels.removeEntry} onClick={() => removeEntry(group.key, entry.id)}>{labels.remove}</button></div><div className="field-grid">{group.fields.map(field => <Field key={field.key} label={labels[field.label]} value={entry[field.key] || ""} placeholder={field.placeholder ? labels[field.placeholder] : undefined} area={field.area} wide={field.wide} type={field.key === "date" ? "date" : "text"} onChange={v => updateEntry(group.key, entry.id, field.key, v)} />)}{group.key === "languages" && <SelectField label={labels.languageLevel} value={entry.level || ""} options={[{ value: "", label: "—" }, ...levels.map(level => ({ value: level, label: level === "native" ? labels.native : level }))]} onChange={v => updateEntry(group.key, entry.id, "level", v)} />}</div></div>)}<button className="add-button" onClick={() => addEntry(group)}>＋ {labels[group.add]}</button></section>;

  return <main className="app-shell">
    <nav className="topbar"><a className="brand" href="#" aria-label="CVMAKER by xflaup"><span className="brand-mark">CV</span><span className="brand-lockup"><strong>CVMAKER</strong><small>by xflaup</small></span></a><div className="top-actions"><div className="language-switch" role="group" aria-label={labels.langLabel}><button className={cv.language === "sk" ? "selected" : ""} onClick={() => updateLanguage("sk")} aria-pressed={cv.language === "sk"}>SK</button><button className={cv.language === "en" ? "selected" : ""} onClick={() => updateLanguage("en")} aria-pressed={cv.language === "en"}>EN</button></div><span className="save-status"><i />{saved}</span><button className="button-secondary reset-button" onClick={clear}>{labels.reset}</button><button className="button-primary" onClick={exportPDF} disabled={exporting}>{exporting ? labels.exporting : "↓ " + labels.export}</button></div></nav>
    <header className="workspace-heading"><div><p className="kicker">{labels.yourSpace}</p><h1>{labels.headline}</h1><p>{labels.intro}</p></div><div className="workspace-note">{labels.private} <span>·</span> {labels.stored}</div></header>
    {exportError && <p className="error-message" role="alert">{exportError}</p>}
    <div className="mobile-tabs"><button className={activeTab === "edit" ? "selected" : ""} onClick={() => setActiveTab("edit")}>{cv.language === "sk" ? "Upraviť" : "Edit CV"}</button><button className={activeTab === "preview" ? "selected" : ""} onClick={() => setActiveTab("preview")}>{cv.language === "sk" ? "Náhľad" : "Preview"}</button></div>
    <div className="workspace"><div className={"editor-panel " + (activeTab === "preview" ? "mobile-hidden" : "")}>
      <div className="panel-intro"><div><span className="step-number">01</span><h2>{labels.build}</h2></div><p>{labels.buildHint}</p></div>
      <section className="form-section editor-group">{sectionHeading(labels.personal, labels.personalHint, "profile", false)}
        <div className="photo-control">{cv.personal.photo ? <Image src={cv.personal.photo} alt={cv.language === "sk" ? "Náhľad profilovej fotografie" : "Profile preview"} width={100} height={100} unoptimized /> : <div className="photo-placeholder">+</div>}<div><strong>{labels.photo}</strong><p>{labels.photoHint}</p><button type="button" className="text-button" onClick={() => fileRef.current?.click()}>{cv.personal.photo ? labels.replace : labels.upload}</button>{cv.personal.photo && <button type="button" className="text-button remove-photo" onClick={() => updatePersonal("photo", "")}>{labels.remove}</button>}<input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => void handlePhoto(e.target.files?.[0])} />{photoError && <p role="alert" className="photo-error">{photoError}</p>}</div></div>
        <div className="field-grid"><Field label={labels.fullName} value={cv.personal.name} placeholder={labels.fullNamePlaceholder} onChange={v => updatePersonal("name", v)} /><Field label={labels.email} value={cv.personal.email} placeholder={labels.emailPlaceholder} onChange={v => updatePersonal("email", v)} /><Field label={labels.phone} value={cv.personal.phone} placeholder={labels.phonePlaceholder} onChange={v => updatePersonal("phone", v)} /><Field label={labels.location} value={cv.personal.location} placeholder={labels.locationPlaceholder} onChange={v => updatePersonal("location", v)} /><Field label={labels.linkedin} value={cv.personal.linkedin} placeholder={labels.linkedinPlaceholder} onChange={v => updatePersonal("linkedin", v)} /><Field label={labels.website} value={cv.personal.website} placeholder={labels.websitePlaceholder} onChange={v => updatePersonal("website", v)} /><Field label={labels.dateOfBirth} value={cv.personal.dateOfBirth} type="date" onChange={v => updatePersonal("dateOfBirth", v)} /></div>
      </section>
      <section className="form-section editor-group">{sectionHeading(labels.profile, labels.profileHint, "profile", true)}<Field label={labels.profile} area wide value={cv.profile} placeholder={labels.profilePlaceholder} onChange={v => setCV(prev => ({ ...prev, profile: v }))} /><p className="field-guidance">{labels.profileLength} <span>{cv.profile.length}/700</span></p></section>
      {renderGroup(groups[0])}{renderGroup(groups[1])}
      <section className="form-section editor-group">{sectionHeading(labels.skills, labels.skillsHint, "skills", true)}{cv.skills.length === 0 && <p className="empty-note">{labels.noEntries}</p>}{cv.skills.map((skill, index) => <div className="entry-form skill-entry" key={skill.id}><div className="entry-caption"><span>{String(index + 1).padStart(2, "0")}</span><button aria-label={labels.removeEntry} onClick={() => setCV(prev => ({ ...prev, skills: prev.skills.filter(x => x.id !== skill.id) }))}>{labels.remove}</button></div><div className="field-grid"><Field label={labels.skillName} value={skill.name} placeholder={labels.skillName} onChange={v => updateSkill(skill.id, "name", v)} /><SelectField label={labels.category} value={skill.category} options={[{ value: "", label: "—" }, ...labels.skillCategories.map((x, i) => ({ value: skillCategoryIds[i], label: x }))]} onChange={v => updateSkill(skill.id, "category", v)} /><SelectField label={labels.proficiency} value={skill.level} options={[{ value: "", label: "—" }, ...levels.map(level => ({ value: level, label: level === "native" ? labels.native : level }))]} onChange={v => updateSkill(skill.id, "level", v)} /></div></div>)}<button className="add-button" onClick={addSkill}>＋ {labels.addSkill}</button></section>
      {renderGroup(groups[2])}{renderGroup(groups[3])}{renderGroup(groups[4])}
      <section className="form-section editor-group">{sectionHeading(labels.drivingLicense, labels.drivingHint, "drivingLicense", true)}<div className="category-picker">{drivingCategories.map(category => <button type="button" key={category} aria-pressed={cv.drivingLicense.includes(category)} className={cv.drivingLicense.includes(category) ? "category-chip selected" : "category-chip"} onClick={() => setCV(prev => ({ ...prev, drivingLicense: prev.drivingLicense.includes(category) ? prev.drivingLicense.filter(x => x !== category) : [...prev.drivingLicense, category] }))}>{category}</button>)}</div></section>
      {renderGroup(groups[5])}
      <section className="form-section editor-group">{sectionHeading(labels.accent, labels.accentHint, "skills", false)}<div className="swatches">{colors.map(c => <button key={c.value} className={"swatch " + (cv.accent === c.value ? "active" : "")} style={{ "--swatch": c.value } as React.CSSProperties} aria-label={c.name} title={c.name} onClick={() => setCV(prev => ({ ...prev, accent: c.value }))} />)}</div></section>
      <section className="form-section editor-group template-picker"><div className="group-heading"><h3>{labels.chooseLayout}</h3><p>{labels.layoutHint}</p></div><div className="template-grid">{templates.map(template => <button key={template.id} className={"template-option " + (cv.template === template.id ? "selected" : "")} onClick={() => setCV(prev => ({ ...prev, template: template.id }))} aria-pressed={cv.template === template.id}><TemplateThumbnail id={template.id} /><span className="template-name">{labels[template.nameKey]}</span><span className="template-description">{labels[template.descKey]}</span></button>)}</div></section>
      <footer className="editor-footer"><span>{labels.privacyNotice}</span><span className="footer-brand">CVMAKER <i>by</i> <a href="https://github.com/xflaup" target="_blank" rel="noreferrer">xflaup</a></span></footer>
    </div><section className={"preview-panel " + (activeTab === "edit" ? "mobile-hidden" : "")} aria-label={cv.language === "sk" ? "Živý náhľad životopisu" : "Live CV preview"}><div className="preview-toolbar"><div><span className="live-dot" />{labels.livePreview}</div><span>{labels[templates.find(item => item.id === cv.template)!.nameKey].toUpperCase()} · {labels.a4}</span></div><div className="paper-wrap"><ResumePreview cv={cv} /></div><div className="preview-footnote">{labels.previewFoot}</div></section></div>
  </main>;
}
