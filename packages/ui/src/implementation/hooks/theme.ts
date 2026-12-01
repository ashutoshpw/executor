import { useSyncExternalStore } from "react";

export type ThemePreference = "light" | "dark" | "system";

export const themeStorageKey = "executor:theme";
const changeEvent = "executor:theme-change";

const parse = (value: string | null): ThemePreference =>
  value === "light" || value === "dark" ? value : "system";

export const themeScript = `(() => {
  const root = document.documentElement;
  const media = matchMedia("(prefers-color-scheme: dark)");
  const apply = () => {
    let preference = "system";
    try {
      preference = localStorage.getItem(${JSON.stringify(themeStorageKey)}) || "system";
    } catch {
      // Blocked storage: use the choice kept in memory for this page.
      preference = window.__executorTheme || "system";
    }
    const dark = preference === "dark" || (preference !== "light" && media.matches);
    root.classList.toggle("dark", dark);
    root.classList.toggle("light", !dark);
    root.style.colorScheme = dark ? "dark" : "light";
    root.dataset.themePreference = preference === "dark" || preference === "light" ? preference : "system";
  };
  apply();
  media.addEventListener("change", apply);
  addEventListener(${JSON.stringify(changeEvent)}, apply);
  // A choice made in another tab.
  addEventListener("storage", (event) => {
    if (event.key === null || event.key === ${JSON.stringify(themeStorageKey)}) apply();
  });
})();`;

const keepInMemory = (preference: ThemePreference) => {
  Object.assign(window, { __executorTheme: preference });
};
const readMemory = (): ThemePreference => parse(Reflect.get(window, "__executorTheme") ?? null);

const read = (): ThemePreference => {
  try {
    return parse(localStorage.getItem(themeStorageKey));
  } catch {
    return readMemory();
  }
};

const subscribe = (notify: () => void) => {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === themeStorageKey) notify();
  };
  addEventListener("storage", onStorage);
  addEventListener(changeEvent, notify);
  return () => {
    removeEventListener("storage", onStorage);
    removeEventListener(changeEvent, notify);
  };
};

const write = (preference: ThemePreference) => {
  try {
    if (preference === "system") localStorage.removeItem(themeStorageKey);
    else localStorage.setItem(themeStorageKey, preference);
  } catch {
    keepInMemory(preference);
  }

  dispatchEvent(new Event(changeEvent));
};

export function useTheme(): readonly [ThemePreference, (preference: ThemePreference) => void] {
  const preference = useSyncExternalStore(subscribe, read, () => "system" as const);
  return [preference, write];
}
