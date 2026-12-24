# Dấu Ảnh: chụp ảnh / quay video có đóng dấu (PWA cho iPhone)

## Hướng dẫn sử dụng trong app
- Lần đầu mở app, bảng **Hướng dẫn sử dụng** tự hiện (7 bước: chọn chế độ, vị trí/địa chỉ, chụp ảnh/quay video, zoom & lấy nét, ánh sáng/màu, lưu & xem lại, cài lên iPhone). Bấm "Đã hiểu, bắt đầu chụp" để đóng và không tự hiện lại.
- Muốn xem lại bất cứ lúc nào: bấm nút **?** ở góc trên trái màn hình chính, hoặc mở **Cài đặt → Hướng dẫn sử dụng**. Bấm **Đóng**, **Đã hiểu, bắt đầu chụp**, phím Esc hoặc chạm ra ngoài để đóng.

## Hai chế độ đóng dấu (chọn trong Cài đặt → "Chế độ đóng dấu")
- **Chế độ 1 · Dấu ảnh**: dấu thời gian, địa chỉ (số nhà / phường xã / tỉnh thành, tự nhập số nhà nếu GPS thiếu), tọa độ, ghi chú, logo — như bản gốc. Không có thanh thiết bị.
- **Chế độ 2 · Khung thiết bị** (mặc định): thanh trắng dưới cùng kiểu ảnh mẫu — tên thiết bị của người dùng (tự lấy tên máy đang dùng nếu để trống, ví dụ iPhone / OPPO Find X9 Pro; "OPPO Find X9 Pro" chỉ là ví dụ, không phải mặc định), giờ/ngày, chữ thương hiệu in nghiêng giãn cách, chấm cam + thông số ống kính (tự động theo zoom/ánh sáng hoặc tự nhập). Không vẽ dấu ảnh/địa chỉ/logo.
- Chỉ dùng **một trong hai** chế độ cho mỗi ảnh/video; đổi trong Cài đặt. Ảnh và video đều áp dụng cùng chế độ.

## Tính năng khác
- Zoom 1×–8× (thanh trượt, nút cuộn chuột, chụm 2 ngón; ưu tiên zoom phần cứng nếu máy hỗ trợ) — kèm thông số tiêu cự tự động.
- Lấy nét tự động (AF) mặc định bật; nút AF trên khung hình để bật/tắt; chạm khung hình để lấy nét điểm.
- Chỉnh sáng / tương phản / độ bão hòa / nhiệt độ màu + tự động cân bằng sáng & màu (Auto).
- "Lấy vị trí chính xác": xin GPS độ chính xác cao, chờ tín hiệu tốt nhất vài giây rồi mới tra địa chỉ.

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
- Video có thanh thiết bị / dấu ảnh, zoom, nhiệt độ màu trên mọi trình duyệt; riêng lọc sáng/tương phản/bão hòa khi quay video cần trình duyệt hỗ trợ `ctx.filter` (Chrome/Edge; Safari/iPhone có thể không áp dụng cho video, ảnh vẫn áp dụng bình thường).
- Đã kiểm thử tự động trên Chrome (giả lập camera/GPS); chưa thể kiểm thử trực tiếp trên iPhone thật trong môi trường này.
- Đóng dấu dùng giờ và GPS của điện thoại; không phải bằng chứng chống chỉnh sửa.
