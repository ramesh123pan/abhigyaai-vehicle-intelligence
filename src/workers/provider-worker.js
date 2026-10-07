function createProviderWorker({ pool, queueError, providerRetryable, fetchImpl = globalThis.fetch, providers = null, providerBaseUrl, providerApiKey, getProviderConfig = null, provider = 'way2api' }) {
  const configs = providers || { way2api: { baseUrl: providerBaseUrl, apiKey: providerApiKey, path: '/rc/lite', body: vehicle => ({ rc_number: vehicle }), headers: key => ({ Authorization: `Bearer ${key}` }) } };
  async function configFor(name) { const selected = configs[name] || configs.way2api; const runtime = getProviderConfig ? await getProviderConfig(name) : {}; return { name: configs[name] ? name : 'way2api', ...selected, ...runtime }; }
  async function call(vehicle, requestedProvider = provider) {
    const config = await configFor(requestedProvider);
    if (!config.apiKey) throw queueError('PROVIDER_NOT_CONFIGURED', `${config.name} is not configured`, 500);
    const request = config.prepare ? await config.prepare(vehicle, config.apiKey) : { headers: config.headers?.(config.apiKey) || {}, body: config.body(vehicle) };
    const response = await fetchImpl(`${config.baseUrl}${config.path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(request.headers || {}) },
      body: JSON.stringify(request.body)
    });
    const text = await response.text();
    let payload;
    try { payload = JSON.parse(text); } catch {}
    if (config.normalize && payload) payload = config.normalize(payload);
    const normalizedText = payload ? JSON.stringify(payload) : text;
    return { status: response.status, text: normalizedText, payload, headers: response.headers, provider: config.name };
  }

  async function persist(vehicle, result, jobId, requestedProvider = result.provider || provider) {
    // Only provider-confirmed charged responses belong in the vehicle cache.
    // A non-charged error must remain retryable and must never poison the cache.
    if (result.payload?.charged === true) {
      const now = Date.now();
      await pool.query('INSERT INTO vehicle_cache(vehicle,provider,response_json,fetched_at,last_refresh_at) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE response_json=VALUES(response_json),fetched_at=VALUES(fetched_at),last_refresh_at=VALUES(last_refresh_at)', [vehicle, requestedProvider, result.text, now, now]);
    }
    return { ...result, jobId, provider: requestedProvider };
  }

  async function run(job) {
    const requestedProvider = job.provider || provider;
    const result = await call(job.vehicle, requestedProvider);
    if (providerRetryable(result.payload, result.status) && !result.payload?.charged) throw queueError(`${requestedProvider.toUpperCase()}_TRANSIENT`, `${requestedProvider} transient failure`, 503);
    return persist(job.vehicle, result, job.jobId || null, requestedProvider);
  }

  return { call, persist, run };
}

module.exports = { createProviderWorker };
