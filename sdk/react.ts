/**
 * "react" para extensões externas: usa a instância de React do próprio app
 * (exposta em globalThis.__AUCTORITAS__). O SDK troca `import ... from 'react'`
 * por este arquivo no build da extensão. Não edite: copie do app.
 */
type ReactModule = typeof import('react');

const shared = (globalThis as { __AUCTORITAS__?: { React: ReactModule } }).__AUCTORITAS__;
if (!shared) {
  throw new Error('Auctoritas: React compartilhado não encontrado. A extensão precisa rodar dentro do app.');
}
const R: ReactModule = shared.React;

export default R;
export const {
  Children,
  Component,
  Fragment,
  PureComponent,
  StrictMode,
  Suspense,
  cloneElement,
  createContext,
  createElement,
  createRef,
  forwardRef,
  isValidElement,
  lazy,
  memo,
  startTransition,
  use,
  useActionState,
  useCallback,
  useContext,
  useDebugValue,
  useDeferredValue,
  useEffect,
  useId,
  useImperativeHandle,
  useInsertionEffect,
  useLayoutEffect,
  useMemo,
  useOptimistic,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
  version,
} = R;
