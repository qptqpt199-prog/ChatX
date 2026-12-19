# ChatX 💬

App nhắn tin qua mạng có đăng nhập, giao diện kiểu Messenger/Zalo. **Toàn bộ dữ liệu (tài khoản, tin nhắn, ảnh) được lưu thẳng trên máy khách** bằng `localStorage` — không có máy chủ lưu trữ trung gian.

## Chạy app

Chỉ cần một server tĩnh ở thư mục này, ví dụ:

```bash
python3 -m http.server 5173
# rồi mở http://localhost:5173
```

Hoặc mở trực tiếp `index.html` bằng trình duyệt (lưu ý: mở bằng `file://` thì các tab vẫn dùng được `localStorage` + `BroadcastChannel` trên cùng một trình duyệt).

## Đăng nhập

| Cách | Chi tiết |
|---|---|
| Tài khoản demo | Bấm **“Dùng tài khoản demo”** — `demo` / `123456` |
| Đăng ký mới | Tab **Đăng ký**: họ tên, tên đăng nhập (`a-z, 0-9, ., _`, ≥ 3 ký tự), mật khẩu ≥ 6 ký tự |

Mật khẩu được băm (hash) trước khi lưu. Phiên đăng nhập được giữ qua các lần mở lại trang; đăng xuất trong Trang cá nhân.

## Nhắn tin “qua mạng” như thế nào?

- **Chat với người thật theo thời gian thực**: tạo 2 tài khoản, mở **2 tab** (hoặc 2 cửa sổ) của ChatX, đăng nhập mỗi tab một tài khoản → tin nhắn, trạng thái “đang nhập…”, “đã xem”, thả cảm xúc và presence (online/offline) đồng bộ tức thì qua `BroadcastChannel` (+ sự kiện `storage` dự phòng). Mọi tab đều dùng chung kho dữ liệu `localStorage` của máy.
- **Chat với bạn demo (bot)**: 5 liên hệ mẫu (Linh Anh, Tuấn Anh, Mai Phương, Đức Huy, Khánh Vy) đã có sẵn lịch sử chat và tự động trả lời khi bạn nhắn, có hiển thị “đang nhập…” và dấu đã xem.

> Lưu ý đúng bản chất: vì dữ liệu lưu trên máy khách nên chỉ những tài khoản **trên cùng một máy/trình duyệt** mới nhắn cho nhau được. Muốn chat xuyên máy qua Internet cần thêm máy chủ (WebSocket + CSDL) — phần giao diện & logic hiện tại đã tách sẵn theo các hàm `pushMessage`, `renderChatList`, `renderMessages` để cắm backend vào sau.

## Tính năng

- Danh sách hội thoại: tìm kiếm, chưa đọc, xem trước tin cuối, hàng người đang online
- Nhắn tin văn bản (Enter gửi, Shift+Enter xuống dòng), emoji picker, gửi ảnh (tự nén), tin nhắn thoại ghi âm thật
- Trả lời tin nhắn (quote), thả cảm xúc ❤️ (nút hoặc double-click), menu chuột phải: sao chép / thu hồi / xoá phía tôi
- Thông tin hội thoại: ảnh đã gửi, tìm trong đoạn chat, tắt thông báo, xoá đoạn chat
- Gọi thoại / video (giao diện cuộc gọi mô phỏng với đồng hồ bấm giờ)
- Trang cá nhân: đổi tên, bio, màu avatar, mật khẩu; chế độ sáng/tối; thông báo trình duyệt
- Xuất toàn bộ dữ liệu của bạn ra file JSON; xoá tài khoản

## Dữ liệu lưu ở đâu trên máy khách?

| Khoá `localStorage` | Nội dung |
|---|---|
| `chatx_users_v1` | Danh sách tài khoản (mật khẩu đã băm) |
| `chatx_messages_v1` | Toàn bộ tin nhắn theo từng cặp hội thoại |
| `chatx_read_v1` | Mốc thời gian đã đọc của từng hội thoại |
| `chatx_session` | Tài khoản đang đăng nhập |
| `chatx_seeded_<userId>`, `chatx_muted_<userId>`, `chatx_theme_<userId>` | Cờ seed chat mẫu, đoạn đã tắt thông báo, giao diện |

## Cấu trúc

```
index.html   # Giao diện: màn hình đăng nhập, khung chat, các modal
style.css    # Thiết kế (kèm dark mode + responsive mobile)
app.js       # Logic: auth, lưu trữ localStorage, BroadcastChannel, bot demo, gọi thoại
```

Không có thư viện ngoài, không cần `npm install`.
