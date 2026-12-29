// Shopfront NG browser agent runtime (original code, written for this site).
// Runs the published agent network in the visitor's browser: the model request,
// carrying the published agent instructions, goes from the browser straight to
// the visitor's chosen OpenAI-compatible router with the visitor's own key.
// No key is stored in any published file; the page keeps it in sessionStorage.

export const ACTION_SCHEMAS = {
  get_shop_state: {
    description: "Read the shop details, full product catalog with prices and stock, delivery areas and fees, and the visitor's current cart.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
  search_products: {
    description: "Search the catalog by keyword and optional maximum price in naira.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Keyword such as charger, earbuds, power bank, case, cable." },
        maxPrice: { type: ["number", "null"], description: "Maximum price in Nigerian naira, or null." },
      },
      additionalProperties: false,
    },
  },
  add_to_cart: {
    description: "Add a product to the visitor's cart by product id.",
    parameters: {
      type: "object",
      properties: {
        productId: { type: "string" },
        qty: { type: "integer", minimum: 1 },
      },
      required: ["productId"],
      additionalProperties: false,
    },
  },
  set_cart_quantities: {
    description: "Set exact cart quantities. Quantity 0 removes the product.",
    parameters: {
      type: "object",
      properties: {
        items: {
          type: "array",
          items: {
            type: "object",
            properties: { productId: { type: "string" }, qty: { type: "integer", minimum: 0 } },
            required: ["productId", "qty"],
            additionalProperties: false,
          },
        },
      },
      required: ["items"],
      additionalProperties: false,
    },
  },
  place_demo_order: {
    description: "Place a demo order for the current cart. The visitor is asked to confirm first. No payment is collected and nothing is sent.",
    parameters: {
      type: "object",
      properties: {
        customerName: { type: "string" },
        deliveryArea: { type: "string", description: "One of the shop's listed delivery areas." },
      },
      required: ["customerName", "deliveryArea"],
      additionalProperties: false,
    },
  },
};

const MAX_STEPS = 12;
const MAX_DEPTH = 3;

export function validateNetwork(definition, frontMan) {
  const agents = definition?.tools;
  if (!Array.isArray(agents) || agents.length === 0) throw new Error("Network has no agents.");
  const names = agents.map((a) => a.name);
  if (new Set(names).size !== names.length) throw new Error("Duplicate agent names.");
  if (!names.includes(frontMan)) throw new Error("Front agent is missing from the network.");
  for (const a of agents) {
    if (!a.instructions) throw new Error(`Agent ${a.name} has no instructions.`);
    for (const t of a.tools || []) {
      if (typeof t !== "string") throw new Error(`Agent ${a.name} has a non-string tool.`);
      if (!names.includes(t) && !t.startsWith("website_")) {
        throw new Error(`Agent ${a.name} references unknown tool ${t}.`);
      }
    }
  }
  return new Map(agents.map((a) => [a.name, a]));
}

export function createRuntime({ definition, frontMan, actions, fetchFn, confirmFn, onEvent }) {
  const agents = validateNetwork(definition, frontMan);
  const emit = (e) => { try { onEvent?.(e); } catch { /* page hook only */ } };

  function toolsFor(agent) {
    return (agent.tools || []).map((t) => {
      if (t.startsWith("website_")) {
        const name = t.slice("website_".length);
        const schema = ACTION_SCHEMAS[name];
        if (!schema || !actions[name]) throw new Error(`Unknown site action ${name}.`);
        return { type: "function", function: { name: t, description: schema.description, parameters: schema.parameters } };
      }
      const sub = agents.get(t);
      return {
        type: "function",
        function: {
          name: t,
          description: sub.function?.description || `Ask the ${t} agent.`,
          parameters: sub.function?.parameters || {
            type: "object",
            properties: { request: { type: "string" } },
            required: ["request"],
          },
        },
      };
    });
  }

  async function runAction(name, args) {
    const action = actions[name];
    if (!action) return { ok: false, error: `Unknown action ${name}` };
    if (action.effect === "irreversible") {
      const state = actions.get_shop_state?.handler ? actions.get_shop_state.handler({}) : null;
      const approved = await confirmFn({ action: name, args, state });
      if (!approved) return { ok: false, error: "Visitor did not confirm. Nothing was done." };
    }
    try {
      const result = await action.handler(args || {});
      emit({ type: "action", name, args, result });
      return result;
    } catch (err) {
      return { ok: false, error: `Unknown outcome: ${err.message}` };
    }
  }

  async function runAgent(agentName, request, settings, depth, history) {
    if (depth > MAX_DEPTH) return "I could not finish that request. Please try a simpler one.";
    const agent = agents.get(agentName);
    const messages = [
      { role: "system", content: agent.instructions },
      ...(depth === 0 ? history.slice(-8) : []),
      { role: "user", content: request },
    ];
    for (let step = 0; step < MAX_STEPS; step++) {
      const res = await fetchFn(`${settings.baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(settings.apiKey ? { Authorization: `Bearer ${settings.apiKey}` } : {}),
        },
        body: JSON.stringify({
          model: settings.model,
          messages,
          tools: toolsFor(agent),
          tool_choice: "auto",
        }),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`Model provider returned ${res.status}. ${text.slice(0, 200)}`);
      }
      const data = await res.json();
      const msg = data.choices?.[0]?.message;
      if (!msg) throw new Error("Model provider returned no message.");
      if (!msg.tool_calls?.length) return msg.content || "";
      messages.push(msg);
      for (const call of msg.tool_calls) {
        const name = call.function.name;
        let args = {};
        try { args = JSON.parse(call.function.arguments || "{}"); } catch { args = {}; }
        emit({ type: "tool", agent: agentName, name, args });
        let result;
        if (name.startsWith("website_")) {
          result = await runAction(name.slice("website_".length), args);
        } else if (agents.has(name)) {
          result = { reply: await runAgent(name, args.request || JSON.stringify(args), settings, depth + 1, []) };
        } else {
          result = { ok: false, error: `Unknown tool ${name}` };
        }
        messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
      }
    }
    return "I reached my step limit for this message. Please ask again in a shorter way.";
  }

  return {
    agents: [...agents.keys()],
    async chat(request, settings, history = []) {
      if (!settings?.baseUrl || !settings?.model) throw new Error("Choose a model provider and model first.");
      return runAgent(frontMan, request, settings, 0, history);
    },
  };
}

export async function loadRuntime({ base = ".", actions, fetchFn = fetch, confirmFn, onEvent }) {
  const manifestRes = await fetchFn(`${base}/agent-manifest.json`);
  if (!manifestRes.ok) throw new Error("Could not read agent-manifest.json.");
  const manifest = await manifestRes.json();
  const network = manifest.networks?.[0];
  if (!network) throw new Error("Manifest lists no network.");
  const netRes = await fetchFn(`${base}/${network.hocon.replace(/^\.\//, "")}`);
  if (!netRes.ok) throw new Error("Could not read the network file.");
  const definition = await netRes.json();
  return { manifest, network, runtime: createRuntime({ definition, frontMan: network.front_man, actions, fetchFn, confirmFn, onEvent }) };
}
