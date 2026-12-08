/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Optional app short name; prefixes browser storage keys such as the theme preference. */
  readonly VITE_APP_SHORT_NAME?: string
}

/** The app's CHANGELOG.md text, from the app-changelog plugin in vite.config.ts. */
declare module 'virtual:app-changelog' {
  const changelog: string
  export default changelog
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
