import { defineConfig } from 'vite';

// base './' = relative asset URLs, so the build works on GitHub Pages under
// https://<user>.github.io/<repo>/ (or any sub-folder) without knowing the repo name.
export default defineConfig({
  base: './',
  server: { port: 5199 },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
});
