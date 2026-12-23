import { defineConfig } from 'vite';

// The CSS minifier folds `font-stretch: 72%` into `font`, which browsers then throw away. The file is small enough as it is.
export default defineConfig({ base: './', build: { cssMinify: false } });
