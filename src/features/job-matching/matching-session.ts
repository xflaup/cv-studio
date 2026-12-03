export function matchingSessionKey(activeDocumentId: string | undefined): string {
  return activeDocumentId ?? "no-active-document";
}
