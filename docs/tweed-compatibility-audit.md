# Tweed compatibility audit

Audit baseline: `tweed-offscreen-diagnostics` commit `b3b2d6bdf48e725c4009a3af8863bbd52842b96a`.

This document separates verified Chromium behavior from Tweed compatibility that still needs a real-device test. Tweed's public documentation describes support for *compatible* Chrome Web Store Manifest V3 extensions, but does not publish a complete API-by-API compatibility matrix. Therefore an API not mentioned below is **unverified**, not automatically unsupported.

## Capability inventory

| Capability | Used by Adaptation Tweed | Impact if unavailable | Current verdict |
|---|---|---|---|
| Manifest V3 service worker | Background processing | Extension cannot start normally | Required by package; Chrome CI passes |
| `storage.local` | Library settings, source registry, progress | Core library unusable | Required; Chrome tests cover storage |
| `storage.session` | Temporary cache and Cloudflare state | Some caching falls back; behavior may degrade | Optional in several call sites |
| `runtime.connect/onConnect` | Background ↔ Paperback host messaging | Paperback host cannot communicate | Required for Paperback |
| `runtime.getURL` | Extension resource URLs | Pages and resources cannot be resolved | Required throughout |
| `runtime.getContexts` | Find/recover offscreen host after worker restart | Paperback host lifecycle cannot be managed safely | Required for Paperback |
| `offscreen.createDocument/closeDocument` | Creates the DOM host for Paperback | Paperback sources cannot run | Required for Paperback; not documented by Tweed |
| `declarativeNetRequest` | Temporary request headers and persistent image headers for Paperback | Some sources/images needing custom headers fail | Partial Paperback capability; Tweed support unverified |
| `cookies.getAll` | Reuses site login/Cloudflare cookies for Paperback requests | Authenticated sources may fail | Optional fallback exists; Tweed support unverified |
| `tabs.query/create/update/onUpdated` | Active-page detection, navigation, login and reader flows | Navigation and page workflows degrade | Core workflow; Tweed support unverified |
| `scripting.executeScript` | Injects reader, prompt and detection scripts | In-page reader/detection may fail | Important; Tweed support unverified |
| `permissions.request/contains` | Requests per-site access | Sources cannot fetch protected sites | Important; Tweed support unverified |
| `alarms` and `notifications` | Scheduled checks and alerts | Background alerts may be unavailable | Secondary; Tweed support unverified |
| IndexedDB / Fetch / DOM / iframe sandbox | Library database, requests, parsing and source isolation | Core reader or Paperback runtime may fail | Web platform features; real Tweed validation still required |

## Feature-level assessment

- **Library and progress tracking:** depends on service worker messaging, `storage.local`, IndexedDB and extension pages. Chromium CI covers the principal library flows.
- **Reader and on-page controls:** additionally depend on `tabs` and `scripting.executeScript`. Chromium CI covers these flows, but no Tweed device run has been performed.
- **Site configs and search:** depend on host-permission requests and background fetch. Tweed's permission behavior must be tested with an actual site.
- **Paperback:** has the strictest requirements. The host uses `offscreen.createDocument`, `runtime.getContexts`, runtime ports, sandboxed iframes and (for some sources) declarative network rules and cookies. Tweed's public material does not confirm the first two APIs. Paperback must be considered **unverified on Tweed** until a device test confirms them.
- **Media servers / AniList:** depend on additional fetch, tab, storage and permission behavior; not validated in Tweed.

## Changes made on the Tweed branch

1. The extension's visible manifest identity is changed to **Adaptation Tweed / Tweed**, and its homepage points to this repository.
2. Paperback is no longer advertised as supported merely because `chrome.offscreen` exists. The runtime gate now also requires `offscreen.createDocument`, `offscreen.closeDocument` and `runtime.getContexts`, which the host actually calls.
3. The original Chrome behavior is retained; this is capability detection, not a replacement for the offscreen architecture.

## Required validation before calling it Tweed-compatible

1. Install the generated package through Tweed's own Extensions interface on iPadOS/iOS.
2. Verify extension startup, options page, popup, storage persistence and permission prompts.
3. Add a normal site configuration; search, add a series, load a chapter and save reading progress.
4. Verify content-script injection and reader navigation on a real chapter page.
5. Test scheduled update checks and notification delivery.
6. Install a Paperback repository and test host creation, sandbox CSP preflight, source evaluation, search, chapter list, page images, custom headers and logged-in/cookie-dependent sources.
7. Repeat after closing/reopening Tweed and after the extension service worker has been suspended.

A Chromium Playwright pass is not a substitute for these Tweed tests. Until the above run on a real Tweed installation, the honest status is: **Chrome verified; Tweed compatibility in progress**.

## References

- Tweed extension support: https://tweedbrowser.com/support/extensions/
- Tweed's public extension compatibility notes: https://tweedbrowser.com/chrome-extensions-iphone/
- Chrome Offscreen API reference: https://developer.chrome.com/docs/extensions/reference/api/offscreen
