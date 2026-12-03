/**
 * `url` for old dependencies that still call `url.parse()` (Node prints
 * DEP0169 on every call): firebase 7's `xmlhttprequest` polyfill - every
 * Firebase Auth request of `gcli login` - and form-data's `submit(url)`.
 * build.js points ONLY those packages' `require('url')` here; everything
 * else is Node's own module. Same legacy object shape, built with the
 * WHATWG URL API.
 */
import * as nodeUrl from 'node:url';

export * from 'node:url';

export interface LegacyUrl {
  protocol: string | null;
  slashes: boolean | null;
  auth: string | null;
  host: string | null;
  port: string | null;
  hostname: string | null;
  hash: string | null;
  search: string | null;
  query: string | null;
  pathname: string | null;
  path: string | null;
  href: string;
}

export function parse(input: string): LegacyUrl {
  const href = String(input ?? '');
  let u: URL;
  try {
    u = new URL(href);
  } catch {
    // relative (e.g. a redirect `Location: /next`): what url.parse gave
    const [beforeHash, hash] = href.split(/#([^]*)/);
    const [pathname, search] = beforeHash.split(/\?([^]*)/);
    return {
      protocol: null,
      slashes: null,
      auth: null,
      host: null,
      port: null,
      hostname: null,
      hash: hash !== undefined ? `#${hash}` : null,
      search: search !== undefined ? `?${search}` : null,
      query: search ?? null,
      pathname: pathname || null,
      path: beforeHash || null,
      href,
    };
  }
  const auth = u.username
    ? decodeURIComponent(u.username) +
      (u.password ? `:${decodeURIComponent(u.password)}` : '')
    : null;
  const search = u.search || null;
  return {
    protocol: u.protocol,
    slashes: /^[a-z][a-z0-9+.-]*:\/\//i.test(href),
    auth,
    host: u.host || null,
    port: u.port || null,
    hostname: u.hostname.replace(/^\[|\]$/g, '') || null,
    hash: u.hash || null,
    search,
    query: search ? search.slice(1) : null,
    pathname: u.pathname || null,
    path: `${u.pathname}${u.search}` || null,
    href: u.href,
  };
}

export default { ...nodeUrl, parse };
