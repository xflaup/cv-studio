import type { CV } from "@/lib/cv-types";

type HistoryStack = { undo: CV[]; redo: CV[]; group: string; changedAt: number };

export function cloneCVSnapshot(cv: CV): CV {
  return { ...cv, personal: { ...cv.personal }, experience: cv.experience.map(item => ({ ...item })), education: cv.education.map(item => ({ ...item })), skills: cv.skills.map(item => ({ ...item })), languages: cv.languages.map(item => ({ ...item })), certifications: cv.certifications.map(item => ({ ...item })), awards: cv.awards.map(item => ({ ...item })), drivingLicense: [...cv.drivingLicense], interests: cv.interests.map(item => ({ ...item })), visibility: { ...cv.visibility }, sectionOrder: [...cv.sectionOrder], design: { ...cv.design } };
}

export class CVEditHistory {
  private readonly documents = new Map<string, HistoryStack>();
  private readonly limit = 50;

  private stack(documentId: string) {
    let stack = this.documents.get(documentId);
    if (!stack) { stack = { undo: [], redo: [], group: "", changedAt: 0 }; this.documents.set(documentId, stack); }
    return stack;
  }

  getAvailability(documentId: string) {
    const stack = this.documents.get(documentId);
    return { undo: Boolean(stack?.undo.length), redo: Boolean(stack?.redo.length) };
  }

  record(documentId: string, before: CV, group: string, timestamp: number) {
    const stack = this.stack(documentId);
    if (!group || stack.group !== group || timestamp - stack.changedAt > 900) {
      stack.undo.push(cloneCVSnapshot(before));
      if (stack.undo.length > this.limit) stack.undo.shift();
    }
    stack.redo = []; stack.group = group; stack.changedAt = timestamp;
  }

  undo(documentId: string, current: CV): CV | null {
    const stack = this.documents.get(documentId), target = stack?.undo.pop();
    if (!stack || !target) return null;
    stack.redo.push(cloneCVSnapshot(current)); stack.group = ""; stack.changedAt = 0;
    return target;
  }

  redo(documentId: string, current: CV): CV | null {
    const stack = this.documents.get(documentId), target = stack?.redo.pop();
    if (!stack || !target) return null;
    stack.undo.push(cloneCVSnapshot(current)); stack.group = ""; stack.changedAt = 0;
    return target;
  }

  remove(documentId: string) { this.documents.delete(documentId); }
}
