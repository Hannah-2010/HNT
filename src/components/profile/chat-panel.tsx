"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, RotateCcw, Send, Sparkles, User as UserIcon } from "lucide-react";
import { Badge, Reveal } from "@/components/ui/primitives";

interface Msg {
  role: "user" | "assistant";
  content: string;
  mode?: "ai" | "basic";
  error?: boolean;
}

const GREETING: Msg = {
  role: "assistant",
  content:
    "Xin chào! Mình là trợ lý hỗ trợ hệ thống Lý lịch khoa học. Bạn có thể hỏi về nhập hồ sơ, đính kèm PDF, xuất Word/PDF, ràng buộc học vị, trạng thái duyệt tài khoản… Hoặc chọn nhanh một câu gợi ý bên dưới.",
};

const SUGGEST = [
  "Làm sao để xuất CV ra Word và PDF?",
  "Cách đính kèm file PDF cho bài báo?",
  "Tại sao số điện thoại hoặc CCCD bị báo đỏ?",
  "Khi nào tôi chọn được học hàm Phó giáo sư?",
  "Nhập hồ sơ từ CV bằng AI như thế nào?",
  "Kiểm tra bài báo có thật không?",
  "Làm sao tìm bài báo theo tên tác giả hoặc đơn vị?",
];

/** Chuyển **đậm** thành thẻ <strong>, giữ xuống dòng. */
function renderText(text: string) {
  return text.split("\n").map((line, i) => (
    <p key={i} className={line.trim() === "" ? "h-2" : "my-0.5"}>
      {line.split(/(\*\*[^*]+\*\*)/g).map((part, j) =>
        part.startsWith("**") && part.endsWith("**") ? <strong key={j}>{part.slice(2, -2)}</strong> : part,
      )}
    </p>
  ));
}

export function ChatPanel() {
  const [msgs, setMsgs] = useState<Msg[]>([GREETING]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight, behavior: "smooth" });
  }, [msgs, busy]);

  async function send(text: string) {
    const t = text.trim();
    if (!t || busy) return;
    const next: Msg[] = [...msgs, { role: "user", content: t }];
    setMsgs(next);
    setInput("");
    setBusy(true);
    try {
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.filter((m) => !m.error).map(({ role, content }) => ({ role, content })) }),
      });
      const data = (await r.json().catch(() => ({}))) as { reply?: string; error?: string; mode?: "ai" | "basic" };
      if (!r.ok || !data.reply) {
        const why =
          r.status === 401 ? "Phiên đăng nhập đã hết hạn, vui lòng tải lại trang và đăng nhập lại." : (data.error ?? "Có lỗi xảy ra, vui lòng thử lại.");
        setMsgs([...next, { role: "assistant", content: why, error: true }]);
      } else {
        setMsgs([...next, { role: "assistant", content: data.reply, mode: data.mode }]);
      }
    } catch {
      setMsgs([...next, { role: "assistant", content: "Mất kết nối mạng. Vui lòng kiểm tra Internet và thử lại.", error: true }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Reveal delay={100} className="mt-8 max-w-4xl">
      <div className="overflow-hidden rounded-lg border border-line bg-bg">
        <div className="flex items-center justify-between border-b border-line bg-subtle px-5 py-3">
          <div className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-full bg-accent text-white">
              <Bot size={17} />
            </span>
            <div>
              <p className="text-[14px] font-medium leading-tight">Trợ lý hỗ trợ</p>
              <p className="text-[12px] text-faint">Trả lời theo đúng chức năng hệ thống và tình trạng hồ sơ của bạn</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMsgs([GREETING])}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] text-muted hover:bg-bg hover:text-fg"
          >
            <RotateCcw size={14} /> Cuộc trò chuyện mới
          </button>
        </div>

        <div ref={box} className="h-[440px] space-y-4 overflow-y-auto p-5" aria-live="polite">
          {msgs.map((m, i) => (
            <div key={i} className={`flex gap-3 ${m.role === "user" ? "flex-row-reverse" : ""}`}>
              <span
                className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-full ${
                  m.role === "user" ? "bg-inverse text-accent" : "bg-accent text-white"
                }`}
              >
                {m.role === "user" ? <UserIcon size={14} /> : <Bot size={14} />}
              </span>
              <div className={`max-w-[78%] ${m.role === "user" ? "text-right" : ""}`}>
                <div
                  className={`inline-block rounded-lg px-4 py-2.5 text-left text-[14px] leading-relaxed ${
                    m.role === "user"
                      ? "bg-accent text-white"
                      : m.error
                        ? "border border-[#f3c4c4] bg-[#fdecec] text-danger"
                        : "border border-line bg-subtle/60"
                  }`}
                >
                  {renderText(m.content)}
                </div>
                {m.role === "assistant" && m.mode && i > 0 && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-faint">
                    {m.mode === "ai" ? (
                      <>
                        <Sparkles size={11} /> Trả lời bằng AI
                      </>
                    ) : (
                      "Trả lời tự động theo tài liệu hướng dẫn"
                    )}
                  </p>
                )}
              </div>
            </div>
          ))}
          {busy && (
            <div className="flex items-center gap-3">
              <span className="grid size-7 place-items-center rounded-full bg-accent text-white">
                <Bot size={14} />
              </span>
              <Badge>Đang soạn câu trả lời…</Badge>
            </div>
          )}
        </div>

        <div className="border-t border-line p-4">
          <div className="mb-3 flex flex-wrap gap-2">
            {SUGGEST.map((s) => (
              <button
                key={s}
                type="button"
                disabled={busy}
                onClick={() => send(s)}
                className="rounded-full border border-line-strong px-3 py-1 text-[13px] text-muted hover:bg-subtle hover:text-fg disabled:opacity-50"
              >
                {s}
              </button>
            ))}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Nhập câu hỏi của bạn…"
              aria-label="Câu hỏi"
              maxLength={500}
              className="h-11 flex-1 rounded-md border border-line-strong bg-bg px-4 text-[14px]"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="inline-flex h-11 items-center gap-2 rounded-md bg-accent px-5 text-[14px] font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              <Send size={15} /> Gửi
            </button>
          </form>
        </div>
      </div>
    </Reveal>
  );
}
