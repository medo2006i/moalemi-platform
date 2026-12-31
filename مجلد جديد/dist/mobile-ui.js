(() => {
  const topbar = document.querySelector('.topbar');
  const sidebar = document.querySelector('.sidebar');
  const breadcrumbs = document.querySelector('.breadcrumbs');
  if (!topbar || !sidebar || !breadcrumbs) return;

  // Remove the old phone-only "More" sheet if this file is used with the older dist HTML.
  document.querySelector('.mobile-more-trigger')?.remove();
  document.querySelector('#more-nav-dialog')?.remove();

  sidebar.id = sidebar.id || 'main-navigation-drawer';
  sidebar.setAttribute('aria-label', 'التنقل الرئيسي');

  const closeButton = document.createElement('button');
  closeButton.className = 'mobile-drawer-close';
  closeButton.type = 'button';
  closeButton.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  sidebar.prepend(closeButton);

  if (!breadcrumbs.querySelector('.mobile-brand-chip')) {
    const brand = document.createElement('span');
    brand.className = 'mobile-brand-chip';
    brand.setAttribute('aria-hidden', 'true');
    brand.textContent = 'م';
    breadcrumbs.prepend(brand);
  }

  const menuButton = document.createElement('button');
  menuButton.className = 'mobile-menu-button';
  menuButton.type = 'button';
  menuButton.setAttribute('aria-controls', sidebar.id);
  menuButton.setAttribute('aria-expanded', 'false');
  menuButton.setAttribute('aria-label', 'فتح قائمة التنقل');
  menuButton.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
  topbar.prepend(menuButton);

  const backdrop = document.createElement('button');
  backdrop.className = 'mobile-nav-backdrop';
  backdrop.type = 'button';
  backdrop.tabIndex = -1;
  backdrop.setAttribute('aria-label', 'إغلاق قائمة التنقل');
  document.body.append(backdrop);

  const mobileQuery = window.matchMedia('(max-width: 900px)');
  const focusableSelector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function syncLabels() {
    const english = document.documentElement.lang === 'en' || document.body.classList.contains('english');
    const open = menuButton.getAttribute('aria-expanded') === 'true';
    menuButton.setAttribute('aria-label', english
      ? (open ? 'Close navigation menu' : 'Open navigation menu')
      : (open ? 'إغلاق قائمة التنقل' : 'فتح قائمة التنقل'));
    closeButton.setAttribute('aria-label', english ? 'Close navigation menu' : 'إغلاق قائمة التنقل');
    backdrop.setAttribute('aria-label', english ? 'Close navigation menu' : 'إغلاق قائمة التنقل');
    sidebar.setAttribute('aria-label', english ? 'Main navigation' : 'التنقل الرئيسي');
  }

  function setOpen(open) {
    const shouldOpen = mobileQuery.matches && open;
    document.body.classList.toggle('mobile-nav-open', shouldOpen);
    menuButton.setAttribute('aria-expanded', String(shouldOpen));
    syncLabels();
    sidebar.inert = mobileQuery.matches && !shouldOpen;
    if (shouldOpen) {
      sidebar.querySelector('.nav-link')?.focus();
    } else if (mobileQuery.matches) {
      menuButton.focus();
    }
  }

  menuButton.addEventListener('click', () => setOpen(menuButton.getAttribute('aria-expanded') !== 'true'));
  closeButton.addEventListener('click', () => setOpen(false));
  backdrop.addEventListener('click', () => setOpen(false));
  sidebar.querySelectorAll('.nav-link').forEach(link => link.addEventListener('click', () => setOpen(false)));
  document.addEventListener('keydown', event => {
    if (!document.body.classList.contains('mobile-nav-open')) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      return;
    }
    if (event.key === 'Tab') {
      const items = [...sidebar.querySelectorAll(focusableSelector)].filter(item => item.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === sidebar)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  function syncViewport() {
    if (mobileQuery.matches) {
      sidebar.inert = !document.body.classList.contains('mobile-nav-open');
    } else {
      document.body.classList.remove('mobile-nav-open');
      menuButton.setAttribute('aria-expanded', 'false');
      sidebar.inert = false;
    }
  }

  mobileQuery.addEventListener('change', syncViewport);
  new MutationObserver(syncLabels).observe(document.documentElement, { attributes: true, attributeFilter: ['lang', 'dir'] });
  window.addEventListener('hashchange', () => setOpen(false));
  syncLabels();
  syncViewport();
})();
