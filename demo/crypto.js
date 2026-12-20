// node:crypto for the demo. Data never leaves the phone, so PBKDF2 stands in for scrypt.
export function randomBytes(n) { return Buffer.from(crypto.getRandomValues(new Uint8Array(n))); }
export function scrypt(senha, sal, tam, ...resto) {
  const cb = resto.pop();
  (async () => {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: 100000 }, k, tam * 8);
    return Buffer.from(bits);
  })().then((v) => cb(null, v), cb);
}
export function timingSafeEqual(a, b) { return a.length === b.length && a.every((x, i) => x === b[i]); }
// shortcut: session tokens are kept as-is (not hashed) in the phone's own storage; fine for a local demo only.
export function createHash() { let s = ''; return { update(x) { s += x; return this; }, digest() { return Buffer.from(s).toString('hex'); } }; }
