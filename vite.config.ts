import { defineConfig } from 'vite';

// Relative paths, so the build works at a domain root or in a sub-folder such as GitHub Pages.
export default defineConfig({ base: './', build: { target: ['es2020', 'safari15.4', 'chrome108', 'firefox110'] } });
