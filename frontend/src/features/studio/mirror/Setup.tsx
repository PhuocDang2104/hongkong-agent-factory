import { useEffect, useState } from 'react'
import { ArrowRight, ArrowLeft, Download, ShieldCheck, Check, FileSpreadsheet, MessageSquareText } from 'lucide-react'
import { initialLanguage } from '../language'
import { symbol } from '../Brand'
import './mirror.css'
import './setup.css'

const samples = ['DEMO-01 | An | 120000', 'DEMO-02 | Binh | 340000', 'DEMO-03 | Chi | 560000']

export function Setup() {
  const [vi, setVi] = useState(() => initialLanguage() === 'vi')
  const [mac, setMac] = useState(() => /mac/i.test(navigator.platform))
  const l = (en: string, vn: string) => vi ? vn : en
  const lang = vi ? 'vi' : 'en'
  useEffect(() => {
    document.title = vi ? 'Cài Mirror · ATOMS' : 'Install Mirror · ATOMS'
    document.documentElement.lang = lang
    history.replaceState(null, '', '/?view=mirror-setup&lang=' + lang)
  }, [vi, lang])
  return <div className="mir msetup">
    <header><div className="mir-wrap mir-bar">
      <a className="mir-brand" href={'/?lang=' + lang}><img src={symbol} alt=""/>ATOMS</a>
      <span className="mir-slash">/</span><b>Mirror</b>
      <div className="mir-langs">
        <button aria-pressed={!vi} onClick={() => setVi(false)}>EN</button>
        <button aria-pressed={vi} onClick={() => setVi(true)}>VI</button>
      </div>
    </div></header>
    <main className="mir-wrap">
      <a href={'/?lang=' + lang} className="ms-back"><ArrowLeft size={16}/>{l('Home', 'Trang chủ')}</a>
      <div className="ms-layout">
        <section>
          <div className="mir-kicker">{l('Desktop module', 'Module máy tính')} · 01</div>
          <h1>{l('Install Mirror', 'Cài Mirror')}</h1>
          <p>{l('See how often you move requests from Zalo to Excel. Review the pattern before creating a tool in Factory.',
            'Đếm số lần bạn chuyển yêu cầu từ Zalo sang Excel. Xem lại các lượt lặp trước khi tạo công cụ trong Factory.')}</p>
          <div className="ms-os" role="group" aria-label={l('Operating system', 'Hệ điều hành')}>
            <button aria-pressed={!mac} onClick={() => setMac(false)}>Windows</button>
            <button aria-pressed={mac} onClick={() => setMac(true)}>macOS</button>
          </div>
          <a href="/mirror/ATOMS-Mirror.zip" download="ATOMS-Mirror.zip" className="ms-get"><Download size={19}/>
            {l('Download Mirror', 'Tải Mirror')} · {mac ? 'macOS' : 'Windows'}</a>
          <ol>
            <li><b>{l('Prepare your computer', 'Chuẩn bị máy')}</b>
              <p>{l('Install ', 'Cài ')}<a href="https://www.python.org/downloads/" target="_blank" rel="noreferrer">Python 3.13</a>
              {mac ? l(' with Tk. ', ' kèm Tk. ') : l(' with Tk and the Python launcher. ', ' kèm Tk và Python Launcher. ')}
              {l('Open Zalo and Microsoft Excel on your desktop. Use automatic calculation in Excel.',
                'Mở Zalo PC và Microsoft Excel trên máy. Bật chế độ tính tự động của Excel.')}</p></li>
            <li><b>{l('Extract the ZIP', 'Giải nén toàn bộ tệp ZIP')}</b>
              <p>{mac ? l('Open Terminal in the extracted folder. Run ', 'Mở Terminal tại thư mục vừa giải nén. Chạy ') :
                l('Double-click ', 'Nhấp đúp vào ')}<code>{mac ? 'zsh Mirror.command' : 'Mirror.cmd'}</code>.
              {l(' The first launch needs internet to install dependencies.', ' Lần đầu cần mạng để cài thư viện.')}
              {mac && l(' Allow the connection to Excel when prompted.', ' Cho phép kết nối với Excel khi được hỏi.')}</p></li>
            <li><b>{l('Start a 10-minute session', 'Bắt đầu phiên 10 phút')}</b>
              <p>{l('Choose “Đồng ý và bắt đầu”. A new sheet called Mirror Demo opens. Keep it open until you stop.',
                'Chọn “Đồng ý và bắt đầu”. Mirror mở sổ mới có trang Mirror Demo. Giữ nguyên tên sổ và không sửa ô D2.')}</p></li>
          </ol>
        </section>
        <section className="ms-demo">
          <div className="mir-kicker">{l('Live walkthrough', 'Thử trực tiếp')} · 02</div>
          <h2><MessageSquareText/>Zalo <ArrowRight/><FileSpreadsheet/>Excel</h2>
          <p>{l('Prepare these as three separate messages in a test chat before starting.', 'Trước khi bắt đầu, chuẩn bị ba tin riêng trong đoạn chat thử nghiệm.')}</p>
          <div className="ms-grid">
            {samples.map((s,i) => <div key={s}><span>{s}</span><ArrowRight size={15}/><b>B{i+2}</b></div>)}
          </div>
          <p>{l('Copy one message in Zalo. Wait for Mirror to notice, switch directly to Excel and paste in the next green cell within 45 seconds. Wait for the count to rise, then repeat.',
             'Sao chép một tin trong Zalo. Chờ Mirror báo nhận, chuyển thẳng sang Excel rồi dán vào ô xanh tương ứng trong 45 giây. Chờ bộ đếm tăng rồi lặp lại.')}</p>
          <div className="ms-note"><Check size={19}/><span>{l('After three matches, choose Dừng → Lưu báo cáo JSON. In Mirror choose Open shift summary, check the count and approve the draft before opening Query.',
            'Đủ ba lượt, chọn Dừng → Lưu báo cáo JSON. Vào Mirror, chọn Mở báo cáo ca, kiểm tra số lượt rồi duyệt bản nháp trước khi mở Query.')}</span></div>
          <a className="ms-open" href={'/?view=mirror&source=zalo&lang=' + lang}>{l('Open Mirror', 'Mở Mirror')} <ArrowRight size={18}/></a>
          <details><summary>{l('Counter not moving?', 'Bộ đếm đứng yên?')}</summary>
            <p>{l('Use desktop apps, not browser tabs. Copy again, wait for a signal and paste into an unused cell in B2–B13. Do not edit D2. Two matching pairs are required.',
              'Dùng ứng dụng máy tính. Sao chép lại, đợi tín hiệu rồi dán vào ô chưa dùng trong B2–B13. Không sửa D2. Cần ít nhất hai lượt khớp.')}</p></details>
        </section>
      </div>
      <div className="ms-privacy"><ShieldCheck/><p>{l('Use synthetic messages only. The module checks the foreground app, clipboard change counter and a formula in the new workbook. It does not read chat or clipboard text. Only times and totals go into the local JSON file. Close to cancel. Delete the extracted folder to uninstall.',
        'Chỉ dùng tin giả lập. Module kiểm tra ứng dụng đang dùng, bộ đếm thay đổi clipboard và một ô công thức trong sổ mới. Không đọc tin nhắn hay nội dung clipboard. Tệp JSON chỉ chứa thời gian và số đếm. Đóng cửa sổ để hủy. Xóa thư mục đã giải nén để gỡ cài đặt.')}</p></div>
    </main>
  </div>
}
