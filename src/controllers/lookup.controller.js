const crypto = require('crypto');
function createLookupController({ pool, readJson, validRegistration, cacheTtlMs, refreshCooldownMs, getExpiryRefreshDays, getResponseMessageOverrides, applyMessageOverride, audit, send, fetchImpl = globalThis.fetch }) {
  function expiredDocuments(payload) { const result = payload?.data?.result || payload?.result || {}; const expired = keys => keys.some(key => { const value = result[key]; const time = value ? Date.parse(String(value)) : NaN; return Number.isFinite(time) && time < Date.now(); }); return { pucc: expired(['pucc_upto','rc_pucc_upto']), insurance: expired(['insurance_upto','rc_insurance_upto']), registration: expired(['fit_up_to','rc_fit_upto','registration_upto','registration_expiry']) }; }
  return { async lookup(req, res) { try {
    const payload = await readJson(req), vehicle = String(payload.vehiclenumber || '').toUpperCase().replace(/\s+/g, '');
    if (!validRegistration(vehicle)) return send(res, 400, applyMessageOverride(JSON.stringify({ success: false, message: 'Invalid registration number. Use the four-digit final series, for example UP16AN0593.', message_code: 'INVALID_INPUT', charged: false }), await getResponseMessageOverrides()));
    const [[providerSetting]] = await pool.query("SELECT setting_value FROM app_settings WHERE setting_key='defaultProvider' LIMIT 1");
    const configuredValue = String(providerSetting?.setting_value || 'way2api').toLowerCase();
    const configuredProvider = ['lorryinfo','eko'].includes(configuredValue) ? configuredValue : 'way2api';
    const provider = ['lorryinfo','way2api','eko'].includes(payload.provider) ? payload.provider : configuredProvider, now = Date.now();
    const refreshDays = await getExpiryRefreshDays();
    const readCache = async (candidateProvider) => {
      const [rows] = await pool.query('SELECT * FROM vehicle_cache WHERE vehicle = ? AND provider = ? ORDER BY fetched_at DESC LIMIT 1', [vehicle, candidateProvider]);
      const candidate = rows[0];
      let parsed = null; try { if (candidate) parsed = JSON.parse(candidate.response_json); } catch {}
      const cacheable = Boolean(candidate && (candidate.provider !== 'way2api' || parsed?.charged === true));
      const expired = expiredDocuments(parsed);
      const expiryRefreshDue = cacheable && Object.entries(expired).some(([type, isExpired]) => isExpired && now - Number(candidate.fetched_at) >= Number(refreshDays[type] || 7) * 86400000);
      return { entry: candidate, cachedPayload: parsed, cacheable, expiryRefreshDue, fresh: cacheable && !expiryRefreshDue && now - Number(candidate.fetched_at) < cacheTtlMs };
    };
    let cached = await readCache(provider);
    let cacheFallback = false;
    if (!payload.forceRefresh && !cached.fresh) {
      const [fallbackRows] = await pool.query('SELECT * FROM vehicle_cache WHERE vehicle = ? AND provider <> ? ORDER BY fetched_at DESC LIMIT 10', [vehicle, provider]);
      for (const fallbackEntry of fallbackRows) {
        let fallbackPayload = null; try { fallbackPayload = JSON.parse(fallbackEntry.response_json); } catch {}
        const fallbackCacheable = fallbackEntry.provider !== 'way2api' || fallbackPayload?.charged === true;
        const fallbackExpired = expiredDocuments(fallbackPayload);
        const fallbackRefreshDue = fallbackCacheable && Object.entries(fallbackExpired).some(([type, isExpired]) => isExpired && now - Number(fallbackEntry.fetched_at) >= Number(refreshDays[type] || 7) * 86400000);
        if (fallbackCacheable && !fallbackRefreshDue && now - Number(fallbackEntry.fetched_at) < cacheTtlMs) { cached = { entry: fallbackEntry, cachedPayload: fallbackPayload, fresh: true }; cacheFallback = true; break; }
      }
    }
    if (!payload.forceRefresh && cached.fresh) { await audit(req, 'vehicle_searched', vehicle, { source: 'mysql', provider: cached.entry.provider, requestedProvider: provider, cacheFallback }); return send(res, Number(cached.cachedPayload.status_code) || 200, JSON.stringify({ ...cached.cachedPayload, _cache: { source: 'mysql', provider: cached.entry.provider, requestedProvider: provider, fallback: cacheFallback, fetchedAt: new Date(Number(cached.entry.fetched_at)).toISOString() } })); }
    const entry = cached.entry;
    if (payload.forceRefresh && entry && now - Number(entry.last_refresh_at) < refreshCooldownMs) return send(res, 429, JSON.stringify({ message: 'Refresh is limited to once every 7 days for this vehicle.' }));
    const isWay2Api = provider === 'way2api', isEko = provider === 'eko';
    const [[providerKeySetting]] = await pool.query("SELECT setting_value FROM app_settings WHERE setting_key=? LIMIT 1", [isWay2Api ? 'way2apiApiKey' : (isEko ? 'ekoDeveloperKey' : 'lorryinfoApiKey')]);
    const apiKey = isWay2Api ? (providerKeySetting?.setting_value || process.env.WAY2API_API_KEY) : (isEko ? (providerKeySetting?.setting_value || process.env.EKO_DEVELOPER_KEY) : (providerKeySetting?.setting_value || process.env.LORRYINFO_API_KEY));
    if (!apiKey) return send(res, 500, JSON.stringify({ message: `Missing ${isWay2Api ? 'WAY2API_API_KEY' : (isEko ? 'EKO_DEVELOPER_KEY' : 'LORRYINFO_API_KEY')} in .env` }));
    let url, headers, body;
     if (isWay2Api) { const [[endpointSetting]] = await pool.query("SELECT setting_value FROM app_settings WHERE setting_key='way2apiRcEndpoint' LIMIT 1"); const endpoint = endpointSetting?.setting_value === '/rc/lite' ? '/rc/lite' : '/rc/verify'; url = `${process.env.WAY2API_BASE_URL || 'https://app.way2api.com/api/v1'}${endpoint}`; headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` }; body = { rc_number: vehicle }; }
    else if (isEko) { url = `${process.env.EKO_BASE_URL || 'https://staging.eko.in/ekoapi/v3'}/tools/kyc/vehicle-rc`; const timestamp=String(Date.now()), accessKey=process.env.EKO_ACCESS_KEY||'', encodedAccessKey=Buffer.from(accessKey,'utf8').toString('base64'), signature=crypto.createHmac('sha256',encodedAccessKey).update(timestamp,'utf8').digest('base64'); headers={ 'Content-Type':process.env.EKO_CONTENT_TYPE||'application/json', developer_key:apiKey, 'secret-key':signature, 'secret-key-timestamp':timestamp }; body={initiator_id:process.env.EKO_INITIATOR_ID,client_ref_id:`vdesk-${Date.now()}`.slice(0,20),vehicle_number:vehicle}; }
    else { url = `${process.env.LORRYINFO_BASE_URL || 'https://api.lorryinfo.com/api/v1'}/RCbyNumber_1`; headers = { 'Content-Type': 'application/json', 'x-api-key': apiKey }; body = { vehiclenumber: vehicle }; }
    const upstream = await fetchImpl(url, { method: 'POST', headers, body: JSON.stringify(body) }), rawResponseText = await upstream.text();
    let responseText = rawResponseText;
    if (isEko) { try { const p=JSON.parse(rawResponseText), ok=p.status===0; responseText=JSON.stringify({status:ok?'SUCCESS':'FAILED',status_code:ok?200:422,charged:ok,success:ok,message:p.message||'Vehicle verification failed.',message_code:ok?'OK':'VERIFICATION_FAILED',order_id:p.data?.reference_id||null,data:p.data||p}); } catch {} }
    const responseBody = applyMessageOverride(responseText, await getResponseMessageOverrides());
    if (upstream.ok) { await pool.query('INSERT INTO vehicle_cache (vehicle, provider, response_json, fetched_at, last_refresh_at) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE response_json=VALUES(response_json), fetched_at=VALUES(fetched_at), last_refresh_at=VALUES(last_refresh_at)', [vehicle, provider, responseBody, now, now]); await audit(req, payload.forceRefresh ? 'vehicle_refreshed' : 'vehicle_saved', vehicle, { provider, source: 'api' }); }
    return send(res, upstream.status, responseBody, upstream.headers.get('content-type') || 'application/json; charset=utf-8');
  } catch (error) { return send(res, 502, JSON.stringify({ message: error.message })); } } };
}
module.exports = { createLookupController };
