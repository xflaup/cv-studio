export const MAX_PROFILE_PHOTO_CHARS = 4_200_000;
export const MAX_UPLOAD_PHOTO_BYTES = 12 * 1024 * 1024;
export const MAX_DECODED_PHOTO_PIXELS = 16_000_000;
export const MAX_DECODED_PHOTO_DIMENSION = 10_000;

export type PhotoValidationCode = "unsupported-type" | "file-too-large" | "dimensions-too-large";
export class PhotoValidationError extends Error {
  constructor(readonly code: PhotoValidationCode) { super(code); this.name = "PhotoValidationError"; }
}

export function isSupportedProfilePhotoSource(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= MAX_PROFILE_PHOTO_CHARS &&
    /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/u.test(value);
}

export function validatePhotoUpload(type: string, size: number): void {
  if (!["image/jpeg", "image/png", "image/webp"].includes(type)) throw new PhotoValidationError("unsupported-type");
  if (!Number.isFinite(size) || size < 0 || size > MAX_UPLOAD_PHOTO_BYTES) throw new PhotoValidationError("file-too-large");
}

export function validateDecodedPhotoDimensions(width: number, height: number): void {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1 ||
    width > MAX_DECODED_PHOTO_DIMENSION || height > MAX_DECODED_PHOTO_DIMENSION || width * height > MAX_DECODED_PHOTO_PIXELS) {
    throw new PhotoValidationError("dimensions-too-large");
  }
}
