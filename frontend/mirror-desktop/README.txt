ATOMS Mirror • Demo Zalo PC → Microsoft Excel / Windows and macOS

Khi chưa có bản production
- Tải ZIP của nhánh feat/mirror-zalo-install trên GitHub, giải nén, vào frontend/mirror-desktop.
- Mở Mirror-Demo.html trong trình duyệt để có trang hướng dẫn và đọc báo cáo sau khi chạy.
- Bản ngoại tuyến cho phép duyệt và tải nội dung Query. Chưa kết nối máy chủ hoặc tự tạo agent.
- Trên bản web được build từ nhánh này, vào Cài Mirror → Mở Mirror để đưa bản nháp vào Factory.

Cài Python 3.13 từ python.org với Tk và Python Launcher trên Windows. Giải nén toàn bộ vào thư mục có quyền ghi.
Mở Excel và Zalo PC. Chạy Mirror.cmd (Windows) hoặc mở Terminal tại thư mục này và chạy zsh Mirror.command (Mac).
Lần đầu cần mạng để cài thư viện vào .venv. Không cần quyền quản trị.
Chỉ bắt đầu sau khi đã chuẩn bị 3 tin nhắn giả lập, mỗi tin một dòng ngắn.

DEMO-01 | An | 120000
DEMO-02 | Binh | 340000
DEMO-03 | Chi | 560000

Bấm Đồng ý và bắt đầu. Trên Mac chỉ cho phép kết nối với Excel. Để Excel ở chế độ tính tự động.
Mỗi lượt, sao chép một tin trong ứng dụng Zalo. Khi Mirror báo nhận, chuyển thẳng sang Excel.
Dán vào B2 của sổ mới Mirror Demo. Chờ tăng số lượt rồi làm tương tự với B3 và B4.
Không sửa D2, không lưu hay đổi tên sổ khi đang chạy. Không dùng chat thật, dữ liệu ngân hàng hay công thức.
Bấm Dừng và Lưu báo cáo JSON. Trên trang cài đặt chọn Mở Mirror và chọn Mở báo cáo ca.
Chỉ số đếm và giờ bắt đầu, kết thúc nằm trong báo cáo. Số lượt không chứng minh nội dung hai bên giống nhau.
Đóng sổ mẫu không lưu. Để gỡ, đóng Mirror và xóa thư mục đã giải nén cùng tệp JSON nếu đã lưu.

English • Install Python 3.13 with Tk and the Windows launcher. Extract all files to a writable folder.
Open Excel and Zalo desktop, then start Mirror.cmd on Windows or run zsh Mirror.command on macOS.
The first launch installs dependencies into .venv. Allow Excel automation only if prompted.
Use synthetic messages only. Choose Đồng ý và bắt đầu to start a visible ten-minute session.
Copy one message in Zalo, wait for the counter, switch directly to Excel and paste into B2 of Mirror Demo.
Repeat in B3 and B4. Keep automatic calculation on. Do not edit D2 or rename the workbook.
Dừng stops the session. Lưu báo cáo JSON saves counts and times only. In Mirror choose Open shift summary.
Close to discard. Remove the extracted folder to uninstall. No clipboard text, chat text, screenshots or keystrokes are collected.
