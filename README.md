# DA Stamp: chụp ảnh / quay video có đóng dấu (PWA cho iPhone)

- **Tên ứng dụng:** DA Stamp. **Bản quyền hiển thị:** © Hồng Cường. Bộ icon mới là hình camera + ảnh có đóng dấu/GPS (không dùng chữ DA làm hình chính).

## Hướng dẫn sử dụng trong app
- Lần đầu cài/mở, bảng hướng dẫn hiện trước khi app xin Camera/GPS. Chức năng “Chế độ đóng dấu” đã khóa ở Dấu ảnh; không còn chọn chế độ khác. Đọc 6 bước quyền thiết bị, bấm **Tiếp tục · Cấp quyền thiết bị**, rồi chấp nhận hộp thoại Camera/Vị trí; Micro được hỏi khi chuyển sang Video. Có link chính thức Apple/Google trong bảng. Trình duyệt không cho website tự bật quyền trong Cài đặt; nếu đã chặn, làm theo bước trên thiết bị rồi tải lại.
- Bảng kèm 7 bước dùng app: chế độ đóng dấu (khóa Chế độ 1), vị trí/địa chỉ, chụp ảnh/quay video, zoom & lấy nét, ánh sáng/màu, lưu & xem lại, cài lên iPhone.
- Muốn xem lại: bấm nút **?** ở góc trên trái hoặc **Cài đặt → Hướng dẫn sử dụng**. Bấm **Đóng**, **Tiếp tục**, Esc hoặc chạm ra ngoài để đóng.

## Bản cập nhật v23 · Thư viện lưới, lướt ảnh, mẫu nhanh & sao lưu cài đặt
- **Thư viện dạng lưới & chọn nhiều:** bấm **Thư viện** để xem toàn bộ ảnh/video dạng lưới (thumbnail tạo lười, có ngày giờ); chạm 1 mục để xem. Nút **Chọn** (hoặc **Chọn tất cả**) cho phép chọn nhiều mục rồi **Chia sẻ (n)** một lần qua bảng chia sẻ, **Lưu (n)** hàng loạt hoặc **Xóa (n)** hàng loạt (có xác nhận).
- **Lướt ảnh bằng tay:** trong màn hình kết quả, **vuốt ngang** trên ảnh để chuyển mục (vuốt sang trái → cũ hơn, sang phải → mới hơn) kèm hiệu ứng kéo theo tay; nút ‹ Mới hơn / Cũ hơn › và phím ← → vẫn dùng được. Kéo quá ở mục đầu/cuối sẽ bật lại.
- **Ghi chú nhanh & địa chỉ thường dùng:** lưu mẫu ghi chú (tối đa 12) và mẫu địa chỉ/số nhà (tối đa 8) trong Cài đặt; chạm chip để điền một lần, nút × để xóa mẫu. Mẫu địa chỉ đầy đủ điền vào ô tự nhập, được đánh dấu trên dấu ảnh, dùng được offline và không gọi Nominatim.
- **Sao lưu / khôi phục cài đặt (.json):** xuất cài đặt dấu, ghi chú, mẫu nhanh, địa chỉ tự nhập, giờ thủ công và logo; khôi phục trên máy/trình duyệt khác (tệp sai định dạng bị từ chối, khóa Chế độ 1 luôn được áp lại). Tệp **không gồm ảnh/video** trong Thư viện.
- **Gia cố Chia sẻ / Lưu với ảnh lớn:** ảnh vượt mục tiêu ở mức Cân bằng/Tiết kiệm được nén sẵn ngay khi mở kết quả và khi chọn mục trong Thư viện; nếu chưa xong nút hiện **Đang chuẩn bị…**. Nếu trình duyệt mất quyền thao tác sau khi chờ, app báo bấm **Chia sẻ** lần nữa thay vì lỗi im lặng.
- Lưu ý iPhone: tải nhiều tệp một lần tùy trình duyệt có thể hỏi hoặc chỉ lưu được một phần; khi đó dùng **Chia sẻ** hoặc lưu từng mục. Web/PWA vẫn không thể tự ghi vào Thư viện Ảnh.

## Bản cập nhật v22 · 2 nút Lưu vào máy & Chia sẻ
- Kết quả có 2 nút riêng: **Lưu vào máy** tải file trực tiếp về mục Tải xuống/Tệp (không mở bảng chia sẻ) và **Chia sẻ** mở bảng chia sẻ; trên iPhone chọn **Lưu hình ảnh** / **Lưu video** để đưa vào Thư viện Ảnh hoặc gửi đi.
- Nút **Chia sẻ** luôn hiển thị; máy không hỗ trợ chia sẻ file sẽ báo dùng **Lưu vào máy**.
- Web/PWA không được tự ghi thẳng vào Thư viện Ảnh iPhone; muốn vào Ảnh cần chọn trong bảng chia sẻ, hoặc dùng ứng dụng native.

## Bản cập nhật v21 · Một chạm lưu trực tiếp vào máy
- Nút chính đổi thành **Lưu vào máy**: tải file ngay về mục Tải xuống/Tệp (Downloads) không mở bảng chia sẻ, phù hợp khi không muốn thêm bước hỏi.
- Nút phụ **Lưu vào Ảnh / Chia sẻ** chỉ hiện khi thiết bị hỗ trợ chia sẻ file; trên iPhone dùng nút này → **Lưu hình ảnh / Lưu video** để đưa vào Thư viện Ảnh.
- Giới hạn nền tảng: web/PWA (Safari iOS) không có quyền tự ghi ngầm vào Thư viện Ảnh khi chưa có thao tác chọn của người dùng; muốn lưu thẳng vào Ảnh không qua bảng chia sẻ cần ứng dụng native.

## Bản cập nhật v20 · Chỉ lưu ra máy khi bạn chọn & thư viện lâu dài
- Sau khi chụp, ảnh/video chỉ nằm trong **Thư viện app**; chỉ khi bấm **Lưu vào máy** hoặc **Chia sẻ** mới tạo file và đưa ra thiết bị. Không còn tự mở Share Sheet ngay sau khi chụp.
- Bỏ giới hạn 20 mục, **không tự xóa ảnh cũ**; thư viện dùng IndexedDB, xin lưu bền (`navigator.storage.persist()`), hiển thị dung lượng đã dùng / còn trống / số mục và cảnh báo khi thiết bị gần đầy.
- Thêm **Chất lượng lưu** (áp dụng khi bấm Lưu vào máy hoặc Chia sẻ):
  - **Sắc nét nhất (mặc định):** giữ độ phân giải tới 16MP, JPEG 96%.
  - **Cân bằng:** mục tiêu file ≤ 8MB; **Tiết kiệm:** mục tiêu ≤ 4MB. Hai mức này ưu tiên giữ nguyên độ phân giải và hạ chất lượng JPEG vừa đủ mục tiêu, chỉ thu nhỏ khi vẫn vượt dung lượng.
- Video giữ nguyên bản ghi MP4/H.264 8–12 Mbps, không nén lại khi lưu.

## Bản cập nhật v19 · Chỉ khóa Chế độ 1
- Đã tắt lựa chọn Chế độ 2 và ẩn mọi tùy chỉnh khung thiết bị. Mỗi ảnh/video đều chỉ dùng Dấu ảnh: giờ, ngày, địa chỉ, tọa độ, ghi chú và logo.
- Khung hình vẫn luôn ở chế độ Full; không còn chọn tỷ lệ khung.
- Hướng dẫn mở Camera/Vị trí hiện trước khi xin quyền lần đầu; có từng bước cho iPhone, Android, Chrome/Edge và link trợ giúp Apple/Google. Khi quay Video mới hỏi quyền Micro.
- Chế độ 1 (Dấu ảnh) thành mặc định; GPS sai số >100m báo đỏ, ẩn địa chỉ tự động và in kèm sai số tọa độ.
- Đánh dấu giờ/ngày và địa chỉ nhập tay, GPS yếu trên dấu ảnh; thông số camera chỉ lấy dữ liệu stream thật, không có ô tự nhập. Không bịa khẩu độ, ISO hay tốc độ phơi sáng.
- Bổ sung xử lý màu dự phòng cho video trên Safari iOS khi Canvas filter không khả dụng; giữ chữ GPS ở chế độ ngang, sửa ngày mẫu 22/12/2026 thành Thứ Ba, bật lại pinch-to-zoom trình duyệt.
- Đổi nhận diện thành **DA Stamp**, icon camera + ảnh/GPS, bản quyền hiển thị **© Hồng Cường**.
- Khi mở sau bản cũ, hiện thông báo cập nhật một lần; nội dung đầy đủ nằm ở **Hướng dẫn sử dụng → Có gì mới**.

## Chế độ đóng dấu — khóa Chế độ 1
- **Chế độ 1 · Dấu ảnh** là chế độ duy nhất và không thể đổi: giờ, ngày, địa chỉ (số nhà / phường xã / tỉnh thành), tọa độ, ghi chú và logo.
- Không có Chế độ 2 · Khung thiết bị, không có thanh thiết bị, không có bộ chọn chế độ trong Cài đặt.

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
- [ ] Ảnh và video: **Chia sẻ** → **Lưu hình ảnh / Lưu video** (hoặc **Lưu vào máy** để tải file); mở trong Ảnh thấy dấu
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
- Video có dấu ảnh, zoom, nhiệt độ màu trên mọi trình duyệt. Nếu Canvas `ctx.filter` không dùng được (bao gồm Safari iOS), app dùng xử lý pixel dự phòng cho sáng/tương phản/bão hòa; có thể giảm tốc độ khung hình trên máy yếu.
- Thư viện IndexedDB nằm trên từng thiết bị/trình duyệt; iOS/Safari có thể thu hồi nếu xóa dữ liệu trang web hoặc gỡ app, và giới hạn dung lượng tùy máy. Nên bấm **Chia sẻ** (iPhone chọn Lưu hình ảnh/Lưu video) hoặc **Lưu vào máy** để giữ ảnh quan trọng trong Thư viện ảnh / ổ đĩa.
- Có thể phóng to trang bằng cử chỉ trình duyệt; giao diện ngang giữ chữ GPS hiển thị.
- Đã kiểm thử tự động trên Chrome (giả lập camera/GPS); chưa thể kiểm thử trực tiếp trên iPhone thật trong môi trường này.
- Đóng dấu dùng giờ và GPS của điện thoại; không phải bằng chứng chống chỉnh sửa.
