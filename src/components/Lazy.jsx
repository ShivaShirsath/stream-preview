import { createElement } from 'react';
import { useLazy } from '../lib/use-lazy';

// <Lazy load={loadWidgets} …props />: renders the module's default export once its code is loaded.
export default function Lazy({ load, ...props }) {
  const comp = useLazy(load);
  return comp ? createElement(comp, props) : null;
}
