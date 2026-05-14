/** Build login URL that returns the user to `path` after sign-in. */
export function loginUrlForPath(path) {
  const p = path.startsWith("/") ? path : `/${path}`;
  return `/login?from=${encodeURIComponent(p)}`;
}
