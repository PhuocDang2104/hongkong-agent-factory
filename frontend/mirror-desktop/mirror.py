"""ATOMS Mirror. Only a new Excel demo sheet, no clipboard contents or key hooks."""
from datetime import datetime
import json
from pathlib import Path
import sys
import time

TTL, WINDOW, ROWS = 600, 45, 12


class Shift:
    def __init__(self, started, serial, stamp):
        self.start, self.serial, self.stamp = started, serial, stamp
        self.copies = self.rows = self.matches = self.mask = self.seen = 0
        self.pending = None
        self.closed = False

    def sample(self, now, app, serial, mask=None):
        if self.closed or not 0 <= now - self.start < TTL:
            self.closed = True
            self.pending = None
            return
        if self.pending is not None and (now - self.pending > WINDOW or app == 'other'):
            self.pending = None
        if serial != self.serial:
            self.serial = serial
            self.pending = None
            if app == 'zalo':
                self.copies += 1
                self.pending = now
        if mask is None:
            return
        if type(mask) is not int or not 0 <= mask < (1 << ROWS):
            raise ValueError('Invalid demo counter')
        if mask == self.mask:
            return
        added = mask & ~self.seen
        self.rows += added.bit_count()
        if (app == 'excel' and self.pending is not None and added.bit_count() == 1
                and (self.mask ^ mask) == added):
            self.matches += 1
        self.pending = None
        self.mask = mask
        self.seen |= mask

    def stop(self, end):
        self.closed = True
        self.pending = None
        return {'schema': 'mirror.zalo-excel/1', 'state': 'stopped',
                'from': self.stamp, 'to': end, 'copies': self.copies,
                'rows': self.rows, 'matches': self.matches}


def source():
    if sys.platform == 'darwin':
        from AppKit import NSWorkspace, NSPasteboard
        workspace = NSWorkspace.sharedWorkspace()
        board = NSPasteboard.generalPasteboard()

        def read():
            front = workspace.frontmostApplication()
            bundle = front.bundleIdentifier() if front else ''
            app = {'com.vng.zalo': 'zalo', 'com.microsoft.Excel': 'excel'}.get(bundle, 'other')
            return app, board.changeCount()
    elif sys.platform == 'win32':
        import ctypes
        import win32gui
        import win32process
        import psutil

        def read():
            app = 'other'
            hwnd = win32gui.GetForegroundWindow()
            if hwnd:
                _, pid = win32process.GetWindowThreadProcessId(hwnd)
                try:
                    name = psutil.Process(pid).name().lower()
                    app = {'zalo.exe': 'zalo', 'excel.exe': 'excel'}.get(name, 'other')
                except psutil.Error:
                    pass
            return app, ctypes.windll.user32.GetClipboardSequenceNumber()
    else:
        raise RuntimeError('macOS or Windows required')
    return read


def new_sheet(xw):
    # Use a new workbook only. Read the occupancy mask, never the pasted values.
    book = xw.books.add()
    sheet = book.sheets[0]
    sheet.name = 'Mirror Demo'
    sheet.range('A1:B1').value = [['ATOMS', 'Zalo → Excel   ·   Paste samples below']]
    sheet.range('A2:A13').value = [[str(i).zfill(2)] for i in range(1, ROWS + 1)]
    sheet.range('A1:B1').color = (195, 218, 255)
    sheet.range('B2:B13').color = (232, 246, 241)
    sheet.range('B2:B13').number_format = '@'
    sheet.range('B1').column_width = 46
    sheet.range('D1').value = 'Mirror • Counter'
    sheet.range('D1').column_width = 20
    counter = sheet.range('D2')
    counter.formula = '=' + '+'.join(f'{1 << i}*COUNTA(B{i+2})' for i in range(ROWS))
    if counter.value != 0:
        raise RuntimeError('Excel counter not ready')
    sheet.range('B2').select()
    return book, counter


def main():
    import tkinter as tk
    from tkinter import filedialog, messagebox, ttk
    import xlwings as xw

    root = tk.Tk()
    root.title('ATOMS  /  Mirror')
    root.attributes('-topmost', True)
    root.resizable(False, False)
    panel = ttk.Frame(root, padding=18)
    panel.pack()
    heading = tk.StringVar(value='Zalo  →  Excel')
    counts = tk.StringVar(value='0 lượt  ·  0 lần sao chép  ·  0 dòng')
    status = tk.StringVar(value='Chưa bật. Mở Zalo PC và Excel trước khi bắt đầu.')
    hint = tk.StringVar(value='Chỉ dùng tin mẫu. Mirror tạo sổ Excel mới, kiểm tra ứng dụng\n'
                            'đang mở, số lần clipboard đổi và bộ đếm tại D2 trong 10 phút.\n'
                            'Không đọc tin nhắn, nội dung clipboard hay ghi màn hình.')
    for var, size, color in [(heading, 18, '#2458dc'), (counts, 14, None),
                             (status, 11, None), (hint, 10, None)]:
        ttk.Label(panel, textvariable=var, font=('Arial', size), wraplength=400,
                  **({'foreground': color} if color else {})).pack(anchor='w', pady=5)
    shift = counter = book = snapshot = read = None
    job = None

    def save():
        dest = filedialog.asksaveasfilename(parent=root, defaultextension='.json',
            initialfile='Mirror-summary.json', filetypes=[('JSON', '*.json')])
        if dest:
            try:
                Path(dest).write_text(json.dumps(snapshot, indent=2), encoding='utf-8')
                status.set('Đã lưu. Mở Mirror trên ATOMS → Mở báo cáo ca.')
            except OSError:
                status.set('Chưa lưu được. Hãy chọn thư mục khác.')

    def stop(reason='Đã dừng'):
        nonlocal job, snapshot, read, counter, book
        if job is not None:
            root.after_cancel(job)
            job = None
        if shift is None or snapshot is not None:
            return
        snapshot = shift.stop(datetime.now().strftime('%H:%M'))
        read = counter = book = None
        status.set(reason)
        heading.set('Đã dừng  ·  ' + str(snapshot['matches']) + ' lượt')
        if shift.matches >= 2:
            hint.set('Đề xuất: Tạo bảng nháp yêu cầu Zalo để kiểm tra trước khi xuất Excel.\n'
                     'Lưu JSON rồi chọn Mở báo cáo ca trong Mirror. Không tự gửi hay ghi sổ.')
        else:
            hint.set('Chưa đủ hai lượt. Đóng sổ mẫu và khởi động lại để thử tiếp.')
        button.configure(text='Lưu báo cáo JSON', command=save)

    def tick():
        nonlocal job
        job = None
        now = time.monotonic()
        if now - shift.start >= TTL:
            stop('Hết 10 phút. Mirror đã ngừng quan sát.')
            return
        try:
            app, serial = read()
            mask = None
            if app == 'excel':
                val = counter.value
                if type(val) not in (int, float) or val != int(val):
                    raise ValueError()
                mask = int(val)
            shift.sample(time.monotonic(), app, serial, mask)
        except Exception:
            stop('Mất kết nối Excel. Kiểm tra sổ mẫu rồi mở lại Mirror.')
            return
        if shift.closed:
            stop('Hết 10 phút.')
            return
        left = int(TTL - (now - shift.start))
        heading.set(f'Mirror  ·  {left // 60:02}:{left % 60:02}')
        counts.set(f'{shift.matches} lượt  ·  {shift.copies} lần sao chép  ·  {shift.rows} dòng')
        if shift.pending is not None:
            status.set('Đã nhận sao chép. Dán vào ô xanh trống trong Excel.')
        elif shift.matches >= 3:
            status.set('Đủ 3 lượt. Bấm Dừng để xem đề xuất.')
        else:
            status.set('Sao chép một tin mẫu trong ứng dụng Zalo PC.')
        job = root.after(150, tick)

    def start():
        nonlocal shift, counter, book, read
        button.configure(state='disabled')
        root.update_idletasks()
        try:
            read = source()
            book, counter = new_sheet(xw)
            shift = Shift(time.monotonic(), read()[1], datetime.now().strftime('%H:%M'))
        except Exception:
            messagebox.showerror('Mirror', 'Chưa bắt đầu. Mở Excel desktop và cho phép ứng dụng kết nối Excel. Kiểm tra bộ đếm D2.')
            button.configure(state='normal')
            return
        button.configure(state='normal', text='Dừng', command=stop)
        hint.set('Chờ báo nhận sao chép rồi chuyển thẳng sang Excel.\n'
                 'Dán lần lượt vào B2, B3, B4. Chờ số lượt tăng rồi lặp lại.\n'
                 'Mỗi cặp tối đa 45 giây. Đóng cửa sổ để hủy và bỏ số liệu.')
        tick()

    button = ttk.Button(panel, text='Đồng ý và bắt đầu', command=start)
    button.pack(fill='x', pady=(12, 0))
    root.mainloop()


if __name__ == '__main__':
    main()
