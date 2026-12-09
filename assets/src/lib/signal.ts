import { batch, createMemo, createRoot, createSignal, untrack } from "solid-js";

export { batch };

export interface AppSignal<T> {
  value: T;
  peek(): T;
}

export interface ReadonlyAppSignal<T> {
  readonly value: T;
  peek(): T;
}

/**
 * Creates a SolidJS-backed reactive signal with a `.value` getter/setter ergonomic API.
 * Reading `.value` inside JSX, `createEffect`, or `computed` tracks automatically in SolidJS.
 */
export function signal<T>(initialValue: T): AppSignal<T> {
  const [get, set] = createSignal<T>(initialValue);
  return {
    get value(): T {
      return get();
    },
    set value(next: T) {
      set(() => next);
    },
    peek(): T {
      return untrack(get);
    },
  };
}

/**
 * Creates a module-safe SolidJS reactive memo (`createMemo` inside `createRoot`)
 * exposed via a `.value` getter.
 */
export function computed<T>(fn: () => T): ReadonlyAppSignal<T> {
  const memo = createRoot(() => createMemo(fn));
  return {
    get value(): T {
      return memo();
    },
    peek(): T {
      return untrack(memo);
    },
  };
}
