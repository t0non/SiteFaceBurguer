/* Métricas da Face Burguer (painel /admin).
   Cada aparelho recebe um código aleatório (ex.: BB2BA9) guardado só no navegador; não usa cookies nem guarda IP.
   Envia visitas, tempo ativo, rolagem e cliques para /api/track. */
(() => {
  if (navigator.webdriver || /bot|crawl|spider|headless|preview|lighthouse/i.test(navigator.userAgent)) return;
  if (location.pathname.startsWith('/admin')) return;

  const ENDPOINT = '/api/track';
  const SESSION_TIMEOUT = 30 * 60 * 1000;
  const PING_EVERY = 20 * 1000;
  const params = new URLSearchParams(location.search);

  const store = {
    get(key) { try { return localStorage.getItem(key); } catch (e) { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch (e) { /* aba anônima */ } },
  };
  const randomId = (length) => {
    const bytes = new Uint8Array(length);
    (window.crypto || window.msCrypto).getRandomValues(bytes);
    return [...bytes].map((b) => (b % 16).toString(16)).join('').toUpperCase();
  };

  /* ---------- código do visitante (fica no aparelho) ---------- */
  let visitor = store.get('fb_vid');
  if (!/^[0-9A-F]{6}$/.test(visitor || '')) {
    visitor = randomId(6);
    store.set('fb_vid', visitor);
  }
  if (params.get('teste') === '1' || (params.get('utm_source') || '').toLowerCase() === 'teste') store.set('fb_test', '1');
  const isTest = store.get('fb_test') === '1';

  /* ---------- aparelho ---------- */
  const ua = navigator.userAgent;
  const device = /iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua)) ? 'Tablet' : /Mobi|iPhone|Android/i.test(ua) ? 'Celular' : 'Computador';
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet'
    : /Instagram/.test(ua) ? 'Instagram' : /FBAN|FBAV/.test(ua) ? 'Facebook' : /Firefox|FxiOS/.test(ua) ? 'Firefox'
    : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Outro';
  const system = /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Outro';

  /* ---------- de onde veio ---------- */
  const REFERRERS = [
    [/(^|\.)chatgpt\.com$|(^|\.)chat\.openai\.com$/, 'ChatGPT'],
    [/(^|\.)perplexity\.ai$/, 'Perplexity'],
    [/^gemini\.google\.com$/, 'Gemini'],
    [/(^|\.)copilot\.microsoft\.com$/, 'Copilot'],
    [/(^|\.)claude\.ai$/, 'Claude'],
    [/(^|\.)google\.[a-z.]+$/, 'Google'],
    [/(^|\.)bing\.com$/, 'Bing'],
    [/(^|\.)yahoo\.com$/, 'Yahoo'],
    [/(^|\.)duckduckgo\.com$/, 'DuckDuckGo'],
    [/(^|\.)instagram\.com$/, 'Instagram'],
    [/(^|\.)facebook\.com$|(^|\.)fb\.com$/, 'Facebook'],
    [/(^|\.)whatsapp\.com$|^wa\.me$/, 'WhatsApp'],
    [/(^|\.)youtube\.com$/, 'YouTube'],
    [/(^|\.)tiktok\.com$/, 'TikTok'],
    [/(^|\.)linkedin\.com$|^lnkd\.in$/, 'LinkedIn'],
  ];
  const UTM_NAMES = { chatgpt: 'ChatGPT', 'chatgpt.com': 'ChatGPT', openai: 'ChatGPT', perplexity: 'Perplexity', google: 'Google', instagram: 'Instagram', ig: 'Instagram', facebook: 'Facebook', fb: 'Facebook', meta: 'Facebook', whatsapp: 'WhatsApp', wa: 'WhatsApp', tiktok: 'TikTok', youtube: 'YouTube', email: 'E-mail', teste: 'Teste' };
  const PAID = /^(cpc|ppc|paid|paidsocial|paid_social|ads?|anuncio|display|cpm)$/i;
  const utm = {
    us: (params.get('utm_source') || '').trim().toLowerCase().slice(0, 40),
    um: (params.get('utm_medium') || '').trim().toLowerCase().slice(0, 40),
    uc: (params.get('utm_campaign') || '').trim().toLowerCase().slice(0, 80),
    ut: (params.get('utm_term') || params.get('keyword') || '').trim().toLowerCase().slice(0, 80),
  };
  let refHost = '';
  try { refHost = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : ''; } catch (e) { refHost = ''; }
  if (refHost === location.hostname.replace(/^www\./, '')) refHost = '';
  const hasCampaign = Boolean(utm.us || params.has('gclid') || params.has('gbraid') || params.has('wbraid') || params.has('fbclid'));

  function channel() {
    if (params.has('gclid') || params.has('gbraid') || params.has('wbraid')) return 'Google Ads';
    if (utm.us) {
      const name = UTM_NAMES[utm.us] || utm.us.charAt(0).toUpperCase() + utm.us.slice(1);
      return PAID.test(utm.um) ? `${name} Ads` : name;
    }
    if (!refHost) return 'Direto';
    return (REFERRERS.find(([re]) => re.test(refHost)) || [null, refHost])[1];
  }

  /* ---------- visita (sessão): acaba após 30 min parado ou ao chegar por outra campanha ---------- */
  let session;
  try { session = JSON.parse(store.get('fb_session') || 'null'); } catch (e) { session = null; }
  const now = Date.now();
  const isNewSession = !session || now - (session.last || 0) > SESSION_TIMEOUT || (hasCampaign && refHost !== 'wa.me' && session.src !== channel());
  if (isNewSession) session = { id: `${visitor}-${randomId(8)}`, src: channel(), last: now };
  const touch = () => { session.last = Date.now(); store.set('fb_session', JSON.stringify(session)); };
  touch();

  function send(type, data = {}) {
    const body = JSON.stringify({ t: type, vid: visitor, sid: session.id, src: session.src, p: location.pathname, test: isTest || undefined, ...data });
    touch();
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'application/json' }))) return;
    } catch (e) { /* cai no fetch */ }
    fetch(ENDPOINT, { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => {});
  }
  const event = (type, data = {}) => send(type, { uid: `${session.id}-${randomId(8)}`, ...data });
  window.fbTrack = event;
  window.fbVisitor = visitor;

  if (isNewSession) {
    send('start', { ...utm, ref: refHost || undefined, dev: device, br: browser, os: system });
  }

  /* ---------- página vista ---------- */
  const notFound = document.title.startsWith('Página não encontrada');
  const pageId = `${session.id}-${randomId(8)}`;
  send(notFound ? 'nf' : 'pv', { uid: pageId });

  /* ---------- tempo ativo e rolagem ---------- */
  let maxScroll = 0;
  const measureScroll = () => {
    const height = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
    maxScroll = Math.max(maxScroll, Math.min(100, Math.round((window.scrollY / height) * 100)));
  };
  addEventListener('scroll', measureScroll, { passive: true });
  measureScroll();

  let activeSince = document.visibilityState === 'visible' ? Date.now() : null;
  let pending = 0;
  let pingsLeft = 90;
  let sentScroll = -1;
  function flush() {
    if (activeSince) { pending += Date.now() - activeSince; activeSince = document.visibilityState === 'visible' ? Date.now() : null; }
    measureScroll();
    const seconds = Math.min(Math.round(pending / 1000), 60);
    if ((seconds < 1 && maxScroll === sentScroll) || pingsLeft <= 0) return;
    pending = Math.max(0, pending - seconds * 1000);
    pingsLeft -= 1;
    sentScroll = maxScroll;
    send('ping', { sec: seconds, pvid: pageId, scroll: maxScroll });
  }
  setInterval(() => { if (document.visibilityState === 'visible') flush(); }, PING_EVERY);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
    else activeSince = Date.now();
  });
  addEventListener('pagehide', flush);

  /* ---------- cliques ---------- */
  const PLACES = [
    ['.order-drawer, .order-foot, .order-fab', 'Carrinho'],
    ['.floating-whatsapp', 'Botão flutuante'],
    ['.hdr-cta, .hdr-fire-cta', 'Botão do topo'],
    ['.mobile-nav', 'Menu do celular'],
    ['.hdr-nav', 'Menu'],
    ['.home-offer, .offer-bar', 'Faixa de ofertas'],
    ['.home-hero, .cat-hero, .cat-video-hero', 'Topo (vídeo)'],
    ['.how-it-works, .section-fire-cta', 'Como funciona'],
    ['.category-card, .home-categories, .catalog', 'Categorias'],
    ['.product-card', 'Card de produto'],
    ['.promo-tile', 'Banner do catálogo'],
    ['.area-chips', 'Bairro (Onde atendemos)'],
    ['.area-city', 'Cidade (Onde atendemos)'],
    ['.catalog-seo, .contact-faq, .faq', 'Texto e FAQ'],
    ['.contact-page', 'Páginas institucionais'],
    ['.site-footer', 'Rodapé'],
  ];
  const placeOf = (el) => (PLACES.find(([selector]) => el.closest(selector)) || [null, 'Outro'])[1];
  const labelOf = (el) => (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || '').replace(/\s+/g, ' ').trim().replace(/^\d+\s+/, '').slice(0, 60);
  const CATEGORY_LABELS = { hamburgueres: 'Hambúrgueres', 'carnes-e-frios': 'Carnes e Frios', complementos: 'Complementos', molhos: 'Molhos', embalagens: 'Embalagens', descartaveis: 'Descartáveis' };

  function orderItems() {
    let order = {};
    try { order = JSON.parse(localStorage.getItem('faceburguer-pedido') || '{}'); } catch (e) { order = {}; }
    const names = {};
    (window.FACE_PRODUCTS || []).forEach((product) => { names[String(product.image).split('/').pop().replace('.webp', '')] = product.name; });
    return Object.entries(order).filter(([, qty]) => qty > 0).map(([id, qty]) => ({ n: names[id] || id, q: qty })).slice(0, 60);
  }

  document.addEventListener('click', (evt) => {
    const target = evt.target.closest('a, button');
    if (!target) return;
    const href = target.getAttribute('href') || '';
    const where = placeOf(target);
    const label = labelOf(target);
    if (label) event('click', { k: label, meta: { where } });

    if (/wa\.me|whatsapp\.com/.test(href)) { event('wa', { k: where }); return; }
    if (href.startsWith('tel:')) { event('tel', { k: where }); return; }
    const category = /^\/produtos\/([a-z-]+)/.exec(href);
    if (category) { event('cat', { k: CATEGORY_LABELS[category[1]] || category[1] }); return; }
    if (target.matches('#productFilters button')) { event('cat', { k: target.textContent.trim() }); return; }
    if (target.matches('.add-btn')) {
      const name = target.closest('.product-card')?.querySelector('h3')?.textContent.trim();
      if (name) event('add', { k: name });
      return;
    }
    if (target.matches('#orderFab')) { event('cart'); return; }
    if (target.matches('#orderSend') && !target.disabled) {
      const items = orderItems();
      const units = items.reduce((sum, item) => sum + item.q, 0);
      event('order', { n: units, meta: { items } });
    }
  }, { capture: true });

  document.addEventListener('change', (evt) => {
    if (evt.target.matches('.mobile-category select')) event('cat', { k: evt.target.value });
  });

  /* ---------- o que procuram no catálogo ---------- */
  let searchTimer;
  document.addEventListener('input', (evt) => {
    if (!evt.target.matches('#productSearch')) return;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const term = evt.target.value.trim().toLowerCase().replace(/\s+/g, ' ');
      if (term.length >= 3) event('search', { k: term.slice(0, 40) });
    }, 1500);
  });
})();
