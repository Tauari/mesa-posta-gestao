// The 1 MB Excel library only loads when someone downloads a sheet.
export default new Proxy({}, { get: (_, k) => globalThis.ExcelJS[k] });
export function carregarExcel() {
  if (globalThis.ExcelJS) return Promise.resolve();
  return new Promise((ok, erro) => {
    const s = document.createElement('script');
    s.src = new URL('../vendor/exceljs.min.js', import.meta.url).href;
    s.onload = ok; s.onerror = () => erro(new Error('excel'));
    document.head.append(s);
  });
}
