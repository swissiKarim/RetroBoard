interface ImportMetaEnv {
  readonly VITE_API_BASE?: string;
  [key: string]: string | undefined;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
