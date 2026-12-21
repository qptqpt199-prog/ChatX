# ChatX 💬

App nhắn tin qua mạng có đăng nhập, giao diện kiểu Messenger/Zalo. **Toàn bộ dữ liệu (tài khoản, tin nhắn, ảnh) được lưu thẳng trên máy khách** bằng `localStorage` — không có máy chủ lưu trữ trung gian.

## 📜 Giấy phép & liên hệ mua lại

ChatX phát hành theo giấy phép **GNU GPL v3.0** — xem toàn văn trong file [`LICENSE`](LICENSE).

💌 **Muốn mua lại app/code xin liên hệ Gmail: qptqpt199@gmail.com**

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
| Đăng ký mới | Tab **Đăng ký**: họ tên, tên đăng nhập (`a-z, 0-9, ., _`, ≥ 3 ký tự), mật khẩu ≥ 6 ký tự |

Mật khẩu được băm (hash) trước khi lưu. Phiên đăng nhập được giữ qua các lần mở lại trang; đăng xuất trong Trang cá nhân.

## Nhắn tin “qua mạng” như thế nào?

- **Chat với người thật theo thời gian thực**: tạo 2 tài khoản, mở **2 tab** (hoặc 2 cửa sổ) của ChatX, đăng nhập mỗi tab một tài khoản → tin nhắn, trạng thái “đang nhập…”, “đã xem”, thả cảm xúc và presence (online/offline) đồng bộ tức thì qua `BroadcastChannel` (+ sự kiện `storage` dự phòng). Mọi tab đều dùng chung kho dữ liệu `localStorage` của máy.
- **Chỉ người dùng thật, phải kết bạn trước**: chưa kết bạn thì danh sách chat trống và hiện chữ “Chưa có bạn nào”. Bấm nút **➕ Kết bạn**, nhập `@username` (hoặc chọn từ danh sách mọi người trên máy) để gửi lời mời — người kia chấp nhận mới hiện lên và nhắn tin được. Có cả lời mời đến/chờ chấp nhận, huỷ kết bạn trong thông tin hội thoại.

> Lưu ý đúng bản chất: vì dữ liệu lưu trên máy khách nên chỉ những tài khoản **trên cùng một máy/trình duyệt** mới nhắn cho nhau được. Muốn chat xuyên máy qua Internet cần thêm máy chủ (WebSocket + CSDL) — phần giao diện & logic hiện tại đã tách sẵn theo các hàm `pushMessage`, `renderChatList`, `renderMessages` để cắm backend vào sau.

## Tính năng

- Danh sách hội thoại: tìm kiếm, chưa đọc, xem trước tin cuối, hàng người đang online
- Nhắn tin văn bản (Enter gửi, Shift+Enter xuống dòng), emoji picker, gửi ảnh (tự nén), tin nhắn thoại ghi âm thật
- Trả lời tin nhắn (quote), thả cảm xúc ❤️ (nút hoặc double-click), menu chuột phải: sao chép / thu hồi / xoá phía tôi
- Thông tin hội thoại: ảnh đã gửi, tìm trong đoạn chat, tắt thông báo, xoá đoạn chat
- Trang cá nhân: đổi tên, bio, màu avatar, mật khẩu; chế độ sáng/tối; thông báo trình duyệt
- Xuất toàn bộ dữ liệu của bạn ra file JSON; xoá tài khoản

## 👥 Nhóm (Groups) kiểu Facebook

- Nút **👥 Tạo nhóm** ở sidebar: đặt tên nhóm, chọn **logo** (ảnh tự nén nhỏ), tick chọn bạn bè thêm ngay và bấm ☆ để đặt họ làm **quản trị viên** ngay khi tạo. Bạn là chủ nhóm 👑.
- Mỗi nhóm có **mã mời 🔑 6 ký tự** — gửi mã cho bất kỳ ai, họ bấm **🔑 Vào bằng mã** là vào nhóm ngay, không cần kết bạn trước. Chủ nhóm bấm *Tạo mã mới* để vô hiệu mã cũ.
- Nhóm có **hai mục riêng như Facebook**, bấm tab nào vào mục đó (app nhớ mục đã chọn cho từng nhóm, vào nhóm lần đầu mặc định ở mục Bài viết):
  - **💬 Chat tổng**: nhắn tin như chat thường theo thứ tự thời gian — tin hiện kèm tên người gửi, gửi ảnh, trả lời, thả cảm xúc, thu hồi.
  - **📝 Bài viết**: bảng tin kiểu Facebook — **bài mới nhất ở trên cùng**, khung đăng bài ở trên cùng (văn bản + ảnh đính kèm, Enter để đăng), mỗi bài có nút **❤️ Thích**, **💬 Bình luận** ngay dưới bài; bình luận thả tim và xoá được; chủ bài/chủ nhóm/quản trị viên xoá được bài. Vào nhóm muộn vẫn xem được bài viết cũ nhờ đồng bộ kèm theo khi tham gia.
- Bấm nút ⓘ khi đang ở trong nhóm để mở thông tin nhóm: **đổi tên ✏️, đổi logo 🖼️** (chủ nhóm + quản trị viên), xem mã mời + sao chép, thêm bạn bè vào nhóm, danh sách thành viên kèm vai trò.
- Phân quyền: chủ nhóm 👑 đặt/hạ **quản trị viên ⭐** và tạo mã mời mới; chủ nhóm/quản trị viên mời thành viên ra khỏi nhóm (quản trị viên không mời được quản trị viên khác); chủ nhóm rời nhóm sẽ chuyển quyền cho quản trị viên đầu tiên (hoặc thành viên lâu nhất), chủ nhóm là người cuối cùng rời thì nhóm bị xoá; chủ nhóm/quản trị viên có thể **giải tán nhóm** — toàn bộ nhóm và bài viết bị xoá sạch ở máy mọi thành viên.
- **Rời nhóm = mất dấu** (khác chat 1-1): khi một thành viên rời nhóm hoặc bị mời ra, toàn bộ bài viết, ảnh, tin thoại, tim cảm xúc của người đó trong nhóm — cùng các dòng hệ thống nhắc tới họ (vừa tham gia, được phong quản trị viên...) — bị xoá sạch ở máy mọi thành viên còn lại, và **không có thông báo rời nhóm**. Bình luận/trả lời của người khác vào bài của họ vẫn còn, chỉ mất phần trích dẫn.
- **Tài khoản bạn bè không tự biến mất**: bạn off lâu, gỡ app hay mất mạng thì tài khoản kết bạn cũ vẫn còn nguyên trong danh sách bạn bè và danh sách chat ở máy bên kia, cùng toàn bộ đoạn chat — chỉ hiện trạng thái ngoại tuyến. App không tự ẩn/xoá bạn bè vì vắng mặt. Muốn mất hẳn ở máy bạn bè thì chính người đó bấm xoá danh tính/tài khoản (bên kia sẽ bị xoá đoạn chat như mục xoá tài khoản ở trên).
- Đồng bộ qua relay: nhóm dùng topic riêng `chatx1/g/<id>` trên cùng broker MQTT công cộng; thông tin nhóm mới nhất được publish *retained* kèm topic mã mời `chatx1/code/<CODE>` nên vào nhóm bằng mã và bắt kịp tên/logo/thành viên mới nhất dù chủ nhóm không online lúc đó. Mốc `updatedAt` được dùng để bỏ qua snapshot cũ.

## Dữ liệu lưu ở đâu trên máy khách?

| Khoá `localStorage` | Nội dung |
|---|---|
| `chatx_users_v1` | Danh sách tài khoản (mật khẩu đã băm) |
| `chatx_messages_v1` | Toàn bộ tin nhắn theo từng cặp hội thoại |
| `chatx_read_v1` | Mốc thời gian đã đọc của từng hội thoại |
| `chatx_friends_v1` | Bạn bè, lời mời đã gửi/đã nhận của từng người dùng |
| `chatx_remote_v1` | Hồ sơ bạn bè ở máy khác (tên, @username, màu) nhận qua relay |
| `chatx_session` | Tài khoản đang đăng nhập |
| `chatx_groups_v1` | Các nhóm đã tham gia: tên, logo, mã mời, chủ nhóm, quản trị viên, thành viên |
| `chatx_groupposts_v1` | Bài viết trong từng nhóm kèm bình luận và tim cảm xúc |
| `chatx_muted_<userId>`, `chatx_theme_<userId>` | Đoạn chat đã tắt thông báo, giao diện sáng/tối từng người dùng |

## Cấu trúc

```
index.html   # Giao diện: màn hình đăng nhập, khung chat, các modal
style.css    # Thiết kế (kèm dark mode + responsive mobile)
app.js       # Logic: auth, lưu trữ localStorage, BroadcastChannel, relay MQTT, gọi thoại
vendor/      # Thư viện mqtt.min.js đóng gói sẵn (không tải từ CDN)
```

Chỉ có một thư viện đóng gói sẵn trong `vendor/mqtt.min.js` (mqtt.js). Bản web không cần `npm install`.

---

## 📱 Bản APK Android — app bí mật ẩn danh

- **1.3.1**: bỏ lối bấm trực tiếp vào avatar/ảnh bìa để đổi ảnh trong hồ sơ của mình (chỉ đổi bằng hai nút Đổi ảnh đại diện/Đổi ảnh bìa cho gọn, tránh bấm nhầm). Thêm **trình cắt ảnh**: chọn ảnh xong mở khung cắt đúng tỉ lệ (avatar vuông 1:1, ảnh bìa 8:3) với thao tác kéo di chuyển, thanh trượt/nút +−/chụm hai ngón để phóng to-thu nhỏ và xoay 90° — bấm “Dùng ảnh này” mới áp dụng, Huỷ thì giữ nguyên ảnh cũ.
- **1.3.0**: chỉ giữ **một** nút Kết bạn ở thanh dưới (bỏ nút nổi và các nút Kết bạn trùng ở màn hình trống/danh sách trống), header chỉ hiện `@username` (bỏ chữ “Ẩn danh ·”). Thêm **ảnh đại diện + ảnh bìa hồ sơ** (nén/cắt vuông 256px cho avatar, 720×270 cho bìa; không có ảnh thì hiện chữ cái trên màu ngẫu nhiên cố định của tài khoản) và **bỏ tính năng chọn màu avatar**. Bấm hoặc đè avatar của người khác (danh sách chat, đang hoạt động, đầu khung chat, bong bóng tin nhắn, bài viết/bình luận, thành viên nhóm) mở **hồ sơ xem nhanh** kèm ảnh bìa, trạng thái và các tiện ích: **ghim/bỏ ghim cuộc trò chuyện**, tắt/bật thông báo, mở thông tin chat, huỷ kết bạn. Avatar/bìa/bio được truyền kèm presence để bạn bè thấy ảnh của nhau.
- **1.2.2**: làm lại trang chủ theo bố cục quen thuộc như WhatsApp — header chữ **ChatX** xanh lá kèm avatar cá nhân (bấm mở trang cá nhân), ô tìm kiếm pill, hàng chat avatar lớn, và đưa **Kết bạn / Tạo nhóm / Mã nhóm** xuống **thanh điều hướng dưới** kèm nút nổi “nhắn tin mới” ở góc phải (các nút ở thanh dưới vẫn giữ nguyên chức năng cũ). Bố cục chat/bong bóng tin nhắn giữ nguyên để không xáo trộn thói quen dùng.
- **1.2.1**: thêm hoạt ảnh nhẹ (hiện hộp thoại/tin nhắn mới có hiệu ứng nhỏ, tôn trọng `prefers-reduced-motion`), **chọn ảnh trong chat chỉ đính kèm vào khung soạn — phải bấm Gửi mới gửi** (kèm chú thích nếu có, có nút bỏ ảnh), và siết lại các khung icon tròn (SVG cố định kích thước, căn giữa, không tràn khỏi nút; nút mic giữ icon SVG thay vì đổi sang emoji sau khi ghi âm).
- **1.2.0 Interface**: làm mới toàn bộ giao diện theo hướng hiện đại tối giản — font **Be Vietnam Pro** nhúng sẵn (thư mục `fonts/`, chạy cả trên máy/WebView cũ), icon vector SVG đồng bộ thay emoji ở các nút chính, gộp cụm nút Kết bạn/Tạo nhóm/Mã nhóm thành một hàng gọn, đưa logo **NTTL STUDIO** vào màn hình nhập tên, bỏ gradient/bóng nặng cho phẳng và thoáng hơn. Đây là bước chuẩn bị để sau này chuyển dần từng phần sang native.
- **1.1.2**: sửa lỗi gửi lời mời tới chính mình và lỗi không hiện thông báo kết bạn khi người nhận tắt app/mất mạng (lời mời qua relay được lưu QoS 1 + retained, mở app lại vẫn thấy 🔔); thêm màn hình mở đầu logo **NTTL STUDIO** khoảng 3 giây kiểu Unity; thêm bản **Used Items** cho Android 5.0–7.x; ẩn toàn bộ thanh cuộn, chỉ vuốt tay. Cập nhật trực tiếp lên cùng một Release `android-v1.0`.
- **1.0.1**: bỏ toàn bộ bot và liên hệ mẫu — app chỉ còn người dùng thật. Cập nhật trực tiếp lên cùng một Release `android-v1.0` (không tạo release mới). Từ đợt build này APK dùng **một chữ ký cố định** (`android-app/app/chatx-release.keystore`, mật khẩu nằm trong `app/build.gradle`) và mã gói mới `vn.chatx.secret` (thay cho `vn.chatx.app` của các bản đầu dùng chữ ký debug tạm ngẫu nhiên của CI) — bản mới cài đặt như app riêng, không xung đột với bản cũ; các lần cập nhật sau đó cài đè trực tiếp được.

**Hai bản APK trong cùng một Release `android-v1.0`** — cùng một code, chọn theo đời máy:

| Bản | File tải | Android yêu cầu | Ghi chú |
|---|---|---|---|
| Bản chính | `ChatX.apk` | Android 8.0 trở lên (API 26+) | Package `vn.chatx.secret` |
| **Used Items** (máy cổ) | `ChatX-UsedItems-Android-cu.apk` | **Android 5.0 – 7.x** (API 21+) | Tên app “ChatX Used Items”, package `vn.chatx.secret.useditems` — app riêng, dữ liệu riêng, cài cạnh bản chính được |

Máy Android 5–7 nên cập nhật **Android System WebView/Chrome** nếu máy cho phép, vì tính năng (gửi ảnh, ghi âm…) phụ thuộc WebView của máy; máy quá cũ/ngừng hỗ trợ từ lâu có thể giảm một số tính năng phụ.

Thư mục `android-app/` chứa project Android gốc bọc toàn bộ web app trong một `WebView` (`MainActivity.java` nạp `assets/www/index.html`). CI trên GitHub Actions (`.github/workflows/build-apk.yml`) tự build và cho tải file APK ở mục **Artifacts** của lần chạy workflow *Build Android APK*.

### Đăng nhập kiểu bí mật
- **Không mật khẩu, không email, không số điện thoại** — mở app chỉ cần nhập **một cái tên**. Hệ thống tự sinh mã ẩn danh dạng `@ten-1234`, lần sau mở app vào thẳng luôn (phiên lưu trong máy).
- Màn hình mở đầu kiểu Unity (AndroidX SplashScreen): logo **NTTL STUDIO** đã tách nền trắng thành nền trong suốt (bản trong suốt: `nttl-studio-logo-transparent.png`, ảnh gốc: `nttl-studio-logo-source.png`) hiện ở giữa màn hình trắng khoảng 3 giây khi mở app rồi mờ dần để lộ WebView đã vẽ xong bên dưới.
- Trong APK, các form đăng nhập mật khẩu bị ẩn hoàn toàn (`applyAppMode()` trong `app.js`, nhận diện qua bridge `AndroidApp` + hậu tố `ChatXApp` trên User-Agent).
- **Xoá app = mất hết:** dữ liệu nằm trong `localStorage` của WebView thuộc bộ nhớ riêng của app, manifest đặt `android:allowBackup="false"` nên không có bản sao đám mây nào được tạo. Gỡ app hoặc xoá dữ liệu app là danh tính + toàn bộ cuộc trò chuyện biến mất vĩnh viễn — đúng chất app nhắn tin bí mật. Trong app cũng có nút **🕶️ Huỷ danh tính** để tự huỷ sạch mọi thứ ngay lập tức.
- App có quyền INTERNET để chuyển **lời mời kết bạn và tin nhắn** qua relay MQTT công cộng (HiveMQ `wss://broker.hivemq.com:8884/mqtt`, topic theo cặp `@username`) tới thiết bị ở bất cứ đâu. Danh tính và toàn bộ lịch sử chat vẫn chỉ lưu trên máy của từng người, xoá app là mất hết. Lưu ý relay công cộng chỉ là khâu trung chuyển cho người dùng cá nhân — đừng dùng nó cho thông tin tuyệt mật. Chỉ xin quyền mic/camera khi gửi tin nhắn thoại/gọi. **Xoá tài khoản/danh tính** sẽ gửi gói `account-deleted` qua relay: máy bạn bè lập tức xoá toàn bộ tin nhắn với tài khoản đó và chỉ còn một dòng hệ thống báo đã xoá. **Huỷ kết bạn** cũng xoá đoạn chat ở cả hai phía. Bản Android đặt `FLAG_SECURE` (chụp/quay màn hình đều trắng) và quan sát MediaStore để phát hiện chụp màn hình rồi thông báo cho người đang chat qua relay.

### Kết bạn & nhắn tin xuyên máy
Mở app → bấm **➕ Kết bạn** → nhập `@username` của người kia (họ thấy mã này ở đầu trang cá nhân / trên cùng danh sách chat của họ) → gửi lời mời. Họ bấm **Chấp nhận** ở máy của họ là hai bên nhắn tin qua lại được, kèm trạng thái đang nhập/đã xem/cảm xúc. Không thể gửi lời mời tới chính `@username` của mình. Lời mời qua mạng được relay lưu lại (QoS 1 + retained) nên người nhận tắt app/mất mạng lúc được gửi vẫn thấy thông báo 🔔 khi mở app lại, và không bị báo trùng khi relay gửi lại. Chưa kết bạn thì danh sách trống và hiện “Chưa có bạn nào”.

### Cài đặt APK lên điện thoại
1. Tải `app-debug.apk` (Artifacts của workflow build, hoặc bản release đính kèm).
2. Mở file APK → nếu điện thoại hỏi, cho phép **cài từ nguồn không xác định** cho trình duyệt/trình quản lý tệp của bạn.
3. Bấm **Cài đặt** → mở ChatX → nhập tên → xong, không mật khẩu nào cả.

> APK là bản debug ký tạm để cài thử (đủ dùng cá nhân). Muốn phát hành CH Play thì cần keystore riêng + build bản `release`/`bundle`.

### Tự build APK trên máy có Android Studio?
Mở thư mục `android-app/` bằng Android Studio, chờ Gradle sync, bấm **Build → Build APK(s)**. Bản sao web trong `android-app/app/src/main/assets/www/` được đồng bộ từ `index.html`/`style.css`/`app.js` ở thư mục gốc mỗi lần CI chạy — sửa web ở thư mục gốc rồi chạy lại workflow là APK cập nhật theo.
- FU31 (1.3.2): phông Roboto kiểu Zalo (đọc rõ, hết cảm giác AI), ẩn hitbox/viền khi chạm nút, thêm 3 ngôn ngữ English / 中文 / हिन्दी — chọn trong Trang cá nhân & cài đặt, lưu theo tài khoản.
- FU32 (1.3.3): bảo mật — mã hoá đầu-cuối WebCrypto (ECDH+AES-GCM) cho tin nhắn riêng và nội dung nhóm, ký ECDSA mọi tin nhắn/lệnh qua relay (chống giả mạo), token phiên ngẫu nhiên dài + hết hạn 30 ngày (tài khoản ẩn danh không hết hạn), hậu tố @username 6 số và mã nhóm 10 ký tự; CI chuyển sang đọc keystore từ GitHub Secrets.
- FU33: Gimon AI assistant — dedicated bottom-nav AI area (app-logo avatar), @mention Gimon in group chats and post comments with autocomplete suggestions, Groq API keys rotated from GitHub Secrets (AI_TOKEN_1..4 / AI_TOKEN, or GROQ_API_KEY_1..4), strongest free model openai/gpt-oss-120b with low reasoning + short answers, per-user limits 25/day & 5/min with usage bar above the composer, plus personal Groq token and custom call name in AI settings.
- FU33.1: Gimon AI area polish — back button in AI header (exit to chat list), welcome empty-state with app logo, AI view layout now mirrors the chat view flex layout, tighter 5-item bottom-nav labels, mention popup hides on blur.
- FU33.2: AI chat composer now mirrors the regular chat composer — shared pill input styling, emoji button + picker, presence dot, SVG settings icon.
