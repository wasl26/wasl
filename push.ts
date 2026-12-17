// وصل: إرسال التنبيهات (Web Push) إلى الجوالين
// تستدعيها قاعدة البيانات فقط. لا تحفظ شيئًا، ولا ترسل إلا إلى خوادم التنبيهات المعروفة.

const te = new TextEncoder();
const b64 = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const un64 = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const cat = (...a: Uint8Array[]) => {
  const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0));
  let i = 0;
  for (const x of a) { o.set(x, i); i += x.length; }
  return o;
};

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, len: number) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8));
}

// RFC 8291 (aes128gcm)
export async function seal(text: string, p256dh: string, auth: string) {
  const EC = { name: "ECDH", namedCurve: "P-256" };
  const ua = un64(p256dh);
  const pair = await crypto.subtle.generateKey(EC, true, ["deriveBits"]) as CryptoKeyPair;
  const as = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const peer = await crypto.subtle.importKey("raw", ua, EC, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: peer }, pair.privateKey, 256));
  const ikm = await hkdf(un64(auth), shared, cat(te.encode("WebPush: info\0"), ua, as), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await hkdf(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const aes = await crypto.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt"]);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, cat(te.encode(text), new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0, as.length]), as, body);
}

// RFC 8292 (VAPID)
export async function token(aud: string, v: { pub: string; prv: string; sub: string }) {
  const p = un64(v.pub);
  const key = await crypto.subtle.importKey("jwk",
    { kty: "EC", crv: "P-256", x: b64(p.slice(1, 33)), y: b64(p.slice(33, 65)), d: v.prv },
    { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const h = b64(te.encode('{"typ":"JWT","alg":"ES256"}')) + "." +
    b64(te.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 43200, sub: v.sub })));
  return h + "." + b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, te.encode(h)));
}

const OK = /(^|\.)(push\.apple\.com|googleapis\.com|mozilla\.com|windows\.com)$/;

export async function handle(req: Request): Promise<Response> {
  if (req.method !== "POST") return new Response("وصل", { status: 405 });
  try {
    const { vapid, messages } = await req.json();
    const gone: string[] = [], status: number[] = [];
    await Promise.all(messages.slice(0, 40).map(async (m: any) => {
      const u = new URL(m.endpoint);
      if (u.protocol !== "https:" || !OK.test(u.hostname)) { status.push(0); return; }
      const r = await fetch(u, {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream", "Content-Encoding": "aes128gcm",
          TTL: "86400", Urgency: "high",
          Authorization: `vapid t=${await token(u.origin, vapid)}, k=${vapid.pub}`,
        },
        body: await seal(JSON.stringify(m.data), m.p256dh, m.auth),
      });
      await r.body?.cancel();
      status.push(r.status);
      if (r.status === 404 || r.status === 410) gone.push(m.endpoint);
    }));
    return Response.json({ gone, status });
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
}

// deno-lint-ignore no-explicit-any
(globalThis as any).Deno?.serve(handle);
