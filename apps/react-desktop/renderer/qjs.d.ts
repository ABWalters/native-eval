declare module "qjs:std" {
  export const out: { puts(text: string): void; flush(): void };
  export const err: { puts(text: string): void; flush(): void };
  export function getenv(name: string): string | undefined;
  export function exit(code: number): never;
}

declare module "qjs:os" {
  export const setTimeout: (callback: () => void, ms?: number) => unknown;
  export const clearTimeout: (timer: unknown) => void;
  export function setReadHandler(fd: number, handler: (() => void) | null): void;
  export function now(): number;
  export function read(fd: number, buffer: ArrayBufferLike, offset: number, size: number): number;
}

declare module "#app" {
  import type { ComponentType } from "react";
  const App: ComponentType;
  export default App;
}
