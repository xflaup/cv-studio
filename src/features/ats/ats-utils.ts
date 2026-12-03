export function normalizeATSText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#.]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function countWords(value: string): number {
  return value.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}

export function isMeaningfulEntry(entry: Record<string, string>): boolean {
  return Object.entries(entry).some(([key, value]) => key !== "id" && Boolean(value?.trim()));
}

export function hasEmailShape(value: string): boolean {
  const email = value.trim();
  if (email.length > 254 || /\s/.test(email)) return false;
  return /^[^@\s]+@[^@\s]+\.[^@\s.]{2,}$/.test(email);
}

export function hasPhoneShape(value: string): boolean {
  const phone = value.trim();
  const digits = phone.replace(/\D/g, "");
  return /^[+\d\s()./-]+$/.test(phone) && digits.length >= 7 && digits.length <= 15;
}
