# Dấu Ảnh: chụp ảnh / quay video có đóng dấu (PWA cho iPhone)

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
- Đóng dấu dùng giờ và GPS của điện thoại; không phải bằng chứng chống chỉnh sửa.
