// Node globals the server code touches, for the GitHub Pages demo (everything runs in the phone's browser).
class Buf extends Uint8Array {
  static from(x, enc) {
    if (typeof x === 'string' && enc === 'hex') return new Buf((x.match(/../g) || []).map((h) => parseInt(h, 16)));
    if (typeof x === 'string') return new Buf(new TextEncoder().encode(x));
    return new Buf(x instanceof ArrayBuffer ? x : x.buffer ? new Uint8Array(x.buffer, x.byteOffset, x.byteLength) : x);
  }
  toString(enc) {
    if (enc === 'hex') return [...this].map((b) => b.toString(16).padStart(2, '0')).join('');
    if (enc === 'base64url') return btoa(String.fromCharCode(...this)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return new TextDecoder().decode(this);
  }
}
globalThis.Buffer = Buf;
globalThis.process = { env: {}, loadEnvFile() {} };
