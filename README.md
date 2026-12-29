# Shopfront NG — deployed, not submitted

Open Agentic Web Challenge entry, built 29 Dec 2026. Deployed free on GitHub Pages
(HTTPS) on 29 Dec 2026 after Francis approved deployment:
**https://francis244.github.io/shopfront-ng/** (repo: Francis244/shopfront-ng).
Verified live 29 Dec 2026: page, manifest, network, links, runtime, bridge and
agent-card all return 200 with `Access-Control-Allow-Origin: *`. **Not submitted yet** —
Devpost submission and the demo video in Francis's own voice are still pending.

What it is: a fictional Enugu phone-accessories demo shop (sample prices, no payment)
published as an open agentic website. Customers and other agents can ask, compare,
fill a visible cart and place a demo order by chat. The assistant runs in the
visitor's browser with the visitor's own key (Otari/OpenRouter/any OpenAI-compatible
CORS provider), so the seller pays nothing for AI calls. A "Make yours" generator
lets any small seller download starter agent files, free, in the browser.

Files:
- `index.html` — shop, cart with quantity controls, chat (`data-agent-check` marks),
  ⚙ AI model settings (key in session storage only), sample queries, Make-yours generator,
  confirmation dialog for the irreversible demo order
- `runtime/shopfront-runtime.js` — original browser runtime written for this site:
  loads manifest + network, validates them, runs the 3-agent tool loop in the browser,
  model request (with published instructions) goes browser → visitor's router,
  irreversible actions ask the visitor to confirm first, bounded steps/depth
- `agent-manifest.json` — network `shopfront_ng`, front agent `shop_assistant`,
  Otari BYOK router, closed peer policy, `actions.agentTools`
- `shopfront_ng.network.json` — 3 agents (`shop_assistant`, `product_finder`,
  `order_helper`) calling grounded `website_*` actions; data-only, no secrets
- `site-actions.js` — catalog/cart/demo-order logic (read/write/irreversible)
- `bridge/action-bridge.html` — shares only read actions with other agentic sites
- `.well-known/agent-card.json` — discovery card
- `links.json`, `_headers` — empty peer map; CORS `*` for Cloudflare Pages/Netlify

Note on the runtime: the challenge repo's reference runtime was not copied (its clone
failed an execution-risk check), so this site ships its own runtime implementing the
published spec behaviour. The official conformance checker has therefore **not** been
run yet; it must be run against the public HTTPS URL after deploy, and any FAIL fixed
before submitting. Deadline 11 Jan 2027 17:00 WAT; aim submit 10 Jan.

Local test (from `~/workspace/open-agentic-web/`):
```bash
python3 validate.py          # manifest/network/actions consistency — PASS 29 Dec
node --test tests/runtime.test.mjs   # scripted-model runtime tests — 4/4 PASS 29 Dec
node serve.mjs 8080          # http://localhost:8080/ with CORS headers
```
Live chat test needs Francis's own low-limit Otari/OpenRouter key entered in the page
(never in chat/files).
