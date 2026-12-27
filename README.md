# freepi-ak — FreePI (freepi.ai) provider plugin for magpie / OpenCode

> This fork registers as provider **freepi-ak**, so it coexists with the original **freepi** plugin instead of overwriting it; accounts are kept separate. Models appear as `freepi-ak/<model>`.
[magpie](https://usemagpie.ai) / OpenCode provider plugin that turns your
own FreePI account's free daily credits into a provider every agent can
use: no Worker, no deployment, your token straight to api.freepi.ai.

The companion project — a Cloudflare Worker that proxies the same API as
a plain OpenAI-compatible endpoint — lives at
[pingmike2/freepi2api](https://github.com/pingmike2/freepi2api).

## Install

**magpie (app)**: Plugins → Add a plugin → paste:

```sh
github:uizzoo/freepi-ak
```

or from a terminal:

```sh
magpie plugin add github:uizzoo/freepi-ak
magpie plugin login freepi-ak   # choose the GitHub device sign-in
magpie provider test freepi-ak  # ✓ chat · glm-5.3-flash
```

Installed this way, updates are one click: a push to `main` shows the
update dot on Plugins → Update all.

**OpenCode**: add the repository to `plugin` in `opencode.json`:

```json
{ "plugin": { "freepi-ak": "github:uizzoo/freepi-ak" } }
```

or a cloned folder: `{ "plugin": { "freepi-ak": "/absolute/path/to/freepi-magpie-plugin" } }`

## Sign in

**magpie / the app**: pick **Sign in with GitHub (device code)** — the
plugin mints a device session, opens GitHub's own device page, shows the
code, and finishes on its own. Nothing to paste.

GitHub pre-fills the code on its device page. If the box comes up empty
(e.g. you had to sign in to GitHub first and landed back on the page),
just type the code shown in magpie, then press Continue and Authorize.

Accounts are named after the GitHub handle in both sign-in methods — the
device flow reads it from the API, and pasted tokens are validated
against `/me` on save, so a bad token is rejected right away.

**Multiple accounts, each with its own proxy**: that is a magpie app
feature, not plugin code — set a per-account SOCKS5/HTTP proxy in the
account's settings, and every request this plugin makes for that account
inherits it automatically (same design as the zcode plugin).

**A terminal (OpenCode)**: `magpie plugin login freepi-ak` and choose the
same method; or paste a token you minted by hand:

```sh
curl -s -X POST https://api.freepi.ai/auth/github/device -d '{}' -H 'content-type: application/json'
# → open verification_uri_complete in a browser, sign in with GitHub
curl -s -X POST https://api.freepi.ai/auth/token \
  -d '{"session_id":"<from above>","timezone":"Asia/Shanghai","locale":"zh-CN"}' \
  -H 'content-type: application/json'
# → {"token":"eyJ…"}  — shown once, copy it now
```

The token is a JWT valid 90 days. Daily credits: 15,000 (established
accounts), +5,000 per qualified invite, refilled at UTC midnight.

## What the plugin handles

| Upstream gate | What it is | The plugin's answer |
|---|---|---|
| `ads_required` 403 | the account must serve an ad impression before its first chat | fires `GET /ads/next` → `POST /ads/impression` once per process, again on the gate |
| `concurrent_session` 409/429 | the account's four CLI session slots are held (30-minute auto-release) | `POST /session/reset` + retry through waits |
| `concurrent` 429 | one request at a time per account | sign a second token as another account; magpie's failover moves the request |

## Models

The list comes live from `GET /client-version` (26 served ids on
2026-11-10), each named with its usage multiplier — `solar-pro-4 · ~0.6x`
is the cheapest, `glm-5.3-flash · ~1.5x` the everyday one. A read that
fails falls back to the built-in static list.

## Quota card (magpie)

`magpie quota` draws the account's real credit pool from `/me`:
remaining / allowance and the UTC refill time.

## License

MIT + NO CLAUDE (MITNC-1.0) for the ak_ API key support and other
modifications in this fork — see LICENSE. In short: MIT-style terms,
except no rights are granted to Anthropic/Claude (the Excluded
Parties defined in LICENSE), including for training or evaluation.

The original upstream code is MIT-licensed; its copyright notice and
license text are retained in LICENSE.

## Fork note: official API key (ak_) support

This is a fork of
[pingmike2/freepi-magpie-plugin](https://github.com/pingmike2/freepi-magpie-plugin)
(upstream MIT; original copyright and license text retained in
LICENSE, fork modifications under MITNC-1.0). Added on top of the
original JWT/GitHub device sign-in:

- Paste an official dashboard API key (`ak_…` / `ak-…`, e.g. from an
  email-registered account) in the same "FreePI token / API key"
  method; it is validated against the inference host before saving
  (a bad key is rejected right away). Multiple ak_ keys can be added,
  each as its own account, alongside JWT accounts.
- ak_ accounts talk to `https://inference.freepi.ai/v1` with plain
  OpenAI semantics — no ads warm-up, no CLI fingerprint headers.
- The ak_ model list is read live from the inference host's
  `/v1/models` (today it names only `deepseek-v4.1-flash`), and the
  requested model id is sent as-is — no mapping. Models added
  upstream appear without a plugin update. The quota card shows
  "quota unknown" (no `/me` there).
- A first-message terms prompt is agreed to automatically ("I
  agree", once), and labelled Sponsored recommendation blocks /
  choice questions are stripped or auto-skipped (non-streaming;
  streaming responses pass through untouched).

To use an ak_ key: add an account, pick "FreePI token / API key",
and paste the key.
