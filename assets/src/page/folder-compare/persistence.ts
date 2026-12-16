import type { PaneSource } from "./diff";

export type { PaneSource };

export interface BreadcrumbNode {
  id: string;
  name: string;
}

export const FOLDER_COMPARE_STATE_KEY = "uploaderplus:folder-compare-state:v1";

export interface PersistedCompareState {
  leftSource: PaneSource;
  leftStack: BreadcrumbNode[];
  rightSource: PaneSource;
  rightStack: BreadcrumbNode[];
  lockstep: boolean;
}

export const sourceToValue = (src: PaneSource): string =>
  src.kind === "local" ? "local" : `cloud:${src.hostname}:${src.title}`;

export const sanitizeStack = (raw: unknown): BreadcrumbNode[] => {
  if (!Array.isArray(raw) || raw.length === 0) {
    return [{ id: "", name: "Root" }];
  }
  const normalized: BreadcrumbNode[] = raw
    .filter((item): item is Record<string, any> => Boolean(item && typeof item === "object"))
    .map((item, idx) => ({
      id: typeof item.id === "string" ? item.id : "",
      name:
        typeof item.name === "string" && item.name.trim()
          ? item.name
          : idx === 0
            ? "Root"
            : "Folder",
    }));
  if (normalized.length === 0) {
    return [{ id: "", name: "Root" }];
  }
  if (normalized[0].id !== "") {
    return [{ id: "", name: "Root" }, ...normalized];
  }
  return normalized;
};

export const sanitizeSource = (raw: unknown): PaneSource | null => {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, any>;
  if (obj.kind === "local") return { kind: "local" };
  if (
    obj.kind === "cloud" &&
    typeof obj.hostname === "string" &&
    obj.hostname.trim() !== "" &&
    typeof obj.title === "string" &&
    obj.title.trim() !== ""
  ) {
    return {
      kind: "cloud",
      hostname: obj.hostname,
      title: obj.title,
      ...(typeof obj.s3ProviderName === "string" && obj.s3ProviderName
        ? { s3ProviderName: obj.s3ProviderName }
        : {}),
    };
  }
  return null;
};

export const loadPersistedState = (): PersistedCompareState | null => {
  try {
    if (typeof window === "undefined" || typeof window.localStorage === "undefined") {
      return null;
    }
    const raw = window.localStorage.getItem(FOLDER_COMPARE_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedCompareState>;
    const leftSource = sanitizeSource(parsed.leftSource);
    const rightSource = sanitizeSource(parsed.rightSource);
    if (!leftSource || !rightSource) return null;
    return {
      leftSource,
      leftStack: sanitizeStack(parsed.leftStack),
      rightSource,
      rightStack: sanitizeStack(parsed.rightStack),
      lockstep: typeof parsed.lockstep === "boolean" ? parsed.lockstep : true,
    };
  } catch {
    return null;
  }
};

export const savePersistedState = (state: PersistedCompareState): void => {
  try {
    if (typeof window === "undefined" || typeof window.localStorage === "undefined") {
      return;
    }
    window.localStorage.setItem(FOLDER_COMPARE_STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
};
