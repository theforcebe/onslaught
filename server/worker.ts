/// <reference types="@cloudflare/workers-types" />
import { applyChange, ChangeError } from "../src/lib/reducer";
import { RequestSchema } from "../src/lib/model";
import type { Identity } from "../src/lib/model";
import {
  DocumentSchema,
  accessFor,
  project,
  authorizeAction,
  actionScope,
  updateMember,
  materialRecipient,
} from "../src/lib/access";
import type { GuildDocument } from "../src/lib/access";
import { ZodError } from "zod";
import { handleDiscord } from "./discord";
import { provisionClassEmojis } from "./class-emojis";
import {
  adminSubjects,
  base64url,
  bootstrapAdminMemberIds,
  pseudonym,
} from "./battlenet-identity";
import { handleRaidPublish } from "./discord-raids";
import { handleRaidInteraction } from "./raid-interactions";
import {
  affectedRaidCharts,
  flushRaidCharts,
  queueSiteCharts,
} from "./raid-chart-sync";
import { handleChat, invalidateChatMembers } from "./chat";
import { serveItem, serveItemSearch, publicItemCache } from "./items";
export interface Env {
  DB: D1Database;
  BNET_CLIENT_ID: string;
  BNET_CLIENT_SECRET: string;
  GITHUB_TOKEN: string;
  IDENTITY_KEY: string;
  APP_ORIGIN: string;
  PUBLIC_API_URL: string;
  GITHUB_REPOSITORY: string;
  ADMIN_BNET_IDS: string;
  DISCORD_BOT_TOKEN?: string;
  DISCORD_CLIENT_ID?: string;
  DISCORD_CLIENT_SECRET?: string;
}
type Stored = { payload: string };
const encoder = new TextEncoder();
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
export async function digest(value: string) {
  return base64url(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", encoder.encode(value)),
    ),
  );
}
function configured(env: Env) {
  return !!(
    env.BNET_CLIENT_ID &&
    env.BNET_CLIENT_SECRET &&
    env.GITHUB_TOKEN &&
    env.IDENTITY_KEY &&
    env.APP_ORIGIN &&
    env.PUBLIC_API_URL
  );
}
export function cors(origin: string | null, env: Env) {
  return origin === env.APP_ORIGIN
    ? {
        "Access-Control-Allow-Origin": env.APP_ORIGIN,
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Authorization, Content-Type",
        Vary: "Origin",
      }
    : {};
}
function headers() {
  return {
    "Cache-Control": "no-store",
    Pragma: "no-cache",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  };
}
function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers(), "Content-Type": "application/json" },
  });
}
function guildViewResponse(
  req: Request,
  doc: GuildDocument,
  identity?: Identity,
) {
  const view = project(doc, identity);
  // Keep older open tabs compatible with their strict character and event schemas.
  const accept = req.headers.get("Accept");
  if (accept !== "application/vnd.onslaught.guild-v3+json") {
    for (const c of view.state.characters) delete c.campProfessions;
  }
  if (
    accept !== "application/vnd.onslaught.guild-v3+json" &&
    accept !== "application/vnd.onslaught.guild-v2+json"
  ) {
    delete view.upcomingAttendance;
    for (const c of view.state.characters) delete c.alternateBuilds;
    for (const e of view.state.events) delete e.signupBuilds;
  }
  return json(view);
}
async function put(env: Env, key: string, payload: unknown, seconds: number) {
  await env.DB.prepare(
    "INSERT INTO auth_records (key,payload,expires_at) VALUES (?,?,?)",
  )
    .bind(key, JSON.stringify(payload), Date.now() + seconds * 1000)
    .run();
}
async function take(env: Env, key: string) {
  const row = await env.DB.prepare(
    "DELETE FROM auth_records WHERE key=? AND expires_at>? RETURNING payload",
  )
    .bind(key, Date.now())
    .first<Stored>();
  return row ? JSON.parse(row.payload) : undefined;
}
async function limit(env: Env, key: string, max: number) {
  const bucket = Math.floor(Date.now() / 60000);
  const row = await env.DB.prepare(
    "INSERT INTO rate_limits (key,bucket,count) VALUES (?,?,1) ON CONFLICT(key,bucket) DO UPDATE SET count=count+1 RETURNING count",
  )
    .bind(key, bucket)
    .first<{ count: number }>();
  if ((row?.count || 0) > max)
    throw new ChangeError("Too many requests. Please wait a minute.", 429);
}
async function boundedJSON(req: Request) {
  if (!req.headers.get("Content-Type")?.startsWith("application/json"))
    throw new ChangeError("JSON required.", 415);
  if (Number(req.headers.get("Content-Length") || 0) > 150000)
    throw new ChangeError("Request too large.", 413);
  const reader = req.body?.getReader();
  if (!reader) throw new ChangeError("Missing request body.");
  let length = 0;
  const chunks: Uint8Array[] = [];
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > 150000) {
      await reader.cancel();
      throw new ChangeError("Request too large.", 413);
    }
    chunks.push(value);
  }
  const body = new Uint8Array(length);
  let offset = 0;
  for (const c of chunks) {
    body.set(c, offset);
    offset += c.length;
  }
  try {
    return JSON.parse(new TextDecoder().decode(body));
  } catch {
    throw new ChangeError("Invalid JSON.");
  }
}
function callbackPage(
  env: Env,
  payload: { code?: string; error?: boolean },
  sameTab: boolean,
) {
  const clearCookie =
    "__Host-onslaught-oauth=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0";
  if (sameTab) {
    const destination = new URL("/onslaught/", env.APP_ORIGIN);
    destination.hash = "bnet-return=" + (payload.code || "error");
    return new Response(null, {
      status: 303,
      headers: {
        ...headers(),
        Location: destination.href,
        "Set-Cookie": clearCookie,
      },
    });
  }
  // Retain the popup response for older tabs that began sign-in before the rollout.
  const nonce = random();
  const data = JSON.stringify({
    type: "onslaught-auth",
    ...payload,
  }).replaceAll("<", "\\u003c");
  const origin = JSON.stringify(env.APP_ORIGIN).replaceAll("<", "\\u003c");
  return new Response(
    `<!doctype html><html><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><title>Ønslaught sign-in</title></head><body><p>Return to the Ønslaught window to finish signing in.</p><script nonce="${nonce}">if(window.opener)window.opener.postMessage(${data},${origin});history.replaceState(null,'','/auth/complete');</script></body></html>`,
    {
      headers: {
        ...headers(),
        "Content-Type": "text/html;charset=utf-8",
        "Content-Security-Policy": `default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`,
        "Set-Cookie": clearCookie,
      },
    },
  );
}
async function authenticated(req: Request, env: Env): Promise<Identity> {
  const token = req.headers
    .get("Authorization")
    ?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
  if (!token) throw new ChangeError("Sign in to make changes.", 401);
  const row = await env.DB.prepare(
    "SELECT payload FROM auth_records WHERE key=? AND expires_at>?",
  )
    .bind(`session:${await digest(token)}`, Date.now())
    .first<Stored>();
  if (!row) throw new ChangeError("Your session expired. Sign in again.", 401);
  const stored = JSON.parse(row.payload) as {
    subject: string;
    id: string;
    label: string;
  };
  const admin = adminSubjects(env).includes(stored.subject);
  return {
    provider: "battlenet",
    id: stored.id,
    label: stored.label,
    admin,
    accountId: stored.subject,
  };
}
function githubHeaders(env: Env) {
  const token = env.GITHUB_TOKEN.trim();
  if (!/^github_pat_[A-Za-z0-9_]{35,}$/.test(token))
    throw new ChangeError(
      "The GitHub gateway secret has the wrong format. Re-enter the generated fine-grained token as GITHUB_TOKEN in Cloudflare.",
      503,
    );
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "Onslaught-Guild-Gateway",
    "Content-Type": "application/json",
  };
}
export async function readRepository(env: Env) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(env.GITHUB_REPOSITORY))
    throw new Error("Invalid repository configuration");
  // A misconfigured public repository must fail closed, including for anonymous reads.
  const meta = await fetch(
    `https://api.github.com/repos/${env.GITHUB_REPOSITORY}`,
    { headers: githubHeaders(env), redirect: "manual" },
  );
  if (
    !meta.ok ||
    ((await meta.json()) as { private?: boolean }).private !== true
  )
    throw new ChangeError("A private guild data repository is required.", 503);
  const url = `https://api.github.com/repos/${env.GITHUB_REPOSITORY}/contents/data/guild.json`;
  const r = await fetch(`${url}?ref=main`, {
    headers: {
      ...githubHeaders(env),
      Accept: "application/vnd.github.object+json",
    },
    redirect: "manual",
  });
  if (!r.ok)
    throw new ChangeError(
      "The guild repository is unavailable. No changes were saved.",
      502,
    );
  const file = (await r.json()) as {
    sha: string;
    content: string;
    encoding?: string;
  };
  let data: unknown;
  if (file.encoding === "none" && /^[a-f\d]{40}$/i.test(file.sha)) {
    // GitHub omits inline contents above 1 MB. Pin the second read to this
    // blob so concurrent edits cannot pair a new document with an older SHA.
    const blob = await fetch(
      `https://api.github.com/repos/${env.GITHUB_REPOSITORY}/git/blobs/${file.sha}`,
      {
        headers: {
          ...githubHeaders(env),
          Accept: "application/vnd.github.raw+json",
        },
        redirect: "manual",
      },
    );
    if (!blob.ok)
      throw new ChangeError(
        "The guild repository is unavailable. No changes were saved.",
        502,
      );
    data = await blob.json();
  } else {
    const bytes = Uint8Array.from(atob(file.content.replace(/\s/g, "")), (c) =>
      c.charCodeAt(0),
    );
    data = JSON.parse(new TextDecoder().decode(bytes));
  }
  const document = DocumentSchema.parse(data);
  const owners = await bootstrapAdminMemberIds(env);
  for (const member of document.members) {
    if (owners.includes(member.id)) {
      member.status = "active";
      member.role = "admin";
    }
  }
  return { document, sha: file.sha, url };
}
async function writeRepository(
  env: Env,
  url: string,
  sha: string,
  document: GuildDocument,
) {
  const bytes = encoder.encode(JSON.stringify(document, null, 2) + "\n");
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  const r = await fetch(url, {
    method: "PUT",
    redirect: "manual",
    headers: githubHeaders(env),
    body: JSON.stringify({
      message: `raid: ${document.state.audit[0].action} (revision ${document.state.revision})`,
      content: btoa(binary),
      sha,
      branch: "main",
    }),
  });
  if (r.status === 409 || r.status === 422)
    throw new ChangeError(
      "The guild changed while saving. Refresh and review your change again.",
      409,
    );
  if (!r.ok)
    throw new ChangeError(
      "The repository did not accept the change. Please retry after refreshing.",
      502,
    );
}
async function route(
  req: Request,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  const u = new URL(req.url),
    origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") {
    if (origin !== env.APP_ORIGIN)
      return json({ error: "Origin not allowed." }, 403);
    return new Response(null, { status: 204, headers: headers() });
  }
  if (u.pathname === "/health" && req.method === "GET")
    return json({ ok: true, battleNetConfigured: configured(env) });
  if (u.pathname === "/api/items/search")
    return serveItemSearch(
      req,
      publicItemCache(env.DB, caches.default),
      async () =>
        limit(
          env,
          `item-search:${await digest(req.headers.get("CF-Connecting-IP") || "local")}`,
          60,
        ),
    );
  if (u.pathname.startsWith("/api/items/"))
    return serveItem(req, publicItemCache(env.DB, caches.default), async () =>
      limit(
        env,
        `items:${await digest(req.headers.get("CF-Connecting-IP") || "local")}`,
        120,
      ),
    );
  if (!configured(env))
    return json(
      {
        error:
          "Battle.net gateway setup is incomplete. No sign-in credentials are collected.",
      },
      503,
    );
  if (
    !env.APP_ORIGIN.startsWith("https://") ||
    !env.PUBLIC_API_URL.startsWith("https://")
  )
    return json({ error: "Secure origin configuration required." }, 503);
  const interaction = await handleRaidInteraction(req, env, ctx, {
    readRepository,
    writeRepository,
    limit,
    refreshChart: (eventId) =>
      ctx.waitUntil(
        flushRaidCharts(env, readRepository, eventId).catch(() => {}),
      ),
  });
  if (interaction) return interaction;
  if (req.method === "POST" && origin !== env.APP_ORIGIN)
    return json({ error: "Origin not allowed." }, 403);
  const ipHash = await digest(req.headers.get("CF-Connecting-IP") || "local");
  const raidSignup = await handleRaidPublish(req, env, {
    authenticated,
    readRepository,
    boundedJSON,
    limit,
    json,
    refreshChart: (eventId) =>
      ctx.waitUntil(
        flushRaidCharts(env, readRepository, eventId).catch(() => {}),
      ),
  });
  if (raidSignup) return raidSignup;
  const chatResponse = await handleChat(req, env, {
    authenticated,
    readRepository,
    json,
    boundedJSON,
    limit,
  });
  if (chatResponse) return chatResponse;
  const discordResponse = await handleDiscord(req, env, {
    authenticated,
    readRepository,
    digest,
    json,
    boundedJSON,
    limit,
  });
  if (discordResponse) return discordResponse;
  if (u.pathname === "/auth/start" && req.method === "GET") {
    await limit(env, `auth:${ipHash}`, 10);
    const challenge = u.searchParams.get("challenge") || "";
    if (!/^[A-Za-z0-9_-]{43}$/.test(challenge))
      throw new ChangeError("Invalid sign-in challenge.");
    const sameTab = u.searchParams.get("flow") === "redirect";
    const state = (sameTab ? "r_" : "") + random();
    const lifetime = sameTab ? 600 : 300;
    await put(env, `oauth:${await digest(state)}`, { challenge }, lifetime);
    const auth = new URL("https://oauth.battle.net/authorize");
    auth.search = new URLSearchParams({
      response_type: "code",
      client_id: env.BNET_CLIENT_ID,
      redirect_uri: `${env.PUBLIC_API_URL}/auth/callback`,
      state,
      scope: "openid",
    }).toString();
    return new Response(null, {
      status: 302,
      headers: {
        ...headers(),
        Location: auth.href,
        "Set-Cookie": `__Host-onslaught-oauth=${state}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${lifetime}`,
      },
    });
  }
  if (u.pathname === "/auth/callback" && req.method === "GET") {
    const state = u.searchParams.get("state") || "";
    const finish = (payload: { code?: string; error?: boolean }) =>
      callbackPage(env, payload, /^r_[A-Za-z0-9_-]{43}$/.test(state));
    try {
      const cookie = req.headers
        .get("Cookie")
        ?.match(/(?:^|;\s*)__Host-onslaught-oauth=([A-Za-z0-9_-]+)/)?.[1];
      if (!cookie || state !== cookie || u.searchParams.has("error"))
        return finish({ error: true });
      const saved = await take(env, `oauth:${await digest(state)}`);
      const code = u.searchParams.get("code");
      if (!saved || !code || code.length > 2000) return finish({ error: true });
      const tokenResponse = await fetch("https://oauth.battle.net/token", {
        method: "POST",
        redirect: "manual",
        headers: {
          Authorization: `Basic ${btoa(`${env.BNET_CLIENT_ID}:${env.BNET_CLIENT_SECRET}`)}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          redirect_uri: `${env.PUBLIC_API_URL}/auth/callback`,
        }),
      });
      if (!tokenResponse.ok) return finish({ error: true });
      const token = (await tokenResponse.json()) as { access_token?: string };
      if (!token.access_token) return finish({ error: true });
      const response = await fetch("https://oauth.battle.net/userinfo", {
        redirect: "manual",
        headers: { Authorization: `Bearer ${token.access_token}` },
      });
      if (!response.ok) return finish({ error: true });
      const account = (await response.json()) as {
        sub?: string;
        id?: number;
        battletag?: string;
      };
      const subject = String(account.sub || account.id || "");
      if (!/^\d+$/.test(subject)) return finish({ error: true });
      // Neither the Blizzard access token nor an ID token is persisted or sent to the browser.
      const codeOut = random();
      const id = await pseudonym(subject, env.IDENTITY_KEY);
      await put(
        env,
        `exchange:${await digest(codeOut)}`,
        {
          challenge: saved.challenge,
          subject,
          id,
          label: String(account.battletag || "Guild member").slice(0, 100),
        },
        60,
      );
      return finish({ code: codeOut });
    } catch {
      return finish({ error: true });
    }
  }
  if (u.pathname === "/auth/exchange" && req.method === "POST") {
    await limit(env, `exchange:${ipHash}`, 20);
    const { code, verifier } = await boundedJSON(req);
    if (
      typeof code !== "string" ||
      !/^[A-Za-z0-9_-]{43}$/.test(code) ||
      typeof verifier !== "string" ||
      verifier.length < 43 ||
      verifier.length > 128
    )
      throw new ChangeError("Invalid sign-in exchange.", 401);
    const saved = await take(env, `exchange:${await digest(code)}`);
    if (!saved || saved.challenge !== (await digest(verifier)))
      throw new ChangeError("Sign-in expired. Try again.", 401);
    const admin = adminSubjects(env).includes(saved.subject);
    const token = random();
    await put(
      env,
      `session:${await digest(token)}`,
      { subject: saved.subject, id: saved.id, label: saved.label },
      3600,
    );
    return json({
      token,
      expiresIn: 3600,
      identity: {
        provider: "battlenet",
        id: saved.id,
        label: saved.label,
        admin,
        // Only returned to the account itself after proof-key verification, for owner bootstrap.
        accountId: saved.subject,
      },
    });
  }
  if (u.pathname === "/auth/logout" && req.method === "POST") {
    const token = req.headers.get("Authorization")?.slice(7);
    if (token)
      await env.DB.prepare("DELETE FROM auth_records WHERE key=?")
        .bind(`session:${await digest(token)}`)
        .run();
    return json({ ok: true });
  }
  if (u.pathname === "/api/public" && req.method === "GET") {
    await limit(env, `read:${ipHash}`, 90);
    const current = await readRepository(env);
    return guildViewResponse(req, current.document);
  }
  if (u.pathname === "/api/state" && req.method === "GET") {
    const identity = await authenticated(req, env);
    await limit(env, `read:${identity.id}`, 90);
    const current = await readRepository(env);
    return guildViewResponse(req, current.document, identity);
  }
  if (u.pathname === "/api/join" && req.method === "POST") {
    const identity = await authenticated(req, env);
    await limit(env, `join:${identity.id}`, 3);
    const current = await readRepository(env);
    if (!current.document.members.some((m) => m.id === identity.id)) {
      if (current.document.members.length >= 500)
        throw new ChangeError("The guild member limit has been reached.", 409);
      const doc = structuredClone(current.document);
      doc.members.push({
        id: identity.id,
        label: identity.label,
        status: identity.admin ? "active" : "pending",
        role: identity.admin ? "admin" : "guild_member",
        sections: [],
        allTeams: false,
        teamIds: [],
      });
      doc.state.revision++;
      doc.state.audit.unshift({
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
        actor: "Battle.net member",
        action: "access.request",
        summary: "Requested guild membership",
      });
      await writeRepository(
        env,
        current.url,
        current.sha,
        DocumentSchema.parse(doc),
      );
      await invalidateChatMembers(env);
      return guildViewResponse(req, doc, identity);
    }
    return guildViewResponse(req, current.document, identity);
  }
  if (u.pathname === "/api/members" && req.method === "POST") {
    const identity = await authenticated(req, env);
    await limit(env, `write:${identity.id}`, 20);
    const current = await readRepository(env);
    const next = updateMember(
      current.document,
      identity,
      await boundedJSON(req),
      await bootstrapAdminMemberIds(env),
    );
    if (next.state.revision !== current.document.state.revision) {
      await writeRepository(env, current.url, current.sha, next);
      await invalidateChatMembers(env);
      const previous = new Set(
        current.document.members
          .filter((m) => m.status === "active")
          .map((m) => m.id),
      );
      const changed = new Set(
        next.members
          .filter((m) => previous.has(m.id) !== (m.status === "active"))
          .map((m) => m.id),
      );
      if (changed.size) {
        const characters = next.state.characters.filter(
          (c) => c.ownerBattleNet && changed.has(c.ownerBattleNet),
        );
        const nights = next.state.events.filter(
          (e) =>
            Date.parse(e.end) > Date.now() &&
            characters.some((c) => e.signups[c.id]),
        );
        ctx.waitUntil(
          queueSiteCharts(
            env,
            nights.map((e) => e.id),
            readRepository,
          ).catch(() => {}),
        );
      }
    }
    return guildViewResponse(req, next, identity);
  }
  if (u.pathname === "/api/change" && req.method === "POST") {
    const identity = await authenticated(req, env);
    await limit(env, `write:${identity.id}`, 20);
    const current = await readRepository(env);
    if (accessFor(current.document, identity).status !== "active")
      throw new ChangeError("Your membership is not active.", 403);
    const input = RequestSchema.parse(await boundedJSON(req));
    const actor = authorizeAction(current.document, identity, input.action);
    const next = {
      ...current.document,
      state: applyChange(current.document.state, input, actor, undefined, {
        recipientName: materialRecipient(current.document, input.action),
      }),
    };
    if (next.state.revision !== current.document.state.revision) {
      next.state.audit[0].scope = actionScope(next.state, input.action);
      await writeRepository(env, current.url, current.sha, next);
    }
    // A repeated idempotent save can repair a missed refresh after a network interruption.
    const affected = affectedRaidCharts(next.state.events, input.action);
    if (affected.length)
      ctx.waitUntil(
        queueSiteCharts(env, affected, readRepository).catch(() => {}),
      );
    return guildViewResponse(req, next, identity);
  }
  return json({ error: "Not found." }, 404);
}
export default {
  async scheduled(
    _event: ScheduledController,
    env: Env,
    ctx: ExecutionContext,
  ) {
    ctx.waitUntil(
      provisionClassEmojis(env).finally(() =>
        flushRaidCharts(env, readRepository),
      ),
    );
  },
  async fetch(req: Request, env: Env, ctx: ExecutionContext) {
    let response: Response;
    try {
      response = await route(req, env, ctx);
    } catch (e) {
      response = json(
        {
          error:
            e instanceof ChangeError
              ? e.message
              : e instanceof ZodError
                ? "The change has invalid fields. Please review it."
                : "The request could not be completed. No credentials were logged.",
        },
        e instanceof ChangeError ? e.status : e instanceof ZodError ? 400 : 500,
      );
    }
    const h = new Headers(response.headers);
    for (const [k, v] of Object.entries(cors(req.headers.get("Origin"), env)))
      h.set(k, v);
    ctx.waitUntil(
      Promise.all([
        env.DB.prepare("DELETE FROM auth_records WHERE expires_at<?")
          .bind(Date.now())
          .run(),
        env.DB.prepare("DELETE FROM rate_limits WHERE bucket<?")
          .bind(Math.floor(Date.now() / 60000) - 2)
          .run(),
      ]).catch(() => {}),
    );
    return new Response(response.body, { status: response.status, headers: h });
  },
};
