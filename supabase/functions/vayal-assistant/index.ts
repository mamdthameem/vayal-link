// VAYAL LINK AI Assistant: Supabase Edge Function.
// Uses Google Gemini's free tier. The key stays on the server (secret
// GEMINI_API_KEY from aistudio.google.com); the app only sends the chat.
// Deploy: Supabase dashboard > Edge Functions > Deploy a new function > Via Editor,
// name "vayal-assistant", paste this file, Deploy, and turn off "Verify JWT".
// Optional secret GEMINI_MODEL to switch models (default gemini-flash-latest).
const KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
const MODEL = Deno.env.get("GEMINI_MODEL") || "gemini-flash-latest";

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
    if (!KEY) return json({ error: "AI key missing" }, 500);
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": KEY },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: system }] },
        contents: messages.map((m: any) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
        generationConfig: { maxOutputTokens: 1500 },
      }),
    });
    if (r.status === 429) return json({ error: "Too many questions, try again in a minute" }, 429);
    if (!r.ok) return json({ error: `AI error ${r.status}` }, 502);
    const data = await r.json();
    const reply = (data?.candidates?.[0]?.content?.parts ?? [])
      .map((p: any) => p?.text ?? "")
      .join("")
      .trim();
    if (!reply) return json({ reply: null, refused: true });
    return json({ reply });
  } catch (_e) {
    return json({ error: "Bad request" }, 400);
  }
});
