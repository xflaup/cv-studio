import type { CV } from "@/lib/cv-types";
import type { ATSAnalysisResult, ATSFinding, ATSRuleId, ATSSectionReference } from "./ats-types";
import { ATS_RULES } from "./ats-rules";
import { countWords, hasEmailShape, hasPhoneShape, isMeaningfulEntry, normalizeATSText } from "./ats-utils";
import { extractCVKeywords, visibleCVText } from "./ats-keywords";
import { scoreFindings } from "./ats-score";

export function analyzeCV(cv: CV): ATSAnalysisResult {
  const findings: ATSFinding[] = [];
  const add = (ruleId: ATSRuleId, sectionRef?: ATSSectionReference, fieldRef?: string) => {
    const rule = ATS_RULES[ruleId];
    const count = findings.filter(item => item.ruleId === ruleId).length;
    findings.push({ id: `${ruleId}:${fieldRef ?? sectionRef ?? "cv"}:${count}`, ruleId, category: rule.category, severity: rule.severity, penalty: rule.penalty, ...(sectionRef ? { sectionRef } : {}), ...(fieldRef ? { fieldRef } : {}) });
  };
  const personal = cv.personal;
  if (!personal.name.trim()) add("name_missing", "personal", "name");
  const emailOkay = Boolean(personal.email.trim() && hasEmailShape(personal.email));
  const phoneOkay = Boolean(personal.phone.trim() && hasPhoneShape(personal.phone));
  if (![personal.email, personal.phone, personal.linkedin, personal.website].some(value => value.trim())) add("contact_missing", "personal");
  if (personal.email.trim() && !emailOkay) add("email_invalid", "personal", "email");
  if (personal.phone.trim() && !phoneOkay) add("phone_invalid", "personal", "phone");
  if (Number(emailOkay) + Number(phoneOkay) < 2 && (emailOkay || phoneOkay)) add("contact_incomplete", "personal");
  if (cv.visibility.experience && cv.experience.length === 0) add("work_optional", "experience");
  if (cv.visibility.education && cv.education.length === 0) add("education_optional", "education");

  const profile = cv.visibility.profile ? cv.profile.trim() : "";
  if (cv.visibility.profile && !profile) add("profile_missing", "profile");
  else if (profile) {
    const words = countWords(profile), normalized = normalizeATSText(profile);
    const generic = ["hardworking", "hard worker", "team player", "detail oriented", "motivated individual", "fast learner", "pracovity", "tímový hráč", "flexibilný", "zodpovedný"].some(term => normalized.includes(normalizeATSText(term)));
    if (generic) add("profile_generic", "profile"); else if (words < 12) add("profile_short", "profile");
  }

  const activeExperience = cv.visibility.experience ? cv.experience.filter(entry => isMeaningfulEntry(entry)) : [];
  for (const entry of activeExperience) {
    const desc = [entry.description, entry.achievements].filter(Boolean).join(" ").trim();
    if (!desc) add("work_description_missing", "experience", entry.id);
    else {
      const position = normalizeATSText(entry.position ?? ""), company = normalizeATSText(entry.company ?? "");
      const titleOnly = normalizeATSText(desc) === position || normalizeATSText(desc) === company;
      if (!titleOnly && countWords(desc) < 8) add("work_description_short", "experience", entry.id);
      if (countWords(desc) > 160) add("paragraph_too_long", "experience", entry.id);
    }
    if (!(entry.start || entry.end)) add("dates_missing", "experience", entry.id);
  }
  const activeEducation = cv.visibility.education ? cv.education.filter(entry => isMeaningfulEntry(entry)) : [];
  for (const entry of activeEducation) {
    if (!(entry.institution?.trim() && entry.degree?.trim())) add("education_incomplete", "education", entry.id);
    if (!(entry.start || entry.end)) add("dates_missing", "education", entry.id);
  }
  if (cv.visibility.skills && !cv.skills.some(skill => skill.name.trim())) add("skills_missing", "skills");
  if (cv.visibility.certifications) for (const entry of cv.certifications.filter(isMeaningfulEntry)) if (!(entry.name?.trim() && entry.issuer?.trim())) add("certificate_incomplete", "certifications", entry.id);
  if (cv.visibility.languages) for (const entry of cv.languages.filter(isMeaningfulEntry)) if (!(entry.language?.trim() && entry.level?.trim())) add("language_incomplete", "languages", entry.id);

  const allText = visibleCVText(cv);
  const descriptions = activeExperience.map(entry => [entry.description, entry.achievements].filter(Boolean).join(" ").trim()).filter(Boolean);
  if (descriptions.length && !descriptions.some(value => /\d|%|\$|€/.test(value))) add("no_measurable_achievement", "experience");
  const duplicates = new Set<string>();
  descriptions.forEach((value, index) => { const normalized = normalizeATSText(value); if (normalized.length >= 30 && descriptions.slice(0, index).some(previous => normalizeATSText(previous) === normalized)) duplicates.add(normalized); });
  if (duplicates.size) add("duplicate_content", "experience");
  if (/\S{46,}/u.test(allText)) add("long_unbroken_string", "personal");
  if (/(?:[★☆✓✔➤◆●■▶►✦✧]{2,}|[\u{1F300}-\u{1FAFF}])/u.test(allText)) add("special_symbols");
  if (cv.template === "modern" || cv.template === "creative") add("multicolumn_layout");
  if (personal.photo) add("photo_used", "personal", "photo");
  if (cv.design.bodyFontSize < 8) add("small_body_text");

  const keywords = extractCVKeywords(cv);
  if (keywords.length < 3 && allText.trim()) add("keywords_sparse");
  const wordCount = countWords(allText);
  if (wordCount > 0 && wordCount < 100) add("cv_short");
  if (wordCount > 1600) add("cv_long_context");

  const scored = scoreFindings(findings);
  return {
    score: scored.score, categories: scored.categories, findings,
    summary: { critical: findings.filter(item => item.severity === "critical").length, warnings: findings.filter(item => item.severity === "warning").length, suggestions: findings.filter(item => item.severity === "suggestion").length },
    keywords, wordCount, rulesVersion: 1,
  };
}
