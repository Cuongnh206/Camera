# DA Stamp: chụp ảnh / quay video có đóng dấu (PWA cho iPhone)

- **Tên ứng dụng:** DA Stamp. **Bản quyền hiển thị:** © Hồng Cường. Bộ icon mới là hình camera + ảnh có đóng dấu/GPS (không dùng chữ DA làm hình chính).

## Hướng dẫn sử dụng trong app
- Lần đầu cài/mở trên thiết bị hoặc sau khi có bản hướng dẫn mới, app hiện bảng **Mở quyền & Hướng dẫn** trước khi xin Camera/GPS. Đọc 6 bước quyền thiết bị, bấm **Tiếp tục · Cấp quyền thiết bị**, rồi chấp nhận hộp thoại Camera/Vị trí; Micro được hỏi khi chuyển sang Video. Có link chính thức Apple/Google trong bảng. Trình duyệt không cho website tự bật quyền trong Cài đặt; nếu đã chặn, làm theo bước trên thiết bị rồi tải lại.
- Bảng kèm 7 bước dùng app: chọn chế độ, vị trí/địa chỉ, chụp ảnh/quay video, zoom & lấy nét, ánh sáng/màu, lưu & xem lại, cài lên iPhone.
- Muốn xem lại: bấm nút **?** ở góc trên trái hoặc **Cài đặt → Hướng dẫn sử dụng**. Bấm **Đóng**, **Tiếp tục**, Esc hoặc chạm ra ngoài để đóng.

## Bản cập nhật v17 · Làm mới tên và icon PWA
- Đổi URL icon sang file versioned mới để tránh iPhone dùng bản icon đã cache; tiêu đề và tên màn hình chính là **DA Stamp**, hình đại diện là camera + ảnh/GPS.
- App vẫn có dòng **© Hồng Cường**. Nếu biểu tượng cũ trên iPhone chưa đổi sau cập nhật, cần lưu ảnh trong Thư viện app ra Photos, sau đó xóa biểu tượng cũ và thêm lại app từ Safari.

## Bản cập nhật v16 · Tính năng và sửa lỗi
- Hướng dẫn mở Camera/Vị trí hiện trước khi xin quyền lần đầu; có từng bước cho iPhone, Android, Chrome/Edge và link trợ giúp Apple/Google. Khi quay Video mới hỏi quyền Micro.
- Chế độ 1 (Dấu ảnh) thành mặc định; GPS sai số >100m báo đỏ, ẩn địa chỉ tự động và in kèm sai số tọa độ.
- Đánh dấu giờ/ngày và địa chỉ nhập tay, GPS yếu trên dấu ảnh; khung thiết bị tự lấy tên máy và thông tin stream camera thật, không có ô tự nhập. Không bịa khẩu độ, ISO hay tốc độ phơi sáng.
- Bổ sung xử lý màu dự phòng cho video trên Safari iOS khi Canvas filter không khả dụng; giữ chữ GPS ở chế độ ngang, sửa ngày mẫu 22/12/2026 thành Thứ Ba, bật lại pinch-to-zoom trình duyệt.
- Đổi nhận diện thành **DA Stamp**, icon camera + ảnh/GPS, bản quyền hiển thị **© Hồng Cường**.
- Khi mở sau bản cũ, hiện thông báo cập nhật một lần; nội dung đầy đủ nằm ở **Hướng dẫn sử dụng → Có gì mới**.

## Hai chế độ đóng dấu (chọn trong Cài đặt → "Chế độ đóng dấu")
- **Chế độ 1 · Dấu ảnh** (mặc định mới): dấu thời gian, địa chỉ (số nhà / phường xã / tỉnh thành, tự nhập số nhà nếu GPS thiếu), tọa độ, ghi chú, logo — như bản gốc. Không có thanh thiết bị.
- **Chế độ 2 · Khung thiết bị**: thanh trắng dưới cùng kiểu ảnh mẫu — tên máy/hãng tự nhận diện nếu trình duyệt cung cấp, cùng camera trước/sau, độ phân giải, FPS và zoom đang dùng. Không có ô tự nhập thiết bị/camera. Trình duyệt không cung cấp khẩu độ, ISO hay tốc độ phơi sáng nên app không hiển thị hoặc đoán các số đó.
- Chỉ dùng **một trong hai** chế độ cho mỗi ảnh/video; đổi trong Cài đặt. Ảnh và video đều áp dụng cùng chế độ.

## Tính năng khác
- Zoom 1×–8× (thanh trượt, nút cuộn chuột, chụm 2 ngón; ưu tiên zoom phần cứng nếu máy hỗ trợ) — kèm thông số tiêu cự tự động.
- Lấy nét tự động (AF) mặc định bật; nút AF trên khung hình để bật/tắt; chạm khung hình để lấy nét điểm.
- Chỉnh sáng / tương phản / độ bão hòa / nhiệt độ màu + tự động cân bằng sáng & màu (Auto).
- "Lấy vị trí chính xác": dùng API định vị có sẵn của trình duyệt (`navigator.geolocation.watchPosition`, độ chính xác cao, mẫu mới); trên iPhone Safari chuyển xuống dịch vụ vị trí iOS. PWA không đọc được danh sách Wi‑Fi/cột sóng để gọi Google Geolocation API, nên không gửi IP để đoán vị trí. Nếu sai số vượt 100m, báo GPS yếu, ẩn địa chỉ tự động và in kèm sai số tọa độ.
- Dấu ảnh sẽ ghi rõ **GIỜ / NGÀY NHẬP TAY**, **ĐỊA CHỈ CÓ PHẦN NHẬP TAY** hoặc **GPS YẾU** khi có các tình huống đó. Không dùng ảnh làm bằng chứng chấm công/nghiệm thu nếu chưa có quy trình xác minh.

## Đưa lên HTTPS (bắt buộc)
- Netlify: mở https://app.netlify.com/drop rồi kéo thả cả thư mục `dauanh` vào (đăng nhập để giữ trang lâu dài).
- Vercel: trong thư mục chạy `npx vercel --prod`.
Không cần bước build.

## Cài lên iPhone
1. Mở link https bằng Safari.
2. Chia sẻ → Thêm vào MH chính → (nếu có, bật "Mở dưới dạng ứng dụng web") → Thêm.
3. Mở từ biểu tượng, bấm Cho phép Camera, Vị trí; chuyển sang VIDEO để cấp Micrô.
Ứng dụng ở màn hình chính lưu dữ liệu riêng với Safari: chọn logo, nhập ghi chú trong ứng dụng đã cài.

## Danh sách kiểm tra trên máy thật
- [ ] Camera hiện trong khung, không tự bung toàn màn hình; đổi trước/sau được
- [ ] Đồng hồ nhảy từng giây, có địa chỉ tiếng Việt và tọa độ
- [ ] Ảnh và video: Lưu / Chia sẻ → Lưu hình ảnh / Lưu video; mở trong Ảnh thấy dấu
- [ ] Video có tiếng, đúng chiều khi quay dọc và ngang
- [ ] Đóng hẳn rồi mở lại: logo và ghi chú còn nguyên

## Địa chỉ (Nominatim)
Chính sách bắt buộc: https://operations.osmfoundation.org/policies/nominatim/
- Tối đa 1 yêu cầu/giây, tính CHUNG cho mọi người dùng ứng dụng. Ứng dụng không thể tự kiểm soát tổng này,
  nên máy chủ công cộng chỉ hợp cho cá nhân / nhóm rất nhỏ.
- Yêu cầu định kỳ từ ứng dụng bị khuyến cáo không dùng; app chỉ gọi khi di chuyển > 40 m, cách nhau ≥ 10 giây, có cache.
- Phải ghi công © OpenStreetMap (đã có trên giao diện và trên dấu), có thể bị chặn hoặc đổi chính sách bất cứ lúc nào.
- Dùng nhiều / thương mại: tự dựng Nominatim hoặc dùng nhà cung cấp trả phí.
- Đổi máy chủ: sửa `config.json` (API tương thích Nominatim), không cần sửa mã.

## Giới hạn
- Ảnh chụp từ khung hình camera web (tối đa khoảng 4K), không có xử lý HDR như app Camera, không ghi EXIF GPS.
- Chuyển app khác khi đang quay sẽ dừng quay. Nên quay đoạn ngắn (vài phút) để tránh đầy bộ nhớ.
- Xoay máy giữa lúc quay: video giữ chiều ban đầu, thêm viền đen.
- Video có thanh thiết bị / dấu ảnh, zoom, nhiệt độ màu trên mọi trình duyệt. Nếu Canvas `ctx.filter` không dùng được (bao gồm Safari iOS), app dùng xử lý pixel dự phòng cho sáng/tương phản/bão hòa; có thể giảm tốc độ khung hình trên máy yếu.
- Có thể phóng to trang bằng cử chỉ trình duyệt; giao diện ngang giữ chữ GPS hiển thị.
- Đã kiểm thử tự động trên Chrome (giả lập camera/GPS); chưa thể kiểm thử trực tiếp trên iPhone thật trong môi trường này.
- Đóng dấu dùng giờ và GPS của điện thoại; không phải bằng chứng chống chỉnh sửa.
