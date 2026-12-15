import data from '../data/website.json';
import { sitePath, wordpressLinks } from './links.js';

interface LocalPage {
  path: string;
  title: string;
  description: string;
  css: string;
  header: string;
  main: string;
  footer: string;
}

interface Website {
  brand: string;
  site_url: string | null;
  base_path: string;
  favicon: string | null;
  font_stylesheet: string | null;
  fonts: boolean;
  form_script: string | null;
  source: 'local' | 'wordpress';
  refresh: boolean;
  header: string;
  footer: string;
  not_found: { header: string; main: string; footer: string };
  pages: LocalPage[];
  page_css: Record<string, string>;
  wordpress: { url: string; home_id: number | null; home_path: string; pages: Record<string, string> } | null;
}

interface WordpressPage {
  id: number;
  link: string;
  modified_gmt: string;
  title: { rendered: string };
  excerpt: { rendered: string };
  content: { rendered: string };
}

export interface PageView {
  path: string;
  title: string;
  description: string;
  css: string;
  header: string;
  main: string;
  footer: string;
  wpId: number | null;
  modified: string | null;
}

const FIELDS = 'id,link,modified_gmt,title,excerpt,content';
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…' };

export const website = data as Website;

export const wordpressUrl = (import.meta.env.WP_URL as string | undefined) || website.wordpress?.url || '';

export function documentTitle(view: PageView): string {
  return view.path === '/' ? website.brand : view.title + ' | ' + website.brand;
}

export function liveUrl(path: string): string | null {
  if (website.site_url === null) {
    return null;
  }

  const trimmed = path.replace(/^\/+|\/+$/g, '');

  return website.site_url.replace(/\/+$/, '') + '/' + (trimmed === '' ? '' : trimmed + '/');
}

export function slugOf(path: string): string | undefined {
  const trimmed = path.replace(/^\/+|\/+$/g, '');

  return trimmed === '' ? undefined : trimmed;
}

export function notFoundView(): PageView {
  return { path: '/404', title: 'Page not found', description: '', css: '', ...website.not_found, wpId: null, modified: null };
}

export function localViews(): PageView[] {
  return website.pages.map((page) => ({ ...page, wpId: null, modified: null }));
}

export async function wordpressViews(): Promise<PageView[]> {
  const known = website.wordpress?.pages ?? {};
  const pages = (await allWordpressPages()).sort((a, b) => Number(!(String(a.id) in known)) - Number(!(String(b.id) in known)));
  const paths = pathMap(pages);
  const seen = new Set<string>();
  const views: PageView[] = [];

  for (const page of pages) {
    const view = wordpressView(page, paths);

    if (view !== null && !seen.has(view.path)) {
      seen.add(view.path);
      views.push(view);
    }
  }

  return views;
}

export async function wordpressViewAt(path: string): Promise<PageView | null> {
  const known = Object.entries(website.wordpress?.pages ?? {}).find(([, shown]) => shown === path)?.[0];
  const paths = { ...knownPaths() };

  if (known !== undefined) {
    const response = await wordpress('pages/' + known, { _fields: FIELDS });

    return response.ok ? wordpressView((await response.json()) as WordpressPage, paths) : null;
  }

  const slug = (path === '/' ? website.wordpress?.home_path ?? '' : path).split('/').filter(Boolean).pop();

  if (slug === undefined) {
    return null;
  }

  const response = await wordpress('pages', { slug, _fields: FIELDS });
  const found = response.ok ? ((await response.json()) as WordpressPage[]) : [];
  const views = found.map((page) => wordpressView(page, paths)).filter((view): view is PageView => view !== null && view.path === path);

  return views[0] ?? null;
}

export function knownPaths(): Record<string, string> {
  const wordpress = website.wordpress;

  return wordpress === null ? {} : { [wordpress.home_path]: '/', '/': '/' };
}

function pathMap(pages: WordpressPage[]): Record<string, string> {
  const paths = knownPaths();

  for (const page of pages) {
    const path = sitePath(page.link, website.wordpress?.url ?? '');

    if (path !== null) {
      paths[path] = shownPath(page, path);
    }
  }

  return paths;
}

function shownPath(page: WordpressPage, path: string): string {
  return website.wordpress?.pages[String(page.id)] ?? path;
}

function wordpressView(page: WordpressPage, paths: Record<string, string>): PageView | null {
  const path = sitePath(page.link, website.wordpress?.url ?? '');

  if (path === null) {
    return null;
  }

  return {
    path: shownPath(page, path),
    title: text(page.title.rendered),
    description: text(page.excerpt.rendered).replace(/\s*\[…\]$/, '').slice(0, 300),
    css: website.page_css[shownPath(page, path)] ?? '',
    header: website.header,
    main: wordpressLinks(page.content.rendered, website.wordpress?.url ?? '', paths),
    footer: website.footer,
    wpId: page.id,
    modified: page.modified_gmt,
  };
}

async function allWordpressPages(): Promise<WordpressPage[]> {
  const pages: WordpressPage[] = [];

  for (let number = 1; ; number++) {
    const response = await wordpress('pages', { per_page: '100', page: String(number), _fields: FIELDS });

    if (!response.ok) {
      throw new Error('WordPress at ' + wordpressUrl + ' would not list its pages: HTTP ' + response.status);
    }

    pages.push(...((await response.json()) as WordpressPage[]));

    if (number >= Number(response.headers.get('X-WP-TotalPages') ?? '1')) {
      return pages;
    }
  }
}

async function wordpress(route: string, query: Record<string, string>): Promise<Response> {
  const search = new URLSearchParams(query).toString();
  const base = wordpressUrl.replace(/\/+$/, '');
  const pretty = await fetchWithRetries(base + '/wp-json/wp/v2/' + route + '?' + search);

  return pretty.status === 404 && route === 'pages'
    ? fetchWithRetries(base + '/?rest_route=/wp/v2/' + route + '&' + search)
    : pretty;
}

async function fetchWithRetries(url: string): Promise<Response> {
  let failure: unknown = null;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, { headers: { Accept: 'application/json' } });

      if (response.status < 500) {
        return response;
      }

      failure = new Error('HTTP ' + response.status + ' from ' + url);
    } catch (error) {
      failure = error;
    }

    await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
  }

  throw failure;
}

function text(html: string): string {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (_, code: string) => String.fromCodePoint(code[0].toLowerCase() === 'x' ? parseInt(code.slice(1), 16) : Number(code)))
    .replace(/&([a-z]+);/gi, (entity, name: string) => ENTITIES[name.toLowerCase()] ?? entity)
    .replace(/\s+/g, ' ')
    .trim();
}
