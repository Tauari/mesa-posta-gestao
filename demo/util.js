export const promisify = (fn) => (...a) => new Promise((ok, erro) => fn(...a, (e, v) => (e ? erro(e) : ok(v))));
