import { publicEvidence } from "../../../src/disclosure-library.ts";
import settings from "../../../monitoring/ai-config.json";
import { createSharedChat } from "./shared-chat.ts";

function defaultKey(name: string, legacy: string) {
  const values = JSON.parse(Deno.env.get(name) || "{}");
  return values.default || Deno.env.get(legacy) || "";
}

Deno.serve(createSharedChat({
  projectUrl: Deno.env.get("SUPABASE_URL") || "",
  workspace: Deno.env.get("KDP_CHAT_WORKSPACE_ID") || "",
  publishableKey: defaultKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY"),
  quotaKey: defaultKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY"),
  geminiKey: Deno.env.get("KDP_CHAT_GEMINI_KEY") || "",
  model: settings.model,
  corpus: publicEvidence,
}));
