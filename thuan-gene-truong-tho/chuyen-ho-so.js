// Trang chuyển hồ sơ ở địa chỉ cũ. Chỉ ĐỌC hồ sơ đang nằm trong trình duyệt của khách rồi lưu ra file.
// Không gửi gì ra ngoài, không sửa, không xoá hồ sơ cũ.
(() => {
  'use strict';
  const APPS = [
    { ten: 'GPLS', mo: 'Hồ sơ trường thọ', db: 'gpls-ho-so', ls: 'gttt.local.v1', app: 'giao-thuc-truong-tho', v: 2, khong: 'khach', moi: 'https://tuvangene.hongple99.workers.dev/gpls/' },
    { ten: 'GPES', mo: 'Hồ sơ học tập', db: 'gpes-ho-so', ls: 'sthl.local.v1', app: 'so-truong-hoc-tap', v: 1, khong: 'hoc-sinh', moi: 'https://tuvangene.hongple99.workers.dev/gpes/app/' }
  ];
  const $ = s => document.querySelector(s);
  const plain = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const homNay = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

  // Mở kho hồ sơ cũ. Máy chưa từng có kho thì huỷ, không tạo kho rỗng.
  const docKho = ten => new Promise((ok, no) => {
    if (!window.indexedDB) { ok([]); return; }
    let chuaCo = false, r;
    try { r = indexedDB.open(ten); } catch (e) { no(e); return; }
    r.onupgradeneeded = () => { chuaCo = true; r.transaction.abort(); };
    r.onerror = e => { if (chuaCo) { if (e && e.preventDefault) e.preventDefault(); ok([]); } else no(r.error); };
    r.onsuccess = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('clients')) { d.close(); ok([]); return; }
      const q = d.transaction('clients', 'readonly').objectStore('clients').getAll();
      q.onsuccess = () => { d.close(); ok(q.result || []); };
      q.onerror = () => { d.close(); no(q.error); };
    };
  });
  // Hồ sơ mà bản app rất cũ lưu ở chỗ khác
  const docCu = khoa => { try { return Object.values((JSON.parse(localStorage.getItem(khoa) || '{}') || {}).clients || {}); } catch (e) { return []; } };

  async function layHoSo(a) {
    const co = new Map(); let loi = false, kho = [];
    try { kho = await docKho(a.db); } catch (e) { loi = true; }
    kho.concat(docCu(a.ls)).forEach(x => { if (x && x.client && x.client.id && !co.has(x.client.id)) co.set(x.client.id, x); });
    return { loi, ds: [...co.values()].sort((m, n) => String(n.client.updatedAt || '').localeCompare(String(m.client.updatedAt || ''))) };
  }
  const taoFile = (a, x) => ({
    ten: 'ho-so-' + (plain(x.client.alias || x.client.name || a.khong).replace(/ /g, '-') || a.khong) + '-' + homNay() + '.json',
    chu: JSON.stringify({ app: a.app, v: a.v, gated: true, exportedAt: new Date().toISOString(), client: x.client, sections: x.sections || {}, log: x.log || {} }, null, 1)
  });

  const laIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  async function luu(f) {
    // iPhone, iPad: bảng chia sẻ có mục "Lưu vào Tệp", chạy được cả khi mở từ biểu tượng ngoài màn hình.
    if (laIOS() && navigator.canShare) {
      const t = new File([f.chu], f.ten, { type: 'application/json' });
      if (navigator.canShare({ files: [t] })) {
        try { await navigator.share({ files: [t] }); return 'xong'; }
        catch (e) { if (e && e.name === 'AbortError') return 'huy'; }
      }
    }
    const url = URL.createObjectURL(new Blob([f.chu], { type: 'application/json' })), l = document.createElement('a');
    l.href = url; l.download = f.ten; document.body.appendChild(l); l.click(); l.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return 'xong';
  }

  const the = (ten, lop, chu) => { const e = document.createElement(ten); if (lop) e.className = lop; if (chu != null) e.textContent = chu; return e; };
  async function ve() {
    const cho = $('#ho-so'); cho.textContent = '';
    let tong = 0, loi = false;
    for (const a of APPS) {
      const kq = await layHoSo(a); loi = loi || kq.loi;
      if (!kq.ds.length) continue;
      tong += kq.ds.length;
      const o = the('section', 'card'); o.appendChild(the('h2', '', a.ten + ' · ' + a.mo));
      kq.ds.forEach((x, i) => {
        const d = the('div', 'dong'), t = the('div', 'ten');
        t.appendChild(the('b', '', x.client.alias || x.client.name || 'Hồ sơ ' + (i + 1)));
        const ng = String(x.client.updatedAt || '').slice(0, 10).split('-').reverse().join('/');
        const bao = the('span', 'mini', ng ? 'Sửa lần cuối ' + ng : ''); bao.setAttribute('role', 'status'); t.appendChild(bao);
        const b = the('button', 'btn', 'Lưu ra file'); b.type = 'button';
        b.addEventListener('click', async () => {
          const f = taoFile(a, x); let k = 'loi';
          try { k = await luu(f); } catch (e) {}
          bao.textContent = k === 'xong' ? 'Đã tạo file ' + f.ten + '. Hãy kiểm tra file đã nằm trong máy.' : k === 'huy' ? 'Chưa lưu. Bấm lại khi sẵn sàng.' : 'Chưa lưu được. Hãy mở trang này bằng Safari hoặc Chrome rồi thử lại.';
          if (k === 'xong') b.textContent = 'Lưu lại lần nữa';
        });
        d.append(t, b); o.appendChild(d);
      });
      const m = the('a', 'btn phu', 'Mở ' + a.ten + ' mới'); m.href = a.moi; o.appendChild(m);
      cho.appendChild(o);
    }
    $('#khong-co').hidden = tong > 0; $('#huong-dan').hidden = tong === 0; $('#loi').hidden = !loi;
  }
  window.CHUYEN_HO_SO = { ve, layHoSo, taoFile, APPS };
  ve();
})();
