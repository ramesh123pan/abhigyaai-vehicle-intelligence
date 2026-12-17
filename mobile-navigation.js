const syncToggleState = open => {
  const toggle = document.querySelector('.mobile-nav-toggle');
  const sidebar = document.querySelector('#appSidebar');
  if (toggle && sidebar) toggle.setAttribute('aria-expanded', String(open ?? sidebar.classList.contains('show')));
};
const sidebar = document.querySelector('#appSidebar');
sidebar?.addEventListener('show.bs.offcanvas', () => syncToggleState(true));
sidebar?.addEventListener('shown.bs.offcanvas', () => syncToggleState(true));
sidebar?.addEventListener('hide.bs.offcanvas', () => syncToggleState(false));
sidebar?.addEventListener('hidden.bs.offcanvas', () => syncToggleState(false));

document.addEventListener('click', event => {
  const link = event.target.closest('#appSidebar [data-page]');
  const close = event.target.closest('#appSidebar [data-mobile-nav-close]');
  if ((!link && !close) || window.matchMedia('(min-width: 992px)').matches) return;
  document.querySelector('.mobile-nav-toggle')?.click();
}, true);
