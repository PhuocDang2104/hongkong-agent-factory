import type { Page } from '@playwright/test'

// This stand-alone page has no recorder code, URL parameters, graph client or action log.
export async function otherApp(page:Page,title:string){
  await page.setContent('<html lang="vi"><title>'+title+'</title><style>'+
    'body{font:22px sans-serif;color:#162d46;margin:64px}section{display:flex;align-items:end;gap:25px;background:#ebf1f6;padding:32px}'+
    'input,select,button{font:22px sans-serif;padding:12px;display:block;margin-top:10px}'+
    'table{border-collapse:collapse}td,th{border:1px solid #abc;padding:14px 32px;text-align:left}</style>'+
    '<h1>Đối chiếu lượng hàng nhập kho</h1><button id="edit">Tạo cột tính</button>'+
    '<div hidden id="formula"><h2>Tạo cột tính</h2><section><label>Vế trái<select><option>Số lượng nhận</option></select></label>'+
    '<label>Phép tính<select><option>Chưa chọn</option><option>+</option><option>−</option><option>×</option></select></label>'+
    '<label>Vế phải<select><option>Số lượng đặt</option></select></label><label>Tên cột<input value="Sai lệch" size="9"></label>'+
    '<button disabled>Áp dụng</button></section></div><h2>Phiếu giao hàng</h2>'+
    '<table><tr><th>Lô hàng</th><th>Số lượng nhận</th><th>Số lượng đặt</th></tr>'+
    '<tr><td>A</td><td>44</td><td>45</td></tr><tr><td>B</td><td>60</td><td>57</td></tr></table>'+
    '<script>document.getElementById("edit").onclick=function(){this.hidden=true;document.getElementById("formula").hidden=false}</script></html>')
}
