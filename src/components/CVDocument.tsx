/* eslint jsx-a11y/alt-text: off -- react-pdf Image nodes render into the PDF document, not HTML. */
import { Document, Font, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { TextProps } from "@react-pdf/renderer";
import { brandPalette } from "@/lib/cv-types";
import type { CV, Entry, SectionKey } from "@/lib/cv-types";
import { formatBirthDate } from "@/lib/cv-types";
import { proficiencyLabel, t } from "@/lib/i18n";
import { isSupportedProfilePhotoSource } from "@/lib/profile-image";

Font.register({ family: "NotoLatin", src: "/fonts/noto-sans-latin-400-normal.woff" });
Font.register({ family: "NotoLatinExt", src: "/fonts/noto-sans-latin-ext-400-normal.woff" });
Font.register({ family: "NotoLatinBold", src: "/fonts/noto-sans-latin-700-normal.woff" });
Font.register({ family: "NotoLatinExtBold", src: "/fonts/noto-sans-latin-ext-700-normal.woff" });
Font.register({ family: "NotoCyrillic", src: "/fonts/noto-sans-cyrillic-400-normal.woff" });
Font.register({ family: "NotoCyrillicBold", src: "/fonts/noto-sans-cyrillic-700-normal.woff" });
Font.register({ family: "NotoCyrillicExt", src: "/fonts/noto-sans-cyrillic-ext-400-normal.woff" });
Font.register({ family: "NotoCyrillicExtBold", src: "/fonts/noto-sans-cyrillic-ext-700-normal.woff" });

function hyphenateLongToken(word: string, fallback: (word: string) => string[]) {
  if (word.length <= 28) return [{ string: word, hyphen: null }];
  if (!/[/:?.&=_-]/.test(word)) return fallback(word);
  const parts = word.match(/[^/:?.&=_-]*[/:?.&=_-]+|[^/:?.&=_-]+$/g);
  return parts?.length ? parts.map(string => ({ string, hyphen: null })) : fallback(word);
}

function makeStyles(cv: CV, mode: "digital" | "print") {
  const { design } = cv, accent = cv.accent, margin = mode === "print" ? Math.max(design.pageMargin, 28) : design.pageMargin, printMode = mode === "print";
  const baseFont = design.fontFamily === "system" ? "Helvetica" : "NotoLatin";
  const boldFont = design.fontFamily === "system" ? "Helvetica-Bold" : "NotoLatinBold";
  return StyleSheet.create({
    page: { size: "A4", padding: 0, fontFamily: baseFont, color: brandPalette.charcoal, fontSize: design.bodyFontSize },
    row: { flexDirection: "row", flexGrow: 1 }, side: { width: "31%", padding: margin + 10 }, main: { width: "69%", padding: margin + 18 }, modernBackdrop: { position: "absolute", top: 0, bottom: 0, left: 0, width: "31%", backgroundColor: printMode ? brandPalette.surface : brandPalette.background, borderRight: printMode ? "1 solid " + brandPalette.border : undefined },
    full: { padding: margin + 22 }, creativeSide: { width: "34%", padding: margin + 12, color: printMode ? brandPalette.charcoal : brandPalette.surface }, creativeMain: { width: "66%", padding: margin + 18 }, creativeBackdrop: { position: "absolute", top: 0, bottom: 0, left: 0, width: "34%", backgroundColor: printMode ? brandPalette.surface : accent, borderRight: printMode ? "1 solid " + brandPalette.border : undefined },
    avatar: { width: 76, height: 76, objectFit: "cover", marginBottom: 28, borderRadius: 38 }, avatarSquare: { width: 76, height: 76, objectFit: "cover", marginBottom: 24 },
    initials: { fontFamily: baseFont, fontSize: 20, color: accent, marginBottom: 28 }, name: { fontFamily: boldFont, fontSize: design.nameFontSize, marginBottom: 7, lineHeight: 1.05 },
    nameEditorial: { fontFamily: baseFont, fontSize: Math.min(43, design.nameFontSize + 10), marginBottom: 9, lineHeight: 1.02 }, eyebrow: { fontFamily: baseFont, fontSize: 7, letterSpacing: 2, color: accent, marginBottom: 14 },
    contact: { fontFamily: baseFont, color: brandPalette.charcoalSoft, fontSize: design.bodyFontSize, marginBottom: 7, lineHeight: design.lineHeight }, contactLight: { fontFamily: baseFont, color: brandPalette.surface, fontSize: design.bodyFontSize, marginBottom: 8, lineHeight: design.lineHeight },
    section: { marginTop: design.sectionSpacing * 0.67, marginBottom: design.sectionSpacing * 0.38, minPresenceAhead: 26 }, sectionTitle: { fontFamily: baseFont, color: accent, fontSize: design.sectionHeadingSize, letterSpacing: design.letterSpacing, marginBottom: 10, textTransform: "uppercase" },
    sectionTitleLight: { fontFamily: baseFont, color: brandPalette.surface, fontSize: design.sectionHeadingSize, letterSpacing: design.letterSpacing, marginBottom: 10 }, item: { marginBottom: design.entrySpacing * 0.87, minPresenceAhead: 20 }, itemTitle: { fontSize: 9, fontFamily: boldFont, marginBottom: 4 },
    sideSectionTitle: { fontFamily: baseFont, color: accent, fontSize: Math.min(7.5, design.sectionHeadingSize), letterSpacing: Math.min(0.4, design.letterSpacing), marginBottom: 8, textTransform: "uppercase" },
    sideSectionTitleLight: { fontFamily: baseFont, color: brandPalette.surface, fontSize: Math.min(7.5, design.sectionHeadingSize), letterSpacing: Math.min(0.4, design.letterSpacing), marginBottom: 8 },
    itemMeta: { fontFamily: baseFont, color: accent, fontSize: design.bodyFontSize, marginBottom: 5, lineHeight: design.lineHeight }, itemDate: { fontFamily: baseFont, color: brandPalette.muted, fontSize: 7, marginBottom: 4 }, body: { fontSize: design.bodyFontSize, fontFamily: design.bodyFontWeight >= 600 ? boldFont : baseFont, color: brandPalette.charcoalSoft, lineHeight: design.lineHeight, marginBottom: design.paragraphSpacing * 0.67 },
    skill: { fontFamily: baseFont, fontSize: design.bodyFontSize, color: brandPalette.charcoalSoft, marginBottom: 4, lineHeight: design.lineHeight }, skillLight: { fontFamily: baseFont, fontSize: design.bodyFontSize, color: brandPalette.surface, marginBottom: 5, lineHeight: design.lineHeight },
    skillGroup: { marginBottom: 8 }, skillCategory: { fontFamily: baseFont, fontSize: 7, letterSpacing: 0.35, marginBottom: 4, textTransform: "uppercase", color: brandPalette.muted }, skillCategoryLight: { fontFamily: baseFont, fontSize: 7, letterSpacing: 0.35, marginBottom: 4, textTransform: "uppercase", color: "#e5e7eb" },
    pageNumber: { position: "absolute", bottom: Math.max(10, margin * 0.5), right: margin + 10, fontSize: 7, color: brandPalette.muted },
    rule: { borderBottom: "1 solid " + brandPalette.border, marginTop: 13, marginBottom: 14 },
  });
}

function PdfText({ value, style, bold = false, body = false, wrap = true }: { value: string; style?: TextProps["style"]; bold?: boolean; body?: boolean; wrap?: boolean }) {
  const styleList = Array.isArray(style) ? [...style] : [style];
  const styleFamily = styleList.reverse().map(item => item && typeof item === "object" && !Array.isArray(item) ? (item as { fontFamily?: string }).fontFamily : undefined).find(Boolean);
  const useBold = bold || (body && typeof styleFamily === "string" && styleFamily.endsWith("Bold"));
  const family = typeof styleFamily === "string" && styleFamily.startsWith("Helvetica") ? "Helvetica" : "NotoLatin";
  const selectedFont = family === "Helvetica" ? (useBold ? "Helvetica-Bold" : "Helvetica") : (useBold ? "NotoLatinBold" : "NotoLatin");
  // Keep each word in a single font run: splitting on individual extended
  // characters can create artificial break opportunities inside Slovak words.
  const parts = value.split(/(\s+)/).filter(Boolean);
  return <Text style={style} wrap={wrap} hyphenationCallback={hyphenateLongToken}>{parts.map((part, i) => {
    if (/^\s+$/.test(part)) return <Text key={i + ":space"} style={{ fontFamily: selectedFont }}>{part}</Text>;
    // Keep adjacent glyphs that use the same local font in one run, so normal
    // words don't gain artificial break points between individual letters.
    const runs: Array<{ font: string; text: string }> = [];
    for (const char of [...part]) {
      const codePoint = char.codePointAt(0) ?? 0;
      const font = codePoint >= 0x0400 && codePoint <= 0x052f ? (useBold ? "NotoCyrillicBold" : "NotoCyrillic")
        : (codePoint >= 0x1c80 && codePoint <= 0x1c8f) || (codePoint >= 0x2de0 && codePoint <= 0x2dff) || (codePoint >= 0xa640 && codePoint <= 0xa69f) ? (useBold ? "NotoCyrillicExtBold" : "NotoCyrillicExt")
          : (codePoint >= 0x0100 && codePoint <= 0x024f) || (codePoint >= 0x1e00 && codePoint <= 0x1eff) ? (useBold ? "NotoLatinExtBold" : "NotoLatinExt") : selectedFont;
      const previous = runs[runs.length - 1];
      if (previous?.font === font) previous.text += char;
      else runs.push({ font, text: char });
    }
    return <Text key={i + ":word"} style={{ fontFamily: selectedFont }}>{runs.map((run, runIndex) => <Text key={runIndex} style={{ fontFamily: run.font }}>{(runIndex ? "\u2060" : "") + run.text}</Text>)}</Text>;
  })}</Text>;
}
function CvSection({ title, children, styles, light = false, sidebar = false }: { title: string; children: React.ReactNode; styles: ReturnType<typeof makeStyles>; light?: boolean; sidebar?: boolean }) {
  const headingStyle = sidebar ? (light ? styles.sideSectionTitleLight : styles.sideSectionTitle) : (light ? styles.sectionTitleLight : styles.sectionTitle);
  return <View style={styles.section} minPresenceAhead={26}><PdfText value={title} style={headingStyle} wrap={false} />{children}</View>;
}
function EntryList({ entries, type, styles, narrow = false }: { entries: Entry[]; type: "work" | "education"; styles: ReturnType<typeof makeStyles>; narrow?: boolean }) {
  return <>{entries.filter(entry => Object.entries(entry).some(([k, v]) => k !== "id" && Boolean(v?.trim()))).map((entry, index) => {
    const textLength = [entry.position, entry.degree, entry.company, entry.institution, entry.location, entry.start, entry.end, entry.description, entry.achievements].join(" ").length;
    // Normal CV entries stay intact. Exceptionally long descriptions may split.
    const keepTogether = textLength < (narrow ? 430 : 680);
    return <View style={styles.item} minPresenceAhead={20} wrap={!keepTogether} key={entry.id || type + index}>
    <View wrap={false} minPresenceAhead={18}>
      <PdfText value={type === "work" ? entry.position || "" : entry.degree || ""} style={styles.itemTitle} bold />
      <PdfText value={[type === "work" ? entry.company : entry.institution, entry.location].filter(Boolean).join(" · ")} style={styles.itemMeta} />
      <PdfText value={[entry.start, entry.end].filter(Boolean).join(" — ")} style={styles.itemDate} wrap={false} />
    </View>
    {!!entry.description && <PdfText value={entry.description} style={styles.body} body />}
    {type === "work" && !!entry.achievements && entry.achievements.split("\n").filter(Boolean).map((line, i) => <PdfText key={"achievement-" + i} value={"• " + line} style={styles.body} body />)}
  </View>})}</>;
}
function Contact({ cv, styles, light = false }: { cv: CV; styles: ReturnType<typeof makeStyles>; light?: boolean }) {
  const textStyle = light ? styles.contactLight : styles.contact;
  const c = t(cv.language);
  return <>
    {[cv.personal.email, cv.personal.phone, cv.personal.location, cv.personal.linkedin, cv.personal.website].filter(Boolean).map((value, i) => <PdfText key={i + value} value={value} style={textStyle} body wrap={value !== cv.personal.phone} />)}
    {cv.personal.dateOfBirth && <><PdfText value={c.dateOfBirth + ":"} style={textStyle} body /><PdfText value={formatBirthDate(cv.personal.dateOfBirth, cv.language)} style={textStyle} body wrap={false} /></>}
  </>;
}
function SkillItems({ cv, styles, light = false }: { cv: CV; styles: ReturnType<typeof makeStyles>; light?: boolean }) {
  const labels = t(cv.language), ids = ["programming", "frameworks", "tools", "hardware", "networking", "other", "soft"];
  const groups = new Map<string, typeof cv.skills>();
  cv.skills.filter(skill => skill.name.trim()).forEach(skill => {
    const category = skill.category || "";
    groups.set(category, [...(groups.get(category) || []), skill]);
  });
  return <>{[...groups.entries()].map(([category, skills]) => <View key={category || "uncategorized"} style={styles.skillGroup}>
    {category && <PdfText value={labels.skillCategories[ids.indexOf(category)] || category} style={light ? styles.skillCategoryLight : styles.skillCategory} bold />}
    {skills.map((skill, i) => <PdfText key={skill.id || i} value={skill.name + (skill.level ? " · " + proficiencyLabel(skill.level, cv.language) : "")} style={light ? styles.skillLight : styles.skill} body />)}
  </View>)}</>;
}
function Side({ cv, styles, photo, light = false, showSections = true }: { cv: CV; styles: ReturnType<typeof makeStyles>; photo: string; light?: boolean; showSections?: boolean }) {
  const c = t(cv.language);
  return <>
    {photo ? <Image src={photo} style={light ? styles.avatarSquare : styles.avatar} /> : <PdfText value={cv.personal.name.split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase() || "CV"} style={styles.initials} />}
    <CvSection title={c.contact} styles={styles} light={light} sidebar><Contact cv={cv} styles={styles} light={light} /></CvSection>
    {showSections && cv.sectionOrder.filter(key => key === "skills" || key === "languages").map(key => key === "skills" && cv.visibility.skills && cv.skills.some(x => x.name.trim()) ? <CvSection key={key} title={c.techSkills} styles={styles} light={light} sidebar><SkillItems cv={cv} styles={styles} light={light} /></CvSection> : key === "languages" && cv.visibility.languages && cv.languages.some(x => x.language) ? <CvSection key={key} title={c.languagesDoc} styles={styles} light={light} sidebar>{cv.languages.filter(x => x.language).map((x, i) => <PdfText key={x.id || i} value={x.language + (x.level ? " · " + proficiencyLabel(x.level, cv.language) : "")} style={light ? styles.contactLight : styles.contact} body />)}</CvSection> : null)}
  </>;
}

export default function CVDocument({ cv, mode = "digital" }: { cv: CV; mode?: "digital" | "print" }) {
  const s = makeStyles(cv, mode), c = t(cv.language), printMode = mode === "print";
  const photo = isSupportedProfilePhotoSource(cv.personal.photo) ? cv.personal.photo : "";
  const on = (key: SectionKey) => cv.visibility[key];
  const sidebarTemplate = cv.template === "modern" || cv.template === "creative";
  // Sidebars have finite page height. Move dense skill/language sections to
  // the main flow up front so they do not create a mostly empty continuation
  // page beside a finished main column.
  const sidebarTextLength = cv.personal.name.length + [cv.personal.email, cv.personal.phone, cv.personal.location, cv.personal.linkedin, cv.personal.website, cv.personal.dateOfBirth].join(" ").length;
  const sidebarLoad = sidebarTextLength + cv.skills.filter(x => x.name.trim()).reduce((n, x) => n + x.name.length + (x.category ? 9 : 0), 0) + cv.languages.reduce((n, x) => n + x.language.length + (x.level ? 10 : 0), 0);
  const moveSidebarSectionsToMain = sidebarLoad > 520;
  const renderSection = (key: SectionKey, includeSidebar: boolean): React.ReactNode => {
    if (!on(key)) return null;
    if (key === "profile" && cv.profile.trim()) return <CvSection title={c.about} styles={s}><PdfText value={cv.profile} style={s.body} body /></CvSection>;
    if (key === "experience" && cv.experience.some(x => Object.entries(x).some(([field, value]) => field !== "id" && value.trim()))) return <CvSection title={c.work} styles={s}><EntryList entries={cv.experience} type="work" styles={s} narrow={sidebarTemplate && !moveSidebarSectionsToMain} /></CvSection>;
    if (key === "education" && cv.education.some(x => Object.entries(x).some(([field, value]) => field !== "id" && value.trim()))) return <CvSection title={c.educationDoc} styles={s}><EntryList entries={cv.education} type="education" styles={s} narrow={sidebarTemplate && !moveSidebarSectionsToMain} /></CvSection>;
    if (key === "skills" && !includeSidebar && cv.skills.some(x => x.name.trim())) return <CvSection title={c.techSkills} styles={s}><SkillItems cv={cv} styles={s} /></CvSection>;
    if (key === "languages" && !includeSidebar && cv.languages.some(x => x.language)) return <CvSection title={c.languagesDoc} styles={s}>{cv.languages.filter(x => x.language).map((x, i) => <PdfText key={x.id || i} value={x.language + (x.level ? " · " + proficiencyLabel(x.level, cv.language) : "")} style={s.body} />)}</CvSection>;
    if (key === "certifications" && cv.certifications.some(x => x.name || x.issuer)) return <CvSection title={c.certifications} styles={s}>{cv.certifications.filter(x => x.name || x.issuer).map((x, i) => (
      <View style={s.item} minPresenceAhead={20} wrap={[x.name, x.issuer, x.location, x.idNumber, x.url].reduce((length, value) => length + (value || "").length, 0) < 430} key={x.id || i}>
        <View wrap={false} minPresenceAhead={18}>
          <PdfText value={x.name || ""} style={s.itemTitle} bold />
          <PdfText value={[x.issuer, x.location].filter(Boolean).join(" · ")} style={s.itemMeta} />
          {!!x.date && <PdfText value={x.date} style={s.itemDate} />}
        </View>
        {!!x.idNumber && <PdfText value={x.idNumber} style={s.body} body />}
        {!!x.url && <PdfText value={x.url} style={s.body} body />}
      </View>
    ))}</CvSection>;
    if (key === "awards" && cv.awards.some(x => x.name || x.organizer)) return <CvSection title={c.awardsDoc} styles={s}>{cv.awards.filter(x => x.name || x.organizer).map((x, i) => (
      <View style={s.item} minPresenceAhead={20} wrap={[x.name, x.organizer, x.location, x.result, x.description].reduce((length, value) => length + (value || "").length, 0) < 430} key={x.id || i}>
        <View wrap={false} minPresenceAhead={18}>
          <PdfText value={x.name || ""} style={s.itemTitle} bold />
          <PdfText value={[x.organizer, x.location, x.result].filter(Boolean).join(" · ")} style={s.itemMeta} />
          {!!x.year && <PdfText value={x.year} style={s.itemDate} />}
        </View>
        {!!x.description && <PdfText value={x.description} style={s.body} body />}
      </View>
    ))}</CvSection>;
    if (key === "drivingLicense" && cv.drivingLicense.length) return <CvSection title={c.drivingDoc} styles={s}><PdfText value={cv.drivingLicense.join(" · ")} style={s.body} body /></CvSection>;
    if (key === "interests" && cv.interests.some(x => x.name)) return <CvSection title={c.interests} styles={s}><PdfText value={cv.interests.filter(x => x.name).map(x => x.name).join(" · ")} style={s.body} body /></CvSection>;
    return null;
  };
  const orderedContent = (sidebar: boolean) => cv.sectionOrder.filter(key => sidebar ? !moveSidebarSectionsToMain && (key === "skills" || key === "languages") : !sidebarTemplate || moveSidebarSectionsToMain || (key !== "skills" && key !== "languages")).map(key => <View key={key}>{renderSection(key, sidebar && !moveSidebarSectionsToMain)}</View>);
  const heading = <><PdfText value={c.pdfDocument.toUpperCase()} style={s.eyebrow} /><PdfText value={cv.personal.name || c.pdfNamePlaceholder} style={s.name} bold /></>;
  const modern = cv.template === "modern", creative = cv.template === "creative", editorial = cv.template === "editorial";
  return <Document title={(cv.personal.name || c.pdfDocument) + " — " + c.pdfDocument} author="xflaup" language={cv.language}>
    <Page size="A4" style={s.page} wrap>
      {sidebarTemplate && <View fixed render={({ pageNumber }) => pageNumber === 1 ? <View style={modern ? s.modernBackdrop : s.creativeBackdrop} /> : null} />}
      {modern && <View style={s.row}><View style={s.side}><Side cv={cv} styles={s} photo={photo} showSections={!moveSidebarSectionsToMain} /></View><View style={s.main}>{heading}{orderedContent(false)}</View></View>}
      {creative && <View style={s.row}><View style={s.creativeSide}><Side cv={cv} styles={s} photo={photo} light={creative && !printMode} showSections={!moveSidebarSectionsToMain} /></View><View style={s.creativeMain}><PdfText value={"01 / " + c.personal.toUpperCase()} style={s.eyebrow} />{heading}{orderedContent(false)}</View></View>}
      {editorial && <View style={s.full}><PdfText value={c.pdfDocument.toUpperCase() + " · " + (cv.personal.location || c.about.toUpperCase())} style={s.eyebrow} /><PdfText value={cv.personal.name || c.pdfNamePlaceholder} style={s.nameEditorial} />{photo && <Image src={photo} style={s.avatar} />}<View style={s.rule} /><Contact cv={cv} styles={s} />{orderedContent(false)}</View>}
      {cv.template === "professional" && <View style={s.full}>{heading}{photo && <Image src={photo} style={s.avatarSquare} />}<Contact cv={cv} styles={s} /><View style={s.rule} />{orderedContent(false)}</View>}
      {printMode && <Text fixed style={s.pageNumber} render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />}
    </Page>
  </Document>;
}
