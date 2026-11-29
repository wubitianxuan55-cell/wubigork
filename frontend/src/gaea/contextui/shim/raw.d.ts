// P0: upstream icon.tsx imports the plugin icon as a raw string.
declare module '*?raw' {
  const value: string
  export default value
}
