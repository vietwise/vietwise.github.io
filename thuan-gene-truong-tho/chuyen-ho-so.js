// Trang chuyển hồ sơ ở địa chỉ cũ. Chỉ ĐỌC hồ sơ đang nằm trong trình duyệt của khách rồi lưu ra file.
// Không gửi gì ra ngoài, không sửa, không xoá hồ sơ cũ.
(() => {
  'use strict';
  const APPS = [
    { ten: 'GPLS', mo: 'Hồ sơ trường thọ', db: 'gpls-ho-so', ls: 'gttt.local.v1', app: 'giao-thuc-truong-tho', v: 2, khong: 'khach', nut: 'Mở hồ sơ đã lưu', moi: 'https://tuvangene.hongple99.workers.dev/gpls/' },
    { ten: 'GPES', mo: 'Hồ sơ học tập', db: 'gpes-ho-so', ls: 'sthl.local.v1', app: 'so-truong-hoc-tap', v: 1, khong: 'hoc-sinh', nut: 'Mở hồ sơ từ file', moi: 'https://tuvangene.hongple99.workers.dev/gpes/app/' }
  ];
  // App theo dõi hằng ngày: một file giữ mọi hồ sơ, tiến độ và ảnh số đo, đúng dạng bản sao lưu của app.
  const KHACH = { ten: 'Thuận Gene Trường Thọ', mo: 'Thẻ nhắc hằng ngày', nut: 'Nhập hồ sơ từ chuyên gia', moi: 'https://tuvangene.hongple99.workers.dev/khach/' };
  const KHACH_GIU = ['profiles', 'done', 'skip', 'feel', 'light', 'review', 'icsOff', 'oracle', 'why', 'breath', 'fam', 'adapt', 'lic', 'icsEdit', 'give', 'ocel', 'active'];
  const $ = s => document.querySelector(s);
  const plain = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const homNay = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

  // Mở kho hồ sơ cũ. Máy chưa từng có kho thì huỷ, không tạo kho rỗng.
  const docKho = (ten, kho = 'clients') => new Promise((ok, no) => {
    if (!window.indexedDB) { ok([]); return; }
    let chuaCo = false, r;
    try { r = indexedDB.open(ten); } catch (e) { no(e); return; }
    r.onupgradeneeded = () => { chuaCo = true; r.transaction.abort(); };
    r.onerror = e => { if (chuaCo) { if (e && e.preventDefault) e.preventDefault(); ok([]); } else no(r.error); };
    r.onsuccess = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains(kho)) { d.close(); ok([]); return; }
      const q = d.transaction(kho, 'readonly').objectStore(kho).getAll();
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

  const docKhach = () => { try { const o = JSON.parse(localStorage.getItem('ttk.v1') || 'null'); return o && o.profiles && Object.keys(o.profiles).length ? o : null; } catch (e) { return null; } };
  const b64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
  async function layKhach() {
    const o = docKhach(); if (!o) return null;
    let anh = [], loiAnh = false;
    try {
      const l = (await docKho('ttk-photos', 'p')).filter(x => x && x.blob && o.profiles[x.pid]);
      anh = await Promise.all(l.map(async x => ({ k: x.k, pid: x.pid, day: x.day, at: x.at, type: x.blob.type || 'image/jpeg', b64: await b64(x.blob) })));
    } catch (e) { anh = []; loiAnh = true; }
    const data = {}; KHACH_GIU.forEach(k => { if (o[k] !== undefined) data[k] = o[k]; });
    return { ten: Object.values(o.profiles).map(p => p.name || p.alias || 'Hồ sơ'), soAnh: anh.length, loiAnh,
      file: () => ({ ten: 'sao-luu-truong-tho-' + homNay() + '.json', chu: JSON.stringify({ app: 'truong-tho-khach-sao-luu', v: 1, savedAt: new Date().toISOString(), data, anh }) }) };
  }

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
  function dong(ten, phu, lam) {
    const d = the('div', 'dong'), t = the('div', 'ten');
    t.appendChild(the('b', '', ten));
    const bao = the('span', 'mini', phu); bao.setAttribute('role', 'status'); t.appendChild(bao);
    const b = the('button', 'btn', 'Lưu ra file'); b.type = 'button';
    b.addEventListener('click', async () => {
      const f = lam(); let k = 'loi';
      try { k = await luu(f); } catch (e) {}
      bao.textContent = k === 'xong' ? 'Đã tạo file ' + f.ten + '. Hãy kiểm tra file đã nằm trong máy.' : k === 'huy' ? 'Chưa lưu. Bấm lại khi sẵn sàng.' : 'Chưa lưu được. Hãy mở trang này bằng Safari hoặc Chrome rồi thử lại.';
      if (k === 'xong') b.textContent = 'Lưu lại lần nữa';
    });
    d.append(t, b); return d;
  }
  function khung(a, cac) {
    const o = the('section', 'card'); o.appendChild(the('h2', '', a.ten + ' · ' + a.mo));
    cac.forEach(d => o.appendChild(d));
    const m = the('a', 'btn phu', 'Mở app mới'); m.href = a.moi; o.appendChild(m);
    const c = the('p', 'mini', 'Ở app mới, bấm '); c.append(the('b', '', a.nut), ' rồi chọn file vừa lưu.'); o.appendChild(c);
    return o;
  }
  async function ve() {
    const cac = []; let loi = false;
    for (const a of APPS) {
      const kq = await layHoSo(a); loi = loi || kq.loi;
      if (kq.ds.length) cac.push(khung(a, kq.ds.map((x, i) => {
        const ng = String(x.client.updatedAt || '').slice(0, 10).split('-').reverse().join('/');
        return dong(x.client.alias || x.client.name || 'Hồ sơ ' + (i + 1), ng ? 'Sửa lần cuối ' + ng : '', () => taoFile(a, x));
      })));
    }
    const kh = await layKhach();
    if (kh) {
      loi = loi || kh.loiAnh;
      const k = khung(KHACH, [dong(kh.ten.join(', '), 'Gồm tiến độ hằng ngày' + (kh.soAnh ? ' và ' + kh.soAnh + ' ảnh số đo' : ''), kh.file)]);
      if (/\/khach\//.test(location.pathname)) cac.unshift(k); else cac.push(k);
    }
    $('#ho-so').replaceChildren(...cac);
    $('#khong-co').hidden = cac.length > 0; $('#huong-dan').hidden = !cac.length; $('#loi').hidden = !loi;
  }
  window.CHUYEN_HO_SO = { ve, layHoSo, layKhach, taoFile, APPS };
  ve();
})();
