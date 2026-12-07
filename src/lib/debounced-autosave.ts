export type DebouncedAutosave<T> = {
  schedule(value: T): void;
  flush(): void;
  cancel(): void;
  hasPending(): boolean;
};

export function createDebouncedAutosave<T>(delayMs: number, write: (value: T) => void): DebouncedAutosave<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: T;
  let hasValue = false;
  const flush = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    if (!hasValue) return;
    const value = pending;
    hasValue = false;
    write(value);
  };
  return {
    schedule(value) {
      pending = value;
      hasValue = true;
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(flush, delayMs);
    },
    flush,
    cancel() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      hasValue = false;
    },
    hasPending: () => hasValue,
  };
}
