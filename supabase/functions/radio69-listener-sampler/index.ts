const ICECAST_STATUS_URL = 'https://s03.diazol.hu:7162/status-json.xsl';

type IcecastSource = Record<string, unknown>;
type ListenerCounts = { remix: number | null; hits: number | null };

function getCredentials() {
  const url = Deno.env.get('SUPABASE_URL');
  let secretKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SECRET_KEY');
  if (!secretKey) {
    try {
      secretKey = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default || '';
    } catch (_) { /* Modern Supabase secret-key fallback is optional. */ }
  }
  const cronSecret = Deno.env.get('RADIO69_CRON_SECRET');
  if (!url || !secretKey || !cronSecret) {
    throw new Error('Hiányzik a Supabase szerveroldali konfiguráció vagy a RADIO69_CRON_SECRET.');
  }
  return { url: url.replace(/\/$/, ''), secretKey, cronSecret };
}

function restHeaders(secretKey: string): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: secretKey,
    'Content-Type': 'application/json',
    Accept: 'application/json'
  };
  if (!secretKey.startsWith('sb_secret_')) headers.Authorization = `Bearer ${secretKey}`;
  return headers;
}

function readText(source: IcecastSource, fields: string[]): string {
  for (const field of fields) {
    const value = source[field];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function parseCount(value: unknown): number | null {
  const count = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(count) && count >= 0 ? Math.floor(count) : null;
}

function extractListenerCounts(payload: unknown): ListenerCounts {
  if (!payload || typeof payload !== 'object') return { remix: null, hits: null };
  const iceStats = (payload as Record<string, unknown>).icestats;
  if (!iceStats || typeof iceStats !== 'object') return { remix: null, hits: null };
  const rawSources = (iceStats as Record<string, unknown>).source;
  const sources: IcecastSource[] = Array.isArray(rawSources)
    ? rawSources.filter((item): item is IcecastSource => Boolean(item) && typeof item === 'object')
    : rawSources && typeof rawSources === 'object'
      ? [rawSources as IcecastSource]
      : [];

  const getCount = (mount: string): number | null => {
    const expected = `/${mount.toLowerCase()}`;
    const source = sources.find((candidate) => {
      const mountFields = ['listenurl', 'listen_url', 'mount', '@mount', 'mountpoint', 'stream_url']
        .map((field) => readText(candidate, [field]))
        .filter(Boolean);
      return mountFields.some((value) => {
        const normalized = value.toLowerCase().split(/[?#]/)[0].replace(/\/+$/, '');
        return normalized === expected || normalized.endsWith(expected);
      });
    });
    if (!source) return null;
    return parseCount(source.listeners ?? source.listener_count ?? source.connected);
  };

  return { remix: getCount('autodj'), hits: getCount('teszt') };
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return Response.json({ error: 'Method not allowed' }, { status: 405 });

  try {
    const config = getCredentials();
    const suppliedSecret = req.headers.get('x-radio69-cron-secret') || '';
    if (!suppliedSecret || suppliedSecret !== config.cronSecret) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const icecastResponse = await fetch(ICECAST_STATUS_URL, {
      headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
      signal: AbortSignal.timeout(10000)
    });
    if (!icecastResponse.ok) {
      throw new Error(`Az Icecast státuszvégpont HTTP ${icecastResponse.status} választ adott.`);
    }

    const payload: unknown = await icecastResponse.json();
    const counts = extractListenerCounts(payload);
    if (counts.remix === null && counts.hits === null) {
      throw new Error('Az Icecast válaszban sem a /autodj, sem a /teszt mount hallgatószáma nem található.');
    }

    const snapshot = {
      sampled_at: new Date().toISOString(),
      remix_listeners: counts.remix,
      hits_listeners: counts.hits
    };
    const insertResponse = await fetch(`${config.url}/rest/v1/radio69_listener_snapshots`, {
      method: 'POST',
      headers: { ...restHeaders(config.secretKey), Prefer: 'return=minimal' },
      body: JSON.stringify(snapshot),
      signal: AbortSignal.timeout(10000)
    });
    if (!insertResponse.ok) {
      const detail = (await insertResponse.text()).slice(0, 500);
      throw new Error(`A hallgatottsági minta mentése sikertelen (${insertResponse.status}): ${detail}`);
    }

    return Response.json({ ok: true, sampledAt: snapshot.sampled_at, ...counts });
  } catch (error) {
    console.error('radio69-listener-sampler error:', error);
    return Response.json({ error: error instanceof Error ? error.message : 'Unknown error' }, { status: 500 });
  }
});
