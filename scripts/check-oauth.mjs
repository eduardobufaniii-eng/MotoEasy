import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  readFileSync(".env", "utf8")
    .split(/\r?\n/)
    .filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    })
);

const supabase = createClient(env.EXPO_PUBLIC_SUPABASE_URL, env.EXPO_PUBLIC_SUPABASE_ANON_KEY, {
  auth: { flowType: "pkce", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

const { data, error } = await supabase.auth.signInWithOAuth({
  provider: "google",
  options: { redirectTo: "nocorre://auth-callback", skipBrowserRedirect: true },
});

if (error) {
  console.log("ERRO:", error.message);
  process.exit(1);
}

console.log("authorize:", data.url);

const res = await fetch(data.url, { redirect: "manual" });
console.log("status:", res.status);
console.log("location:", (res.headers.get("location") || "").slice(0, 300));

const loc = res.headers.get("location") || "";
if (loc.includes("accounts.google.com")) {
  const g = await fetch(loc, { redirect: "manual" });
  const html = await g.text();
  console.log("google status:", g.status);
  console.log("google invalid_client:", /invalid_client|Error 401|Erro 401/i.test(html));
  console.log("google client_id ok:", loc.includes("880214500402-8psrlund5v4p301rmmua6tt390fcdtcf"));
}
