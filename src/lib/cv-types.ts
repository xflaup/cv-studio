export const SUPPORTED_LANGUAGES = ["sk", "cs", "en", "de", "fr", "es", "it", "pl", "nl", "pt", "hu", "ro", "uk", "ru"] as const;
export type Language = typeof SUPPORTED_LANGUAGES[number];
export type ApplicationLanguage = Language;
export const isLanguage = (value: unknown): value is Language => typeof value === "string" && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
export type TemplateId = "modern" | "editorial" | "creative" | "professional";
export type SectionKey = "profile" | "experience" | "education" | "skills" | "languages" | "certifications" | "awards" | "drivingLicense" | "interests";
export type FontFamily = "noto" | "system";
export type DensityPreset = "compact" | "balanced" | "spacious" | "custom";
export type DesignSettings = {
  fontFamily: FontFamily;
  bodyFontSize: number;
  nameFontSize: number;
  sectionHeadingSize: number;
  bodyFontWeight: 400 | 500 | 600 | 700;
  lineHeight: number;
  letterSpacing: number;
  density: DensityPreset;
  pageMargin: number;
  sectionSpacing: number;
  entrySpacing: number;
  paragraphSpacing: number;
};
export type Entry = { id: string; [key: string]: string };
export type Skill = { id: string; name: string; category: string; level: string };
export const skillCategoryIds = ["programming", "frameworks", "tools", "hardware", "networking", "other", "soft"] as const;
export const brandPalette = {
  charcoal: "#29252D",
  violet: "#7652A5",
  background: "#F7F5F1",
  surface: "#FFFFFF",
  secondarySurface: "#E9E4EC",
  muted: "#77717D",
  border: "#E5E0E7",
  charcoalSoft: "#49454E",
  mutedLight: "#99939D",
} as const;
export const accentOptions = [
  { name: "Violet", value: brandPalette.violet },
  { name: "Blue", value: "#426B9B" },
  { name: "Teal", value: "#397D78" },
  { name: "Terracotta", value: "#B4654C" },
  { name: "Green", value: "#547B56" },
] as const;
export type CV = {
  personal: { name: string; email: string; phone: string; location: string; linkedin: string; website: string; photo: string; dateOfBirth: string };
  profile: string;
  experience: Entry[];
  education: Entry[];
  skills: Skill[];
  languages: Entry[];
  certifications: Entry[];
  awards: Entry[];
  drivingLicense: string[];
  interests: Entry[];
  visibility: Record<SectionKey, boolean>;
  sectionOrder: SectionKey[];
  design: DesignSettings;
  accent: string;
  template: TemplateId;
  language: Language;
};

export const defaultVisibility: Record<SectionKey, boolean> = {
  profile: true, experience: true, education: true, skills: true, languages: true,
  certifications: true, awards: true, drivingLicense: true, interests: true,
};
export const defaultSectionOrder: SectionKey[] = ["profile", "experience", "education", "skills", "languages", "certifications", "awards", "drivingLicense", "interests"];
export function reorderSections(order: SectionKey[], from: SectionKey, to: SectionKey, template: TemplateId): SectionKey[] {
  const fromIndex = order.indexOf(from), toIndex = order.indexOf(to);
  if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return order;
  const sidebarTemplate = template === "modern" || template === "creative";
  if (sidebarTemplate && ((from === "skills" || from === "languages") !== (to === "skills" || to === "languages"))) return order;
  const next = [...order];
  next.splice(fromIndex, 1); next.splice(toIndex, 0, from);
  return next;
}
export const defaultDesignSettings: DesignSettings = {
  fontFamily: "noto", bodyFontSize: 8.5, nameFontSize: 31, sectionHeadingSize: 8,
  bodyFontWeight: 400, lineHeight: 1.5, letterSpacing: 1.7,
  density: "balanced", pageMargin: 24, sectionSpacing: 24, entrySpacing: 15, paragraphSpacing: 6,
};
export const emptyCV: CV = {
  personal: { name: "", email: "", phone: "", location: "", linkedin: "", website: "", photo: "", dateOfBirth: "" },
  profile: "", experience: [], education: [], skills: [], languages: [], certifications: [], awards: [], drivingLicense: [], interests: [],
  visibility: defaultVisibility, sectionOrder: defaultSectionOrder, design: defaultDesignSettings,
  accent: brandPalette.violet, template: "modern", language: "en",
};

export const newEntry = (values: Record<string, string>): Entry => ({
  id: globalThis.crypto?.randomUUID?.() ?? "entry-" + Date.now() + "-" + Math.random().toString(36).slice(2), ...values,
});
export const newSkill = (): Skill => ({ id: globalThis.crypto?.randomUUID?.() ?? "skill-" + Date.now() + "-" + Math.random().toString(36).slice(2), name: "", category: "", level: "" });

export function formatBirthDate(iso: string, language: Language): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return "";
  const [, year, month, day] = match;
  const y = Number(year), m = Number(month), d = Number(day);
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (m < 1 || m > 12 || d < 1 || d > days[m - 1]) return "";
  if (["sk", "cs", "de", "pl", "hu", "ro", "ru", "uk"].includes(language)) return day + "." + month + "." + year;
  if (language === "en") return day + "/" + month + "/" + year;
  return day + "/" + month + "/" + year;
}
