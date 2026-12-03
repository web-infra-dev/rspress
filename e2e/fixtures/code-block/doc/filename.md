# Code block filenames

```js filename="formatPrice.js"
export function formatPrice(amount, currency) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(
    amount,
  );
}
```

```ts filename="src/index.ts"
export { formatPrice } from './formatPrice.js';
```

```js filename="src/shared utils/index.ts" title="Example" lineNumbers
export const name = 'Rspress';
```

```toml filename="Cargo.toml"
[package]
name = "rspress-demo"
```

```bash filename="scripts/deploy"
echo "deploy"
```

```txt filename=config/example.unknown
example
```

```ts title="src/index.ts"
export const name = 'Rspress';
```
