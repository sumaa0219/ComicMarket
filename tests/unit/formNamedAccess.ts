/**
 * jsdom は form.<name>（名前付きプロパティで要素を取る）を実装していないので、
 * ブラウザと同じく form.elements.namedItem(name) を返すようにする（コンポーネントがこれを使うため）。
 */
export function polyfillFormNamedAccess() {
  const formProto = HTMLFormElement.prototype;
  const parent = Object.getPrototypeOf(formProto);
  if ((parent as { __formNamedAccess?: boolean }).__formNamedAccess) return;
  const proxy = new Proxy(parent, {
    get(target, prop, receiver) {
      if (prop === "__formNamedAccess") return true;
      if (typeof prop === "string" && receiver instanceof HTMLFormElement && !(prop in target)) {
        const item = receiver.elements.namedItem(prop);
        if (item) return item;
      }
      return Reflect.get(target, prop, receiver);
    },
  });
  Object.setPrototypeOf(formProto, proxy);
}
