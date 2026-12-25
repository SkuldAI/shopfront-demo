/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_ENV?: string;
  readonly VITE_IS_MOBILE?: string;

}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
