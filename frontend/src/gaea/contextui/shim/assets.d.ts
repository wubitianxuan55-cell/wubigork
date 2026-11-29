// P0: vendor CSS imports resolve as side-effect modules.
declare module '*.css' {
  const css: string
  export default css
}

// P0: the Wails runtime global, normally declared by gaea's vite-env.d.ts
// (that file is outside this project's include set).
declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    runtime: any
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    go?: any
  }
}

export {}
