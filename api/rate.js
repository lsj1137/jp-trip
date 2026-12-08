// 엔화 환율 (원/엔, 달러/엔). 모든 앱이 같이 쓴다.
// 1순위: Yahoo 금융 시세 (분 단위로 바뀜, 5분 캐시). 막히면 2순위: open.er-api.com (하루 한 번 갱신, 6시간 캐시).
// 둘 다 안 되면 마지막으로 받은 값, 그것도 없으면 기본값(live: false).
import { send } from '../lib/http.js';

const LIVE_TTL = 5 * 60 * 1000;
const DAILY_TTL = 6 * 60 * 60 * 1000;
const FALLBACK = { krwPerJpy: 8.6, usdPerJpy: 0.0064 };
let cache = null; // { at, ttl, krwPerJpy, usdPerJpy, updated, source }

async function yahoo(symbol) {
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1m&range=1d`, {
    headers: { 'user-agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(4000),
  });
  const meta = (await r.json()).chart?.result?.[0]?.meta;
  if (!(meta?.regularMarketPrice > 0)) throw new Error('no price');
  return { price: meta.regularMarketPrice, time: meta.regularMarketTime * 1000 };
}

async function fromYahoo() {
  const [krw, usd] = await Promise.all([yahoo('JPYKRW=X'), yahoo('JPYUSD=X')]);
  return { ttl: LIVE_TTL, krwPerJpy: krw.price, usdPerJpy: usd.price, updated: new Date(krw.time).toISOString(), source: 'yahoo' };
}

async function fromErApi() {
  const r = await fetch('https://open.er-api.com/v6/latest/JPY', { signal: AbortSignal.timeout(4000) });
  const d = await r.json();
  if (d.result !== 'success' || !d.rates?.KRW) throw new Error('bad');
  return { ttl: DAILY_TTL, krwPerJpy: d.rates.KRW, usdPerJpy: d.rates.USD, updated: d.time_last_update_utc, source: 'er-api' };
}

export default async function handler(req, res) {
  if (!cache || Date.now() - cache.at > cache.ttl) {
    for (const get of [fromYahoo, fromErApi]) {
      try {
        cache = { at: Date.now(), ...(await get()) };
        break;
      } catch {
        // 다음 출처로
      }
    }
  }
  res.setHeader('cache-control', 'public, max-age=300');
  if (cache) return send(res, 200, { krwPerJpy: cache.krwPerJpy, usdPerJpy: cache.usdPerJpy, updated: cache.updated, source: cache.source, live: true });
  send(res, 200, { ...FALLBACK, live: false });
}

// 테스트용: 캐시 비우기
export const _resetRateCache = () => (cache = null);
