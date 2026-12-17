/* Populate the plan overview after the existing management request resolves. */
const loadPlansPageWithPricing = loadPlansPage;
loadPlansPage = async function () {
  await loadPlansPageWithPricing();
  const container = document.querySelector('#planPricingCards');
  if (!container) return;
  const plans = (window.planRows || []).filter(plan => plan.active);
  container.innerHTML = plans.length ? plans.map((plan, index) => `
    <article class="plan-offer-card ${index === 1 ? 'featured' : ''}">
      <div class="plan-offer-top"><h3>${esc(plan.name)}</h3>${index === 1 ? '<span class="badge text-bg-primary">Popular</span>' : ''}</div>
      <p class="plan-offer-price">${Number(plan.price || 0) === 0 ? 'Free' : `₹${Number(plan.price).toLocaleString()}`}<small> / month</small></p>
      <div class="plan-offer-stat"><strong>${Number(plan.monthly_call_limit).toLocaleString()}</strong><span>calls per month</span></div>
      <div class="plan-offer-stat"><strong>${Number(plan.rate_limit_per_minute).toLocaleString()}</strong><span>requests per minute</span></div>
    </article>`).join('') : '<p class="text-secondary">No active plans are available.</p>';
};
