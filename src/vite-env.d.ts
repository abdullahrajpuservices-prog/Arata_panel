interface ImportMetaEnv {
  readonly VITE_DATA_MODE?: 'supabase' | 'local';
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_LOCAL_DEV_PASSWORD?: string;
  readonly VITE_LOCAL_DEV_MASTER_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
