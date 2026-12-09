import type { CV, Entry, SectionKey } from "@/lib/cv-types";
import { formatBirthDate } from "@/lib/cv-types";
import { proficiencyLabel, sectionLabelKeys, t } from "@/lib/i18n";
import Image from "next/image";
import { Fragment } from "react";
import { isSupportedProfilePhotoSource } from "@/lib/profile-image";

function Avatar({ cv, shape = "circle" }: { cv: CV; shape?: "circle" | "square" }) {
  const initials = cv.personal.name.trim().split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase();
  return isSupportedProfilePhotoSource(cv.personal.photo) ? <Image className={"resume-photo " + shape} src={cv.personal.photo} alt="" width={100} height={100} unoptimized /> : <div className={"monogram " + shape}>{initials || "CV"}</div>;
}

function Contact({ cv }: { cv: CV }) {
  const labels = t(cv.language);
  const items = [cv.personal.email, cv.personal.phone, cv.personal.location, cv.personal.linkedin, cv.personal.website].filter(Boolean);
  return <div className="contact-list">{items.map((value, i) => <div className="contact-line" key={i + ":" + value}>{value}</div>)}{cv.personal.dateOfBirth && <div className="contact-line"><strong>{labels.dateOfBirth}:</strong> {formatBirthDate(cv.personal.dateOfBirth, cv.language)}</div>}</div>;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) { return <section className="resume-section"><h2>{title}</h2>{children}</section>; }
function History({ items, kind }: { items: Entry[]; kind: "work" | "education" }) {
  return <div>{items.filter(e => Object.entries(e).some(([k, v]) => k !== "id" && Boolean(v?.trim()))).map((e, i) => <article className="resume-item" key={e.id || kind + i}>
    <div className="item-heading"><strong>{kind === "work" ? e.position : e.degree}</strong><span>{[e.start, e.end].filter(Boolean).join(" — ")}</span></div>
    <div className="item-subtitle">{[kind === "work" ? e.company : e.institution, e.location].filter(Boolean).join(" · ")}</div>
    {e.description && <p>{e.description}</p>}
    {kind === "work" && e.achievements && <ul>{e.achievements.split("\n").filter(Boolean).map((line, index) => <li key={index + ":" + line}>{line}</li>)}</ul>}
  </article>)}</div>;
}
function SkillList({ cv, sidebar = false }: { cv: CV; sidebar?: boolean }) {
  const labels = t(cv.language);
  const rows = cv.skills.filter(skill => skill.name.trim());
  const categories = Array.from(new Set(rows.map(x => x.category).filter(Boolean)));
  if (!categories.length) return <div className="skill-list">{rows.map((skill, i) => <span key={skill.id || i}>{skill.name}{skill.level ? " · " + proficiencyLabel(skill.level, cv.language) : ""}</span>)}</div>;
  return <div className="skill-lists">{categories.map((category, ci) => <div className="skill-group" key={category}><h3>{labels.skillCategories[categoryIndex(category)] || category}</h3><div className="skill-list">{rows.filter(x => x.category === category).map((skill, i) => <span key={skill.id || ci + ":" + i}>{skill.name}{skill.level ? " · " + proficiencyLabel(skill.level, cv.language) : ""}</span>)}</div></div>)}{rows.filter(x => !x.category).map((skill, i) => <span className={sidebar ? "skill-uncategorized" : ""} key={skill.id || "other-" + i}>{skill.name}{skill.level ? " · " + proficiencyLabel(skill.level, cv.language) : ""}</span>)}</div>;
}

function categoryIndex(category: string) { return ["programming", "frameworks", "tools", "hardware", "networking", "other", "soft"].indexOf(category); }

export const templates = [
  { id: "modern", nameKey: "modern", descKey: "modernDesc" },
  { id: "editorial", nameKey: "editorial", descKey: "editorialDesc" },
  { id: "creative", nameKey: "creative", descKey: "creativeDesc" },
  { id: "professional", nameKey: "professional", descKey: "professionalDesc" },
] as const;

export default function ResumePreview({ cv }: { cv: CV }) {
  const p = cv.personal, labels = t(cv.language);
  const show = (key: SectionKey) => cv.visibility[key];
  const title = <><p className="eyebrow">{labels.pdfDocument.toUpperCase()}</p><h1 style={{ fontFamily: "var(--cv-font)", fontSize: "var(--cv-name-size)" }}>{p.name || labels.pdfNamePlaceholder}</h1></>;
  const sidebarSections = cv.template === "modern" || cv.template === "creative";
  const sections: Record<SectionKey, React.ReactNode> = {
    profile: show("profile") && cv.profile.trim() ? <Section title={labels[sectionLabelKeys.profile]}><p className="profile-copy">{cv.profile}</p></Section> : null,
    experience: show("experience") && cv.experience.some(e => Object.entries(e).some(([key, value]) => key !== "id" && Boolean(value.trim()))) ? <Section title={labels[sectionLabelKeys.experience]}><History items={cv.experience} kind="work" /></Section> : null,
    education: show("education") && cv.education.some(e => Object.entries(e).some(([key, value]) => key !== "id" && Boolean(value.trim()))) ? <Section title={labels[sectionLabelKeys.education]}><History items={cv.education} kind="education" /></Section> : null,
    skills: show("skills") && !sidebarSections && cv.skills.some(x => x.name.trim()) ? <Section title={labels[sectionLabelKeys.skills]}><SkillList cv={cv} /></Section> : null,
    languages: show("languages") && !sidebarSections && cv.languages.some(x => x.language) ? <Section title={labels[sectionLabelKeys.languages]}><div>{cv.languages.filter(x => x.language).map((x, i) => <p className="language-line" key={x.id || i}><strong>{x.language}</strong><span>{proficiencyLabel(x.level || "", cv.language)}</span></p>)}</div></Section> : null,
    certifications: show("certifications") && cv.certifications.some(x => x.name || x.issuer) ? <Section title={labels[sectionLabelKeys.certifications]}>{cv.certifications.filter(x => x.name || x.issuer).map((x, i) => <article className="resume-item" key={x.id || i}><div className="item-heading"><strong>{x.name}</strong><span>{x.date}</span></div><div className="item-subtitle">{[x.issuer, x.location].filter(Boolean).join(" · ")}</div>{x.idNumber && <p>{x.idNumber}</p>}{x.url && <p>{x.url}</p>}</article>)}</Section> : null,
    awards: show("awards") && cv.awards.some(x => x.name || x.organizer) ? <Section title={labels[sectionLabelKeys.awards]}>{cv.awards.filter(x => x.name || x.organizer).map((x, i) => <article className="resume-item" key={x.id || i}><div className="item-heading"><strong>{x.name}</strong><span>{x.year}</span></div><div className="item-subtitle">{[x.organizer, x.location, x.result].filter(Boolean).join(" · ")}</div>{x.description && <p>{x.description}</p>}</article>)}</Section> : null,
    drivingLicense: show("drivingLicense") && cv.drivingLicense.length > 0 ? <Section title={labels[sectionLabelKeys.drivingLicense]}><p className="profile-copy">{cv.drivingLicense.join(" · ")}</p></Section> : null,
    interests: show("interests") && cv.interests.some(x => x.name) ? <Section title={labels[sectionLabelKeys.interests]}><p className="profile-copy">{cv.interests.filter(x => x.name).map(x => x.name).join(" · ")}</p></Section> : null,
  };
  const orderedMainSections = cv.sectionOrder.filter(key => !sidebarSections || (key !== "skills" && key !== "languages")).map(key => <Fragment key={key}>{sections[key]}</Fragment>);
  const orderedSidebarSections = cv.sectionOrder.filter(key => key === "skills" || key === "languages").map(key => <Fragment key={key}>{show(key) && key === "skills" && cv.skills.some(x => x.name.trim()) && <div className="side-block"><h2>{labels[sectionLabelKeys.skills]}</h2><SkillList cv={cv} sidebar /></div>}{show(key) && key === "languages" && cv.languages.some(x => x.language) && <div className="side-block"><h2>{labels[sectionLabelKeys.languages]}</h2>{cv.languages.filter(e => e.language).map((e, i) => <p className="language-line" key={e.id || i}><strong>{e.language}</strong><span>{proficiencyLabel(e.level || "", cv.language)}</span></p>)}</div>}</Fragment>);
  const isModern = cv.template === "modern", isCreative = cv.template === "creative", isEditorial = cv.template === "editorial";
  const sidebar = <aside className="resume-side">{isCreative && <div className="creative-number">01 <span>/ {labels.personal.toUpperCase()}</span></div>}<Avatar cv={cv} shape={isCreative ? "square" : "circle"} />{isCreative && <div className="creative-side-title">{(p.name || labels.pdfNamePlaceholder).split(" ").map((word, i) => <span key={i + ":" + word}>{word}</span>)}</div>}
    <div className="side-block"><h2>{labels.contact}</h2><Contact cv={cv} /></div>
    {orderedSidebarSections}
  </aside>;
  return <article className={"resume template-" + cv.template} lang={cv.language} style={{ "--accent": cv.accent, "--cv-font": cv.design.fontFamily === "system" ? "Arial, Helvetica, sans-serif" : "var(--font-sans)", "--cv-body-size": `${cv.design.bodyFontSize}px`, "--cv-name-size": `${cv.design.nameFontSize}px`, "--cv-section-size": `${cv.design.sectionHeadingSize}px`, "--cv-font-weight": cv.design.bodyFontWeight, "--cv-line-height": cv.design.lineHeight, "--cv-letter-spacing": `${cv.design.letterSpacing}px`, "--cv-page-margin": `${cv.design.pageMargin}px`, "--cv-section-spacing": `${cv.design.sectionSpacing}px`, "--cv-entry-spacing": `${cv.design.entrySpacing}px`, "--cv-paragraph-spacing": `${cv.design.paragraphSpacing}px` } as React.CSSProperties}>
    {(isModern || isCreative) && sidebar}
    <div className="resume-main">
      <header className="resume-header">{(isEditorial || cv.template === "professional") && p.photo && <Avatar cv={cv} shape={isEditorial ? "circle" : "square"} />}{title}{(isEditorial || cv.template === "professional") && <Contact cv={cv} />}</header>
      {orderedMainSections}
      {isEditorial && <footer className="editorial-footer">CVMAKER BY XFLAUP <span>·</span> {p.location || (cv.language === "sk" ? "VAŠE MESTO" : "YOUR LOCATION")}</footer>}
    </div>
  </article>;
}
