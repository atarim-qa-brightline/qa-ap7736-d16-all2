const settings = JSON.parse(document.getElementById('atarim-refresh').textContent);
const main = document.getElementById('main');

fetch(settings.api.replace(/\/+$/, '') + '/wp-json/wp/v2/pages/' + main.dataset.wpId + '?_fields=content,modified_gmt', { headers: { Accept: 'application/json' } })
  .then((reply) => (reply.ok ? reply.json() : null))
  .then((page) => {
    if (!page || !page.content || !page.modified_gmt || page.modified_gmt <= (main.dataset.modified || '')) {
      return;
    }

    main.innerHTML = relative(wordpressLinks(page.content.rendered, settings.base, settings.paths), settings.root);

    if (window.atarimForms) {
      window.atarimForms();
    }
  })
  .catch(() => {});
