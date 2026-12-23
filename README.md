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
