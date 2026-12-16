/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 'demo' for a static build with no server PC behind it (vite build --mode demo). */
  readonly VITE_AUTH?: 'demo';
}
