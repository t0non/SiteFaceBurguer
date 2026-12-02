const menuButton = document.querySelector('.menu-toggle');
const mobileNav = document.querySelector('.mobile-nav');

menuButton.addEventListener('click', () => {
  const expanded = menuButton.getAttribute('aria-expanded') === 'true';
  menuButton.setAttribute('aria-expanded', String(!expanded));
  menuButton.setAttribute('aria-label', expanded ? 'Abrir menu' : 'Fechar menu');
  mobileNav.classList.toggle('open', !expanded);
});

mobileNav.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', () => {
    mobileNav.classList.remove('open');
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-label', 'Abrir menu');
  });
});

document.querySelectorAll('.faq details').forEach((item) => {
  item.addEventListener('toggle', () => {
    if (item.open) {
      document.querySelectorAll('.faq details').forEach((other) => {
        if (other !== item) other.open = false;
      });
    }
  });
});

const products = window.FACE_PRODUCTS || [];
// root-relative image paths so pages inside /produtos/ load them too
products.forEach((product) => { if (!product.image.startsWith('/')) product.image = `/${product.image}`; });
const normalize = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const slugify = (text) => normalize(text).replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
const categoryNames = [...new Set(products.map((product) => product.category))];
const WHATSAPP = '5531972627534';
const img = (slug) => `/assets/products/${slug}.webp`;
const escapeHtml = (text) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* Banner at the top of the products page, one per category */
const CATEGORY_HERO = {
  Todos: {
    eyebrow: 'Catálogo Face Burguer',
    title: 'Tudo para o seu delivery em um só fornecedor',
    text: 'Hambúrgueres, frios, molhos, embalagens e descartáveis das marcas que o seu cliente já conhece. Monte a lista e envie o pedido pelo WhatsApp.',
    images: ['hamburguer-mister-meat-150', 'cheddar-fatiado-opera', 'catchup-galao-cepera', 'batata-mccain-7mm'],
  },
  'Hambúrgueres': {
    eyebrow: 'Direto para a chapa',
    title: 'Hambúrgueres de boi, picanha e frango',
    text: 'Mister Meat, Mar&Mar, Rezende, Faroeste e mais, em caixas para o volume da sua hamburgueria.',
    images: ['hamburguer-mister-meat-150', 'hamburguer-picanha-90', 'hamburguer-boi-rezende-36'],
  },
  'Carnes e Frios': {
    eyebrow: 'Sabor que turbina o lanche',
    title: 'Bacon, calabresa, frango e queijos',
    text: 'Bacon em cubo e fatiado, calabresa, frango desfiado, salsicha, presunto, cheddar e mussarela para o seu cardápio.',
    images: ['bacon-cubo-adorar', 'cheddar-fatiado-opera', 'frango-desfiado-pif-paf'],
  },
  Complementos: {
    eyebrow: 'Para completar o pedido',
    title: 'Batatas, pães, mercearia e bebidas',
    text: 'Batata palha e pré-frita, pão de hambúrguer e hot dog, milho, farinha, ovos e refrigerante.',
    images: ['batata-mccain-7mm', 'pao-hamburguer-edubom-750', 'milho-quero'],
  },
  Molhos: {
    eyebrow: 'Das marcas que o cliente conhece',
    title: 'Molhos, galões e sachês',
    text: 'Catchup, maionese, mostarda, barbecue e molhos especiais, em galão para a cozinha e sachê para o delivery.',
    images: ['catchup-galao-predilecta', 'maionese-mareia-bag', 'mostarda-galao-mareia'],
  },
  'Materiais de Embalagem': {
    eyebrow: 'Seu lanche chega bonito',
    title: 'Embalagens para delivery',
    text: 'Hamburgueiras, caixas de pizza, marmitex, sacolas e sacos para lanche em vários tamanhos.',
    images: ['hamburgueira', 'embalagem-pizza', 'saco-lanche-estampado'],
  },
  'Descartáveis': {
    eyebrow: 'Para o dia a dia da cozinha',
    title: 'Copos, talheres, guardanapos e luvas',
    text: 'Tudo o que o salão e o delivery usam todo dia, em fardos e pacotes.',
    images: ['copo-300', 'guardanapo-mesa', 'colher-garfo'],
  },
};

/* Highlight tiles placed inside the grid */
const PROMOS = [
  {
    theme: 'blue',
    eyebrow: 'Combo hamburgueria',
    title: 'Pão, carne, queijo e bacon num pedido só',
    text: 'Junte tudo na sua lista e envie de uma vez pelo WhatsApp.',
    images: ['pao-hamburguer-edubom-750', 'hamburguer-mister-meat-150', 'cheddar-fatiado-opera', 'bacon-cubo-adorar'],
    cta: 'Ver hambúrgueres',
    category: 'Hambúrgueres',
  },
  {
    theme: 'red',
    eyebrow: 'Molhos em galão',
    title: 'Galões de 3 kg para a cozinha não parar',
    text: 'Catchup, mostarda e barbecue das marcas Cepêra, Predilecta e Maréia.',
    images: ['catchup-galao-cepera', 'mostarda-galao-mareia', 'barbecue-galao-mareia'],
    cta: 'Ver molhos',
    category: 'Molhos',
  },
  {
    theme: 'light',
    eyebrow: 'Embalagens',
    title: 'Seu lanche chega bonito na casa do cliente',
    text: 'Hamburgueiras, caixas de pizza e sacos estampados.',
    images: ['hamburgueira', 'embalagem-pizza', 'saco-lanche-estampado'],
    cta: 'Ver embalagens',
    category: 'Materiais de Embalagem',
  },
  {
    theme: 'blue',
    eyebrow: 'Atendimento',
    title: 'Não achou o que procura?',
    text: 'Fale com um vendedor e consulte disponibilidade e preços.',
    mascot: true,
    cta: 'Falar no WhatsApp',
    href: `https://wa.me/${WHATSAPP}?text=${encodeURIComponent('Olá! Vim do site e não achei um produto no catálogo. Podem me ajudar?')}`,
  },
];

const productGallery = document.querySelector('#productGallery');
if (productGallery && products.length) {
  const filtersEl = document.querySelector('#productFilters');
  const searchEl = document.querySelector('#productSearch');
  const countEl = document.querySelector('#productCount');
  /* each category has its own page (SEO); old ?categoria= links are sent there */
  const CATEGORY_PAGES = {
    hamburgueres: '/produtos/hamburgueres',
    'carnes-e-frios': '/produtos/carnes-e-frios',
    complementos: '/produtos/complementos',
    molhos: '/produtos/molhos',
    'materiais-de-embalagem': '/produtos/embalagens',
    descartaveis: '/produtos/descartaveis',
  };
  const staticPage = document.body.dataset.static === '1';
  const queryCategory = new URLSearchParams(location.search).get('categoria');
  if (queryCategory && CATEGORY_PAGES[queryCategory] && !document.body.dataset.categoria) {
    location.replace(CATEGORY_PAGES[queryCategory]);
  }
  if (queryCategory && document.body.dataset.categoria) {
    history.replaceState(null, '', location.pathname + location.hash); // keep the address clean after a redirect
  }
  const requested = document.body.dataset.categoria || queryCategory;
  let activeCategory = categoryNames.find((category) => slugify(category) === requested) || 'Todos';

  /* ---------- order list (saved in this browser) ---------- */
  const STORAGE_KEY = 'faceburguer-pedido';
  const byId = new Map();
  products.forEach((product) => {
    product.id = product.image.split('/').pop().replace('.webp', '');
    byId.set(product.id, product);
  });
  let order = {};
  try {
    order = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch (error) {
    order = {};
  }
  Object.keys(order).forEach((id) => { if (!byId.has(id) || !(order[id] > 0)) delete order[id]; });
  const saveOrder = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(order)); } catch (error) { /* private mode: list still works on this page */ }
  };

  const drawer = document.querySelector('#orderDrawer');
  const backdrop = document.querySelector('#orderBackdrop');
  const fab = document.querySelector('#orderFab');
  const fabCount = document.querySelector('#orderFabCount');
  const itemsEl = document.querySelector('#orderItems');
  const emptyEl = document.querySelector('#orderEmpty');
  const summaryEl = document.querySelector('#orderSummary');
  const noteEl = document.querySelector('#orderNote');
  const sendBtn = document.querySelector('#orderSend');

  const orderBody = document.createElement('div');
  orderBody.className = 'order-body';
  itemsEl.before(orderBody);
  orderBody.append(itemsEl, emptyEl);
  const extrasEl = document.createElement('section');
  extrasEl.className = 'order-extras';
  extrasEl.setAttribute('aria-label', 'Sugestões para completar o pedido');
  orderBody.appendChild(extrasEl);

  const complementCategories = {
    'Hambúrgueres': ['Complementos', 'Carnes e Frios', 'Materiais de Embalagem'],
    'Carnes e Frios': ['Hambúrgueres', 'Complementos', 'Materiais de Embalagem'],
    'Complementos': ['Hambúrgueres', 'Molhos', 'Materiais de Embalagem'],
    'Molhos': ['Hambúrgueres', 'Complementos', 'Materiais de Embalagem'],
    'Materiais de Embalagem': ['Hambúrgueres', 'Complementos', 'Molhos'],
    'Descartáveis': ['Materiais de Embalagem', 'Hambúrgueres', 'Molhos'],
  };
  const featuredComplements = {
    'Hambúrgueres': ['pao-hamburguer-edubom-750', 'cheddar-fatiado-opera'],
    'Materiais de Embalagem': ['hamburguer-mister-meat-150', 'catchup-galao-predilecta'],
  };
  function suggestedProducts(ids) {
    const category = byId.get(ids[0]).category;
    const priority = complementCategories[category] || ['Complementos', 'Molhos'];
    const featured = (featuredComplements[category] || []).map((id) => byId.get(id));
    const fallback = priority.map((name) => products.find((product) =>
      product.category === name && !order[product.id]
    ));
    return [...featured, ...fallback].filter((product, index, all) =>
      product && !order[product.id] && all.findIndex((item) => item?.id === product.id) === index
    ).slice(0, 2);
  }

  const totalUnits = () => Object.values(order).reduce((sum, qty) => sum + qty, 0);

  function setQty(id, qty) {
    if (qty > 0) order[id] = Math.min(qty, 999);
    else delete order[id];
    saveOrder();
    renderOrder();
    updateCard(byId.get(id));
  }

  function updateCard(product) {
    const qty = order[product.id] || 0;
    const box = product.card.querySelector('.product-order');
    box.classList.toggle('in-order', qty > 0);
    box.querySelector('.qty-value').textContent = qty;
  }

  function renderOrder() {
    const ids = Object.keys(order);
    const units = totalUnits();
    fab.hidden = ids.length === 0;
    fabCount.textContent = units;
    summaryEl.textContent = ids.length ? `${ids.length} produto${ids.length > 1 ? 's' : ''} · ${units} unidade${units > 1 ? 's' : ''}` : 'Nenhum item ainda';
    emptyEl.hidden = ids.length > 0;
    orderBody.classList.toggle('is-empty', ids.length === 0);
    sendBtn.disabled = ids.length === 0;
    itemsEl.innerHTML = ids.map((id) => {
      const product = byId.get(id);
      return `<li data-id="${id}">
        <img src="${product.image}" alt="" width="64" height="64">
        <div class="order-item-info"><strong>${escapeHtml(product.name)}</strong><small>${escapeHtml(product.detail)}</small></div>
        <div class="qty"><button type="button" data-step="-1" aria-label="Diminuir">−</button><span>${order[id]}</span><button type="button" data-step="1" aria-label="Aumentar">+</button></div>
        <button class="order-remove" type="button" aria-label="Remover ${escapeHtml(product.name)}">×</button>
      </li>`;
    }).join('');
    const suggestions = ids.length ? suggestedProducts(ids) : [];
    extrasEl.hidden = suggestions.length === 0;
    extrasEl.innerHTML = suggestions.length ? `<h3>Complete seu pedido</h3><p>Itens que combinam com sua lista</p><div class="order-extras-list">${suggestions.map((product) => `
      <div class="order-extra">
        <img src="${product.image}" alt="" width="48" height="48" loading="lazy">
        <div><strong>${escapeHtml(product.name)}</strong><small>${escapeHtml(product.detail)}</small></div>
        <button type="button" data-add="${product.id}" aria-label="Adicionar ${escapeHtml(product.name)} ao pedido">Adicionar</button>
      </div>`).join('')}</div>` : '';
  }

  extrasEl.addEventListener('click', (event) => {
    const button = event.target.closest('[data-add]');
    if (button) setQty(button.dataset.add, 1);
  });

  itemsEl.addEventListener('click', (event) => {
    const li = event.target.closest('li[data-id]');
    if (!li) return;
    const id = li.dataset.id;
    const step = event.target.closest('[data-step]');
    if (step) setQty(id, (order[id] || 0) + Number(step.dataset.step));
    if (event.target.closest('.order-remove')) setQty(id, 0);
  });

  let lastFocus = null;
  function openDrawer() {
    lastFocus = document.activeElement;
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    backdrop.hidden = false;
    document.body.classList.add('drawer-open');
    drawer.tabIndex = -1;
    drawer.focus({ preventScroll: true });
  }
  function closeDrawer() {
    drawer.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
    backdrop.hidden = true;
    document.body.classList.remove('drawer-open');
    if (lastFocus) lastFocus.focus();
  }
  fab.addEventListener('click', openDrawer);
  backdrop.addEventListener('click', closeDrawer);
  document.querySelector('#orderClose').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && drawer.classList.contains('open')) closeDrawer(); });
  sendBtn.addEventListener('click', () => {
    const lines = Object.keys(order).map((id) => {
      const product = byId.get(id);
      return `• ${order[id]}x ${product.name} (${product.detail})`;
    });
    if (!lines.length) return;
    const note = noteEl.value.trim();
    const message = ['Olá! Vim do site e quero fazer este pedido:', '', ...lines, '', note ? `Observações: ${note}` : '', 'Pode me passar valores e prazo de entrega?']
      .filter((line, index, all) => !(line === '' && all[index - 1] === ''))
      .join('\n');
    window.open(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(message)}`, '_blank', 'noopener');
  });

  /* ---------- product cards ---------- */
  productGallery.innerHTML = ''; // replaces the cards written in the HTML for search engines
  products.forEach((product) => {
    const card = document.createElement('article');
    card.className = 'product-card';
    card.innerHTML = `
      <div class="product-photo"><img src="${product.image}" alt="${escapeHtml(product.name)}" loading="lazy" width="1000" height="1000"></div>
      <div class="product-info">
        <small>${product.category}</small>
        <h3>${escapeHtml(product.name)}</h3>
        <p>${escapeHtml(product.detail)}</p>
        <div class="product-order">
          <button class="add-btn" type="button">Adicionar ao pedido</button>
          <div class="qty" role="group" aria-label="Quantidade de ${escapeHtml(product.name)}">
            <button type="button" data-step="-1" aria-label="Diminuir">−</button>
            <span class="qty-value">0</span>
            <button type="button" data-step="1" aria-label="Aumentar">+</button>
          </div>
        </div>
      </div>`;
    card.querySelector('.add-btn').addEventListener('click', () => {
      setQty(product.id, 1);
      card.querySelector('.qty [data-step="1"]').focus();
      fab.classList.remove('bump');
      void fab.offsetWidth;
      fab.classList.add('bump');
    });
    card.querySelectorAll('.qty [data-step]').forEach((button) => {
      button.addEventListener('click', () => {
        setQty(product.id, (order[product.id] || 0) + Number(button.dataset.step));
        if (!order[product.id]) card.querySelector('.add-btn').focus();
      });
    });
    product.card = card;
    product.search = normalize(`${product.name} ${product.detail} ${product.category}`);
    productGallery.appendChild(card);
    updateCard(product);
  });
  renderOrder();

  /* ---------- highlight tiles ---------- */
  const promoEls = PROMOS.map((promo) => {
    const tile = document.createElement('article');
    tile.className = `promo-tile promo-${promo.theme}`;
    const art = promo.mascot
      ? '<img class="promo-mascot" src="/assets/mascote/mascote-faceburguer.svg" alt="" loading="lazy">'
      : promo.images.map((slug) => `<img src="${img(slug)}" alt="" loading="lazy">`).join('');
    tile.innerHTML = `
      <div class="promo-copy">
        <small>${promo.eyebrow}</small>
        <h3>${promo.title}</h3>
        <p>${promo.text}</p>
        ${promo.href ? `<a class="promo-cta section-fire-cta" href="${promo.href}" target="_blank" rel="noreferrer"><canvas class="fire-canvas" aria-hidden="true"></canvas><span>${promo.cta}</span></a>` : `<button class="promo-cta section-fire-cta" type="button"><canvas class="fire-canvas" aria-hidden="true"></canvas><span>${promo.cta}</span></button>`}
      </div>
      <div class="promo-art${promo.mascot ? ' has-mascot' : ''}">${art}</div>`;
    if (promo.category) {
      tile.querySelector('.promo-cta').addEventListener('click', () => {
        selectCategory(promo.category);
        document.querySelector('#produtos').scrollIntoView({ behavior: 'smooth' });
      });
    }
    return { promo, tile };
  });

  function placePromos(visibleCards, query) {
    promoEls.forEach(({ tile }) => tile.remove());
    if (query) return;
    const candidates = promoEls.filter(({ promo }) => promo.category !== activeCategory);
    let slot = 7;
    candidates.forEach(({ tile }) => {
      if (slot < visibleCards.length) {
        visibleCards[slot].after(tile);
        slot += 12;
      }
    });
    if (visibleCards.length && visibleCards.length <= 7) {
      const help = promoEls[promoEls.length - 1].tile;
      visibleCards[visibleCards.length - 1].after(help);
    }
  }

  /* ---------- category hero ---------- */
  function renderHero() {
    const hero = CATEGORY_HERO[activeCategory] || CATEGORY_HERO.Todos;
    const name = activeCategory === 'Todos' ? 'Todos os produtos' : activeCategory;
    if (staticPage) return; // title, H1 and hero are already written in the HTML
    document.querySelector('#heroCrumb').textContent = name;
    document.querySelector('#heroEyebrow').textContent = hero.eyebrow;
    document.querySelector('#categoryTitle').textContent = hero.title;
    document.querySelector('#heroText').textContent = hero.text;
    document.querySelector('#heroProducts').innerHTML = hero.images.slice(0, 3).map((slug, i) => `<img src="${img(slug)}" alt="" style="--i:${i}">`).join('');
    document.title = `${name} | Face Burguer`;
  }

  /* ---------- filters ---------- */
  ['Todos', ...categoryNames].forEach((category) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = category;
    button.setAttribute('role', 'tab');
    button.addEventListener('click', () => selectCategory(category));
    filtersEl.appendChild(button);
  });

  const mobileCategory = document.createElement('label');
  mobileCategory.className = 'mobile-category';
  mobileCategory.innerHTML = '<span>Categoria</span><select aria-label="Selecionar categoria"></select>';
  const categorySelect = mobileCategory.querySelector('select');
  ['Todos', ...categoryNames].forEach((category) => {
    const option = document.createElement('option');
    option.value = category;
    option.textContent = category === 'Todos' ? 'Todos os produtos' : category;
    categorySelect.appendChild(option);
  });
  filtersEl.after(mobileCategory);
  categorySelect.addEventListener('change', () => selectCategory(categorySelect.value));

  function selectCategory(category) {
    if (staticPage) {
      if (category === activeCategory) return;
      location.href = category === 'Todos' ? '/produtos' : (CATEGORY_PAGES[slugify(category)] || '/produtos');
      return;
    }
    activeCategory = category;
    const url = new URL(location.href);
    if (category === 'Todos') url.searchParams.delete('categoria');
    else url.searchParams.set('categoria', slugify(category));
    history.replaceState(null, '', url);
    applyFilters();
  }

  function applyFilters() {
    const query = normalize(searchEl.value.trim());
    const visibleCards = [];
    products.forEach((product) => {
      const show = (activeCategory === 'Todos' || product.category === activeCategory) && (!query || product.search.includes(query));
      product.card.hidden = !show;
      if (show) visibleCards.push(product.card);
    });
    filtersEl.querySelectorAll('button').forEach((button) => {
      button.setAttribute('aria-selected', String(button.textContent === activeCategory));
    });
    categorySelect.value = activeCategory;
    const visible = visibleCards.length;
    countEl.textContent = visible ? `${visible} produto${visible > 1 ? 's' : ''}` : 'Nenhum produto encontrado. Fale com a gente no WhatsApp!';
    renderHero();
    placePromos(visibleCards, query);
  }

  searchEl.addEventListener('input', applyFilters);
  applyFilters();
}


// Home: o botão redondo do WhatsApp só aparece quando a pessoa chega na segunda seção
const homeFirstScreen = document.querySelector('.home-first-screen');
if (homeFirstScreen) {
  const syncFab = () => {
    const passed = homeFirstScreen.getBoundingClientRect().bottom < window.innerHeight * 0.65;
    document.body.classList.toggle('fab-visible', passed);
  };
  window.addEventListener('scroll', syncFab, { passive: true });
  window.addEventListener('resize', syncFab);
  syncFab();
}
