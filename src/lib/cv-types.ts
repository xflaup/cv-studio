export type Language = "en" | "sk";
export type TemplateId = "modern" | "editorial" | "creative" | "professional";
export type SectionKey = "profile" | "experience" | "education" | "skills" | "languages" | "certifications" | "awards" | "drivingLicense" | "interests";
export type Entry = { id: string; [key: string]: string };
export type Skill = { id: string; name: string; category: string; level: string };
export const skillCategoryIds = ["programming", "frameworks", "tools", "hardware", "networking", "other", "soft"] as const;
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
  accent: string;
  template: TemplateId;
  language: Language;
};

export const defaultVisibility: Record<SectionKey, boolean> = {
  profile: true, experience: true, education: true, skills: true, languages: true,
  certifications: true, awards: true, drivingLicense: true, interests: true,
};
export const emptyCV: CV = {
  personal: { name: "", email: "", phone: "", location: "", linkedin: "", website: "", photo: "", dateOfBirth: "" },
  profile: "", experience: [], education: [], skills: [], languages: [], certifications: [], awards: [], drivingLicense: [], interests: [],
  visibility: defaultVisibility, accent: "#7656a6", template: "modern", language: "en",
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
  return language === "sk" ? day + "." + month + "." + year : day + "/" + month + "/" + year;
}
