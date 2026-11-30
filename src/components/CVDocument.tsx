/* eslint jsx-a11y/alt-text: off -- react-pdf Image nodes render into the PDF document, not HTML. */
import { Document, Font, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { TextProps } from "@react-pdf/renderer";
import { brandPalette } from "@/lib/cv-types";
import type { CV, Entry, SectionKey } from "@/lib/cv-types";
import { formatBirthDate } from "@/lib/cv-types";
import { proficiencyLabel, t } from "@/lib/i18n";
import { createContext, useContext } from "react";

const PdfFontContext = createContext({ family: "NotoLatin", boldBody: false });

Font.register({ family: "NotoLatin", src: "/fonts/noto-sans-latin-400-normal.woff" });
Font.register({ family: "NotoLatinExt", src: "/fonts/noto-sans-latin-ext-400-normal.woff" });
Font.register({ family: "NotoLatinBold", src: "/fonts/noto-sans-latin-700-normal.woff" });
Font.register({ family: "NotoLatinExtBold", src: "/fonts/noto-sans-latin-ext-700-normal.woff" });

function makeStyles(cv: CV) {
  const { design } = cv, accent = cv.accent, margin = design.pageMargin;
  const baseFont = design.fontFamily === "system" ? "Helvetica" : "NotoLatin";
  const boldFont = design.fontFamily === "system" ? "Helvetica-Bold" : "NotoLatinBold";
  return StyleSheet.create({
    page: { size: "A4", padding: 0, fontFamily: baseFont, color: brandPalette.charcoal, fontSize: design.bodyFontSize },
    row: { flexDirection: "row", flexGrow: 1 }, side: { width: "31%", padding: margin + 10, backgroundColor: brandPalette.background }, main: { width: "69%", padding: margin + 18 },
    full: { padding: margin + 22 }, creativeSide: { width: "34%", padding: margin + 12, backgroundColor: accent, color: brandPalette.surface }, creativeMain: { width: "66%", padding: margin + 18 },
    avatar: { width: 76, height: 76, objectFit: "cover", marginBottom: 28, borderRadius: 38 }, avatarSquare: { width: 76, height: 76, objectFit: "cover", marginBottom: 24 },
    initials: { fontSize: 20, color: accent, marginBottom: 28 }, name: { fontFamily: boldFont, fontSize: design.nameFontSize, marginBottom: 7, lineHeight: 1.05 },
    nameEditorial: { fontFamily: baseFont, fontSize: Math.min(43, design.nameFontSize + 10), marginBottom: 9, lineHeight: 1.02 }, eyebrow: { fontSize: 7, letterSpacing: 2, color: accent, marginBottom: 14 },
    contact: { color: brandPalette.charcoalSoft, fontSize: design.bodyFontSize, marginBottom: 7, lineHeight: design.lineHeight }, contactLight: { color: brandPalette.surface, fontSize: design.bodyFontSize, marginBottom: 8, lineHeight: design.lineHeight },
    section: { marginTop: design.sectionSpacing * 0.67, marginBottom: design.sectionSpacing * 0.38, minPresenceAhead: 26 }, sectionTitle: { color: accent, fontSize: design.sectionHeadingSize, letterSpacing: design.letterSpacing, marginBottom: 10, textTransform: "uppercase" },
    sectionTitleLight: { color: brandPalette.surface, fontSize: design.sectionHeadingSize, letterSpacing: design.letterSpacing, marginBottom: 10 }, item: { marginBottom: design.entrySpacing * 0.87, minPresenceAhead: 20 }, itemTitle: { fontSize: 9, fontFamily: boldFont, marginBottom: 4 },
    itemMeta: { color: accent, fontSize: design.bodyFontSize, marginBottom: 5, lineHeight: design.lineHeight }, itemDate: { color: brandPalette.muted, fontSize: 7, marginBottom: 4 }, body: { fontSize: design.bodyFontSize, fontFamily: design.bodyFontWeight >= 600 ? boldFont : baseFont, color: brandPalette.charcoalSoft, lineHeight: design.lineHeight, marginBottom: design.paragraphSpacing * 0.67 },
    skill: { fontSize: design.bodyFontSize, color: brandPalette.charcoalSoft, marginBottom: 5 }, skillLight: { fontSize: design.bodyFontSize, color: brandPalette.surface, marginBottom: 6 },
    rule: { borderBottom: "1 solid " + brandPalette.border, marginTop: 13, marginBottom: 14 },
  });
}

function PdfText({ value, style, bold = false, body = false }: { value: string; style?: TextProps["style"]; bold?: boolean; body?: boolean }) {
  const fontSettings = useContext(PdfFontContext), useBold = bold || (body && fontSettings.boldBody);
  const selectedFont = fontSettings.family === "Helvetica" ? (useBold ? "Helvetica-Bold" : "Helvetica") : (useBold ? "NotoLatinBold" : "NotoLatin");
  const parts = value.split(/([^\u0000-\u00ff]+)/g).filter(Boolean);
  return <Text style={style}>{parts.map((part, i) => <Text key={i + ":" + part} style={{ fontFamily: /[^\u0000-\u00ff]/.test(part) ? (useBold ? "NotoLatinExtBold" : "NotoLatinExt") : selectedFont }}>{part}</Text>)}</Text>;
}
function CvSection({ title, children, styles, light = false }: { title: string; children: React.ReactNode; styles: ReturnType<typeof makeStyles>; light?: boolean }) {
  return <View style={styles.section} minPresenceAhead={26}><PdfText value={title} style={light ? styles.sectionTitleLight : styles.sectionTitle} />{children}</View>;
}
function EntryList({ entries, type, styles }: { entries: Entry[]; type: "work" | "education"; styles: ReturnType<typeof makeStyles> }) {
  return <>{entries.filter(entry => Object.entries(entry).some(([k, v]) => k !== "id" && Boolean(v?.trim()))).map((entry, index) => <View style={styles.item} minPresenceAhead={20} key={entry.id || type + index}>
    <PdfText value={type === "work" ? entry.position || "" : entry.degree || ""} style={styles.itemTitle} bold />
    <PdfText value={[type === "work" ? entry.company : entry.institution, entry.location].filter(Boolean).join(" · ")} style={styles.itemMeta} />
    <PdfText value={[entry.start, entry.end].filter(Boolean).join(" — ")} style={styles.itemDate} />
    {!!entry.description && <PdfText value={entry.description} style={styles.body} body />}
    {type === "work" && !!entry.achievements && entry.achievements.split("\n").filter(Boolean).map((line, i) => <PdfText key={"achievement-" + i} value={"• " + line} style={styles.body} body />)}
  </View>)}</>;
}
function Contact({ cv, styles, light = false }: { cv: CV; styles: ReturnType<typeof makeStyles>; light?: boolean }) {
  const textStyle = light ? styles.contactLight : styles.contact;
  const c = t(cv.language);
  return <>
    {[cv.personal.email, cv.personal.phone, cv.personal.location, cv.personal.linkedin, cv.personal.website].filter(Boolean).map((value, i) => <PdfText key={i + value} value={value} style={textStyle} body />)}
    {cv.personal.dateOfBirth && <PdfText value={c.dateOfBirth + ": " + formatBirthDate(cv.personal.dateOfBirth, cv.language)} style={textStyle} body />}
  </>;
}
function SkillItems({ cv, styles, light = false }: { cv: CV; styles: ReturnType<typeof makeStyles>; light?: boolean }) {
  const labels = t(cv.language), ids = ["programming", "frameworks", "tools", "hardware", "networking", "other", "soft"];
  return <>{cv.skills.filter(skill => skill.name.trim()).map((skill, i) => <PdfText key={skill.id || i} value={(skill.category ? (labels.skillCategories[ids.indexOf(skill.category)] || skill.category) + ": " : "") + skill.name + (skill.level ? " · " + proficiencyLabel(skill.level, cv.language) : "")} style={light ? styles.skillLight : styles.skill} body />)}</>;
}
function Side({ cv, styles, light = false }: { cv: CV; styles: ReturnType<typeof makeStyles>; light?: boolean }) {
  const c = t(cv.language);
  return <>
    {cv.personal.photo ? <Image src={cv.personal.photo} style={light ? styles.avatarSquare : styles.avatar} /> : <PdfText value={cv.personal.name.split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase() || "CV"} style={styles.initials} />}
    <CvSection title={c.contact} styles={styles} light={light}><Contact cv={cv} styles={styles} light={light} /></CvSection>
    {cv.sectionOrder.filter(key => key === "skills" || key === "languages").map(key => key === "skills" && cv.visibility.skills && cv.skills.some(x => x.name.trim()) ? <CvSection key={key} title={c.techSkills} styles={styles} light={light}><SkillItems cv={cv} styles={styles} light={light} /></CvSection> : key === "languages" && cv.visibility.languages && cv.languages.some(x => x.language) ? <CvSection key={key} title={c.languagesDoc} styles={styles} light={light}>{cv.languages.filter(x => x.language).map((x, i) => <PdfText key={x.id || i} value={x.language + (x.level ? " · " + proficiencyLabel(x.level, cv.language) : "")} style={light ? styles.contactLight : styles.contact} body />)}</CvSection> : null)}
  </>;
}

export default function CVDocument({ cv }: { cv: CV }) {
  const s = makeStyles(cv), c = t(cv.language);
  const on = (key: SectionKey) => cv.visibility[key];
  const sidebarTemplate = cv.template === "modern" || cv.template === "creative";
  const renderSection = (key: SectionKey, includeSidebar: boolean): React.ReactNode => {
    if (!on(key)) return null;
    if (key === "profile" && cv.profile.trim()) return <CvSection title={c.about} styles={s}><PdfText value={cv.profile} style={s.body} body /></CvSection>;
    if (key === "experience" && cv.experience.some(x => Object.entries(x).some(([field, value]) => field !== "id" && value.trim()))) return <CvSection title={c.work} styles={s}><EntryList entries={cv.experience} type="work" styles={s} /></CvSection>;
    if (key === "education" && cv.education.some(x => Object.entries(x).some(([field, value]) => field !== "id" && value.trim()))) return <CvSection title={c.educationDoc} styles={s}><EntryList entries={cv.education} type="education" styles={s} /></CvSection>;
    if (key === "skills" && !includeSidebar && cv.skills.some(x => x.name.trim())) return <CvSection title={c.techSkills} styles={s}><SkillItems cv={cv} styles={s} /></CvSection>;
    if (key === "languages" && !includeSidebar && cv.languages.some(x => x.language)) return <CvSection title={c.languagesDoc} styles={s}>{cv.languages.filter(x => x.language).map((x, i) => <PdfText key={x.id || i} value={x.language + (x.level ? " · " + proficiencyLabel(x.level, cv.language) : "")} style={s.body} />)}</CvSection>;
    if (key === "certifications" && cv.certifications.some(x => x.name || x.issuer)) return <CvSection title={c.certifications} styles={s}>{cv.certifications.filter(x => x.name || x.issuer).map((x, i) => (
      <View style={s.item} minPresenceAhead={20} key={x.id || i}>
        <PdfText value={x.name || ""} style={s.itemTitle} bold />
        <PdfText value={[x.issuer, x.location].filter(Boolean).join(" · ")} style={s.itemMeta} />
        {!!x.date && <PdfText value={x.date} style={s.itemDate} />}
        {!!x.idNumber && <PdfText value={x.idNumber} style={s.body} body />}
        {!!x.url && <PdfText value={x.url} style={s.body} body />}
      </View>
    ))}</CvSection>;
    if (key === "awards" && cv.awards.some(x => x.name || x.organizer)) return <CvSection title={c.awards} styles={s}>{cv.awards.filter(x => x.name || x.organizer).map((x, i) => (
      <View style={s.item} minPresenceAhead={20} key={x.id || i}>
        <PdfText value={x.name || ""} style={s.itemTitle} bold />
        <PdfText value={[x.organizer, x.location, x.result].filter(Boolean).join(" · ")} style={s.itemMeta} />
        {!!x.year && <PdfText value={x.year} style={s.itemDate} />}
        {!!x.description && <PdfText value={x.description} style={s.body} body />}
      </View>
    ))}</CvSection>;
    if (key === "drivingLicense" && cv.drivingLicense.length) return <CvSection title={c.drivingDoc} styles={s}><PdfText value={cv.drivingLicense.join(" · ")} style={s.body} body /></CvSection>;
    if (key === "interests" && cv.interests.some(x => x.name)) return <CvSection title={c.interests} styles={s}><PdfText value={cv.interests.filter(x => x.name).map(x => x.name).join(" · ")} style={s.body} body /></CvSection>;
    return null;
  };
  const orderedContent = (sidebar: boolean) => cv.sectionOrder.filter(key => sidebar ? key === "skills" || key === "languages" : !sidebarTemplate || (key !== "skills" && key !== "languages")).map(key => <View key={key}>{renderSection(key, sidebar)}</View>);
  const heading = <><PdfText value={c.pdfDocument.toUpperCase()} style={s.eyebrow} /><PdfText value={cv.personal.name || (cv.language === "sk" ? "Vaše meno" : "Your name")} style={s.name} bold /></>;
  const modern = cv.template === "modern", creative = cv.template === "creative", editorial = cv.template === "editorial";
  return <Document title={(cv.personal.name || c.pdfDocument) + " — " + c.pdfDocument} author="xflaup"><PdfFontContext.Provider value={{ family: cv.design.fontFamily === "system" ? "Helvetica" : "NotoLatin", boldBody: cv.design.bodyFontWeight >= 600 }}>
    <Page size="A4" style={s.page} wrap>
      {modern && <View style={s.row}><View style={s.side}><Side cv={cv} styles={s} /></View><View style={s.main}>{heading}{orderedContent(false)}</View></View>}
      {creative && <View style={s.row}><View style={s.creativeSide}><Side cv={cv} styles={s} light /></View><View style={s.creativeMain}><PdfText value={"01 / " + c.personal.toUpperCase()} style={s.eyebrow} />{heading}{orderedContent(false)}</View></View>}
      {editorial && <View style={s.full}><PdfText value={c.pdfDocument.toUpperCase() + " · " + (cv.personal.location || (cv.language === "sk" ? "OSOBNÝ PROFIL" : "PROFILE"))} style={s.eyebrow} /><PdfText value={cv.personal.name || (cv.language === "sk" ? "Vaše meno" : "Your name")} style={s.nameEditorial} />{cv.personal.photo && <Image src={cv.personal.photo} style={s.avatar} />}<View style={s.rule} /><Contact cv={cv} styles={s} />{orderedContent(false)}</View>}
      {cv.template === "professional" && <View style={s.full}>{heading}{cv.personal.photo && <Image src={cv.personal.photo} style={s.avatarSquare} />}<Contact cv={cv} styles={s} /><View style={s.rule} />{orderedContent(false)}</View>}
    </Page>
  </PdfFontContext.Provider></Document>;
}
