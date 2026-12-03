import type { CV } from "@/lib/cv-types";
import type { ATSKeyword, ATSKeywordComparison } from "./ats-types";
import { normalizeATSText } from "./ats-utils";

// Small, deliberately transparent offline vocabulary. Extend when product needs
// grow; it is not intended to represent every role or ATS vendor.
export const LOCAL_KEYWORDS: ATSKeyword[] = [
  ...["JavaScript", "TypeScript", "Python", "Java", "C++", "C#", "SQL", "HTML", "CSS", "React", "Next.js", "Node.js", "PostgreSQL", "Git", "Docker", "AWS", "Excel", "Linux", "Figma", "Agile", "Scrum"].map(term => ({ term, group: "technical" as const })),
  ...["leadership", "communication", "teamwork", "problem solving", "project management", "analytical", "collaboration", "customer service", "time management"].map(term => ({ term, group: "professional" as const })),
  ...["finance", "healthcare", "marketing", "education", "sales", "engineering", "design", "information technology"].map(term => ({ term, group: "industry" as const })),
  ...["English", "Slovak", "German", "French", "Spanish", "Czech"].map(term => ({ term, group: "languages" as const })),
];

export function extractKeywords(text: string): ATSKeyword[] {
  const normalized = ` ${normalizeATSText(text)} `;
  return LOCAL_KEYWORDS.filter(({ term }) => normalized.includes(` ${normalizeATSText(term)} `));
}

export function visibleCVText(cv: CV): string {
  const pieces = [cv.personal.name, cv.personal.email, cv.personal.phone, cv.personal.location, cv.personal.linkedin, cv.personal.website, cv.personal.dateOfBirth];
  if (cv.visibility.profile) pieces.push(cv.profile);
  if (cv.visibility.experience) pieces.push(...cv.experience.flatMap(entry => Object.entries(entry).filter(([key]) => key !== "id").map(([, value]) => value)));
  if (cv.visibility.education) pieces.push(...cv.education.flatMap(entry => Object.entries(entry).filter(([key]) => key !== "id").map(([, value]) => value)));
  if (cv.visibility.skills) pieces.push(...cv.skills.flatMap(skill => [skill.name, skill.category]));
  for (const key of ["languages", "certifications", "awards", "interests"] as const) if (cv.visibility[key]) pieces.push(...cv[key].flatMap(entry => Object.entries(entry).filter(([field]) => field !== "id").map(([, value]) => value)));
  if (cv.visibility.drivingLicense) pieces.push(...cv.drivingLicense);
  return pieces.filter(Boolean).join(" ");
}

export function extractCVKeywords(cv: CV): ATSKeyword[] {
  const text = visibleCVText(cv);
  const dictionary = extractKeywords(text);
  const known = new Set(dictionary.map(item => normalizeATSText(item.term)));
  const userSkills = cv.visibility.skills ? cv.skills.map(skill => skill.name.trim()).filter(Boolean) : [];
  return [...dictionary, ...userSkills.filter(term => !known.has(normalizeATSText(term))).map(term => ({ term, group: "technical" as const }))];
}

export function compareKeywordCoverage(cv: CV, jobDescription: string): ATSKeywordComparison {
  const target = extractKeywords(jobDescription);
  const resume = new Set(extractCVKeywords(cv).map(item => normalizeATSText(item.term)));
  return { matched: target.filter(item => resume.has(normalizeATSText(item.term))), missing: target.filter(item => !resume.has(normalizeATSText(item.term))) };
}
