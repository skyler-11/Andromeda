/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Optional app short name; prefixes browser storage keys such as the theme preference. */
  readonly VITE_APP_SHORT_NAME?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
