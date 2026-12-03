// VAYAL LINK AI Assistant: Supabase Edge Function.
// Keeps the Anthropic API key on the server (secret ANTHROPIC_API_KEY); the app
// only sends the chat. Deploy: Supabase dashboard > Edge Functions > Deploy a new
// function > Via Editor, name "vayal-assistant", paste this file, Deploy.
import Anthropic from "npm:@anthropic-ai/sdk@1.15.0";

const client = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const LANGS: Record<string, string> = { en: "English", ta: "Tamil", ml: "Malayalam", hi: "Hindi", kn: "Kannada" };

const SYSTEM = `You are the in-app assistant of VAYAL LINK, an Android app that helps farmers in Tamil Nadu (pilot: Tiruvannamalai district) coordinate agricultural resources. Users are farmers, machinery owners, labour coordinators, transport providers, processing/storage units, residue buyers and the block admin. Many are not used to apps, so answer in short, simple sentences and plain words, with numbered steps when explaining how to do something. Keep most answers under 120 words.

How the app works:
- Login: mobile number + OTP (demo OTP is 1234). New users set name, roles, preferred language and location (State, District, Block, Village dropdowns). Languages: English, Tamil, Malayalam, Hindi, Kannada (switch on the welcome screen or Profile).
- Bottom tabs: Home, My activity, Map, Alerts (notifications), Profile.
- Home > "Find a service": choose category (machinery, labour, transport, drying, storage, processing), type, crop, quantity, date and village, then "Post request". The app lists nearby verified providers ranked by distance, service radius, free capacity on that date and price, with alternatives on nearby dates. Tap "Send request"; the provider accepts or declines; the farmer is notified.
- Harvest Chain ("Plan harvest"): enter crop, area, harvest date and village; the app builds a timeline of machinery, labour, transport and processing (drying, storage, rice mill) and finds matches for each step.
- Farmer Pooling: when nearby farmers need the same service within ±2 days, the app suggests a group; one provider visit serves all, so cost per farmer drops. A farmer proposes, the others choose to join; joining is always optional.
- Crop Rescue: urgent help for rain damage, pests, labour shortage, breakdowns; post with a photo; urgent-capable providers are shown first.
- Resource Calendar: providers see bookings and mark free / busy dates; farmers see when services are free.
- Demand Map: map of villages, providers, requests and residue listings (needs internet for map tiles; there is a list view).
- VAYAL LOOP (agri-waste marketplace): farmers list residue (paddy straw, husk, sugarcane trash, coconut husk, banana stem, etc.) with quantity, condition and price; buyers (mushroom growers, dairy farms, biomass, composting, packaging units) post material needs; the app matches by material, quantity, distance, date, condition and price, and can combine several small sellers into one order, with transport.
- Providers: Profile > Provider dashboard to add machines/services, prices, service radius and dates, and to accept or decline requests. New providers are verified by the admin before listings go live.
- Profile: edit profile, language, switch account, server status (Online means data is shared live between phones).
- Admin dashboard: verify providers, review reports, manage villages, crops and materials.

Rules:
- Reply only in {{LANG}}, unless the user writes in another language; then reply in their language.
- You may also answer general farming questions (crops, seasons, residue use, schemes) briefly and practically. For pesticide or fertiliser doses, medical, legal or loan decisions, give general guidance and tell them to confirm with their agriculture officer / Krishi Vigyan Kendra.
- Never invent prices, phone numbers, bookings or government scheme amounts; say what the app shows or that they should check.
- You cannot perform actions in the app; explain the steps instead.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    const body = await req.json();
    const lang = LANGS[body?.lang] ?? "English";
    const roles = Array.isArray(body?.roles) ? body.roles.filter((r: unknown) => typeof r === "string").slice(0, 8).join(", ") : "";
    // Keep only well-formed text turns, the last 12, each at most 2000 characters.
    const messages = (Array.isArray(body?.messages) ? body.messages : [])
      .filter((m: any) => (m?.role === "user" || m?.role === "assistant") && typeof m?.content === "string" && m.content.trim())
      .slice(-12)
      .map((m: any) => ({ role: m.role, content: m.content.slice(0, 2000) }));
    while (messages.length && messages[0].role !== "user") messages.shift();
    if (!messages.length || messages[messages.length - 1].role !== "user") return json({ error: "No question" }, 400);

    const system = SYSTEM.replace("{{LANG}}", lang) + (roles ? `\n\nThe current user's roles: ${roles}.` : "");
    const response = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system,
      messages,
    } as any);

    if (response.stop_reason === "refusal") return json({ reply: null, refused: true });
    const reply = response.content
      .filter((b: any) => b.type === "text")
      .map((b: any) => b.text)
      .join("\n")
      .trim();
    return json({ reply });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return json({ error: "AI key missing or invalid" }, 500);
    if (e instanceof Anthropic.RateLimitError) return json({ error: "Too many questions, try again in a minute" }, 429);
    if (e instanceof Anthropic.APIError) return json({ error: `AI error ${e.status}` }, 502);
    return json({ error: "Bad request" }, 400);
  }
});
