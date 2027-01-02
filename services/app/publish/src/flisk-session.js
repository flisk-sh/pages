// gel:shared flisk-session/flisk-session.js 8295b876
// Sign-in for a Flisk site, through login.flisk.si (flisk-sh/connectors ADR 0126, 0133 and 0142). No packages, no database.
// Runs in a Worker, in bun and in node. A site never writes its own version of this: change the source in flisk-sh/gel.
//
//   const auth = fliskSession({ slug: 'fleet' });
//   /auth/start   return auth.start(request, env);
//   /auth/done    const { user, next } = await auth.done(request, env);
//                 return user ? auth.finish(env, user, next) : auth.failed(env, '/?signin=failed');
//   a page        const user = await auth.read(request, env);          // { login, id, since } or null
//   a change      if (!auth.fromOurPages(request, env)) refuse it
//   sign out      set-cookie: auth.signOut(env)
//
// env: PUBLIC_ORIGIN, SESSION_SECRET (a secret of this site only), LOGIN_PUBLIC_KEY, and LOGIN_ORIGIN (https://login.flisk.si).

/**
 * @typedef {{ login: string, id: number, createdAt?: string, authTime?: number }} Person  The GitHub name, GitHub's own number for
 *   the account, and, only right after a sign-in, when GitHub made the account (to notice a name that somebody else had before) and
 *   authTime: when they last came back from GitHub, in seconds. It is long ago when they picked the account from login's list.
 * @typedef {{ login: string, id: number, since: number }} User  since: when they last came back from GitHub, in milliseconds.
 * @typedef {{ PUBLIC_ORIGIN: string, SESSION_SECRET?: string, LOGIN_PUBLIC_KEY?: string, LOGIN_ORIGIN?: string }} SessionEnv
 */

const NAME = /^[A-Za-z0-9-]{1,39}$/;
const STATE_SECONDS = 600;
const enc = new TextEncoder();
const dec = new TextDecoder();
/** @param {ArrayBuffer | Uint8Array} buf */
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
/** @param {string} s */
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
/** @param {string} s */
const parse = (s) => JSON.parse(dec.decode(bytes(s)));
/** @param {string} secret */
const macKey = (secret) => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
/** @param {any} p */
const isPerson = (p) => typeof p?.login === 'string' && NAME.test(p.login) && Number.isSafeInteger(p.id) && p.id > 0;

/**
 * Only a path on this site. "//evil.com" and "/\evil.com" are addresses of other sites, so they become "/".
 * @param {string | null | undefined} next
 * @returns {string}
 */
export const safeNext = (next) => (next && /^\/(?!\/)[\x21-\x7e]{0,600}$/.test(next) && !next.includes('\\') ? next : '/');

/**
 * The person in a login.flisk.si token when it is genuine, made for this site and not expired; otherwise null.
 * @param {string | null} token
 * @param {string | undefined} publicKey
 * @param {string} audience
 * @returns {Promise<Person | null>}
 */
export async function verifyLoginToken(token, publicKey, audience, now = Date.now()) {
  if (!token || !publicKey) return null;
  try {
    const parts = token.split('.');
    const [payload, sig] = parts;
    if (parts.length !== 2 || !payload || !sig) return null;
    const key = await crypto.subtle.importKey('raw', bytes(publicKey), 'Ed25519', false, ['verify']);
    if (!(await crypto.subtle.verify('Ed25519', key, bytes(sig), enc.encode(payload)))) return null;
    const p = parse(payload);
    return p.aud === audience && p.exp * 1000 > now && isPerson(p) ? { login: p.login, id: p.id, ...(typeof p.created_at === 'string' && { createdAt: p.created_at }), ...(Number.isSafeInteger(p.auth_time) && { authTime: p.auth_time }) } : null;
  } catch {
    return null;
  }
}

/**
 * @param {{ slug: string, days?: number, donePath?: string }} site  slug: names the cookies, so keep it.
 */
export function fliskSession({ slug, days = 30, donePath = '/auth/done' }) {
  const seconds = days * 24 * 3600;
  /** @param {SessionEnv} env */
  const secure = (env) => env.PUBLIC_ORIGIN.startsWith('https:');
  // __Host-: the browser keeps the cookie to this exact host, so another flisk.si page cannot read or plant it. It needs https.
  /** @param {SessionEnv} env */
  const names = (env) => ({ session: `${secure(env) ? '__Host-' : ''}flisk_${slug}`, state: `${secure(env) ? '__Host-' : ''}flisk_${slug}_state` });
  /** @param {SessionEnv} env @param {string} name @param {string} value @param {number} age */
  const cookie = (env, name, value, age) => `${name}=${value}; Path=/; HttpOnly; ${secure(env) ? 'Secure; ' : ''}SameSite=Lax; Max-Age=${age}`;
  /** @param {Request} request @param {string} name */
  const cookieOf = (request, name) => (request.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) || '';
  /** @param {string} location @param {string[]} cookies */
  const redirect = (location, cookies) => {
    const headers = new Headers({ location, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
    for (const c of cookies) headers.append('set-cookie', c);
    return new Response(null, { status: 302, headers });
  };

  const auth = {
    /** Has this copy of the site what a sign-in needs? @param {SessionEnv} env */
    ready: (env) => !!(env.SESSION_SECRET && env.LOGIN_PUBLIC_KEY),

    /**
     * To login.flisk.si and back to donePath. ?next= is where the person goes after; ?switch=1 opens the account picker,
     * ?again=1 goes to GitHub again and never to login's list (for what asks isFresh), and ?as=<GitHub name> suggests that account in both.
     * The session they have now stays until the new sign-in is complete.
     * @param {Request} request @param {SessionEnv} env @param {{ next?: string }} [options]
     */
    start(request, env, options = {}) {
      const query = new URL(request.url).searchParams;
      const state = crypto.randomUUID();
      const to = new URL('/start', env.LOGIN_ORIGIN || 'https://login.flisk.si');
      to.searchParams.set('return', `${env.PUBLIC_ORIGIN}${donePath}?s=${state}`);
      if (query.get('again') === '1') to.searchParams.set('prompt', 'login');
      else if (query.get('switch') === '1') to.searchParams.set('prompt', 'select_account');
      const as = query.get('as') || '';
      if (NAME.test(as)) to.searchParams.set('login_hint', as);
      const next = encodeURIComponent(safeNext(options.next ?? query.get('next')));
      return redirect(to.href, [cookie(env, names(env).state, `${state}.${next}`, STATE_SECONDS)]);
    },

    /**
     * Who came back from login. user is null when this browser did not start the sign-in, or the token is not good.
     * @param {Request} request @param {SessionEnv} env
     * @returns {Promise<{ user: Person | null, next: string }>}
     */
    async done(request, env, now = Date.now()) {
      const query = new URL(request.url).searchParams;
      const raw = cookieOf(request, names(env).state);
      const at = raw.indexOf('.');
      if (at < 1 || raw.slice(0, at) !== query.get('s')) return { user: null, next: '/' };
      let next = '/';
      try { next = safeNext(decodeURIComponent(raw.slice(at + 1))); } catch { /* a broken cookie goes to the start page */ }
      return { user: await verifyLoginToken(query.get('flisk_token'), env.LOGIN_PUBLIC_KEY, env.PUBLIC_ORIGIN, now), next };
    },

    /** Signs the person in and sends them on. @param {SessionEnv} env @param {Person} user @param {string} next */
    async finish(env, user, next, now = Date.now()) {
      return redirect(safeNext(next), [auth.clearState(env), await auth.cookie(env, user, now)]);
    },

    /** A sign-in that did not work. @param {SessionEnv} env @param {string} [to] */
    failed: (env, to = '/') => redirect(safeNext(to), [auth.clearState(env)]),

    /** The set-cookie line that forgets a started sign-in. @param {SessionEnv} env */
    clearState: (env) => cookie(env, names(env).state, '', 0),

    /** The set-cookie line that signs this person in: a JWT (HS256) for this site only. @param {SessionEnv} env @param {Person} user */
    async cookie(env, { login, id, authTime }, now = Date.now()) {
      if (!env.SESSION_SECRET) throw new Error('SESSION_SECRET is not set');
      if (!isPerson({ login, id })) throw new Error('not a person');
      const iat = Math.floor(now / 1000);
      // A pick from login's list is not a new sign-in, so it must not count as fresh (flisk-sh/connectors ADR 0139).
      const claims = { aud: env.PUBLIC_ORIGIN, login, id, auth_time: Math.min(authTime ?? iat, iat), iat, exp: iat + seconds };
      const body = `${b64u(enc.encode('{"alg":"HS256","typ":"JWT"}'))}.${b64u(enc.encode(JSON.stringify(claims)))}`;
      return cookie(env, names(env).session, `${body}.${b64u(await crypto.subtle.sign('HMAC', await macKey(env.SESSION_SECRET), enc.encode(body)))}`, seconds);
    },

    /** The signed-in person, or null. @param {Request} request @param {SessionEnv} env @returns {Promise<User | null>} */
    async read(request, env, now = Date.now()) {
      const parts = cookieOf(request, names(env).session).split('.');
      const [head, claims, sig] = parts;
      if (!env.SESSION_SECRET || parts.length !== 3 || !head || !claims || !sig) return null;
      try {
        if (parse(head).alg !== 'HS256') return null;
        if (!(await crypto.subtle.verify('HMAC', await macKey(env.SESSION_SECRET), bytes(sig), enc.encode(`${head}.${claims}`)))) return null;
        const p = parse(claims);
        return p.aud === env.PUBLIC_ORIGIN && p.exp * 1000 > now && isPerson(p) ? { login: p.login, id: p.id, since: p.auth_time * 1000 } : null;
      } catch {
        return null;
      }
    },

    /** Did the person sign in a short time ago? For what cannot be undone. @param {User} user @param {number} [within] seconds */
    isFresh: (user, within = 3600, now = Date.now()) => now - user.since < within * 1000,

    /** The set-cookie line that signs out of this site. @param {SessionEnv} env */
    signOut: (env) => cookie(env, names(env).session, '', 0),

    /**
     * Was this request sent by a page of this site? Ask before every change: pages that visitors publish on pages.flisk.si
     * count as the same site for a browser, so SameSite alone does not stop them.
     * @param {Request} request @param {SessionEnv} env
     */
    fromOurPages(request, env) {
      const origin = request.headers.get('origin');
      if (origin) return origin === env.PUBLIC_ORIGIN;
      return (request.headers.get('referer') || '').startsWith(`${env.PUBLIC_ORIGIN}/`);
    },
  };
  return auth;
}
