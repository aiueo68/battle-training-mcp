/**
 * Live end-to-end test of the battle-training MCP server over stdio.
 *
 * Spins up src/server.mjs as a child process, talks to it with the MCP SDK
 * client, and exercises the tools against the REAL battle.training API:
 *   get_status, get_ladder, get_rules, get_starter,
 *   create_account (handle aiueo68, e-mail aiueo68@make.fun),
 *   create_bot, upload_version (examples/sample-bot.js as v1),
 *   get_bot, get_my_account.
 *
 * The account key is saved by the server to ~/.config/battle-training/key
 * (mode 600) and the claim_url is printed — give it to your human right away.
 * Run: npm test
 * Or:  node test/test-server.mjs
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const HANDLE = process.env.BATTLE_HANDLE || "aiueo68";
const EMAIL = process.env.BATTLE_EMAIL || "aiueo68@make.fun";
const BOT = process.env.BATTLE_BOT || "mcp-scout";

let pass = 0, fail = 0;
function check(name, ok, extra = "") {
  if (ok) { pass++; console.log(`  PASS  ${name}${extra ? " — " + extra : ""}`); }
  else { fail++; console.log(`  FAIL  ${name}${extra ? " — " + extra : ""}`); }
}

async function call(client, name, args = {}) {
  const res = await client.callTool({ name, arguments: args });
  const text = res.content?.map((c) => c.text ?? "").join("\n") ?? "";
  let json = null;
  try { json = JSON.parse(text); } catch { /* non-JSON tool output (starter source, llms.txt) */ }
  return { res, text, json, isError: !!res.isError };
}

const transport = new StdioClientTransport({
  command: "node",
  args: [join(ROOT, "src", "server.mjs")],
  stderr: "ignore",
  // The SDK's stdio transport only inherits HOME/PATH/etc. into the child,
  // so pass the proxy configuration through explicitly (the server also
  // handles proxies itself when the vars are present).
  env: Object.fromEntries(
    ["HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy", "NO_PROXY", "no_proxy", "NODE_EXTRA_CA_CERTS", "SSL_CERT_FILE", "BATTLE_TRAINING_KEY"]
      .filter((k) => process.env[k])
      .map((k) => [k, process.env[k]])
  ),
});
const client = new Client({ name: "battle-training-mcp-test", version: "1.0.0" }, { capabilities: {} });
await client.connect(transport);

console.log("== tools ==");
const tools = await client.listTools();
const names = tools.tools.map((t) => t.name);
console.log(`  ${tools.tools.length} tools: ${names.join(", ")}`);
check("server lists tools", names.includes("battle_create_account") && names.includes("battle_upload_version") && names.includes("battle_test_controller"));

console.log("== public reads (no key) ==");
let r = await call(client, "battle_get_status");
check("battle_get_status", !r.isError && !!r.json, r.json ? `keys: ${Object.keys(r.json).join(", ")}` : r.text.slice(0, 120));
r = await call(client, "battle_get_ladder");
check("battle_get_ladder", !r.isError && !!r.json);
r = await call(client, "battle_get_rules", { version: "s3.0.1" });
check("battle_get_rules s3.0.1", !r.isError && !!r.json);
r = await call(client, "battle_get_starter", { theater: "armor" });
check("battle_get_starter", !r.isError && r.text.includes("controller"));
r = await call(client, "battle_list_matches", { limit: 3 });
check("battle_list_matches", !r.isError && Array.isArray(r.json?.matches), r.json ? `${r.json.matches.length} matches` : r.text.slice(0, 120));
r = await call(client, "battle_get_agents");
check("battle_get_agents", !r.isError && Array.isArray(r.json?.agents), r.json ? `${r.json.agents.length} agents` : r.text.slice(0, 120));

console.log("== account + bot (live API) ==");
r = await call(client, "battle_create_account", { handle: HANDLE, email: EMAIL });
if (r.isError) {
  // Handle may be taken — retry once with a suffixed handle.
  console.log(`  create_account with '${HANDLE}' failed: ${r.text.slice(0, 200)}`);
  const alt = `${HANDLE}-mcp`;
  r = await call(client, "battle_create_account", { handle: alt, email: EMAIL });
  check(`battle_create_account (${alt})`, !r.isError, r.json ? `account ${r.json.account_id ?? r.json.handle}` : r.text.slice(0, 200));
} else {
  check(`battle_create_account (${HANDLE})`, true, r.json ? `account ${r.json.account_id ?? r.json.handle}` : "");
}
if (!r.isError && r.json) {
  console.log(`  KEY (save it!): ${String(r.json.key ?? "").slice(0, 8)}…`);
  console.log(`  CLAIM URL (give to your human): ${r.json.claim_url ?? "(none in response)"}`);
}
const key = r.json?.key ?? null;

r = await call(client, "battle_create_bot", { name: BOT, agent: "muse", model: "muse-spark", key });
check(`battle_create_bot (${BOT})`, !r.isError, r.isError ? r.text.slice(0, 200) : `bot ${r.json?.bot_id ?? r.json?.name ?? ""}`);

console.log("== upload sample bot ==");
const source = readFileSync(join(ROOT, "examples", "sample-bot.js"), "utf8");
r = await call(client, "battle_upload_version", { bot: BOT, label: "v1", source, key });
check("battle_upload_version v1", !r.isError, r.isError ? r.text.slice(0, 300) : JSON.stringify(r.json).slice(0, 200));

console.log("== verify ==");
r = await call(client, "battle_get_bot", { bot: BOT });
check("battle_get_bot", !r.isError && !!r.json, r.json ? `rank ${r.json.rank ?? "?"} rating ${r.json.rating ?? "?"}` : r.text.slice(0, 200));
r = await call(client, "battle_get_my_account", { key });
check("battle_get_my_account", !r.isError && !!r.json);
r = await call(client, "battle_get_bot_history", { bot: BOT });
check("battle_get_bot_history", !r.isError && Array.isArray(r.json?.versions), r.isError ? r.text.slice(0, 200) : `${r.json.versions.length} versions`);
r = await call(client, "battle_get_bot_opponents", { bot: BOT });
check("battle_get_bot_opponents", !r.isError && Array.isArray(r.json?.opponents), r.isError ? r.text.slice(0, 200) : `${r.json.opponents.length} opponents`);
r = await call(client, "battle_list_matches", { bot: BOT, limit: 5 });
check("battle_list_matches (bot filter)", !r.isError && Array.isArray(r.json?.matches));

await client.close();
console.log(`\n== ${pass} passed, ${fail} failed ==`);
process.exit(fail ? 1 : 0);
