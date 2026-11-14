"use client";

/** Lỗi ở tầng layout gốc (hiếm): phải tự dựng <html>/<body> vì layout không render được. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="vi">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#f3f7fc", color: "#0c1b33", margin: 0 }}>
        <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
          <div style={{ background: "#fff", borderRadius: 12, padding: 40, maxWidth: 560, textAlign: "center", boxShadow: "0 10px 30px rgba(12,27,51,.08)" }}>
            <h1 style={{ fontSize: 22, margin: "0 0 8px" }}>Đã xảy ra lỗi khi tải trang</h1>
            <p style={{ color: "#4a5f7d", margin: 0 }}>Vui lòng thử lại. Nếu lỗi lặp lại, hãy báo quản trị viên{error.digest ? ` kèm mã ${error.digest}` : ""}.</p>
            <button
              type="button"
              onClick={reset}
              style={{ marginTop: 24, height: 40, padding: "0 20px", borderRadius: 6, border: 0, background: "#0b5aa8", color: "#fff", fontSize: 14, fontWeight: 500, cursor: "pointer" }}
            >
              Thử lại
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
