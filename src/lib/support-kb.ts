/**
 * Cơ sở tri thức của trợ lý hỗ trợ. Dùng cho 2 việc:
 *  1. Nạp vào prompt để AI trả lời đúng theo hệ thống thật (không bịa tính năng).
 *  2. Trả lời tự động (không cần AI) bằng so khớp từ khoá khi AI không khả dụng.
 * Khi thêm/đổi tính năng, cập nhật tại đây.
 */
export interface KbEntry {
  id: string;
  title: string;
  keywords: string[]; // viết không dấu, chữ thường
  answer: string;
  adminOnly?: boolean;
}

export const KB: KbEntry[] = [
  {
    id: "login",
    title: "Đăng nhập & khoá tài khoản",
    keywords: ["dang nhap", "google", "tai khoan", "duyet", "cho duyet", "pending", "quen mat khau", "mat khau", "khoa", "tu choi", "bi khoa"],
    answer:
      "Hệ thống đăng nhập bằng Google (email của trường hoặc Gmail cá nhân; chọn đúng trường ở trang đăng nhập), không có mật khẩu riêng. Đăng nhập lần đầu là vào dùng được ngay, không cần chờ duyệt. Admin có thể khoá tài khoản khi cần; nếu bạn thấy thông báo tài khoản bị khoá, hãy liên hệ Admin của khoa/trường. Quên mật khẩu thì khôi phục ở tài khoản Google của bạn.",
  },
  {
    id: "edit",
    title: "Cách chỉnh sửa hồ sơ",
    keywords: ["chinh sua", "sua", "edit", "them", "luu", "huy", "cap nhat", "nhap lieu", "ho so"],
    answer:
      "Vào “Hồ sơ khoa học”, bấm “Chỉnh sửa” (phải bật chế độ này mới thêm/sửa được). Chọn tab cần nhập (Thông tin cơ bản, Đào tạo, Công tác, Đề tài, Công bố, Giải thưởng, Thông tin bổ sung), bấm “Thêm” để nhập mục mới, rồi bấm “Lưu thay đổi” ở góc trên bên phải. Bấm “Huỷ” để bỏ các thay đổi chưa lưu.",
  },
  {
    id: "phone-id",
    title: "Số điện thoại & CCCD báo đỏ",
    keywords: ["so dien thoai", "dien thoai", "sdt", "cccd", "bao do", "10 so", "12 so", "can cuoc", "thieu so", "di dong"],
    answer:
      "Số điện thoại phải đủ 10 chữ số và CCCD phải đủ 12 chữ số. Nếu thiếu hoặc thừa, ô sẽ viền đỏ kèm thông báo ngay để bạn nhập lại; chỉ nhập chữ số (có thể có khoảng trắng/dấu chấm). Hồ sơ chỉ lưu được khi các ô này hợp lệ hoặc để trống.",
  },
  {
    id: "dates",
    title: "Nhập ngày tháng",
    keywords: ["ngay", "thang", "nam sinh", "ngay sinh", "tuong lai", "dd/mm", "lich", "ngay cap", "ngay khong hop le"],
    answer:
      "Ngày nhập theo thứ tự ngày/tháng/năm (dd/mm/yyyy), có thể gõ liền 8 chữ số hoặc bấm biểu tượng lịch. Không được chọn ngày ở tương lai; ngày cấp CCCD không được trước ngày sinh, ngày kết thúc công tác không được trước ngày bắt đầu. Hệ thống báo đỏ ngay khi ngày không hợp lệ.",
  },
  {
    id: "lists",
    title: "Danh sách chọn, tìm nhanh và mục “Khác”",
    keywords: ["tinh", "que quan", "dan toc", "danh sach", "kinh lup", "tim kiem", "chuc vu", "khac", "tu nhap", "linh vuc"],
    answer:
      "Các ô như tỉnh/thành, quê quán, dân tộc, chức vụ, khoa, quốc gia… là danh sách chọn có ô tìm kiếm (kính lúp) ở đầu danh sách: gõ vài chữ để lọc nhanh, không cần dấu. Chức vụ, chức danh công tác và lĩnh vực giảng dạy có mục “Khác” để tự nhập nếu không có trong danh sách.",
  },
  {
    id: "degree",
    title: "Học vị, học hàm và ràng buộc",
    keywords: ["hoc vi", "hoc ham", "pho giao su", "giao su", "pgs", "gs", "tien si", "thac si", "luan an", "luan van", "khoa luan", "hoi dong", "huong dan", "chuc danh"],
    answer:
      "Vào tab Đào tạo → Thêm → Học vị hoặc Học hàm. Tên đề tài tốt nghiệp tự chuẩn hoá theo bậc: Tiến sĩ là “luận án”, Thạc sĩ là “luận văn”, Đại học là “khóa luận”. Ràng buộc: chọn học hàm Phó giáo sư/Giáo sư cần có học vị Tiến sĩ; tham gia hội đồng cần tối thiểu Tiến sĩ; làm người hướng dẫn cần tối thiểu Thạc sĩ. Hệ thống tự cập nhật chức danh/học vị cao nhất kèm năm đạt được.",
  },
  {
    id: "projects",
    title: "Đề tài nghiên cứu",
    keywords: ["de tai", "nghiem thu", "nam nghiem thu", "khong dat", "xep hang", "kinh phi", "cap de tai", "chu nhiem"],
    answer:
      "Tab Đề tài → Thêm: nhập tên đề tài, năm bắt đầu, đề tài cấp, xếp hạng, chức vụ và kinh phí. Năm nghiệm thu là bắt buộc, trừ khi xếp hạng là “Không đạt” hoặc “Chưa nghiệm thu”. Năm nghiệm thu không được trước năm bắt đầu và các năm không được ở tương lai.",
  },
  {
    id: "publications",
    title: "Công bố khoa học: thêm, tìm bài, đính kèm PDF",
    keywords: ["cong bo", "bai bao", "hoi thao", "sach", "giao trinh", "doi", "tim bai", "pdf", "dinh kem", "file", "link", "tap chi", "issn", "trung ten"],
    answer:
      "Tab Công bố khoa học → Thêm, có 3 cách: (1) Nhập thủ công; (2) “Tìm theo DOI / tên bài” — tìm theo tên bài/DOI, tên tác giả, đơn vị công tác, email tác giả (qua ORCID công khai) hoặc ORCID, có nút “Bài của tôi”; hệ thống liệt kê các bài tìm được để bạn bấm “Chọn” đúng bài (kể cả khi nhiều bài trùng tên); (3) “Tải file bài báo” — lưu file PDF và tự đọc để điền sẵn thông tin, bạn kiểm tra rồi lưu. Mỗi công bố có cột “File PDF” để đính kèm/xem lại ngay trên hệ thống (tối đa 10MB mỗi file, 30 file mỗi người; bài đã có DOI/đường dẫn thì không cần đính kèm PDF). Tên bài là liên kết: bấm vào sẽ mở bài nghiên cứu qua DOI hoặc link bạn nhập.",
  },
  {
    id: "quartile",
    title: "Xếp hạng Q1–Q4 của tạp chí (SCImago SJR)",
    keywords: ["q1", "q2", "q3", "q4", "quartile", "xep hang", "scimago", "sjr", "scopus", "isi", "hang q", "chi so", "tap chi q"],
    answer:
      "Trong hộp thoại công bố (bài báo/hội thảo), mục “Xếp hạng tạp chí (SCImago SJR)”: bấm “Tra cứu Q tự động” để hệ thống tra theo ISSN hoặc tên tạp chí, sau đó chọn đúng lĩnh vực/chuyên ngành của bài (mỗi lĩnh vực có hạng Q riêng). Nếu hệ thống chưa nạp dữ liệu SJR hoặc không tìm thấy, bấm “Mở trên SCImago” để tra rồi chọn hạng Q thủ công. Kết quả hiện ở cột “Q (SJR)” và được tính vào thống kê của Admin.",
  },
  {
    id: "verify",
    title: "Kiểm tra bài báo có thật không",
    keywords: ["kiem tra", "xac minh", "that", "gia", "crossref", "chua tim thay", "khong tim thay", "da xac minh"],
    answer:
      "Trong bảng công bố, bấm “Kiểm tra” ở từng bài để đối chiếu với cơ sở dữ liệu Crossref theo DOI (chính xác nhất) hoặc theo tên bài. Kết quả: “Đã xác minh” (bài tồn tại) hoặc “Chưa tìm thấy”. Lưu ý Crossref chủ yếu có bài mang DOI quốc tế; bài tạp chí/hội thảo trong nước thường “Chưa tìm thấy” dù là bài thật — khi đó hãy đính kèm file PDF và link để minh chứng.",
  },
  {
    id: "import",
    title: "Nhập hồ sơ từ CV (PDF/Word)",
    keywords: ["nhap tu cv", "cv", "ai", "keo tha", "tu dong", "boc tach", "pdf", "word", "docx", "dien san", "lly lich cu"],
    answer:
      "Vào “Nhập từ CV”, kéo thả file PDF hoặc Word vào khung. Hệ thống bóc tách thông tin và hiển thị để bạn xem, sửa, bỏ chọn phần chưa đúng rồi mới bấm “Thêm vào hồ sơ”. Có nút chuyển thẳng sang trang tải file các bài báo ghi trong CV. Khi AI chưa bật hoặc đang bận, hệ thống chỉ nhận diện thông tin cá nhân cơ bản. PDF dạng ảnh scan không đọc được.",
  },
  {
    id: "export",
    title: "Xuất CV Word/PDF và xem trước",
    keywords: ["xuat", "word", "docx", "pdf", "xem truoc", "preview", "mau", "muc v", "in", "tai ve", "export"],
    answer:
      "Vào “Xuất LLKH”: cột trái chọn loại xuất (theo form mẫu, hoặc mở rộng thêm mục V gồm giáo trình/sách và giải thưởng), cột phải là bản xem trước A4 cập nhật ngay. Bấm “Tải file PDF” hoặc “Tải file Word (.docx)” để tải về. Dữ liệu được đổ vào mẫu BM04/QT03/ĐT.",
  },
  {
    id: "extra",
    title: "Thông tin bổ sung: thỉnh giảng, tư vấn, nghiên cứu",
    keywords: ["thinh giang", "tu van", "doanh nghiep", "huong nghien cuu", "nghien cuu", "dong doi", "mon hoc", "bo sung", "ghep"],
    answer:
      "Tab Thông tin bổ sung: bật các lựa chọn thỉnh giảng (kèm lĩnh vực muốn dạy), tư vấn doanh nghiệp, nghiên cứu/tìm đồng đội (kèm hướng nghiên cứu), tham gia hội đồng, làm người hướng dẫn, và khai báo môn học có thể giảng dạy. Admin dùng thông tin này để kết nối với doanh nghiệp/nhà trường; kết quả ghép hướng nghiên cứu sẽ gửi vào mục Thông báo của bạn.",
  },
  {
    id: "online",
    title: "Hồ sơ trực tuyến: ORCID, Google Scholar, LinkedIn…",
    keywords: ["orcid", "google scholar", "scholar", "linkedin", "mang xa hoi", "lien ket", "website", "github", "researchgate", "gioi thieu", "facebook", "ho so truc tuyen"],
    answer:
      "Vào Hồ sơ khoa học → tab “Hồ sơ trực tuyến” → Chỉnh sửa. Nhập ORCID (dạng 0000-0000-0000-0000), Google Scholar, Website cá nhân, LinkedIn, ResearchGate, GitHub, Facebook, thêm tối đa 5 liên kết khác (Scopus, YouTube…) và giới thiệu ngắn (tối đa 500 ký tự), rồi bấm “Lưu thông tin web”. Chỉ nhận liên kết bắt đầu bằng https://. Thông tin này chỉ hiện trên web và trang admin, không xuất ra lý lịch Word/PDF.",
  },
  {
    id: "notifications",
    title: "Thông báo",
    keywords: ["thong bao", "thong bao moi", "da doc", "goi y hop tac"],
    answer:
      "Mục “Thông báo” hiển thị kết quả duyệt tài khoản và các gợi ý hợp tác nghiên cứu do hệ thống/Admin ghép. Số thông báo chưa đọc hiện bên cạnh mục này ở thanh bên trái; bấm “Đánh dấu đã đọc” để xoá số đó.",
  },
  {
    id: "admin-users",
    title: "Admin: duyệt và quản lý người dùng",
    keywords: ["admin", "quan tri", "duyet", "khoa tai khoan", "loc", "tim kiem", "nguoi dung"],
    adminOnly: true,
    answer:
      "Admin Dashboard → “Người dùng & hồ sơ”: lọc theo trạng thái, khoa, vai trò, nhu cầu (thỉnh giảng/tư vấn/nghiên cứu); tìm theo tên giảng viên, email, đơn vị công tác, tên bài báo, từ khoá đề tài; bấm Khoá/Mở khoá (người dùng mới vào dùng ngay, không cần duyệt); biểu tượng mắt để xem trước CV, biểu tượng tải để tải PDF; biểu tượng khiên để cấp, gỡ hoặc chuyển quyền admin (phải gõ lại email để xác nhận). “Xuất danh sách (CSV)” chỉ gồm thông tin căn bản, không có thông tin liên lạc. Thao tác duyệt/khoá yêu cầu đăng nhập trong vòng 1 giờ gần nhất.",
  },
  {
    id: "admin-stats",
    title: "Admin: thống kê và báo cáo",
    keywords: ["thong ke", "bao cao", "bieu do", "quy", "nam", "khoa", "bo mon", "cong bo", "dat", "khong dat"],
    adminOnly: true,
    answer:
      "Trang Tổng quan (khi đăng nhập admin) có biểu đồ công bố theo năm, quý, tháng và theo khoa/bộ môn; tab “Công bố khoa học” liệt kê chi tiết, lọc theo năm/quý/khoa/loại và xuất CSV. Biểu đồ và báo cáo có cả thống kê theo hạng Q1–Q4; tab “Dữ liệu SJR (Q1–Q4)” để nạp dữ liệu SCImago và tự xác định Q cho các công bố. Mục “Báo cáo NCKH” cho đặt ngưỡng số bài tối thiểu để xét đạt/không đạt. Tab “Nhật ký bảo mật” ghi lại thao tác nhạy cảm của admin.",
  },
  {
    id: "contact",
    title: "Liên hệ hỗ trợ",
    keywords: ["lien he", "ho tro", "loi", "khong duoc", "bao loi", "gop y", "su co"],
    answer:
      "Nếu gặp lỗi hoặc cần quyền đặc biệt, hãy chụp màn hình thông báo lỗi và gửi Admin của khoa/trường.",
  },
];

export const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d");

/** Chấm điểm các mục tri thức theo câu hỏi (so khớp từ khoá không dấu). */
export function matchKb(query: string, isAdmin: boolean, limit = 2): KbEntry[] {
  const q = ` ${fold(query).replace(/[^a-z0-9/ ]+/g, " ")} `;
  const scored = KB.filter((e) => isAdmin || !e.adminOnly)
    .map((e) => {
      let score = 0;
      for (const k of e.keywords) {
        if (q.includes(` ${k} `) || q.includes(k)) score += k.includes(" ") ? 3 : 1.5;
      }
      if (q.includes(fold(e.title))) score += 3;
      return { e, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  if (!scored.length) return [];
  // Chỉ lấy thêm mục phụ khi điểm gần bằng mục tốt nhất (tránh trả lời lan man)
  const best = scored[0].score;
  return scored
    .filter((x, i) => i === 0 || x.score >= best * 0.75)
    .slice(0, limit)
    .map((x) => x.e);
}

export function topicMenu(isAdmin: boolean) {
  return KB.filter((e) => isAdmin || !e.adminOnly)
    .map((e) => `• ${e.title}`)
    .join("\n");
}

export function systemPrompt(opts: { isAdmin: boolean; context: string; school: string }) {
  const kb = KB.filter((e) => opts.isAdmin || !e.adminOnly)
    .map((e) => `### ${e.title}\n${e.answer}`)
    .join("\n\n");
  return `Bạn là trợ lý hỗ trợ của hệ thống "Lý lịch khoa học" của ${opts.school}.
Nhiệm vụ: hướng dẫn người dùng (giảng viên${opts.isAdmin ? ", quản trị viên" : ""}) sử dụng hệ thống.

QUY TẮC:
- Chỉ trả lời dựa trên TÀI LIỆU HƯỚNG DẪN bên dưới và thông tin tài khoản của người dùng. Không bịa tính năng, quy định hay số liệu. Nếu tài liệu không có thông tin, nói rõ là chưa có và gợi ý liên hệ Admin.
- Trả lời bằng tiếng Việt, ngắn gọn, thân thiện, dùng các bước đánh số khi hướng dẫn thao tác; nêu đúng tên nút/menu như trong tài liệu.
- Nếu người dùng mô tả lỗi, hãy hỏi lại thông báo lỗi cụ thể khi cần và đưa ra cách khắc phục theo tài liệu.
- Không yêu cầu người dùng gửi mật khẩu, mã OTP, khoá API hay số CCCD vào cuộc trò chuyện.

THÔNG TIN TÀI KHOẢN NGƯỜI DÙNG (để hướng dẫn đúng ngữ cảnh):
${opts.context}

TÀI LIỆU HƯỚNG DẪN:
${kb}`;
}
