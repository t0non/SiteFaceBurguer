/* Métricas da Face Burguer: sem cookies e sem guardar IP.
   Envia visitas e ações para /api/track, que agrega por dia para o painel /admin. */
(() => {
  if (navigator.webdriver || /bot|crawl|spider|headless|preview/i.test(navigator.userAgent)) return;
  if (location.pathname.startsWith('/admin')) return;

  const ENDPOINT = '/api/track';
  const params = new URLSearchParams(location.search);
  const mobile = matchMedia('(max-width: 767px)').matches;

  /* ---------- de onde a pessoa veio (fica salvo só nesta aba/sessão) ---------- */
  const REFERRERS = [
    [/(^|\.)chatgpt\.com$|(^|\.)chat\.openai\.com$/, 'ChatGPT'],
    [/(^|\.)perplexity\.ai$/, 'Perplexity'],
    [/^gemini\.google\.com$/, 'Gemini'],
    [/(^|\.)copilot\.microsoft\.com$/, 'Copilot'],
    [/(^|\.)claude\.ai$/, 'Claude'],
    [/(^|\.)google\.[a-z.]+$/, 'Google'],
    [/(^|\.)bing\.com$/, 'Bing'],
    [/(^|\.)instagram\.com$/, 'Instagram'],
    [/(^|\.)facebook\.com$|(^|\.)fb\.com$/, 'Facebook'],
    [/(^|\.)whatsapp\.com$|^wa\.me$/, 'WhatsApp'],
    [/(^|\.)youtube\.com$/, 'YouTube'],
    [/(^|\.)tiktok\.com$/, 'TikTok'],
    [/(^|\.)linkedin\.com$|^lnkd\.in$/, 'LinkedIn'],
  ];
  const UTM_NAMES = { chatgpt: 'ChatGPT', 'chatgpt.com': 'ChatGPT', openai: 'ChatGPT', perplexity: 'Perplexity', google: 'Google', instagram: 'Instagram', ig: 'Instagram', facebook: 'Facebook', fb: 'Facebook', meta: 'Facebook', whatsapp: 'WhatsApp', wa: 'WhatsApp', tiktok: 'TikTok', youtube: 'YouTube' };
  const PAID = /^(cpc|ppc|paid|paidsocial|paid_social|ads?|anuncio|display|cpm)$/i;

  function detectSource() {
    const utm = {
      source: (params.get('utm_source') || '').trim().toLowerCase().slice(0, 40),
      medium: (params.get('utm_medium') || '').trim().toLowerCase().slice(0, 40),
      campaign: (params.get('utm_campaign') || '').trim().toLowerCase().slice(0, 60),
    };
    let channel;
    if (params.has('gclid') || params.has('gbraid') || params.has('wbraid')) channel = 'Google Ads';
    else if (utm.source) {
      const name = UTM_NAMES[utm.source] || utm.source.charAt(0).toUpperCase() + utm.source.slice(1);
      channel = PAID.test(utm.medium) ? `${name} Ads` : name;
    } else {
      let host = '';
      try { host = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : ''; } catch (e) { host = ''; }
      if (!host) channel = 'Direto';
      else if (host === location.hostname.replace(/^www\./, '')) channel = 'Direto';
      else channel = (REFERRERS.find(([re]) => re.test(host)) || [null, host])[1];
    }
    return { channel, utm: utm.source ? utm : null };
  }

  let session;
  try { session = JSON.parse(sessionStorage.getItem('fb_session') || 'null'); } catch (e) { session = null; }
  const landing = !session;
  if (!session) {
    session = detectSource();
    try { sessionStorage.setItem('fb_session', JSON.stringify(session)); } catch (e) { /* aba anônima */ }
  }

  function send(type, data = {}) {
    const body = JSON.stringify({ t: type, p: location.pathname, s: session.channel, m: mobile ? 1 : 0, ...data });
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'application/json' }))) return;
    } catch (e) { /* cai no fetch abaixo */ }
    fetch(ENDPOINT, { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => {});
  }
  window.fbTrack = send;

  /* primeira vez que a visita faz algo (funil e conversão contam visitas, não cliques) */
  function first(step) {
    try {
      if (sessionStorage.getItem(`fb_${step}`)) return 0;
      sessionStorage.setItem(`fb_${step}`, '1');
    } catch (e) { /* aba anônima */ }
    return 1;
  }
  const firstContact = () => first('contact');

  /* ---------- visita ---------- */
  const notFound = document.title.startsWith('Página não encontrada');
  send(notFound ? 'nf' : 'pv', { l: landing ? 1 : 0, u: landing ? session.utm : null });

  /* ---------- cliques ---------- */
  const WA_PLACES = [
    ['.floating-whatsapp', 'Botão flutuante'],
    ['.hdr-cta, .hdr-fire-cta', 'Botão do topo'],
    ['.mobile-nav', 'Menu do celular'],
    ['.home-offer, .offer-bar', 'Faixa de ofertas'],
    ['.home-hero, .cat-hero, .cat-video-hero', 'Hero'],
    ['.how-it-works, .section-fire-cta', 'Como funciona'],
    ['.area-chips', 'Bairro (Onde atendemos)'],
    ['.area-city', 'Cidade (Onde atendemos)'],
    ['.promo-tile', 'Banner do catálogo'],
    ['.catalog-seo, .contact-faq, .faq', 'Texto e FAQ'],
    ['.contact-page', 'Páginas institucionais'],
    ['.site-footer', 'Rodapé'],
  ];
  const categoryFromHref = (href) => {
    const match = /^\/produtos\/([a-z-]+)/.exec(href || '');
    return match ? match[1] : null;
  };
  const CATEGORY_LABELS = { hamburgueres: 'Hambúrgueres', 'carnes-e-frios': 'Carnes e Frios', complementos: 'Complementos', molhos: 'Molhos', embalagens: 'Embalagens', descartaveis: 'Descartáveis' };

  document.addEventListener('click', (event) => {
    const target = event.target.closest('a, button');
    if (!target) return;
    const href = target.getAttribute('href') || '';

    if (/wa\.me|whatsapp\.com/.test(href)) {
      const place = (WA_PLACES.find(([selector]) => target.closest(selector)) || [null, 'Outro'])[1];
      send('wa', { k: place, c: firstContact() });
      return;
    }
    const category = categoryFromHref(href);
    if (category) { send('cat', { k: CATEGORY_LABELS[category] || category }); return; }
    if (target.matches('#productFilters button')) { send('cat', { k: target.textContent.trim() }); return; }
    if (target.matches('.add-btn')) {
      const name = target.closest('.product-card')?.querySelector('h3')?.textContent.trim();
      if (name) send('add', { k: name, f: first('add') });
      return;
    }
    if (target.matches('#orderFab')) { send('cart', { f: first('cart') }); return; }
    if (target.matches('#orderSend') && !target.disabled) {
      const units = Number(document.querySelector('#orderFabCount')?.textContent) || 0;
      send('order', { n: units, c: firstContact(), f: first('order') });
    }
  }, { capture: true });

  document.addEventListener('change', (event) => {
    if (event.target.matches('.mobile-category select')) send('cat', { k: event.target.value });
  });

  /* ---------- o que procuram no catálogo ---------- */
  let searchTimer;
  document.addEventListener('input', (event) => {
    if (!event.target.matches('#productSearch')) return;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const term = event.target.value.trim().toLowerCase().replace(/\s+/g, ' ');
      if (term.length >= 3) send('search', { k: term.slice(0, 40) });
    }, 1500);
  });
})();
