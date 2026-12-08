// Amazon（ビジネス）の注文履歴の上でブックマークから起動。12/2 など開始日以降の領収書を、領収書日付ごとにまとめて印刷（PDF保存）する。読むだけで Amazon 側は何も変えない。
(async () => {
  const ID = 'amzRcptPanel';
  document.getElementById(ID)?.remove();
  const P = document.createElement('div');
  P.id = ID;
  P.style.cssText = 'position:fixed;top:10px;right:10px;z-index:2147483647;width:560px;max-height:90vh;overflow:auto;background:#fff;border:2px solid #e47911;border-radius:8px;padding:12px;font:13px/1.6 sans-serif;color:#222;box-shadow:0 4px 16px rgba(0,0,0,.3)';
  P.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center"><b style="color:#e47911">Amazon領収書 日付ごとPDF</b><button id="ar_x">×</button></div>'
    + '<div style="margin:6px 0">開始日 <input id="ar_from" type="date" value="2026-12-02"> 〜 <button id="ar_go">調べる</button></div>'
    + '<div id="ar_st" style="color:#555"></div><div id="ar_out"></div>';
  document.body.appendChild(P);
  const $ = s => P.querySelector(s);
  $('#ar_x').onclick = () => P.remove();
  const st = t => { $('#ar_st').textContent = t; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const ymd = (y, m, d) => y + '-' + pad(m) + '-' + pad(d);
  const OID = /\b(\d{3}-\d{7}-\d{7}|D\d{2}-\d{7}-\d{7})\b/g;
  const JDATE = /(\d{4})\s*[年\/.]\s*(\d{1,2})\s*[月\/.]\s*(\d{1,2})/;
  const ORDER_DATE = new RegExp('注文(?:日|確定日)[\\s\\S]{0,30}?' + JDATE.source);
  const realId = id => !/^000-/.test(id);   // 000-0000000-… は画面の見本の番号
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const diag = [];

  // 見えない枠でページを開き、中身が出そろうまで待つ（Amazon ビジネスは開いた後に中身を組み立てるため）
  function loadFrame(url, ready, ms) {
    return new Promise(res => {
      const f = document.createElement('iframe');
      f.style.cssText = 'position:fixed;left:-3000px;top:0;width:1000px;height:1400px;border:0;visibility:hidden';
      f.src = url;
      document.body.appendChild(f);
      const t0 = Date.now();
      const iv = setInterval(() => {
        let d = null;
        try { d = f.contentDocument; } catch (e) { }
        const ok = d && d.body && d.readyState !== 'loading' && (() => { try { return ready(d); } catch (e) { return false; } })();
        if (ok || Date.now() - t0 > ms) {
          clearInterval(iv);
          let u = '', title = '';
          try { u = f.contentWindow.location.href; title = d ? d.title : ''; } catch (e) { u = '(読めない)'; }
          res({ f, d, ok: !!ok, url: u.replace(location.origin, '').split('?')[0].slice(0, 50), title: (title || '').slice(0, 20) });
        }
      }, 400);
    });
  }
  const txtOf = d => (d.body.innerText || d.body.textContent || '');

  // 注文の一覧から {id → 注文日} を拾う
  function parseList(doc) {
    const res = new Map();
    const els = [...doc.querySelectorAll('span,bdi,a,div,td,li')].filter(e => e.children.length === 0 && OID.test(e.textContent) && !(OID.lastIndex = 0));
    for (const e of els) {
      for (const id of new Set(e.textContent.match(OID))) {
        if (res.has(id) || !realId(id)) continue;
        let a = e, date = '';
        while (a && a !== doc.body) {
          const txt = a.textContent;
          if (new Set(txt.match(OID) || []).size > 1) break;
          const m = txt.match(ORDER_DATE);
          if (m) { date = ymd(m[1], m[2], m[3]); break; }
          a = a.parentElement;
        }
        res.set(id, date);
      }
    }
    return res;
  }

  function receiptDate(text) {
    const labels = ['領収書発行日', '領収日', '請求書発行日', '発行日', '請求日', 'お支払い日', '支払日', '決済日'];
    for (const L of labels) {
      const m = text.match(new RegExp(L + '[\\s:：]*' + JDATE.source));
      if (m) return { date: ymd(m[1], m[2], m[3]), src: L };
    }
    return null;
  }

  // 領収書（印刷用の注文概要）を開いて読む
  let goodWay = -1;
  async function findReceipt(id, why) {
    const q = encodeURIComponent(id);
    const ways = [
      ['印刷用', '/gp/css/summary/print.html?orderID=' + q],
      ['注文の詳細', '/gp/your-account/order-details?orderID=' + q],
    ];
    const order = goodWay >= 0 ? [goodWay, ...ways.keys()].filter((v, i, a) => a.indexOf(v) === i) : [...ways.keys()];
    for (const k of order) {
      const r = await loadFrame(location.origin + ways[k][1], d => { const t = txtOf(d); return t.includes(id) && JDATE.test(t); }, 20000);
      if (r.ok) {
        await sleep(800);   // 画像や残りの部分を少し待つ
        const d = r.d, text = txtOf(d);
        const out = { way: ways[k][0], text };
        const clone = d.body.cloneNode(true);
        clone.querySelectorAll('script,noscript,iframe').forEach(e => e.remove());
        out.html = clone.innerHTML;
        out.css = [...d.querySelectorAll('link[rel="stylesheet"],style')].map(e => e.outerHTML);
        // 画面の中で追加されたスタイルも写す
        for (const s of d.styleSheets) {
          try {
            if (s.ownerNode && s.ownerNode.tagName === 'STYLE' && s.ownerNode.textContent.trim()) continue;
            if (s.href) continue;
            out.css.push('<style>' + [...s.cssRules].map(x => x.cssText).join('\n') + '</style>');
          } catch (e) { }
        }
        r.f.remove();
        goodWay = k;
        return out;
      }
      why.push(ways[k][0] + ': ' + r.url + ' 「' + r.title + '」 中身なし');
      r.f.remove();
    }
    return null;
  }

  let receipts = [];

  $('#ar_go').onclick = async () => {
    const from = $('#ar_from').value;
    if (!from) { st('開始日を入れてください'); return; }
    $('#ar_out').innerHTML = '';
    diag.length = 0;
    const orders = new Map();
    const add = (m) => { let added = 0, older = 0; for (const [id, d] of m) { if (!orders.has(id)) { orders.set(id, d); added++; if (d && d < from) older++; } else if (!orders.get(id) && d) orders.set(id, d); } return { added, older }; };

    // いま開いている画面の分
    const live = parseList(document);
    add(live);
    diag.push('いまの画面: 注文番号' + live.size + '件');

    // 注文履歴を1ページずつ開いて読む
    const years = [...new Set([from.slice(0, 4), String(new Date().getFullYear())])];
    const seenPages = new Set();   // 注文履歴のページで見た番号（いまの画面の分とは別に数える）
    for (const y of years) {
      for (let i = 0, page = 0; page < 30; i += 10, page++) {
        st('注文履歴を読んでいます… ' + y + '年 ' + (page + 1) + 'ページ目');
        const u = new URL(location.origin + '/gp/css/order-history');
        u.searchParams.set('timeFilter', 'year-' + y);
        u.searchParams.set('startIndex', i);
        const r = await loadFrame(u.href, d => parseList(d).size > 0, 15000);
        let got = new Map();
        if (r.d && r.d.body) { await sleep(500); got = parseList(r.d); }
        r.f.remove();
        const { added } = add(got);
        let fresh = 0, older = 0;
        for (const [id, d] of got) { if (!seenPages.has(id)) { seenPages.add(id); fresh++; } if (d && d < from) older++; }
        diag.push(y + '年' + (page + 1) + 'p: ' + r.url + ' 「' + r.title + '」 注文番号' + got.size + '件（新' + added + '）');
        // 注文が無いページ・前のページと同じ中身・開始日より前の注文が出たら終わり
        if (!got.size || !fresh || older) break;
      }
    }

    const targets = [...orders].filter(([id, d]) => !d || d >= from);
    if (!targets.length) {
      st('対象の注文が見つかりませんでした（全部で ' + orders.size + ' 件読めました）。下の内容を教えてください。');
      $('#ar_out').innerHTML = '<pre style="white-space:pre-wrap;background:#f5f5f5;padding:6px;font-size:12px">' + esc(diag.join('\n')) + '</pre>';
      return;
    }
    receipts = [];
    let n = 0, olderRun = 0;
    for (const [id, od] of targets) {
      st('領収書を読んでいます… ' + (++n) + ' / ' + targets.length + '（1件数秒かかります）');
      const r = { id, orderDate: od, date: '', src: '', html: '', css: [], ok: false, why: [] };
      try {
        const got = await findReceipt(id, r.why);
        if (got) {
          r.ok = true; r.html = got.html; r.css = got.css;
          const rd = receiptDate(got.text);
          if (rd) { r.date = rd.date; r.src = rd.src; }
          if (!r.orderDate) { const m = got.text.match(ORDER_DATE); if (m) r.orderDate = ymd(m[1], m[2], m[3]); }
        }
      } catch (e) { r.why.push('エラー ' + e.message); }
      if (!r.date && r.orderDate) { r.date = r.orderDate; r.src = '(注文日)'; }
      receipts.push(r);
      // 新しい順に並んでいるので、開始日より前が3件続いたらそこで止める
      olderRun = (r.orderDate && r.orderDate < from) ? olderRun + 1 : 0;
      if (olderRun >= 3) break;
      // 最初の3件がどれも読めないなら、読み方が合っていないので止めて理由を出す
      if (n >= 3 && !receipts.some(x => x.ok)) break;
    }
    render(from);
  };

  function render(from) {
    const list = receipts.filter(r => r.date && r.date >= from).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    const older = receipts.filter(r => r.date && r.date < from);
    const failed = receipts.filter(r => !r.date);
    const groups = {};
    for (const r of list) (groups[r.date] = groups[r.date] || []).push(r);
    let h = '<table style="border-collapse:collapse;width:100%;margin:6px 0">'
      + '<tr style="background:#f3f3f3"><th style="text-align:left">注文番号</th><th>注文日</th><th>領収書日付</th><th>読めた?</th></tr>';
    for (const r of list) h += '<tr style="border-top:1px solid #ddd"><td>' + esc(r.id) + '</td><td>' + esc(r.orderDate || '?') + '</td><td>' + esc(r.date) + ' <small style="color:#888">' + esc(r.src) + '</small></td><td style="text-align:center">' + (r.ok ? '○' : '<b style="color:#c00">×</b>') + '</td></tr>';
    h += '</table>';
    if (older.length) h += '<div style="color:#888">開始日より前なので除外: ' + older.length + '件</div>';
    if (failed.length) {
      h += '<div style="color:#c00;margin-top:6px"><b>領収書が読めなかった注文: ' + failed.length + '件</b>（下の灰色の枠をそのまま送ってください）</div>'
        + '<div>手で開く: ' + failed.map(r => '<a target="_blank" href="/gp/css/summary/print.html?orderID=' + encodeURIComponent(r.id) + '">' + esc(r.id) + '</a>').join('　') + '</div>'
        + '<pre style="white-space:pre-wrap;background:#f5f5f5;padding:6px;font-size:11px;max-height:240px;overflow:auto">'
        + esc(failed.slice(0, 2).map(r => r.id + '\n  ' + r.why.join('\n  ')).join('\n') + '\n他: ' + failed.slice(2).map(r => r.id).join(', ') + '\n' + diag.join('\n')) + '</pre>';
    }
    h += '<div style="margin-top:8px"><b>日付ごとにPDF</b>（押すと印刷画面 →「PDFに保存」）</div>';
    for (const d of Object.keys(groups)) {
      const g = groups[d], ng = g.filter(r => !r.ok).length;
      h += '<button data-d="' + d + '" style="margin:3px;padding:4px 10px">' + d + '（' + g.length + '件' + (ng ? '・読めない' + ng : '') + '）</button>';
    }
    $('#ar_out').innerHTML = h;
    st('全 ' + list.length + ' 件・' + Object.keys(groups).length + ' 日分');
    $('#ar_out').querySelectorAll('button[data-d]').forEach(b => b.onclick = () => openPrint(b.dataset.d, groups[b.dataset.d]));
  }

  function openPrint(d, g) {
    const w = window.open('', '_blank');
    if (!w) { st('ポップアップがブロックされました。アドレスバー右のアイコンから許可してください'); return; }
    const css = [...new Set(g.flatMap(r => r.css))].join('\n');
    const pages = g.map((r, i) => '<div class="ar-page"' + (i ? ' style="page-break-before:always;break-before:page"' : '') + '>'
      + (r.ok ? r.html : '<h2>注文 ' + esc(r.id) + ' の領収書を読めませんでした</h2>') + '</div>').join('\n');
    w.document.open();
    w.document.write('<!doctype html><html><head><meta charset="utf-8"><base href="' + location.origin + '/"><title>Amazon領収書_' + d + '</title>' + css
      + '<style>@media print{#ar_bar{display:none!important}}</style></head><body>'
      + '<div id="ar_bar" style="background:#fff8e1;padding:8px;font:14px sans-serif">' + d + ' の領収書 ' + g.length + ' 件。印刷画面で送信先を「PDFに保存」にしてください。<button onclick="print()">印刷画面を出す</button></div>'
      + pages + '</body></html>');
    w.document.close();
    w.focus();
    setTimeout(() => { try { w.print(); } catch (e) { } }, 1500);
  }
})();
