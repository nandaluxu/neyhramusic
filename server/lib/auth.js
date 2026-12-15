import crypto from 'node:crypto';
import { upsertOAuthUser, getUserById, syncUserData, isMongoConfigured } from './db.js';
import { isRedisConfigured } from './redis.js';
import { upsertPublicProfile, isCreatorAccount, syncOwnerProfileInPublicPlaylists } from './public-playlists.js';
import { syncUserProfileInStats } from './stats.js';
import { syncUserProfileInCollabPlaylists } from './collab-playlists.js';

const COOKIE_NAME = 'nm_session';
const STATE_COOKIE = 'nm_oauth_state';
const DEV_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getSecret() {
  return (process.env.SESSION_SECRET || DEV_FALLBACK_SECRET).trim();
}

function getAppUrl(req) {
  if (process.env.APP_URL?.trim()) {
    return process.env.APP_URL.trim().replace(/\/+$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

function parseCookies(req) {
  const raw = req.headers.cookie || '';
  const out = {};
  raw.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      try {
        out[k] = decodeURIComponent(v);
      } catch (e) {
        out[k] = v;
      }
    }
  });
  return out;
}

function signToken(payloadObj) {
  const data = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const obj = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (obj.exp && Date.now() > obj.exp) return null;
    return obj;
  } catch (e) {
    return null;
  }
}

function setCookie(res, name, val, maxAgeSec, req) {
  const isHttps = (req.headers['x-forwarded-proto'] || req.protocol) === 'https';
  const attrs = [
    `${name}=${encodeURIComponent(val)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`
  ];
  if (isHttps) attrs.push('Secure');
  const prev = res.getHeader('Set-Cookie');
  const next = Array.isArray(prev) ? [...prev, attrs.join('; ')] : prev ? [prev, attrs.join('; ')] : [attrs.join('; ')];
  res.setHeader('Set-Cookie', next);
}

export function getProviderStatus() {
  return {
    google: Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()),
    discord: Boolean(process.env.DISCORD_CLIENT_ID?.trim() && process.env.DISCORD_CLIENT_SECRET?.trim()),
    github: Boolean(process.env.GITHUB_CLIENT_ID?.trim() && process.env.GITHUB_CLIENT_SECRET?.trim()),
    mongo: isMongoConfigured(),
    redis: isRedisConfigured()
  };
}

export function getSessionUser(req) {
  const cookies = parseCookies(req);
  return verifyToken(cookies[COOKIE_NAME]);
}

export function refreshSessionCookie(req, res, patch = {}) {
  const sess = getSessionUser(req);
  if (!sess || !sess.uid) return null;
  const next = {
    ...sess,
    ...(typeof patch.name === 'string' && patch.name.trim() ? { name: patch.name.trim().slice(0, 60) } : {}),
    ...(typeof patch.avatar === 'string' ? { avatar: patch.avatar.slice(0, 250000) } : {}),
    ...(typeof patch.accountId === 'string' && patch.accountId.trim() ? { accountId: patch.accountId.trim().toUpperCase().slice(0, 6) } : {}),
    ...(typeof patch.verified === 'boolean' ? { verified: patch.verified } : {}),
    exp: Date.now() + 30 * 24 * 60 * 60 * 1000
  };
  const token = signToken(next);
  setCookie(res, COOKIE_NAME, token, 30 * 24 * 60 * 60, req);
  return next;
}

const PROVIDERS = {
  google: {
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scope: 'openid email profile',
    clientId: () => process.env.GOOGLE_CLIENT_ID?.trim(),
    clientSecret: () => process.env.GOOGLE_CLIENT_SECRET?.trim(),
    async fetchUser(accessToken) {
      const r = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      const u = await r.json();
      return { providerId: String(u.id || u.sub || ''), email: u.email || '', name: u.name || u.email?.split('@')[0] || 'User', avatar: u.picture || '' };
    }
  },
  discord: {
    authUrl: 'https://discord.com/api/oauth2/authorize',
    tokenUrl: 'https://discord.com/api/oauth2/token',
    scope: 'identify email',
    clientId: () => process.env.DISCORD_CLIENT_ID?.trim(),
    clientSecret: () => process.env.DISCORD_CLIENT_SECRET?.trim(),
    async fetchUser(accessToken) {
      const r = await fetch('https://discord.com/api/users/@me', {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      const u = await r.json();
      const avatar = u.avatar ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=256` : '';
      return { providerId: String(u.id || ''), email: u.email || '', name: u.global_name || u.username || 'User', avatar };
    }
  },
  github: {
    authUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    scope: 'read:user user:email',
    clientId: () => process.env.GITHUB_CLIENT_ID?.trim(),
    clientSecret: () => process.env.GITHUB_CLIENT_SECRET?.trim(),
    async fetchUser(accessToken) {
      const r = await fetch('https://api.github.com/user', {
        headers: { Authorization: `Bearer ${accessToken}`, 'User-Agent': 'NeyhraMusic' }
      });
      const u = await r.json();
      return { providerId: String(u.id || ''), email: u.email || '', name: u.name || u.login || 'User', avatar: u.avatar_url || '' };
    }
  }
};

export function mountAuthRoutes(api) {
  api.get('/auth/providers', (req, res) => {
    res.json({ success: true, providers: getProviderStatus() });
  });

  api.get('/auth/me', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const sess = getSessionUser(req);
    if (!sess) return res.json({ success: true, user: null });
    let cloud = null;
    try {
      cloud = await getUserById(sess.uid);
    } catch (e) {}
    const resolvedAccountId = cloud?.accountId || sess.accountId || '';
    const resolvedName = cloud?.name || sess.name;
    const verified = isCreatorAccount({
      uid: sess.uid,
      accountId: resolvedAccountId,
      handle: resolvedName
    });
    res.json({
      success: true,
      user: {
        uid: sess.uid,
        accountId: resolvedAccountId,
        provider: sess.provider,
        name: resolvedName,
        email: cloud?.email || sess.email || '',
        avatar: cloud?.avatar || sess.avatar || '',
        verified,
        playlists: cloud?.playlists || null,
        liked: cloud?.liked || null,
        likedItems: cloud?.likedItems || null,
        following: cloud?.following || null,
        history: cloud?.history || null,
        taste: cloud?.taste || null,
        prefs: cloud?.prefs || null
      }
    });
  });

  api.post('/auth/sync', async (req, res) => {
    const sess = getSessionUser(req);
    if (!sess) return res.status(401).json({ success: false, error: 'Belum login.' });
    const body = req.body || {};
    const result = await syncUserData(sess.uid, body);
    const hasName = typeof body.name === 'string' && body.name.trim().length > 0;
    const hasAvatar = typeof body.avatar === 'string';
    if (hasName || hasAvatar) {
      const nextName = hasName ? body.name.trim().slice(0, 60) : sess.name;
      const nextAvatar = hasAvatar ? body.avatar.slice(0, 250000) : sess.avatar;
      const verified = Boolean(
        sess.verified || isCreatorAccount({ uid: sess.uid, accountId: sess.accountId, handle: nextName })
      );
      refreshSessionCookie(req, res, { name: nextName, avatar: nextAvatar, verified });
      await Promise.allSettled([
        syncUserProfileInStats({
          userKey: sess.uid,
          accountId: sess.accountId || '',
          handle: nextName.toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 32),
          name: nextName,
          avatar: nextAvatar,
          verified
        }),
        syncOwnerProfileInPublicPlaylists({
          accountId: sess.accountId || '',
          oldHandle: sess.name || '',
          handle: nextName,
          name: nextName,
          avatar: nextAvatar
        }),
        syncUserProfileInCollabPlaylists({
          uid: sess.uid,
          name: nextName,
          avatar: nextAvatar
        })
      ]);
    }
    res.json({ success: true, ...result });
  });

  api.post('/auth/logout', (req, res) => {
    setCookie(res, COOKIE_NAME, '', 0, req);
    res.json({ success: true });
  });

  for (const name of Object.keys(PROVIDERS)) {
    const cfg = PROVIDERS[name];

    api.get(`/auth/${name}`, (req, res) => {
      if (!cfg.clientId() || !cfg.clientSecret()) {
        return res.redirect(`/?auth_error=${encodeURIComponent(`Login ${name} belum dikonfigurasi di .env`)}`);
      }
      const state = crypto.randomBytes(16).toString('hex');
      setCookie(res, STATE_COOKIE, state, 600, req);
      const redirectUri = `${getAppUrl(req)}/api/auth/${name}/callback`;
      const params = new URLSearchParams({
        client_id: cfg.clientId(),
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: cfg.scope,
        state
      });
      res.redirect(`${cfg.authUrl}?${params.toString()}`);
    });

    api.get(`/auth/${name}/callback`, async (req, res) => {
      try {
        const code = String(req.query.code || '');
        const state = String(req.query.state || '');
        const cookies = parseCookies(req);
        if (!code || !state || state !== cookies[STATE_COOKIE]) {
          return res.redirect('/?auth_error=Sesi+OAuth+tidak+valid');
        }
        const redirectUri = `${getAppUrl(req)}/api/auth/${name}/callback`;
        const tokenRes = await fetch(cfg.tokenUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json'
          },
          body: new URLSearchParams({
            client_id: cfg.clientId(),
            client_secret: cfg.clientSecret(),
            code,
            redirect_uri: redirectUri,
            grant_type: 'authorization_code'
          })
        });
        const tokenData = await tokenRes.json();
        const accessToken = tokenData.access_token;
        if (!accessToken) {
          return res.redirect('/?auth_error=Gagal+mendapatkan+token+OAuth');
        }
        const profile = await cfg.fetchUser(accessToken);
        const saved = await upsertOAuthUser({ provider: name, ...profile });
        const uid = saved.uid || `${name}:${profile.providerId}`;
        const accountId = saved.accountId || '';
        await upsertPublicProfile({
          uid,
          accountId,
          handle: saved.name || profile.name,
          name: saved.name || profile.name,
          avatar: saved.avatar || profile.avatar
        }).catch(() => {});
        const sessionToken = signToken({
          uid,
          accountId,
          provider: name,
          name: saved.name || profile.name,
          email: saved.email || profile.email,
          avatar: saved.avatar || profile.avatar,
          verified: isCreatorAccount({ uid, accountId, handle: saved.name || profile.name }),
          exp: Date.now() + 30 * 24 * 60 * 60 * 1000
        });
        setCookie(res, STATE_COOKIE, '', 0, req);
        setCookie(res, COOKIE_NAME, sessionToken, 30 * 24 * 60 * 60, req);
        res.redirect('/profil');
      } catch (err) {
        res.redirect(`/?auth_error=${encodeURIComponent(err.message || 'Login gagal')}`);
      }
    });
  }
}
