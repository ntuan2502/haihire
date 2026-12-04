---
version: "1.0"
effectiveDate: "2026-12-04"
title: "Chính sách Quyền riêng tư & Bảo vệ Dữ liệu Cá nhân"
summary: "Chính sách này giải thích cách HaiHire (https://haihire.tun.io.vn) thu thập, xử lý, cô lập và bảo vệ dữ liệu cá nhân của người dùng tài khoản doanh nghiệp và hồ sơ ứng viên trên nền tảng quản trị tuyển dụng đa tổ chức."
---

## 1. Phạm vi áp dụng và vai trò xử lý dữ liệu

Chính sách này áp dụng cho trang thông tin công khai tại `https://haihire.tun.io.vn`, cổng việc làm doanh nghiệp, không gian làm việc tuyển dụng và các giao diện lập trình của nền tảng HaiHire.

- **Đối với tài khoản người dùng và an toàn hệ thống:** HaiHire đóng vai trò **Bên kiểm soát dữ liệu** trong việc quản lý tài khoản đăng ký, phiên truy cập, bảo mật xác thực và nhật ký vận hành nền tảng.
- **Đối với dữ liệu tuyển dụng của từng doanh nghiệp:** Mỗi tổ chức sử dụng HaiHire đóng vai trò **Bên kiểm soát dữ liệu** độc lập đối với tin tuyển dụng, hồ sơ ứng viên, CV, ghi chú phỏng vấn và quyết định tuyển dụng; HaiHire đóng vai trò **Bên xử lý dữ liệu** thực hiện theo cấu hình và hướng dẫn hợp lệ của tổ chức đó.

## 2. Dữ liệu cá nhân thu thập và giới hạn độ tuổi

Chúng tôi chỉ thu thập dữ liệu cần thiết để cung cấp đúng quy trình tuyển dụng và bảo vệ an toàn hệ thống:

- **Dữ liệu tài khoản doanh nghiệp:** Họ tên, địa chỉ email công việc, mật khẩu đã được băm bảo mật một chiều, ngôn ngữ và múi giờ ưu tiên, vai trò thành viên trong tổ chức và siêu dữ liệu phiên đăng nhập.
- **Dữ liệu hồ sơ ứng viên:** Họ tên, email, số điện thoại, CV hoặc tài liệu đính kèm, thư giới thiệu, câu trả lời sàng lọc, lịch phỏng vấn và phiếu đánh giá do tổ chức tuyển dụng thu thập.
- **Dữ liệu kỹ thuật và kiểm toán:** Mã truy vết yêu cầu HTTP, nhật ký sự kiện bảo mật, nhật ký kiểm toán thao tác trong tổ chức và thông số tổng hợp phân bổ nguồn tuyển dụng.
- **Giới hạn độ tuổi và dữ liệu trẻ em:** Tài khoản doanh nghiệp chỉ dành cho người từ đủ 18 tuổi trở lên và đủ năng lực hành vi dân sự; quy trình ứng tuyển chỉ phục vụ người đủ độ tuổi lao động hợp pháp. HaiHire không cố ý thu thập dữ liệu cá nhân của trẻ em dưới 16 tuổi theo quy định của **Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15**.

## 3. Mục đích và cơ sở pháp lý xử lý dữ liệu

HaiHire xử lý dữ liệu cá nhân phù hợp với **Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15**, **Nghị định 356/2025/NĐ-CP** và các tiêu chuẩn bảo vệ dữ liệu tương đương như GDPR:

- Thực hiện hợp đồng cung cấp phần mềm ATS cho tổ chức khách hàng và xử lý hồ sơ ứng tuyển do ứng viên chủ động gửi tới doanh nghiệp tuyển dụng.
- Xác thực danh tính, ngăn chặn truy cập trái phép giữa các tổ chức, chống lạm dụng tự động và duy trì khả năng kiểm toán hệ thống.
- Tuân thủ yêu cầu về sự đồng ý tự nguyện, rõ ràng và minh bạch (sự im lặng hoặc không phản hồi không được coi là đồng ý) đối với việc xử lý hồ sơ ứng viên, lưu trữ hồ sơ dự bị hoặc gửi thông báo tuyển dụng.

## 4. Cookie và bộ nhớ cục bộ trình duyệt

HaiHire chỉ sử dụng cookie và bộ nhớ cục bộ thiết yếu phục vụ xác thực an toàn và cá nhân hóa trải nghiệm giao diện:

- **Cookie phiên xác thực thiết yếu:** Nền tảng sử dụng `haihire_token` (`HttpOnly`, hiệu lực 15 phút) và `haihire_refresh_token` (`HttpOnly`, hiệu lực 7 ngày gắn với bản ghi phiên có thể thu hồi tức thì) để duy trì trạng thái đăng nhập an toàn, cùng cookie điều hướng `haihire_has_org` nhằm định tuyến đúng không gian làm việc.
- **Cookie và bộ nhớ tùy chọn giao diện:** Cookie `NEXT_LOCALE` và bộ nhớ trình duyệt `localStorage` được dùng để ghi nhớ ngôn ngữ hiển thị (`vi`/`en`) và chế độ giao diện sáng/tối.
- **Không theo dõi quảng cáo:** HaiHire cam kết không cài đặt cookie quảng cáo hành vi, không bán dữ liệu duyệt web và không chia sẻ dữ liệu theo dõi chéo trang với mạng lưới quảng cáo bên thứ ba.

## 5. Chia sẻ dữ liệu, tính năng AI và chuyển dữ liệu xuyên biên giới

HaiHire **không bán dữ liệu cá nhân** dưới bất kỳ hình thức nào. Dữ liệu chỉ được cung cấp trong phạm vi cần thiết cho các bên sau:

- **Tổ chức tuyển dụng tiếp nhận hồ sơ:** Thông tin ứng tuyển và CV được chuyển trực tiếp vào không gian làm việc cô lập của tổ chức nơi ứng viên nộp đơn.
- **Nhà cung cấp hạ tầng và tích hợp do tổ chức cấu hình:** Các dịch vụ SMTP, Email API, Webhook hoặc nhà cung cấp AI bên thứ ba do quản trị viên tổ chức chủ động kết nối để vận hành thông báo và quy trình nội bộ.
- **Cơ quan nhà nước có thẩm quyền:** Khi có yêu cầu hợp pháp bằng văn bản theo quy định pháp luật hiện hành.
- **Minh bạch AI và giám sát của con người:** Theo tinh thần **GDPR Điều 22** và **EU AI Act Điều 50**, kết quả phân tích hoặc chấm điểm AI chỉ là công cụ hỗ trợ tham khảo, không tự động từ chối hay chuyển vòng hồ sơ; mọi quyết định tuyển dụng đều do nhân sự có thẩm quyền xem xét thực chất. HaiHire nghiêm cấm các tính năng AI suy đoán cảm xúc, biểu cảm khuôn mặt hoặc đặc điểm nhạy cảm được bảo vệ.
- **Chuyển dữ liệu xuyên biên giới qua AI cấu hình riêng:** Khi tổ chức kết nối mô hình AI đặt máy chủ ngoài lãnh thổ (như OpenAI, Anthropic, Google Gemini hoặc OpenRouter), tổ chức có trách nhiệm thông báo minh bạch cho ứng viên và thực hiện đầy đủ nghĩa vụ đánh giá, hồ sơ chuyển dữ liệu xuyên biên giới theo pháp luật hiện hành.

## 6. Cô lập dữ liệu đa tổ chức và biện pháp bảo mật

Dữ liệu của các doanh nghiệp khác nhau trên HaiHire được bảo vệ theo mô hình phòng thủ nhiều lớp:

- **Cô lập cơ sở dữ liệu:** Mọi bảng dữ liệu nghiệp vụ đều gắn định danh tổ chức và áp dụng cơ chế kiểm soát truy cập cấp dòng **Row-Level Security** bắt buộc tại PostgreSQL, kết hợp kiểm tra quyền động 5 vai trò.
- **Lưu trữ tệp tin riêng tư:** CV và tài liệu ứng tuyển được lưu trong kho đối tượng tách biệt theo tiền tố từng tổ chức và chỉ có thể tải qua đường dẫn đã xác thực quyền; không công khai tệp CV ra internet.
- **Băm mật khẩu và mã hóa khóa tích hợp:** Mật khẩu đăng nhập của người dùng được bảo vệ bằng thuật toán **băm một chiều `bcrypt`**, trong khi thông tin xác thực tích hợp của tổ chức (mật khẩu SMTP, khóa Email API, khóa AI, bí mật Webhook) được mã hóa lưu trữ bằng **AES-256-GCM**, kết hợp cookie phiên `HttpOnly` và cơ chế thu hồi phiên tức thì.

## 7. Ứng phó sự cố an toàn thông tin và thông báo rò rỉ dữ liệu

HaiHire duy trì cơ chế giám sát liên tục, cảnh báo bất thường và nhật ký kiểm toán nhằm phát hiện sớm rủi ro bảo mật:

- Khi phát hiện sự cố xâm phạm hoặc rò rỉ dữ liệu cá nhân có khả năng gây ảnh hưởng tới quyền và lợi ích hợp pháp của chủ thể dữ liệu, HaiHire sẽ kích hoạt quy trình khoanh vùng, khắc phục khẩn cấp và lưu giữ chứng cứ kỹ thuật.
- HaiHire cam kết phối hợp thông báo cho quản trị viên tổ chức liên quan và cơ quan có thẩm quyền trong vòng **72 giờ** kể từ khi phát hiện sự cố phù hợp với yêu cầu của **Luật 91/2025/QH15**, **Nghị định 356/2025/NĐ-CP** và **GDPR Điều 33**, kèm mô tả phạm vi ảnh hưởng và biện pháp giảm thiểu rủi ro.

## 8. Thời hạn lưu trữ, khôi phục 30 ngày và nghĩa vụ xóa dữ liệu

Chu kỳ lưu trữ dữ liệu được thiết kế để cân bằng giữa an toàn vận hành và nguyên tắc tối thiểu hóa dữ liệu:

- **Khôi phục Thùng rác 30 ngày:** Các bản ghi xóa mềm (tổ chức, tin tuyển dụng, ứng viên, hồ sơ ứng tuyển, lịch phỏng vấn, liên kết nguồn) có cửa sổ tự khôi phục trong **30 ngày** nhằm phòng tránh thao tác xóa nhầm trong không gian làm việc.
- **Nghĩa vụ xóa đối với hồ sơ không trúng tuyển:** Theo **Khoản 1 Điều 25 Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15**, doanh nghiệp tuyển dụng có trách nhiệm **xóa, hủy thông tin của ứng viên không trúng tuyển**, trừ trường hợp có thỏa thuận lưu kho hồ sơ dự bị rõ ràng với ứng viên đó. Việc dọn dẹp theo hồ sơ được khoanh vùng chính xác để không ảnh hưởng tới các đơn ứng tuyển khác còn hiệu lực của cùng ứng viên.
- **Lưu giữ dữ liệu vận hành:** Phiên đăng nhập hết hạn, thông báo cũ và nhật ký kiểm toán tổ chức được dọn định kỳ theo chính sách lưu giữ mà tổ chức cấu hình hoặc theo quy định pháp luật về lưu trữ chứng từ an toàn hệ thống.

## 9. Quyền của chủ thể dữ liệu và cách thực hiện

Theo pháp luật bảo vệ dữ liệu cá nhân, người dùng và ứng viên có đầy đủ các quyền sau:

- Quyền được biết về hoạt động xử lý dữ liệu, quyền đồng ý hoặc rút lại sự đồng ý đã cấp.
- Quyền truy cập để xem, sao chép, chỉnh sửa hoặc yêu cầu cập nhật dữ liệu cá nhân chưa chính xác.
- Quyền yêu cầu hạn chế xử lý, phản đối quyết định hoàn toàn tự động hoặc yêu cầu xóa, hủy dữ liệu khi hết mục đích tuyển dụng hợp pháp.
- **Quy trình tiếp nhận và xác minh:** Đối với hồ sơ đã nộp vào một công ty cụ thể, ứng viên vui lòng liên hệ trực tiếp bộ phận tuyển dụng hoặc đầu mối bảo vệ dữ liệu của công ty đó; người dùng tài khoản HaiHire hoặc quản trị viên tổ chức có thể gửi yêu cầu qua email bảo vệ dữ liệu bên dưới. HaiHire sẽ xác minh danh tính hợp lệ và cung cấp **phản hồi bước đầu trong vòng 02 ngày làm việc** đối với các yêu cầu rút lại sự đồng ý, truy cập, chỉnh sửa hoặc xóa dữ liệu cá nhân theo **Điều 5 Nghị định 356/2025/NĐ-CP**, đồng thời phối hợp với tổ chức kiểm soát dữ liệu hoàn tất xử lý theo đúng thời hạn pháp định riêng của từng loại yêu cầu (tách biệt với thời hạn thông báo sự cố bảo mật 72 giờ tại Mục 7).

## 10. Cập nhật chính sách và thông tin liên hệ

Chính sách này có thể được cập nhật định kỳ khi nền tảng bổ sung tính năng hoặc khi quy định pháp luật thay đổi. Mọi cập nhật quan trọng đều hiển thị số phiên bản mới và ngày hiệu lực rõ ràng ở đầu trang.

- **Nền tảng HaiHire:** `https://haihire.tun.io.vn`
- **Email đầu mối bảo vệ dữ liệu:** `privacy@haihire.tun.io.vn`
- **Email hỗ trợ vận hành:** `support@haihire.tun.io.vn`
