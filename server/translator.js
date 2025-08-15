const API_URL = process.env.TRANSLATE_API_URL || "https://libretranslate.com/translate";
const API_KEY = process.env.TRANSLATE_API_KEY || "";
const TIMEOUT_MS = 7000;

function fetchWithTimeout(url, options = {}, ms = TIMEOUT_MS) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), ms);
  return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(id));
}

async function translateWithLibre(q, source, target) {
  const body = { q, source: source || "auto", target, format: "text" };
  if (API_KEY) body.api_key = API_KEY;
  const res = await fetchWithTimeout(API_URL, { method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error("LibreTranslate");
  const data = await res.json();
  const out = data && data.translatedText;
  if (!out) throw new Error("LibreTranslate");
  return out;
}

async function translateWithMyMemory(q, source, target) {
  const src = source && source !== "auto" ? source : "en";
  const params = new URLSearchParams({ q, langpair: `${src}|${target}` });
  const url = `https://api.mymemory.translated.net/get?${params.toString()}`;
  const res = await fetchWithTimeout(url, { method: "GET", headers: { "Accept": "application/json" } }, 7000);
  if (!res.ok) throw new Error("MyMemory");
  const data = await res.json();
  const out = data && data.responseData && data.responseData.translatedText;
  if (!out) throw new Error("MyMemory");
  return out;
}

export async function translateText(q, source, target) {
  if (!q || !target) return { ok: true, translated: q, provider: "none" };
  if (source === target) return { ok: true, translated: q, provider: "none" };
  try {
    const t = await translateWithLibre(q, source, target);
    return { ok: true, translated: t, provider: "LibreTranslate" };
  } catch (e1) {
    try {
      const t2 = await translateWithMyMemory(q, source, target);
      return { ok: true, translated: t2, provider: "MyMemory" };
    } catch (e2) {
      return { ok: false, translated: q, provider: "fallback" };
    }
  }
}
