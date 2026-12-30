/**
 * "react/jsx-runtime" para extensões externas: usa o runtime JSX do app.
 * Também atende "react/jsx-dev-runtime". Não edite: copie do app.
 */
type JsxRuntime = typeof import('react/jsx-runtime');

const shared = (globalThis as { __AUCTORITAS__?: { jsxRuntime: JsxRuntime } }).__AUCTORITAS__;
if (!shared) {
  throw new Error('Auctoritas: runtime JSX compartilhado não encontrado. A extensão precisa rodar dentro do app.');
}

export const { jsx, jsxs, Fragment } = shared.jsxRuntime;
/** O build de produção usa jsx/jsxs; jsxDEV só aparece em builds de desenvolvimento. */
export const jsxDEV = shared.jsxRuntime.jsx;
