// snake_case (database) <-> camelCase (app). Only plain objects and arrays are converted.

const toCamelKey = (k) => k.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
const toSnakeKey = (k) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

const isPlain = (v) => v !== null && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype;

function convert(value, keyFn) {
  if (Array.isArray(value)) return value.map((v) => convert(v, keyFn));
  if (!isPlain(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [keyFn(k), convert(v, keyFn)]));
}

export const toCamel = (value) => convert(value, toCamelKey);
export const toSnake = (value) => convert(value, toSnakeKey);
