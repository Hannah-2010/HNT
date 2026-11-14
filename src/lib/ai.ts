import "server-only";

/**
 * Lớp gọi AI dùng chung. Thứ tự ưu tiên:
 *  1. GEMINI_API_KEY    → Google Gemini (có gói miễn phí, đọc được PDF)
 *  2. ANTHROPIC_API_KEY → Anthropic Claude (trả phí)
 * Không có khoá nào → aiEnabled() = false và app chạy ở chế độ cơ bản.
 */
export const aiProvider = (): "gemini" | "anthropic" | null =>
  process.env.GEMINI_API_KEY ? "gemini" : process.env.ANTHROPIC_API_KEY ? "anthropic" : null;

export const aiEnabled = () => aiProvider() !== null;

type Block =
  | { type: "text"; text: string }
  | { type: "document"; source: { type: "base64"; media_type: string; data: string } };

export interface ChatMsg {
  role: "user" | "assistant";
  content: string | Block[];
}

interface Req {
  system: string;
  messages: ChatMsg[];
  maxTokens?: number;
}

async function callAnthropic(opts: Req) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": process.env.ANTHROPIC_API_KEY!,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
      max_tokens: opts.maxTokens ?? 4096,
      system: opts.system,
      messages: opts.messages,
    }),
  });
  if (!res.ok) throw new Error(`AI lỗi ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as { content: { type: string; text?: string }[] };
  return data.content.filter((b) => b.type === "text").map((b) => b.text).join("");
}

const FALLBACK_MODELS = ["gemini-flash-latest"];

async function callGemini(opts: Req) {
  const model = process.env.GEMINI_MODEL || "gemini-flash-lite-latest";
  const base = (process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com").replace(/\/$/, "");
  const contents = opts.messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts:
      typeof m.content === "string"
        ? [{ text: m.content }]
        : m.content.map((b) =>
            b.type === "text"
              ? { text: b.text }
              : { inline_data: { mime_type: b.source.media_type, data: b.source.data } },
          ),
  }));
  const init = {
    method: "POST",
    headers: { "x-goog-api-key": process.env.GEMINI_API_KEY!, "content-type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: opts.system }] },
      contents,
      generationConfig: { maxOutputTokens: opts.maxTokens ?? 4096, temperature: 0.2 },
    }),
  };
  // Model nhanh trước, model mạnh hơn làm dự phòng; mỗi model thử tối đa 2 lần khi quá tải tạm thời.
  const models = [model, ...FALLBACK_MODELS.filter((m) => m !== model)];
  let res!: Response;
  outer: for (const m of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      res = await fetch(`${base}/v1beta/models/${m}:generateContent`, {
        ...init,
        signal: AbortSignal.timeout(25000),
      }).catch(() => new Response("timeout", { status: 504 }));
      if (res.ok) break outer;
      if (![429, 500, 503, 504].includes(res.status)) break outer; // lỗi không thể thử lại (400, 401…)
      if (attempt === 0) await new Promise((r) => setTimeout(r, 800));
    }
  }
  if (!res.ok) throw new Error(`Gemini lỗi ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  return (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
}

/** Gọi mô hình AI đang được cấu hình. Ném lỗi nếu chưa có khoá nào. */
export async function claude(opts: Req): Promise<string> {
  const p = aiProvider();
  if (p === "gemini") return callGemini(opts);
  if (p === "anthropic") return callAnthropic(opts);
  throw new Error("Chưa cấu hình GEMINI_API_KEY hoặc ANTHROPIC_API_KEY");
}

export function extractJson<T>(text: string): T {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("AI không trả về JSON hợp lệ");
  return JSON.parse(text.slice(start, end + 1)) as T;
}
