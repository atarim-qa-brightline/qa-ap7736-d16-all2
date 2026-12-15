const ABSOLUTE = /^(?:[a-z][a-z0-9+.-]*:|\/\/|\/|#|\?)/i;
const WORDPRESS_FILES = /^\/(?:wp-content|wp-includes|wp-admin|wp-json)(?:\/|$)/;

export function rootOf(path) {
  return '../'.repeat(path.split('/').filter(Boolean).length);
}

export function withRoot(html, root) {
  return html.split('%%ROOT%%').join(root);
}

export function relative(html, root) {
  return html.replace(/(\s(?:href|src|action|poster)=)(["'])(.*?)\2/gi, (match, attribute, quote, url) => {
    if (url === '' || ABSOLUTE.test(url) || url.startsWith('%%ROOT%%')) {
      return match;
    }

    const next = root + (url.startsWith('./') ? url.slice(2) : url);

    return attribute + quote + (next === '' || next.startsWith('#') ? './' + next : next) + quote;
  });
}

export function sitePath(link, base) {
  let url;
  let home;

  try {
    url = new URL(link);
    home = new URL(base);
  } catch {
    return null;
  }

  const prefix = home.pathname.replace(/\/*$/, '/');
  const path = url.pathname.replace(/\/*$/, '/');

  if (url.host !== home.host || url.search !== '' || !path.startsWith(prefix)) {
    return null;
  }

  return '/' + path.slice(prefix.length).replace(/^\/+|\/+$/g, '');
}

export function fromRoot(path) {
  const trimmed = path.replace(/^\/+|\/+$/g, '');

  return trimmed === '' ? './' : trimmed + '/';
}

export function wordpressLinks(html, base, paths) {
  return html.replace(/(\shref=)(["'])(.*?)\2/gi, (match, attribute, quote, href) => {
    const [link, fragment] = href.replace(/&amp;/g, '&').split('#', 2);
    const path = sitePath(link, base);

    if (path === null || WORDPRESS_FILES.test(path)) {
      return match;
    }

    return attribute + quote + fromRoot(paths[path] ?? path) + (fragment === undefined ? '' : '#' + fragment) + quote;
  });
}
