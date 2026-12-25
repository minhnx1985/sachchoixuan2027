# Sách chơi xuân Đinh Mùi 2027

Landing page tĩnh của Nhã Tập I. Bản đã build nằm trong `public/`.

## Chạy thử

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory public
```

Mở http://127.0.0.1:4173/. Để tái dựng, dùng Python 3.9 trở lên với Pillow 9.1 trở lên rồi chạy `python3 build.py`.

## Biên tập và kiểm tra

- `site-input/content/` chứa mục lục, người góp mặt và cấu hình bán sách/đọc thử; `editorial.py` chứa giới thiệu chuyên mục, từng bài, ghi chú tác giả và tên dùng khi tìm kiếm.
- `site-input/assets/`, `art/` và `portraits/` chứa các ảnh dùng trên trang. Thông tin đối chiếu ảnh báo chí nằm trong `portraits/sources.json`.
- `main.js`, `motion.js` và `style.css` xử lý tương tác, chuyển động và bố cục. GSAP và ScrollTrigger được phục vụ cục bộ.
- Khi preview đang chạy trên cổng 4173, dùng Node với Playwright và Chrome đã cài để chạy `node verify.cjs`. Bài kiểm tra dùng cấu hình thử tạm thời cho PDF và bán sách.

## Phông chữ và tiếng Việt

Trang tự phục vụ bộ font Open Font License từ `fonts/` (bản build copy vào `public/fonts/`). **Gelasio** tương thích bộ đo của Georgia, có đủ dấu tiếng Việt; **Arimo** cho phần giao diện; **Noto Serif SC** subset hai chữ 雅集. Bản quyền/điều khoản OFL giữ cùng các file gốc. Nguồn chính thức: [Gelasio](https://github.com/google/fonts/tree/main/ofl/gelasio), [Arimo](https://github.com/google/fonts/tree/main/ofl/arimo), [Noto Serif SC](https://github.com/google/fonts/tree/main/ofl/notoserifsc). Không tải font từ bên ngoài lúc người đọc mở trang. Khi webfont lỗi, dùng Times New Roman/Georgia và Segoe UI/Arial theo trình tự fallback.

Build chuẩn hoá NFC cho nội dung nguồn và HTML đầu ra (UTF-8). Chạy `node font-test.cjs` cùng preview local để kiểm tra đầy đủ file font, glyph thực tế, NFC/NFD, độ rộng responsive và fallback khi tải font thất bại. Kiểm thử giả lập Windows UA không thay thế kiểm thử trên Windows thật.

## Bộ đếm lượt truy cập

Footer có bộ đếm cùng nguồn qua `POST /api/visits` (Vercel Function, Node.js). Bộ đếm tính một lượt mỗi phiên tab trong 24 giờ, không tăng lại khi tải lại trang trong phiên; một tab độc lập là phiên mới. Browser chỉ gửi một UUID ngẫu nhiên; backend chỉ lưu hash tạm 24 giờ và tổng lượt toàn trang, không lưu IP, user-agent, cookie hay thông tin định danh. Không tính ngược lượt truy cập trước khi bật bộ đếm. Preview Vercel không góp vào số liệu production.

Kho Redis riêng `sachchoixuan2027-visits` được cấu hình qua Vercel Marketplace (Upstash Redis Free: 500.000 lệnh/tháng, 250 MB, không bật Auto Upgrade hoặc gói trả phí). Chỉ kết nối môi trường Production của project `sachchoixuan2027`. Không đưa token vào Git hoặc HTML.

- `VISIT_COUNTER_ENABLED=1` — bật sau khi kho được kết nối.
- `KV_REST_API_URL`, `KV_REST_API_TOKEN` — biến Secret được tích hợp cung cấp tự động. Có thể dùng cặp `VISIT_REDIS_REST_URL`/`VISIT_REDIS_REST_TOKEN` hoặc `UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN` nếu thay kho theo phê duyệt riêng.

Hai tên miền production dùng chung key tổng, `nha-tap-2027:visits:v1:count`; mỗi key phiên tự hết hạn sau 24 giờ. Không có TTL cho tổng. Nếu kho không khả dụng hay hết quota, dòng số lượt tự ẩn (không hiện số giả). Redis `EVAL` chạy nguyên tử `SET NX EX` + `INCR`, tránh đếm trùng khi request lặp hoặc đồng thời. Đây là thống kê gọn cho landing page, không dùng như số liệu analytics người dùng duy nhất hoặc số liệu chống gian lận.

Kiểm thử backend cục bộ: `node --test counter.test.mjs`. Kiểm thử giao diện chạy `node verify.cjs`, mock backend riêng nên không ghi lượt vào production.

Kiểm thử hành vi browser (tải lại, tab mới, bộ đếm lỗi): chạy preview cục bộ rồi `node counter-browser.cjs`.
