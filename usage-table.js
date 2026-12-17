/* API Usage request history table controls. Loaded after app.js so it can reuse
   the existing Usage data and filters while providing one consistent renderer. */
usageRecentSort = { index: 8, direction: 'desc' };
renderUsageRecent = function () {
  const body = document.querySelector('#usageRecent');
  if (!body) return;
  const labels = ['API key', 'Vehicle', 'Endpoint', 'Status', 'Source', 'IP address', 'Device', 'Location', 'Time'];
  const header = body.closest('table')?.querySelector('thead tr');
  if (header && header.children.length !== labels.length) {
    header.innerHTML = labels.map((label, index) => `<th scope="col"><button type="button" class="usage-sort" data-usage-sort="${index}" aria-label="Sort by ${label}">${label}<span aria-hidden="true"> ↕</span></button></th>`).join('');
  }
  const query = (document.querySelector('#usageRecentSearch')?.value || '').trim().toLowerCase();
  const values = row => [row.key_name, row.vehicle || '', row.endpoint, row.status_code ?? '', row.cache_hit ? 'Cache' : 'Provider', row.client_ip || '', row.device_type || '', row.location_status || '', row.created_at];
  const filtered = usageRecentRows.filter(row => values(row).join(' ').toLowerCase().includes(query));
  const sort = usageRecentSort || { index: 8, direction: 'desc' };
  const sortIndex = Math.max(0, Math.min(labels.length - 1, Number(sort.index) || 0));
  filtered.sort((a, b) => {
    const av = values(a)[sortIndex], bv = values(b)[sortIndex];
    const cmp = sortIndex === 8 ? (Date.parse(av) || 0) - (Date.parse(bv) || 0) : String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: 'base' });
    return sort.direction === 'asc' ? cmp : -cmp;
  });
  const requestedSize = Number(window.usageRecentPageSize);
  const size = [10, 25, 50].includes(requestedSize) ? requestedSize : 10;
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  usageRecentPage = Math.max(1, Math.min(Number(usageRecentPage) || 1, pages));
  const visible = filtered.slice((usageRecentPage - 1) * size, usageRecentPage * size);
  body.innerHTML = visible.map(row => `<tr><td>${esc(row.key_name)}</td><td><strong>${esc(row.vehicle || '—')}</strong></td><td>${esc(row.endpoint)}</td><td><span class="badge ${Number(row.status_code) >= 200 && Number(row.status_code) < 300 ? 'text-bg-success' : 'text-bg-secondary'}">${esc(row.status_code ?? '—')}</span></td><td><span class="badge ${row.cache_hit ? 'text-bg-info' : 'text-bg-light'}">${row.cache_hit ? 'Cache' : 'Provider'}</span></td><td>${esc(row.client_ip || 'Not recorded')}</td><td>${esc(row.device_type || 'Unknown')}</td><td>${esc(row.location_status || 'Not recorded')}</td><td>${esc(new Date(row.created_at).toLocaleString())}</td></tr>`).join('') || '<tr><td colspan="9" class="text-center text-secondary py-5">No matching API requests.</td></tr>';
  header?.querySelectorAll('[data-usage-sort]').forEach(button => {
    const active = Number(button.dataset.usageSort) === sortIndex;
    button.setAttribute('aria-sort', active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none');
    button.querySelector('span').textContent = active ? (sort.direction === 'asc' ? ' ↑' : ' ↓') : ' ↕';
  });
  const count = document.querySelector('#usageRecentCount');
  if (count) count.textContent = `${filtered.length} requests · Page ${usageRecentPage} of ${pages}`;
  let nav = document.querySelector('#usageRecentPagination');
  if (!nav) { nav = document.createElement('div'); nav.id = 'usageRecentPagination'; body.closest('.records-table-wrap')?.after(nav); }
  const start = Math.max(1, Math.min(usageRecentPage - 2, pages - 4));
  const end = Math.min(pages, start + 4);
  nav.className = 'usage-pagination d-flex flex-wrap align-items-center justify-content-between gap-3';
  nav.innerHTML = `<label class="usage-page-size d-flex align-items-center gap-2 small text-secondary">Rows per page<select id="usageRecentPageSize" class="form-select form-select-sm" aria-label="Rows per page"><option value="10" ${size === 10 ? 'selected' : ''}>10</option><option value="25" ${size === 25 ? 'selected' : ''}>25</option><option value="50" ${size === 50 ? 'selected' : ''}>50</option></select></label><nav aria-label="API request pages"><ul class="pagination pagination-sm mb-0"><li class="page-item ${usageRecentPage === 1 ? 'disabled' : ''}"><button type="button" class="page-link" data-usage-page="prev" ${usageRecentPage === 1 ? 'disabled' : ''}>Previous</button></li>${Array.from({ length: Math.max(0, end - start + 1) }, (_, index) => { const page = start + index; return `<li class="page-item ${page === usageRecentPage ? 'active' : ''}"><button type="button" class="page-link" data-usage-page-number="${page}" ${page === usageRecentPage ? 'aria-current="page"' : ''}>${page}</button></li>`; }).join('')}<li class="page-item ${usageRecentPage === pages ? 'disabled' : ''}"><button type="button" class="page-link" data-usage-page="next" ${usageRecentPage === pages ? 'disabled' : ''}>Next</button></li></ul></nav>`;
};
if (window.usageData?.recent) {
  usageRecentRows = window.usageData.recent;
  renderUsageRecent();
}
