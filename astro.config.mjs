import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';

const site = "https://atarim-qa-brightline.github.io/qa-ap7736-d16-all2/";

export default defineConfig({
  site: site || undefined,
  publicDir: './static',
  outDir: process.env.ATARIM_OUT_DIR || './dist',
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: site ? [sitemap()] : [],
});
