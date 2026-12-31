# Codex – Wallpaper & Welcome Controls

Tiện ích cục bộ cho **Codex Microsoft Store trên Windows**. Đây không phải ứng dụng chính thức của OpenAI và không sửa tệp thực thi Codex.

## Mặc định: mở thẳng Codex

Bộ cài tạo một shortcut duy nhất tên `Codex` trên Desktop. Khi bấm shortcut này, ứng dụng mở thẳng vào giao diện chính. Màn hình chờ và Welcome Voice **được tắt mặc định**, nên không còn bảng splash xuất hiện ở mỗi lần khởi động. Nếu muốn dùng lại, mở Codex rồi nhấn `Ctrl + Alt + Z`, vào mục **Màn hình chờ** và bật tùy chọn tương ứng.

Bản cập nhật này có bước di trú một lần để tắt cả thiết lập splash `true` đã lưu từ phiên bản trước. Sau đó, lựa chọn mới của bạn được giữ nguyên.

## Tính năng

- Video cục bộ làm nền Codex (MP4 / WebM / OGV, tùy codec Chromium).
- Thư viện video và ảnh tĩnh; có thể thêm, chọn và xóa media.
- Thanh **Độ hiển thị nền** 0–100%, điều chỉnh mức hình nền lộ rõ và giảm lớp phủ tối; áp dụng ngay và lưu cục bộ.
- Màn hình chờ tùy chọn: có thể bật lại trong Cài đặt và chọn video mở đầu riêng.
- Welcome Voice tùy chọn: chỉ phát sau khi màn hình chờ thật sự hiện và video (nếu có) đã có khung hình đầu tiên.
- Mở Cài đặt bằng `Ctrl + Alt + Z`; nút nổi và nút Bỏ qua không hiển thị trên màn hình chờ.
- Shortcut chạy qua Windows Script Host để tránh cửa sổ console PowerShell/Terminal nháy lên khi mở Codex.
- Media lưu cục bộ trong IndexedDB của hồ sơ Codex, không tải lên máy chủ.
- Cổng DevTools chỉ lắng nghe trên `127.0.0.1`.

## Cài đặt

1. Giải nén thư mục vào vị trí cố định, không chạy trực tiếp trong ZIP.
2. Chạy `Instalar-Wallpaper-Codex-Nova`.
3. Bộ cài tạo một shortcut `Codex` trên Desktop.
4. Bấm shortcut `Codex` để mở thẳng giao diện chính, không hiện splash và không phát voice theo mặc định.
5. Muốn bật lại: trong Codex nhấn `Ctrl + Alt + Z` → **Màn hình chờ** → bật **Hiện màn hình chờ khi mở Codex**. Bật **Lời chào** nếu muốn phát âm thanh sau khi splash xuất hiện.

## Gỡ bỏ

Thoát Codex hoàn toàn, xóa shortcut `Codex` trên Desktop và thư mục dự án. Media vẫn nằm trong hồ sơ Codex; hãy sao lưu trước khi xóa dữ liệu ứng dụng.

## Kiểm tra mã nguồn

Cần Node.js 22+:

```powershell
npm run check
npm test
```
## thành quả sau khi làm đc ##
<img width="1917" height="1078" alt="image" src="https://github.com/user-attachments/assets/55f89545-cd1c-42de-a613-e326833704ad" />
mọi người phải bấm vào nút Hiện màn hình chờ khi mở Codex và Phát lời chào sau khi màn hình chờ xuất hiện trong phàn cài đặt để mỗi lần ở app sẽ có hình lền dộng và giọng nói mà mọi người chọn suất hiện
