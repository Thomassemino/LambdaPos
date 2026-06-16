export function publicUser<T extends Record<string, unknown>>(user: T) {
  const { passwordHash: _passwordHash, __v: _v, ...safe } = user;
  return safe;
}

export function toPlain<T>(doc: { toObject: () => T } | T): T {
  return typeof (doc as { toObject?: unknown }).toObject === "function"
    ? (doc as { toObject: () => T }).toObject()
    : (doc as T);
}
