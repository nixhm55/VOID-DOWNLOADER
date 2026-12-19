/**
 * Self-hosted JioSaavn Official API Gateway + Pure-TS DES-ECB Decryptor + Multi-Mirror Failover.
 * Runs directly on Vercel Serverless (bom1) and Vite Dev Server with zero external crypto dependencies.
 */

const OFFICIAL_SAAVN_API = 'https://www.jiosaavn.com/api.php';
const BACKUP_SAAVN_MIRRORS = [
  'https://saavn.sumit.co/api',
  'https://saavn.dev/api',
  'https://jiosaavn-api-privatecvc2.vercel.app',
  'https://elitejiosaavn-api.vercel.app/api',
];

const SAAVN_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  Referer: 'https://www.jiosaavn.com/',
  Origin: 'https://www.jiosaavn.com',
  Cookie: 'L=english%2Chindi%2Cmalayalam%2Ctamil%2Ctelugu%2Cpunjabi%2Ckannada%2Carabic; gdpr_acceptance=true; DL=english',
};

/* ═══════════════════════════════════════════════════════════════════════════
 * PURE-TYPESCRIPT DES-ECB DECRYPTOR (FIPS 46-3)
 * Avoids Node 20+/OpenSSL 3 legacy cipher errors on Vercel Serverless.
 * ═══════════════════════════════════════════════════════════════════════════ */

const IP = [
  58, 50, 42, 34, 26, 18, 10, 2, 60, 52, 44, 36, 28, 20, 12, 4,
  62, 54, 46, 38, 30, 22, 14, 6, 64, 56, 48, 40, 32, 24, 16, 8,
  57, 49, 41, 33, 25, 17, 9, 1, 59, 51, 43, 35, 27, 19, 11, 3,
  61, 53, 45, 37, 29, 21, 13, 5, 63, 55, 47, 39, 31, 23, 15, 7,
];

const FP = [
  40, 8, 48, 16, 56, 24, 64, 32, 39, 7, 47, 15, 55, 23, 63, 31,
  38, 6, 46, 14, 54, 22, 62, 30, 37, 5, 45, 13, 53, 21, 61, 29,
  36, 4, 44, 12, 52, 20, 60, 28, 35, 3, 43, 11, 51, 19, 59, 27,
  34, 2, 42, 10, 50, 18, 58, 26, 33, 1, 41, 9, 49, 17, 57, 25,
];

const E_TABLE = [
  32, 1, 2, 3, 4, 5, 4, 5, 6, 7, 8, 9,
  8, 9, 10, 11, 12, 13, 12, 13, 14, 15, 16, 17,
  16, 17, 18, 19, 20, 21, 20, 21, 22, 23, 24, 25,
  24, 25, 26, 27, 28, 29, 28, 29, 30, 31, 32, 1,
];

const P_TABLE = [
  16, 7, 20, 21, 29, 12, 28, 17, 1, 15, 23, 26, 5, 18, 31, 10,
  2, 8, 24, 14, 32, 27, 3, 9, 19, 13, 30, 6, 22, 11, 4, 25,
];

const PC1 = [
  57, 49, 41, 33, 25, 17, 9, 1, 58, 50, 42, 34, 26, 18,
  10, 2, 59, 51, 43, 35, 27, 19, 11, 3, 60, 52, 44, 36,
  63, 55, 47, 39, 31, 23, 15, 7, 62, 54, 46, 38, 30, 22,
  14, 6, 61, 53, 45, 37, 29, 21, 13, 5, 28, 20, 12, 4,
];

const PC2 = [
  14, 17, 11, 24, 1, 5, 3, 28, 15, 6, 21, 10,
  23, 19, 12, 4, 26, 8, 16, 7, 27, 20, 13, 2,
  41, 52, 31, 37, 47, 55, 30, 40, 51, 45, 33, 48,
  44, 49, 39, 56, 34, 53, 46, 42, 50, 36, 29, 32,
];

const SHIFTS = [1, 1, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 1];

const SBOX = [
  [
    14, 4, 13, 1, 2, 15, 11, 8, 3, 10, 6, 12, 5, 9, 0, 7,
    0, 15, 7, 4, 14, 2, 13, 1, 10, 6, 12, 11, 9, 5, 3, 8,
    4, 1, 14, 8, 13, 6, 2, 11, 15, 12, 9, 7, 3, 10, 5, 0,
    15, 12, 8, 2, 4, 9, 1, 7, 5, 11, 3, 14, 10, 0, 6, 13,
  ],
  [
    15, 1, 8, 14, 6, 11, 3, 4, 9, 7, 2, 13, 12, 0, 5, 10,
    3, 13, 4, 7, 15, 2, 8, 14, 12, 0, 1, 10, 6, 9, 11, 5,
    0, 14, 7, 11, 10, 4, 13, 1, 5, 8, 12, 6, 9, 3, 2, 15,
    13, 8, 10, 1, 3, 15, 4, 2, 11, 6, 7, 12, 0, 5, 14, 9,
  ],
  [
    10, 0, 9, 14, 6, 3, 15, 5, 1, 13, 12, 7, 11, 4, 2, 8,
    13, 7, 0, 9, 3, 4, 6, 10, 2, 8, 5, 14, 12, 11, 15, 1,
    13, 6, 4, 9, 8, 15, 3, 0, 11, 1, 2, 12, 5, 10, 14, 7,
    1, 10, 13, 0, 6, 9, 8, 7, 4, 15, 14, 3, 11, 5, 2, 12,
  ],
  [
    7, 13, 14, 3, 0, 6, 9, 10, 1, 2, 8, 5, 11, 12, 4, 15,
    13, 8, 11, 5, 6, 15, 0, 3, 4, 7, 2, 12, 1, 10, 14, 9,
    10, 6, 9, 0, 12, 11, 7, 13, 15, 1, 3, 14, 5, 2, 8, 4,
    3, 15, 0, 6, 10, 1, 13, 8, 9, 4, 5, 11, 12, 7, 2, 14,
  ],
  [
    2, 12, 4, 1, 7, 10, 11, 6, 8, 5, 3, 15, 13, 0, 14, 9,
    14, 11, 2, 12, 4, 7, 13, 1, 5, 0, 15, 10, 3, 9, 8, 6,
    4, 2, 1, 11, 10, 13, 7, 8, 15, 9, 12, 5, 6, 3, 0, 14,
    11, 8, 12, 7, 1, 14, 2, 13, 6, 15, 0, 9, 10, 4, 5, 3,
  ],
  [
    12, 1, 10, 15, 9, 2, 6, 8, 0, 13, 3, 4, 14, 7, 5, 11,
    10, 15, 4, 2, 7, 12, 9, 5, 6, 1, 13, 14, 0, 11, 3, 8,
    9, 14, 15, 5, 2, 8, 12, 3, 7, 0, 4, 10, 1, 13, 11, 6,
    4, 3, 2, 12, 9, 5, 15, 10, 11, 14, 1, 7, 6, 0, 8, 13,
  ],
  [
    4, 11, 2, 14, 15, 0, 8, 13, 3, 12, 9, 7, 5, 10, 6, 1,
    13, 0, 11, 7, 4, 9, 1, 10, 14, 3, 5, 12, 2, 15, 8, 6,
    1, 4, 11, 13, 12, 3, 7, 14, 10, 15, 6, 8, 0, 5, 9, 2,
    6, 11, 13, 8, 1, 4, 10, 7, 9, 5, 0, 15, 14, 2, 3, 12,
  ],
  [
    13, 2, 8, 4, 6, 15, 11, 1, 10, 9, 3, 14, 5, 0, 12, 7,
    1, 15, 13, 8, 10, 3, 7, 4, 12, 5, 6, 11, 0, 14, 9, 2,
    7, 11, 4, 1, 9, 12, 14, 2, 0, 6, 10, 13, 15, 3, 5, 8,
    2, 1, 14, 7, 4, 10, 8, 13, 15, 12, 9, 0, 3, 5, 6, 11,
  ],
];

function bytesToBits(bytes: Uint8Array): number[] {
  const bits: number[] = new Array(bytes.length * 8);
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    for (let j = 0; j < 8; j++) {
      bits[i * 8 + j] = (b >>> (7 - j)) & 1;
    }
  }
  return bits;
}

function bitsToBytes(bits: number[]): Uint8Array {
  const out = new Uint8Array(bits.length >>> 3);
  for (let i = 0; i < out.length; i++) {
    let v = 0;
    for (let j = 0; j < 8; j++) {
      v = (v << 1) | bits[i * 8 + j];
    }
    out[i] = v;
  }
  return out;
}

function permute(bits: number[], table: number[]): number[] {
  const out = new Array(table.length);
  for (let i = 0; i < table.length; i++) {
    out[i] = bits[table[i] - 1];
  }
  return out;
}

function generateDesSubkeys(keyStr: string): number[][] {
  const keyBytes = new Uint8Array(8);
  for (let i = 0; i < 8; i++) {
    keyBytes[i] = keyStr.charCodeAt(i) & 0xff;
  }
  const keyBits = bytesToBits(keyBytes);
  const permuted = permute(keyBits, PC1);
  let c = permuted.slice(0, 28);
  let d = permuted.slice(28, 56);

  const subkeys: number[][] = [];
  for (let round = 0; round < 16; round++) {
    const shift = SHIFTS[round];
    c = c.slice(shift).concat(c.slice(0, shift));
    d = d.slice(shift).concat(d.slice(0, shift));
    subkeys.push(permute(c.concat(d), PC2));
  }
  return subkeys;
}

const SAAVN_DES_SUBKEYS = generateDesSubkeys('38346591');

function desFeistel(r: number[], subkey: number[]): number[] {
  const expanded = permute(r, E_TABLE);
  const xored = new Array(48);
  for (let i = 0; i < 48; i++) {
    xored[i] = expanded[i] ^ subkey[i];
  }
  const sOut: number[] = new Array(32);
  for (let box = 0; box < 8; box++) {
    const off = box * 6;
    const row = (xored[off] << 1) | xored[off + 5];
    const col =
      (xored[off + 1] << 3) |
      (xored[off + 2] << 2) |
      (xored[off + 3] << 1) |
      xored[off + 4];
    const val = SBOX[box][row * 16 + col];
    const dst = box * 4;
    sOut[dst] = (val >>> 3) & 1;
    sOut[dst + 1] = (val >>> 2) & 1;
    sOut[dst + 2] = (val >>> 1) & 1;
    sOut[dst + 3] = val & 1;
  }
  return permute(sOut, P_TABLE);
}

export function decryptSaavnMediaUrl(encryptedBase64: string): string {
  const trimmed = String(encryptedBase64 || '').trim();
  if (!trimmed) return '';
  try {
    const raw = Buffer.from(trimmed, 'base64');
    if (raw.length === 0 || raw.length % 8 !== 0) return '';

    const out = new Uint8Array(raw.length);
    for (let offset = 0; offset < raw.length; offset += 8) {
      const block = raw.subarray(offset, offset + 8);
      const ipBits = permute(bytesToBits(block), IP);
      let l = ipBits.slice(0, 32);
      let r = ipBits.slice(32, 64);

      for (let round = 15; round >= 0; round--) {
        const f = desFeistel(r, SAAVN_DES_SUBKEYS[round]);
        const nextR = new Array(32);
        for (let i = 0; i < 32; i++) {
          nextR[i] = l[i] ^ f[i];
        }
        l = r;
        r = nextR;
      }

      const preOutput = r.concat(l);
      const decryptedBlock = bitsToBytes(permute(preOutput, FP));
      out.set(decryptedBlock, offset);
    }

    // Remove PKCS#5 / PKCS#7 padding
    const pad = out[out.length - 1];
    const end = pad >= 1 && pad <= 8 ? out.length - pad : out.length;
    const url = Buffer.from(out.subarray(0, end)).toString('utf8').trim();
    return url.startsWith('http') ? url : '';
  } catch {
    return '';
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
 * NORMALIZERS (Matches sumitkolhe / saavn.dev / elitejiosaavn schema)
 * ═══════════════════════════════════════════════════════════════════════════ */

function decodeEntities(str: string): string {
  return String(str || '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

function buildImageArray(rawUrl: unknown): { quality: string; url: string }[] {
  const url = String(rawUrl || '').trim();
  if (!url || !url.startsWith('http')) return [];
  const base500 = url.replace(/50x50|150x150/g, '500x500');
  const base150 = url.replace(/50x50|500x500/g, '150x150');
  const base50 = url.replace(/150x150|500x500/g, '50x50');
  return [
    { quality: '50x50', url: base50 },
    { quality: '150x150', url: base150 },
    { quality: '500x500', url: base500 },
  ];
}

function buildDownloadUrls(encryptedMediaUrl: string, has320: boolean): { quality: string; url: string }[] {
  const decrypted = decryptSaavnMediaUrl(encryptedMediaUrl);
  if (!decrypted) return [];
  const secure = decrypted.replace(/^http:\/\//i, 'https://');
  const base = secure.replace(/_(?:96|160|320)\.(mp4|m4a)/i, '');
  const extMatch = secure.match(/\.(mp4|m4a)(?:\?|$)/i);
  const ext = extMatch ? extMatch[1] : 'mp4';

  const variants: { quality: string; url: string }[] = [
    { quality: '96kbps', url: `${base}_96.${ext}` },
    { quality: '160kbps', url: `${base}_160.${ext}` },
  ];
  if (has320) {
    variants.push({ quality: '320kbps', url: `${base}_320.${ext}` });
  }
  return variants;
}

function normalizeOfficialSong(item: any): any | null {
  if (!item || typeof item !== 'object') return null;
  const id = String(item.id || '').trim();
  const more = item.more_info || {};
  const encUrl = String(more.encrypted_media_url || item.encrypted_media_url || '').trim();
  const has320 = String(more['320kbps'] ?? item['320kbps'] ?? 'true') !== 'false';
  const downloadUrl = encUrl ? buildDownloadUrls(encUrl, has320) : [];
  if (!id || downloadUrl.length === 0) return null;

  const primaryArtistsRaw: any[] = Array.isArray(more?.artistMap?.primary_artists)
    ? more.artistMap.primary_artists
    : Array.isArray(more?.artistMap?.artists)
      ? more.artistMap.artists
      : [];

  const primaryArtists = primaryArtistsRaw
    .map((a: any) => ({
      id: String(a?.id || ''),
      name: decodeEntities(String(a?.name || '')),
    }))
    .filter((a: any) => a.name);

  const primaryArtistsText =
    primaryArtists.map((a: any) => a.name).join(', ') ||
    decodeEntities(String(more.music || item.subtitle || 'Unknown Artist'));

  const name = decodeEntities(String(item.title || item.song || item.name || 'Unknown Song'));
  const albumName = decodeEntities(String(more.album || item.album || 'Unknown Album'));

  return {
    id,
    name,
    title: name,
    subtitle: decodeEntities(String(item.subtitle || primaryArtistsText)),
    language: String(item.language || '').toLowerCase().trim(),
    label: decodeEntities(String(more.label || item.label || '')),
    duration: Number(more.duration || item.duration || 0) || 0,
    primaryArtists: primaryArtistsText,
    album: {
      id: String(more.album_id || ''),
      name: albumName,
    },
    artists: {
      primary: primaryArtists.length > 0 ? primaryArtists : [{ id: '', name: primaryArtistsText }],
    },
    image: buildImageArray(item.image),
    downloadUrl,
  };
}

function normalizeOfficialArtist(item: any): any | null {
  if (!item || typeof item !== 'object') return null;
  const id = String(item.id || item.artistId || '').trim();
  const name = decodeEntities(String(item.name || item.title || ''));
  if (!name) return null;
  return {
    id,
    name,
    image: buildImageArray(item.image),
  };
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 4500, headers?: Record<string, string>): Promise<any | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: headers || SAAVN_HEADERS,
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
 * PUBLIC SERVER FUNCTIONS (Unofficial JioSaavn APIs FIRST + Official Backup)
 * ═══════════════════════════════════════════════════════════════════════════ */

export async function saavnSearchSongs(query: string, page = 1, limit = 20): Promise<any[]> {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) return [];

  // 1. Unofficial JioSaavn APIs FIRST (full catalog & best popularity ranking)
  for (const base of BACKUP_SAAVN_MIRRORS) {
    const data = await fetchJsonWithTimeout(
      `${base}/search/songs?query=${encodeURIComponent(cleanQuery)}&page=${page}&limit=${limit}`,
      4200,
      { 'User-Agent': SAAVN_HEADERS['User-Agent'], Accept: 'application/json' }
    );
    const list = Array.isArray(data?.data?.results)
      ? data.data.results
      : Array.isArray(data?.results)
        ? data.results
        : [];
    if (list.length > 0) return list;
  }

  // 2. Official JioSaavn API as last-resort backup
  const officialUrl =
    `${OFFICIAL_SAAVN_API}?__call=search.getResults&_format=json&_marker=0&api_version=4&ctx=web6dot0` +
    `&q=${encodeURIComponent(cleanQuery)}&p=${Math.max(1, page)}&n=${Math.min(50, Math.max(1, limit))}`;
  const officialData = await fetchJsonWithTimeout(officialUrl, 4500);
  if (officialData && Array.isArray(officialData.results)) {
    const normalized = officialData.results
      .map(normalizeOfficialSong)
      .filter(Boolean);
    if (normalized.length > 0) {
      return normalized;
    }
  }

  return [];
}

export async function saavnSearchArtists(query: string, limit = 5): Promise<any[]> {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) return [];

  for (const base of BACKUP_SAAVN_MIRRORS) {
    const data = await fetchJsonWithTimeout(
      `${base}/search/artists?query=${encodeURIComponent(cleanQuery)}&limit=${limit}`,
      3800,
      { 'User-Agent': SAAVN_HEADERS['User-Agent'], Accept: 'application/json' }
    );
    const list = Array.isArray(data?.data?.results)
      ? data.data.results
      : Array.isArray(data?.results)
        ? data.results
        : [];
    if (list.length > 0) return list;
  }

  const officialUrl =
    `${OFFICIAL_SAAVN_API}?__call=search.getArtistResults&_format=json&_marker=0&api_version=4&ctx=web6dot0` +
    `&q=${encodeURIComponent(cleanQuery)}&p=1&n=${Math.min(20, Math.max(1, limit))}`;
  const officialData = await fetchJsonWithTimeout(officialUrl, 4000);
  if (officialData && Array.isArray(officialData.results)) {
    const normalized = officialData.results.map(normalizeOfficialArtist).filter(Boolean);
    if (normalized.length > 0) return normalized;
  }

  return [];
}

export async function saavnArtistSongs(artistId: string, page = 0): Promise<any[]> {
  const cleanId = String(artistId || '').trim();
  if (!cleanId) return [];

  for (const base of BACKUP_SAAVN_MIRRORS) {
    const data = await fetchJsonWithTimeout(
      `${base}/artists/${encodeURIComponent(cleanId)}/songs?page=${page}&sortBy=popularity&sortOrder=desc`,
      4000,
      { 'User-Agent': SAAVN_HEADERS['User-Agent'], Accept: 'application/json' }
    );
    const list = Array.isArray(data?.data?.songs)
      ? data.data.songs
      : Array.isArray(data?.data?.results)
        ? data.data.results
        : [];
    if (list.length > 0) return list;
  }

  const officialUrl =
    `${OFFICIAL_SAAVN_API}?__call=artist.getArtistPageDetails&_format=json&_marker=0&api_version=4&ctx=web6dot0` +
    `&artistId=${encodeURIComponent(cleanId)}&n_song=50&page=${Math.max(0, page)}`;
  const officialData = await fetchJsonWithTimeout(officialUrl, 4500);
  const topSongs = Array.isArray(officialData?.topSongs) ? officialData.topSongs : [];
  if (topSongs.length > 0) {
    const normalized = topSongs.map(normalizeOfficialSong).filter(Boolean);
    if (normalized.length > 0) return normalized;
  }

  return [];
}

export async function saavnGetSongById(songId: string): Promise<any | null> {
  const cleanId = String(songId || '').trim();
  if (!cleanId) return null;

  for (const base of BACKUP_SAAVN_MIRRORS) {
    const data = await fetchJsonWithTimeout(
      `${base}/songs/${encodeURIComponent(cleanId)}`,
      3800,
      { 'User-Agent': SAAVN_HEADERS['User-Agent'], Accept: 'application/json' }
    );
    const song = Array.isArray(data?.data) ? data.data[0] : data?.data;
    if (song) return song;
  }

  const officialUrl =
    `${OFFICIAL_SAAVN_API}?__call=song.getDetails&_format=json&_marker=0&api_version=4&ctx=web6dot0` +
    `&pids=${encodeURIComponent(cleanId)}`;
  const officialData = await fetchJsonWithTimeout(officialUrl, 4000);
  const rawSong = Array.isArray(officialData?.songs)
    ? officialData.songs[0]
    : officialData?.[cleanId];
  if (rawSong) {
    const normalized = normalizeOfficialSong(rawSong);
    if (normalized) return normalized;
  }

  return null;
}
