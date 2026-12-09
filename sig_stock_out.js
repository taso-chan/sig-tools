// SIG在庫引きツール（sig-platform の上でブックマークから起動）
// 商品名と個数の一覧を受け取り、選んだ拠点（浅草橋／浅草橋-出荷代行）の在庫を手で減らす／増やす（カテゴリ在庫画面の「削減」「追加」と同じ送信）。
(function () {
  'use strict';
  // 拠点（2026-10-31 発送代行も追加。サイトの「在庫管理-浅草橋-発送代行」= location_id 6）
  // 送信フォームには読みに行った画面の location_id が入っているので、切り替えるのは読みに行く URL だけでよい
  var LOCATIONS = { '3': '浅草橋', '6': '浅草橋-出荷代行' }; // 2026-11-10 サイトで「発送代行」→「出荷代行」に名前が変わった
  // 移動履歴の出庫元・受取先は名前でしか出ないので、名前が変わっても当たるように拠点ごとに形で見る（浅草橋＝そのまま、6＝浅草橋-◯◯代行）
  var LOC_MATCH = { '3': /^浅草橋$/, '6': /^浅草橋-.*代行$/ };
  var isLoc = function (name, id) { return LOC_MATCH[id].test(String(name || '').trim()); };
  var LOC_KEY = 'sig-stock-out-location';
  var LOCATION_ID = '3';
  try { var savedLoc = localStorage.getItem(LOC_KEY); if (LOCATIONS[savedLoc]) LOCATION_ID = savedLoc; } catch (e) {}
  var locName = function () { return LOCATIONS[LOCATION_ID]; };
  // 移動（2026-11-04）：選んだ拠点から、もう一方の拠点へ（浅草橋 ⇔ 浅草橋-発送代行）
  var otherLoc = function () { return LOCATION_ID === '3' ? '6' : '3'; };
  var PANEL_ID = 'sig-stock-out-panel';
  var VERSION = '11/16'; // 直したら更新する（小窓のタイトルに出して、新しい版か見分ける）

  if (location.hostname !== 'sig-platform.com') {
    alert('sig-platform.com にログインした画面で押してください。');
    return;
  }
  var old = document.getElementById(PANEL_ID);
  if (old) old.remove();

  // ---------- 画面 ----------
  var panel = document.createElement('div');
  panel.id = PANEL_ID;
  panel.innerHTML =
    '<style>' +
    '#' + PANEL_ID + '{position:fixed;top:12px;right:12px;width:640px;max-height:calc(100vh - 24px);overflow:auto;z-index:2147483647;background:#fff;color:#222;border:2px solid #1565c0;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.25);font:13px/1.5 sans-serif;padding:14px}' +
    '#' + PANEL_ID + ' h2{margin:-14px -14px 8px;padding:10px 14px;font-size:16px;color:#1565c0;background:#e3f2fd;border-radius:8px 8px 0 0;cursor:move;user-select:none}' +
    '#' + PANEL_ID + ' h2 small{font-weight:normal;font-size:11px;color:#666;margin-left:8px}' +
    '#' + PANEL_ID + ' button{font:inherit;padding:6px 12px;border-radius:6px;border:1px solid #999;background:#f5f5f5;cursor:pointer}' +
    '#' + PANEL_ID + ' button.go{background:#1565c0;color:#fff;border-color:#1565c0;font-weight:bold}' +
    '#' + PANEL_ID + ' button:disabled{opacity:.4;cursor:default}' +
    '#' + PANEL_ID + ' .x{position:absolute;top:8px;right:10px;border:none;background:none;font-size:18px}' +
    '#' + PANEL_ID + ' textarea{width:100%;box-sizing:border-box;height:140px;font:13px/1.5 monospace}' +
    '#' + PANEL_ID + ' select{max-width:100%;font:inherit}' +
    '#' + PANEL_ID + ' .box{border:1px solid #ddd;border-radius:6px;padding:8px;margin:8px 0;background:#fafafa}' +
    '#' + PANEL_ID + ' .ng{color:#c62828}#' + PANEL_ID + ' .ok{color:#2e7d32}#' + PANEL_ID + ' .info{color:#8a6d00}' +
    '#' + PANEL_ID + ' table{border-collapse:collapse;width:100%;font-size:12px}' +
    '#' + PANEL_ID + ' td,#' + PANEL_ID + ' th{border:1px solid #ddd;padding:2px 4px;text-align:left;vertical-align:top}' +
    '#' + PANEL_ID + ' th{background:#eee}#' + PANEL_ID + ' td.n{text-align:right;white-space:nowrap}' +
    '#' + PANEL_ID + ' tr.skip td{background:#fbe9e7}' +
    '</style>' +
    '<button class="x" data-act="close" title="閉じる">×</button>' +
    '<h2 data-role="handle">SIG 在庫引き（<span data-role="locname">' + locName() + '</span>）<small>' + VERSION + '版・ここをドラッグで移動</small></h2>' +
    '<div class="box" style="margin-top:0">拠点：' + Object.keys(LOCATIONS).map(function (id) {
      return '<label><input type="radio" name="sig-loc" value="' + id + '"' + (id === LOCATION_ID ? ' checked' : '') + '> <b>' + LOCATIONS[id] + '</b></label>';
    }).join('　') + '</div>' +
    '<div>① その日に抜いた商品を1行に1商品ずつ（「商品名 個数」、個数を省くと1個）</div>' +
    '<textarea data-role="input" placeholder="【BOX】アビスアイ 2&#10;【BOX】ニンジャスピナー ×3"></textarea>' +
    '<div style="margin:6px 0">' +
    '<label><input type="radio" name="sig-mode" value="-1" checked> <b>引く</b></label>　' +
    '<label><input type="radio" name="sig-mode" value="1"> <b>足す</b>（戻す・入れ直し）</label>　' +
    '<label><input type="radio" name="sig-mode" value="0"> <b>移動</b>（<span data-role="movedir">' + locName() + ' → ' + LOCATIONS[otherLoc()] + '</span>・受け取り確定まで）</label><br>' +
    '詳細理由：<input type="text" data-role="reason" value="dopa" style="width:120px"> ' +
    '<button data-act="check">照合する</button></div>' +
    '<div data-role="status"></div>' +
    '<div data-role="preview"></div>' +
    '<div data-role="run" style="display:none" class="box">' +
    '② チェックした商品の在庫を<span data-role="word"></span>ます <button class="go" data-act="run" data-role="runbtn"></button>' +
    '</div>' +
    '<div data-role="result"></div>';
  document.body.appendChild(panel);

  var $ = function (role) { return panel.querySelector('[data-role="' + role + '"]'); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var setStatus = function (html) { $('status').innerHTML = html; };
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  // 全角半角・空白の違いを無視して商品名を比べる
  var norm = function (s) { return String(s || '').normalize('NFKC').replace(/\s+/g, '').toLowerCase(); };
  var num = function (s) { var v = parseInt(String(s || '').replace(/[,\s+]/g, ''), 10); return isNaN(v) ? null : v; };
  var today = function () { return new Date().toLocaleDateString('sv-SE'); };
  // 引く：sign=-1、足す：sign=+1（照合したときの選択で決める）
  var delta = function (it) { return state.sign * it.qty; };
  var signed = function (v) { return (v > 0 ? '+' : '') + v; };

  var state = { items: [], reason: 'dopa', sign: -1, word: '引き', log: [] };

  // ---------- 入力 ----------
  function parseInput(text) {
    var map = {}, list = [];
    text.split(/\r?\n/).forEach(function (raw, i) {
      // 先頭の箇条書きの記号（・ • ● ◯ - ＊ など）は外す（「・シャイニートレジャーex」が全部赤くなった 2026-11-04）
      var line = raw.trim().replace(/^[・･•●○◯◆◇■□▪▫\-－‐ー—―*＊>＞]+\s*/, '').trim();
      if (!line) return;
      if (/^(午前|午後|朝|昼|夕方?|夜)?の?ピック[:：]?$/.test(line)) return; // 報告の見出し「午前ピック」などは飛ばす
      var name = line, qty = 1, whole = null, m, glued = false;
      // 「名前<タブ or ,>2」「名前 ×2」「名前 2個」
      if ((m = line.match(/^(.+?)\s*[\t,，]\s*([0-9０-９]+)\s*(?:個|点|箱|枚|BOX)?$/i)) ||
          // x は英字の直後だと商品名の一部（「シャイニートレジャーex 1」を「…e ×1」と読んでいた 2026-11-04）
          (m = line.match(/^(.+?)(?:\s*[×＊*]|\s+[xX]|(?<=[^A-Za-z\s])[xX])\s*([0-9０-９]+)\s*(?:個|点|箱|枚|BOX)?$/)) ||
          (m = line.match(/^(.+?)\s+([0-9０-９]+)\s*(?:個|点|箱|枚|BOX)?$/i))) {
        name = m[1].trim();
        qty = parseInt(m[2].normalize('NFKC'), 10);
        whole = line; // 「iPhone 16」のように末尾の数字が商品名の一部だった場合の予備
      } else if ((m = line.match(/^(.*[぀-ヿ一-鿿])([0-9０-９]{1,3})\s*(?:個|点|箱|枚)?$/)) && !ALIAS_ANY[norm(line)]) {
        // 「アルカナ8」「未来の一閃15」のように、かな・漢字の直後に個数がくっついている（2026-11-04 午前ピック）
        // 「ポケモンカード151」のように数字まで商品名の略称・正式名になっているものは除く
        name = m[1].trim();
        qty = parseInt(m[2].normalize('NFKC'), 10);
        whole = line;
        glued = true;
      }
      var key = norm(name);
      if (map[key]) { map[key].qty += qty; map[key].lines.push(i + 1); return; }
      map[key] = { lines: [i + 1], input: name, whole: whole, qty: qty, cands: [], pick: null, product: null, why: null, info: null, glue: glued ? '「' + line + '」を「' + name + '」×' + qty + ' と読みました' : null, use: true };
      list.push(map[key]);
    });
    return list;
  }

  // ---------- サイトの読み取り ----------
  function getDoc(url) {
    return fetch(url, { credentials: 'same-origin' }).then(function (r) {
      if (r.redirected && /\/login/.test(r.url)) throw new Error('ログインが切れています。ログインし直してから、もう一度押してください。');
      if (!r.ok) throw new Error('HTTP ' + r.status + '（' + url.split('?')[0] + '）');
      return r.text();
    }).then(function (t) { return new DOMParser().parseFromString(t, 'text/html'); });
  }

  // 全カテゴリ在庫の検索 → [{cat, catName, sub, name, jan, stock}]
  // 照合1回の間は同じ言葉の検索を使い回す（照合するたびに check() で空にする）
  var searchCache = {};
  function search(keyword) {
    if (!searchCache[keyword]) searchCache[keyword] = searchSite(keyword).catch(function (e) { delete searchCache[keyword]; throw e; });
    return searchCache[keyword];
  }
  function searchSite(keyword) {
    return getDoc('/admin/category-stocks?location_id=' + LOCATION_ID + '&keyword=' + encodeURIComponent(keyword)).then(function (d) {
      var out = [];
      d.querySelectorAll('main table tbody tr').forEach(function (tr) {
        var a = tr.querySelector('a[href*="/admin/category-stocks/"]');
        var td = tr.children;
        if (!a || td.length < 5) return;
        var cat = (new URL(a.href).pathname.match(/\/admin\/category-stocks\/(\d+)/) || [])[1];
        if (!cat) return;
        out.push({ cat: cat, catName: td[0].textContent.trim(), sub: td[1].textContent.trim(), name: td[2].textContent.trim(), jan: td[3].textContent.trim(), stock: num(td[4].textContent) });
      });
      return out;
    });
  }

  // カテゴリ在庫画面から、その商品の行（「削減」ボタンの data）と、削減・追加の送信フォームを取る
  // 2026-10-20 サイト更新：行ごとの在庫上書きフォームが無くなり、「追加」「削減」の共通モーダル（adjustments/add・reduce）になった
  function getProduct(cat, name) {
    return getDoc('/admin/category-stocks/' + cat + '?location_id=' + LOCATION_ID + '&keyword=' + encodeURIComponent(name)).then(function (d) {
      var hit = [];
      d.querySelectorAll('main table tbody tr').forEach(function (tr) {
        // 2026-12-09 サイト更新：行の「追加」「削減」ボタンが「在庫調整」プルダウン（data-stock-action-select）に変わった
        if (!tr.querySelector('[data-stock-action-select],[data-stock-reduce-open]') || norm(tr.children[2] && tr.children[2].textContent) !== norm(name)) return;
        hit.push(tr);
      });
      if (hit.length !== 1) throw new Error(hit.length ? '同じ名前の商品が' + hit.length + '件あり、特定できません' : 'カテゴリ在庫画面で商品が見つかりません');
      var tr = hit[0];
      var b = tr.querySelector('[data-stock-action-select]') || tr.querySelector('[data-stock-reduce-open]');
      var stock = num(b.getAttribute('data-expected-before-stock'));
      if (stock == null) throw new Error('在庫数が読めません');
      var reduce = d.querySelector('form[action$="/adjustments/reduce"]'), add = d.querySelector('form[action$="/adjustments/add"]');
      if (!reduce || !add) throw new Error('在庫の削減・追加フォームが見つかりません（サイトがまた変わった可能性）');
      var cost = tr.querySelector('[data-average-cost-open]');
      var costRaw = cost ? cost.getAttribute('data-average-cost') : '';
      return {
        cat: cat, name: tr.children[2].textContent.trim(), jan: tr.children[1].textContent.trim(),
        pid: b.getAttribute('data-product-id'), stock: stock,
        avgCost: costRaw === '' || costRaw == null ? null : parseFloat(costRaw), // 小数あり。未設定なら null（0円は 0）
        costBtn: cost, costForm: Array.prototype.find.call(d.querySelectorAll('form'), function (f) { return !!f.querySelector('[name="input_mode"]'); }),
        reduce: reduce, add: add
      };
    });
  }

  // 今日の在庫履歴（全ページ）→ [{date, diff, before, after, reason, detail, user}]
  function historyToday(p) {
    var rows = [];
    function page(n) {
      var url = '/admin/category-stocks/' + p.cat + '?location_id=' + LOCATION_ID + '&history_product_id=' + p.pid +
        '&history_date_from=' + today() + '&history_date_to=' + today() + '&history_page=' + n;
      return getDoc(url).then(function (d) {
        var t = Array.prototype.find.call(d.querySelectorAll('table'), function (t) { return t.textContent.indexOf('変更理由') >= 0; });
        if (!t) return rows;
        // 列は見出しの名前で探す（サイト更新で単価・平均原価などの列が増えて位置が変わったため）
        var head = Array.prototype.map.call(t.querySelectorAll('thead th'), function (th) { return th.textContent.trim(); });
        var ci = {};
        ['変更日', '変更数', '変更前', '変更後', '変更理由', '詳細理由', '担当者'].forEach(function (h) { ci[h] = head.indexOf(h); });
        if (ci['変更数'] < 0 || ci['変更後'] < 0 || ci['変更理由'] < 0 || ci['詳細理由'] < 0) throw new Error('在庫履歴の列が読めません（サイトがまた変わった可能性）');
        var trs = t.querySelectorAll('tbody tr');
        trs.forEach(function (tr) {
          var c = Array.prototype.map.call(tr.children, function (td) { return td.textContent.trim().replace(/\s+/g, ' '); });
          if (c.length < head.length) return;
          rows.push({ date: c[ci['変更日']], diff: num(c[ci['変更数']]), before: num(c[ci['変更前']]), after: num(c[ci['変更後']]), reason: c[ci['変更理由']], detail: c[ci['詳細理由']], user: c[ci['担当者']] });
        });
        var hasNext = !!d.querySelector('a[href*="history_page=' + (n + 1) + '"]');
        return hasNext && n < 20 ? page(n + 1) : rows;
      });
    }
    return page(1);
  }

  // 変更理由は、サイト更新前は「手動変更」、更新後は削減が「手動在庫削減」（追加は未確認なので「手動〜」なら何でも）
  function isOurs(h) { return /^手動/.test(h.reason) && norm(h.detail) === norm(state.reason); }

  // ---------- 略称・種類 ----------
  // 略称 → 正式名（sig-platform の商品名の【】を除いた部分）。ネットで使われている通称を集めたもの。足りなければここに追加する
  // ネット（ショップの商品名・買取表・X・ブログなど）で実際に使われているのを確かめた通称だけ（2026-10-13 調べ）。
  // 照合結果の商品名を必ず確認する。「スタバ」はスターバースの通称だが、Pokémon + STARBUCKS の商品と紛らわしいので入れていない
  var ALIASES = {
    // ポケモン（MEGA・スカーレット&バイオレット）
    'ムニキス': 'ムニキスゼロ', 'ニンスピ': 'ニンジャスピナー',
    'インフェル': 'インフェルノX', 'インフェルX': 'インフェルノX',
    'メガドリ': 'メガドリームex', 'メガブレ': 'メガブレイブ', 'ブレイブ': 'メガブレイブ',
    'メガシン': 'メガシンフォニア', 'シンフォニア': 'メガシンフォニア',
    'ブラボル': 'ブラックボルト', 'ホワフレ': 'ホワイトフレア', 'ホワブレ': 'ホワイトフレア',
    'ブラックボルトデラックス': 'ブラックボルトDX', 'ブラボルDX': 'ブラックボルトDX', 'ブラボルデラックス': 'ブラックボルトDX',
    'ホワイトフレアデラックス': 'ホワイトフレアDX', 'ホワフレDX': 'ホワイトフレアDX', 'ホワフレデラックス': 'ホワイトフレアDX',
    'ロケ団': 'ロケット団の栄光', '熱風': '熱風のアリーナ', 'バトパ': 'バトルパートナーズ',
    'テラフェス': 'テラスタルフェスex', 'テラスタル': 'テラスタルフェスex',
    'テラス': 'テラスタルフェスex',
    '超電': '超電ブレイカー', 'ちょうでん': '超電ブレイカー', 'ドラゴーナ': '楽園ドラゴーナ',
    'ステミラ': 'ステラミラクル', 'ナイワン': 'ナイトワンダラー', '変幻': '変幻の仮面',
    'クリヘイ': 'クリムゾンヘイズ', 'サイジャ': 'サイバージャッジ',
    'ワイフォ': 'ワイルドフォース', 'ワイフォー': 'ワイルドフォース',
    'シャイトレ': 'シャイニートレジャーex', '未来': '未来の一閃', '古代': '古代の咆哮',
    'レイサフ': 'レイジングサーフ', '黒煙': '黒炎の支配者',
    '151': 'ポケモンカード151', 'イチゴーイチ': 'ポケモンカード151',
    'スノハ': 'スノーハザード', 'クレバ': 'クレイバースト', 'クレイ': 'クレイバースト',
    'トリビ': 'トリプレットビート', 'トリプ': 'トリプレットビート', 'トトト': 'トリプレットビート',
    'バイオ': 'バイオレットex', 'バイオex': 'バイオレットex', 'スカレ': 'スカーレットex',
    // ポケモン（ソード&シールド）
    'ブイユニ': 'VSTARユニバース', 'Vユニ': 'VSTARユニバース',
    'パラトリ': 'パラダイムトリガー', 'アルカナ': '白熱のアルカナ', 'ロスアビ': 'ロストアビス',
    'ポケGO': 'ポケモンGO', 'ダクファン': 'ダークファンタズマ',
    'タイゲ': 'タイムゲイザー', 'タイゲイ': 'タイムゲイザー', 'スペジャ': 'スペースジャグラー',
    'バトリ': 'バトルリージョン', 'Vクラ': 'VMAXクライマックス', 'ブイクラ': 'VMAXクライマックス',
    'フュージョン': 'フュージョンアーツ', '摩天': '摩天パーフェクト', '蒼空': '蒼空ストリーム',
    'イブヒロ': 'イーブイヒーローズ', 'ブイヒ': 'イーブイヒーローズ',
    'ガイスト': '漆黒のガイスト', 'シャイスタ': 'シャイニースターV', 'シャイニーV': 'シャイニースターV',
    'ストエメ': 'ストームエメラルダ', 'エメラルダ': 'ストームエメラルダ',
    // 2026-11-16 午後ピックで当たらなかった略称（ユーザー確認済み）
    'アビス': 'アビスアイ', 'シャイニーEX': 'シャイニートレジャーex',
    // 【】の無い家電。エアポ＝JAN 末尾 5232（4549995635232）
    'エアポ': 'AirPods Pro 第3世代 MFHP4J/A', 'AirPodsPro3': 'AirPods Pro 第3世代 MFHP4J/A', 'AirPods Pro 3': 'AirPods Pro 第3世代 MFHP4J/A',
    '25thアニコレ': '25th ANNIVERSARY COLLECTION', '25アニコレ': '25th ANNIVERSARY COLLECTION', 'アニコレ': '25th ANNIVERSARY COLLECTION',
    // ポケモンセンターのスペシャルBOX（午前ピックの報告では「トウホク 47」のように地名だけで来る。2026-10-20）
    'トウホク': 'スペシャルBOX トウホク', '東北': 'スペシャルBOX トウホク',
    'ヒロシマ': 'スペシャルBOX ヒロシマ', '広島': 'スペシャルBOX ヒロシマ',
    'フクオカ': 'スペシャルBOX フクオカ', '福岡': 'スペシャルBOX フクオカ',
    // ワンピース（「OP1」「OP-01」のような番号は下の expand で読み替える）
    'ロマドン': 'OP-01 ロマンスドーン'
  };
  var ALIAS = {};
  Object.keys(ALIASES).forEach(function (k) { ALIAS[norm(k)] = ALIASES[k]; });
  var ALIAS_ANY = {}; // 略称・正式名のどちらか（「ポケモンカード151」の 151 を個数と読まないため）
  Object.keys(ALIASES).forEach(function (k) { ALIAS_ANY[norm(k)] = 1; ALIAS_ANY[norm(ALIASES[k])] = 1; });

  // 「ストエメ」「ストエメ カートン」「アビスアイ 傷」→ 正式名と頭の【】（種類を書かなければ【BOX】）
  function expand(input) {
    var s = input.normalize('NFKC').trim();
    if (/^【/.test(s)) return null; // 【】まで書いてあるなら読み替えない
    var kizu = false, noShrink = false, kind = 'BOX';
    var core = s.split(/\s+/).filter(function (w) {
      if (/^傷(あり|有り|有)?$/.test(w)) { kizu = true; return false; }
      if (/^シュリ(ンク)?(無し|なし|無)$/.test(w)) { noShrink = true; return false; }
      if (/^(カートン|カトン)$/.test(w)) { kind = 'カートン'; return false; }
      if (/^(パック|バラ|バラパック)$/.test(w)) { kind = 'パック'; return false; }
      if (/^(box|ボックス|箱)$/i.test(w)) return false;
      return true;
    }).join(' ');
    var m = core.match(/^(.+?)(box|ボックス|カートン)$/i); // 「ストエメBOX」のようにくっついている
    if (m && ALIAS[norm(m[1])]) { core = m[1]; if (/カートン/.test(m[2])) kind = 'カートン'; }
    if (!core) return null;
    // ワンピースの「OP1」「op01」「EB4」→「OP-01」など（商品名は「OP-01 ロマンスドーン」）
    var op = core.match(/^(op|eb|prb|st)[-\s]?0*(\d{1,2})$/i);
    if (op) core = op[1].toUpperCase() + '-' + ('0' + op[2]).slice(-2);
    var alias = !!ALIAS[norm(core)];
    var full = ALIAS[norm(core)] || core;
    var prefix = kind === 'カートン' ? (kizu ? '【傷・カートン】' : '【カートン】')
      : kind === 'パック' ? '【パック】'
      : noShrink ? (kizu ? '【傷・シュリンク無しBOX】' : '【シュリンク無しBOX】')
      : (kizu ? '【傷・BOX】' : '【BOX】');
    return { full: full, prefix: prefix, alias: alias };
  }

  // 30th CELEBRATION カードセット（2026-10-16 発売、御三家ごとに 9 種）。「30thセット ヒトカゲ」のように略称＋御三家の1匹で書く
  var CARD_SET_ALIASES = ['30thセット', '30thカードセット', '30thcelebrationカードセット', 'カードセット', '30周年セット', '30周年カードセット'];
  var CARD_SET_TRIOS = [
    ['フシギダネ', 'ヒトカゲ', 'ゼニガメ'], ['チコリータ', 'ヒノアラシ', 'ワニノコ'], ['キモリ', 'アチャモ', 'ミズゴロウ'],
    ['ナエトル', 'ヒコザル', 'ポッチャマ'], ['ツタージャ', 'ポカブ', 'ミジュマル'], ['ハリマロン', 'フォッコ', 'ケロマツ'],
    ['モクロー', 'ニャビー', 'アシマリ'], ['サルノリ', 'ヒバニー', 'メッソン'], ['ニャオハ', 'ホゲータ', 'クワッス']
  ];
  function byCardSet(it) {
    var words = it.input.normalize('NFKC').trim().split(/\s+/);
    if (words.length < 2) return Promise.resolve(null);
    var head = norm(words.slice(0, -1).join('')), mon = norm(words[words.length - 1]);
    if (CARD_SET_ALIASES.map(norm).indexOf(head) < 0) return Promise.resolve(null);
    var trio = CARD_SET_TRIOS.filter(function (t) { return t.map(norm).indexOf(mon) >= 0; })[0];
    if (!trio) return Promise.resolve(null);
    var isSet = function (r) { return norm(r.name).indexOf('30th') >= 0 && norm(r.name).indexOf('カードセット') >= 0; };
    return search('30th CELEBRATION カードセット').then(function (res) {
      return res.filter(isSet).length ? res : search('カードセット');
    }).then(function (res) {
      var sets = res.filter(isSet);
      var hit = sets.filter(function (r) { return trio.some(function (p) { return norm(r.name).indexOf(norm(p)) >= 0; }); });
      if (hit.length === 1) {
        it.info = '「' + it.input + '」→ ' + hit[0].name + ' として扱いました';
        it.cands = sets;
        return [hit[0]];
      }
      return sets.length ? { res: hit.length ? hit : sets } : null;
    });
  }

  // 略称・種類の読み替えで1件に決まれば、それを返す
  function byExpand(it) {
    return byCardSet(it).then(function (r) { return r || byAlias(it); });
  }
  function byAlias(it) {
    var e = expand(it.input);
    if (!e) return Promise.resolve(null);
    return search(e.full).then(function (res) {
      var nf = norm(e.full), np = norm(e.prefix);
      var tries = [
        function (r) { return norm(r.name) === np + nf; },                               // 【BOX】ストームエメラルダ
        function (r) { return norm(r.name).indexOf(np) === 0 && norm(r.name).indexOf(nf) >= 0; }, // 【BOX】…（初回版）など
        function (r) { return norm(r.name) === nf; }                                     // 【】の無い商品
      ];
      for (var i = 0; i < tries.length; i++) {
        var hit = res.filter(tries[i]);
        if (hit.length === 1) {
          it.info = '「' + it.input + '」→ ' + hit[0].name + ' として扱いました（種類は下で変えられます）';
          // 同じ弾の別の種類（【傷・BOX】【シュリンク無しBOX】【カートン】など）を選び直せるように残す
          it.cands = res.filter(function (r) { return norm(r.name).indexOf(nf) >= 0; });
          return [hit[0]];
        }
      }
      return res.length ? { res: res } : null;
    });
  }

  // 「5232 Airpods」のように JAN の末尾（4桁以上の数字）＋商品名の一部で書かれたもの（2026-10-22）
  // サイトの検索は JAN の一部でも引けるが、数字と名前を一緒に入れると1件も出ないので、数字で探して名前で絞る
  function byJan(text) {
    var words = text.normalize('NFKC').trim().split(/\s+/);
    var code = words.filter(function (w) { return /^\d{4,13}$/.test(w); });
    if (code.length !== 1) return Promise.resolve(null);
    var rest = words.filter(function (w) { return w !== code[0]; });
    var kizu = rest.some(function (w) { return /^傷/.test(w); });
    rest = rest.filter(function (w) { return !/^傷/.test(w); });
    return search(code[0]).then(function (res) {
      var hit = res.filter(function (r) {
        return r.jan.replace(/^A/, '').slice(-code[0].length) === code[0] &&
          rest.every(function (w) { return norm(r.name).indexOf(norm(w)) >= 0; });
      });
      // 【傷】の商品は JAN の頭に A が付いている。「傷」と書いていなければ傷なしを選ぶ
      var pick = hit.filter(function (r) { return /^【傷/.test(r.name) === kizu; });
      if (pick.length === 1) return { hit: pick[0], cands: hit };
      return hit.length ? { res: hit } : null;
    });
  }

  // ---------- 照合 ----------
  function resolve(it) {
    // 略称一覧にある言葉（「テラス」「ムニキス」など）は、先に正式名で探す。1件に決まれば、そのままの検索は省く
    var e = expand(it.input);
    return (e && e.alias ? byAlias(it) : Promise.resolve(null)).then(function (a) {
      if (Array.isArray(a)) return a;
      it.info = null; it.cands = [];
      return resolveFull(it);
    }).then(function (r) {
      if (Array.isArray(r)) {
        if (r.length === 1) { it.pick = r[0]; return; }
        it.cands = r; it.why = '同じ名前の商品が複数のカテゴリにあります。選んでください';
        return;
      }
      return notFound(it, r);
    }).then(function () { return it.pick ? load(it) : null; });
  }

  function resolveFull(it) {
    return search(it.input).then(function (res) {
      var exact = res.filter(function (r) { return norm(r.name) === norm(it.input); });
      if (exact.length) return exact;
      return (it.whole ? search(it.whole) : Promise.resolve([])).then(function (res2) {
        var ex2 = res2.filter(function (r) { return norm(r.name) === norm(it.whole); });
        if (ex2.length) { it.input = it.whole; it.qty = 1; it.info = '末尾の数字は商品名の一部として扱いました（1個）'; return ex2; }
        return byJan(it.input).then(function (j) {
          // 「Airpods 5232」は末尾の数字が個数として読まれるので、行全体でも試す（そのときは1個）
          if (!j && it.whole) return byJan(it.whole).then(function (j2) {
            if (j2) { it.input = it.whole; it.qty = 1; it.info = '末尾の数字は JAN として扱いました（1個）'; }
            return j2;
          });
          return j;
        }).then(function (j) {
          if (j && j.hit) { it.info = (it.info ? it.info + '。' : '') + '「' + it.input + '」→ JAN ' + j.hit.jan + ' の ' + j.hit.name + ' として扱いました'; it.cands = j.cands; return [j.hit]; }
          if (j) return j;
          return byExpand(it).then(function (r) { return r || { res: res }; });
        });
      });
    });
  }

  function notFound(it, r) {
    if (r.res.length) { it.cands = r.res.slice(0, 50); it.why = '商品名が完全には一致しません。候補から選んでください'; return; }
    // 1件も無いときは、【】を外した一番長い語で探し直す
    var words = it.input.normalize('NFKC').replace(/【[^】]*】|\[[^\]]*\]|［[^］]*］/g, ' ').split(/\s+/).filter(Boolean)
      .sort(function (a, b) { return b.length - a.length; });
    if (!words.length) { it.why = '商品が見つかりません'; return; }
    return search(words[0]).then(function (res3) {
      it.cands = res3.slice(0, 50);
      it.why = res3.length ? '商品名が見つかりません。候補から選んでください' : '商品が見つかりません';
    });
  }

  function load(it) {
    it.why = null;
    return getProduct(it.pick.cat, it.pick.name).then(function (p) {
      it.product = p;
      if (state.move) {
        // 移動は在庫履歴の「手動〜」に残らないので、今日の二重チェックはしない
        it.done = 0;
        if (p.stock < it.qty) it.info = (it.info ? it.info + '／' : '') + '在庫が ' + p.stock + ' しかありません（移動はサイトに断られるかもしれません）';
        return;
      }
      return historyToday(p).then(function (hs) {
        var done = hs.filter(isOurs).reduce(function (a, h) { return a + (h.diff || 0); }, 0);
        it.done = done; // 今日すでに同じ理由で動かした数（マイナス）
        // 2026-10-31 サイト更新：在庫0以下でも「不足数追加」（同じ削減フォーム）で引けるようになった → 在庫が足りなくても引く（マイナス＝不足数になる）
        if (p.stock + delta(it) < 0) it.info = (it.info ? it.info + '／' : '') + '在庫が足りないので、引いた後は不足数 ' + (-(p.stock + delta(it))) + ' になります';
      });
    }).catch(function (e) { it.product = null; it.why = e.message; it.use = false; });
  }

  function check() {
    var items = parseInput($('input').value);
    state.reason = $('reason').value.trim();
    var mode = +panel.querySelector('input[name="sig-mode"]:checked').value;
    state.move = mode === 0;
    state.sign = state.move ? -1 : mode; // 移動は移動元から見ると減る
    state.word = state.move ? '移動し' : state.sign > 0 ? '足し' : '引き';
    if (!state.reason) { setStatus('<b class="ng">詳細理由を入れてください。</b>'); return; }
    if (!items.length) { setStatus('<b class="ng">商品が入っていません。</b>'); return; }
    var bad = items.filter(function (it) { return !(it.qty > 0); });
    if (bad.length) { setStatus('<b class="ng">個数が0以下の行があります（' + bad[0].lines.join(',') + '行目）</b>'); return; }
    state.items = items;
    $('preview').innerHTML = ''; $('result').innerHTML = ''; $('run').style.display = 'none';
    searchCache = {};
    // 4商品ずつ同時に照合する（1商品ずつだと遅いため 2026-10-27）
    var i = 0, fin = 0;
    function worker() {
      if (i >= items.length) return Promise.resolve();
      var it = items[i++];
      return resolve(it).catch(function (e) { it.why = e.message; }).then(function () {
        fin++;
        setStatus('照合中… ' + fin + ' / ' + items.length);
        return worker();
      });
    }
    setStatus('照合中… 0 / ' + items.length);
    lock(true);
    var workers = [];
    for (var w = 0; w < 4; w++) workers.push(worker());
    Promise.all(workers).then(function () { lock(false); setStatus('照合完了：' + items.length + '商品'); render(); }, function (e) { lock(false); setStatus('<b class="ng">エラー：' + esc(e.message) + '</b>'); });
  }

  function render() {
    var its = state.items;
    var ready = its.filter(function (it) { return it.product && !it.why; });
    var html = '<div class="box">拠点：<b>' + locName() + '</b>　<b class="ok">' + (state.move ? '移動' : state.word) + 'ができる：' + ready.length + '商品</b>' +
      (state.move ? '　<b class="info">【移動】' + esc(locName()) + ' → ' + esc(LOCATIONS[otherLoc()]) + '</b>' : state.sign > 0 ? '　<b class="info">【足す】</b>' : '　<b>【引く】</b>');
    var ng = its.length - ready.length;
    if (ng) html += '　<b class="ng">要対応：' + ng + '商品</b>（赤い行）';
    var dup = its.filter(function (it) { return it.product && it.done; });
    if (dup.length) html += '<br><span class="info">今日すでに「' + esc(state.reason) + '」で在庫を動かした記録がある商品：' + dup.length + '（二重にならないか確認してください）</span>';
    html += '</div><table><tr><th>実行</th><th>行</th><th>商品</th><th>今の在庫</th><th>変更数</th><th>変更後</th><th>メモ</th></tr>';
    its.forEach(function (it, idx) {
      var p = it.product, ok = p && !it.why;
      html += '<tr class="' + (ok ? '' : 'skip') + '"><td><input type="checkbox" data-idx="' + idx + '"' + (ok && it.use ? ' checked' : '') + (ok ? '' : ' disabled') + '></td>' +
        '<td>' + it.lines.join(',') + '</td><td>';
      if (p) html += esc(p.name) + '<br><small>' + esc(it.pick.catName) + ' / ' + esc(it.pick.sub) + '　ID ' + esc(p.pid) + '</small>';
      else html += '<span class="ng">' + esc(it.input) + '</span>';
      if (it.cands.length > (p ? 1 : 0) && !it.result) {
        html += '<br><select data-pick="' + idx + '">' +
          (p ? '' : '<option value="">候補から選ぶ（' + it.cands.length + '件）</option>') +
          it.cands.map(function (c, ci) {
            var sel = p && it.pick && c.cat === it.pick.cat && c.name === it.pick.name;
            return '<option value="' + ci + '"' + (sel ? ' selected' : '') + '>' + esc(c.name) + '（' + esc(c.catName) + '・在庫' + c.stock + '）</option>';
          }).join('') + '</select>';
      }
      html += '</td><td class="n">' + (p ? p.stock : '') + '</td><td class="n"><b>' + signed(delta(it)) + '</b></td><td class="n">' + (p ? (p.stock + delta(it) < 0 ? '<b class="info">' + (p.stock + delta(it)) + '</b>' : p.stock + delta(it)) : '') + '</td><td>' +
        (it.why ? '<span class="ng">' + esc(it.why) + '</span><br>' : '') +
        (it.glue ? '<span class="info">' + esc(it.glue) + '</span><br>' : '') +
        (it.info ? '<span class="info">' + esc(it.info) + '</span><br>' : '') +
        (it.done ? '<span class="info">今日すでに動かした分：' + signed(it.done) + '</span>' : '') +
        (it.result ? '<b class="' + (it.result === '成功' ? 'ok' : 'ng') + '">' + esc(it.result) + '</b> ' + esc(it.msg || '') : '') +
        '</td></tr>';
    });
    html += '</table>';
    $('preview').innerHTML = html;
    $('run').style.display = ready.length ? '' : 'none';
    $('word').textContent = state.word;
    $('runbtn').textContent = state.move ? LOCATIONS[otherLoc()] + 'へ移動出庫して受け取り確定' : '在庫を' + (state.sign > 0 ? '足す' : '引く');
  }

  function lock(on) { panel.querySelectorAll('button,input,textarea,select').forEach(function (el) { if (!el.classList.contains('x')) el.disabled = on; }); }

  // ---------- 実行 ----------
  function run() {
    var target = state.items.filter(function (it) { return it.product && !it.why && it.use && !it.result; });
    if (!target.length) return;
    var total = target.reduce(function (a, it) { return a + it.qty; }, 0);
    if (state.move) return runMove(target, total);
    if (!confirm((state.sign > 0 ? '【足す】' + locName() + 'の在庫に ' : '【引く】' + locName() + 'の在庫から ') + target.length + '商品（合計 ' + total + '個）を' + state.word + 'ます。\n' +
      '在庫履歴に「' + (state.sign > 0 ? '手動在庫追加' : '手動在庫削減') + '・' + state.reason + '」として残ります。\n元に戻すには在庫管理画面で手で直す必要があります。\n\n実行しますか？')) return;
    lock(true);
    var ok = 0, ng = 0, i = 0;
    function next() {
      if (i >= target.length) return done();
      var it = target[i++];
      setStatus('処理中… ' + i + ' / ' + target.length + '（' + esc(it.product.name) + '）');
      return one(it).then(function (r) {
        it.result = r.result; it.msg = r.msg;
        r.result === '成功' ? ok++ : ng++;
      }).catch(function (e) {
        it.result = '失敗'; it.msg = e.message; ng++;
      }).then(function () {
        state.log.push([today(), it.lines.join(' '), it.product.pid, it.product.jan, it.product.name, signed(delta(it)), it.before, it.after, state.reason, it.result, it.msg || '']);
        return wait(300);
      }).then(next);
    }
    function done() {
      setStatus('<b class="' + (ng ? 'ng' : 'ok') + '">完了：成功 ' + ok + '商品 / 失敗・要確認 ' + ng + '商品</b>');
      $('result').innerHTML = '<div class="box"><button data-act="log">結果をCSVで保存</button></div>';
      lock(false);
      render();
    }
    next();
  }

  // ---------- 移動（2026-11-04） ----------
  // 画面での手順：カテゴリ在庫画面で商品の「選択」にチェック→数量→上の「移動先拠点」→「選択商品をまとめて移動出庫」
  // → 移動先の拠点の「拠点間移動履歴」で「受け取り確定」。フォームはカテゴリごとなので、カテゴリごとに1回ずつ送る
  // 出庫：POST /admin/category-stocks/{cat}/transfers（#bulk-transfer-form の hidden ＋ destination_location_id・note・items[i][selected/product_id/quantity]）
  // 受取：PATCH /admin/category-stocks/{cat}/transfers/{移動ID}/receive（移動先の拠点で見た履歴の行のフォーム）
  function transferRows(cat, loc) {
    return getDoc('/admin/category-stocks/' + cat + '/transfer-histories?location_id=' + loc).then(function (d) {
      var rows = [];
      d.querySelectorAll('main table tbody tr').forEach(function (tr) {
        var c = Array.prototype.map.call(tr.children, function (td) { return td.textContent.replace(/\s+/g, ' ').trim(); });
        var id = num(c[0]);
        if (id == null || c.length < 6) return;
        var lines = {};
        // 明細「JAN / 商品名 / 数量: n」
        var re = /(\S+) \/ (.+?) \/ 数量: ?(-?\d+)/g, m;
        while ((m = re.exec(c[5]))) lines[norm(m[2])] = (lines[norm(m[2])] || 0) + +m[3];
        rows.push({ id: id, from: c[2], to: c[3], status: c[4], lines: lines, receive: tr.querySelector('form[action*="/receive"]') });
      });
      return rows;
    });
  }
  var sameItems = function (row, its) {
    return Object.keys(row.lines).length === its.length && its.every(function (it) { return row.lines[norm(it.product.name)] === it.qty; });
  };
  var formData = function (form) {
    var fd = new FormData();
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.type === 'submit' || el.type === 'button' || el.type === 'checkbox') return;
      fd.append(el.name, el.value);
    });
    return fd;
  };

  function runMove(target, total) {
    var src = LOCATION_ID, dest = otherLoc();
    if (!confirm('【移動】' + LOCATIONS[src] + ' → ' + LOCATIONS[dest] + '\n' + target.length + '商品（合計 ' + total + '個）を移動出庫して、そのまま' + LOCATIONS[dest] + '側で受け取り確定します。\n' +
      '元に戻すには、逆向きにもう一度移動する必要があります。\n\n実行しますか？')) return;
    lock(true);
    var cats = [], byCat = {};
    target.forEach(function (it) {
      if (!byCat[it.product.cat]) { byCat[it.product.cat] = []; cats.push(it.product.cat); }
      byCat[it.product.cat].push(it);
    });
    var ci = 0;
    function next() {
      if (ci >= cats.length) return done();
      var cat = cats[ci++], its = byCat[cat];
      setStatus('移動中… カテゴリ ' + ci + ' / ' + cats.length + '（' + its.length + '商品）');
      return moveCat(cat, its, src, dest).catch(function (e) {
        its.forEach(function (it) { if (!it.result) { it.result = '失敗'; it.msg = e.message; } });
      }).then(function () {
        its.forEach(function (it) {
          state.log.push([today(), it.lines.join(' '), it.product.pid, it.product.jan, it.product.name, '移動 ' + LOCATIONS[src] + '→' + LOCATIONS[dest] + ' ' + it.qty, it.before, it.after, state.reason, it.result, it.msg || '']);
        });
        return wait(300);
      }).then(next);
    }
    function done() {
      var ok = target.filter(function (it) { return it.result === '成功'; }).length;
      setStatus('<b class="' + (ok < target.length ? 'ng' : 'ok') + '">完了：成功 ' + ok + '商品 / 失敗・要確認 ' + (target.length - ok) + '商品</b>');
      $('result').innerHTML = '<div class="box"><button data-act="log">結果をCSVで保存</button></div>';
      lock(false);
      render();
    }
    next();
  }

  function moveCat(cat, its, src, dest) {
    var form, maxId = 0, transfer;
    var fail = function (msg) { its.forEach(function (it) { it.result = '要確認'; it.msg = msg; }); };
    // 直前の在庫を読み直す（結果の確認用）
    return Promise.all(its.map(function (it) { return getProduct(cat, it.product.name).then(function (p) { it.before = p.stock; }); })).then(function () {
      return getDoc('/admin/category-stocks/' + cat + '?location_id=' + src);
    }).then(function (d) {
      form = d.getElementById('bulk-transfer-form') || d.querySelector('form[data-bulk-transfer-form]');
      if (!form) throw new Error('「まとめて移動出庫」のフォームが見つかりません（サイトが変わった可能性）');
      var sel = form.querySelector('[name="destination_location_id"]');
      if (!sel || !Array.prototype.some.call(sel.options, function (o) { return o.value === dest; })) throw new Error('移動先に「' + LOCATIONS[dest] + '」が選べません');
      return transferRows(cat, dest);
    }).then(function (rows) {
      rows.forEach(function (r) { if (r.id > maxId) maxId = r.id; });
      var fd = formData(form);
      fd.set('destination_location_id', dest);
      fd.set('note', state.reason);
      its.forEach(function (it, i) {
        fd.append('items[' + i + '][selected]', '1');
        fd.append('items[' + i + '][product_id]', it.product.pid);
        fd.append('items[' + i + '][quantity]', String(it.qty));
      });
      return fetch(form.getAttribute('action'), { method: 'POST', body: fd, credentials: 'same-origin' });
    }).then(function (r) {
      if (!r.ok) throw new Error('移動出庫の送信エラー HTTP ' + r.status);
      return r.text();
    }).then(function (t) {
      var siteMsg = pageMessage(t);
      return transferRows(cat, dest).then(function (rows) {
        transfer = rows.filter(function (r) { return r.id > maxId && isLoc(r.from, src) && isLoc(r.to, dest) && sameItems(r, its); })[0];
        if (!transfer) { fail('移動履歴に今回の出庫が見つかりません。サイトの返事：「' + (siteMsg || 'なし') + '」'); return null; }
        if (!transfer.receive) { fail('出庫はできました（移動ID ' + transfer.id + '・' + transfer.status + '）が、受け取り確定のボタンがありません。履歴を確認してください'); return null; }
        return fetch(transfer.receive.getAttribute('action'), { method: 'POST', body: formData(transfer.receive), credentials: 'same-origin' }).then(function (r) {
          if (!r.ok) throw new Error('出庫はできました（移動ID ' + transfer.id + '）が、受け取り確定で送信エラー HTTP ' + r.status);
          return r.text();
        }).then(function (t2) {
          var msg2 = pageMessage(t2);
          return transferRows(cat, dest).then(function (rows2) {
            var now = rows2.filter(function (r) { return r.id === transfer.id; })[0];
            if (!now || now.status.indexOf('受取済') < 0) { fail('出庫はできました（移動ID ' + transfer.id + '）が、受け取り確定が確認できません。サイトの返事：「' + (msg2 || 'なし') + '」'); return null; }
            return true;
          });
        });
      });
    }).then(function (okd) {
      if (!okd) return;
      // 移動元の在庫が減ったか確かめる
      return Promise.all(its.map(function (it) {
        return getProduct(cat, it.product.name).then(function (p) {
          it.after = p.stock;
          if (p.stock === it.before - it.qty) { it.result = '成功'; it.msg = '移動ID ' + transfer.id + '・受取済（' + LOCATIONS[src] + ' ' + it.before + ' → ' + p.stock + '）'; }
          else { it.result = '要確認'; it.msg = '移動ID ' + transfer.id + '・受取済だが、' + LOCATIONS[src] + 'の在庫が ' + it.before + ' → ' + p.stock + '（本来は ' + (it.before - it.qty) + '）'; }
        });
      }));
    });
  }

  // 送信後に返ってきた画面のメッセージ（「在庫を追加しました。」「平均原価が未設定です。…」など）
  // 断られても HTTP 200 で画面が返るだけなので、これを見ないと理由が分からない（2026-10-27）
  function pageMessage(text) {
    var d = new DOMParser().parseFromString(text, 'text/html');
    d.querySelectorAll('script,style,table,form,nav,aside').forEach(function (e) { e.remove(); });
    var t = d.body.textContent.replace(/\s+/g, ' ');
    var m = t.match(/在庫CSV(.*)$/);
    return (m ? m[1] : '').trim().slice(0, 200);
  }

  // 平均原価が未設定だと「追加」はサイトに断られる（「先に開始原価を設定してから操作してください」）。
  // 未設定のときは開始原価 0円 を入れてから足す（ユーザー指定 2026-10-27）
  function setZeroCost(p) {
    var b = p.costBtn, f = p.costForm;
    if (!b || !f) return Promise.reject(new Error('平均原価の設定フォームが見つかりません（サイトがまた変わった可能性）'));
    var fd = new FormData();
    Array.prototype.forEach.call(f.elements, function (el) {
      if (!el.name || el.type === 'submit' || el.type === 'button') return;
      fd.append(el.name, el.value);
    });
    fd.set('product_id', b.getAttribute('data-product-id'));
    fd.set('location_id', b.getAttribute('data-location-id'));
    fd.set('expected_quantity', b.getAttribute('data-quantity'));
    fd.set('expected_average_cost', b.getAttribute('data-average-cost') || '');
    fd.set('expected_stock_fingerprint', b.getAttribute('data-fingerprint'));
    fd.set('return_to', b.getAttribute('data-return-to') || '');
    fd.set('input_mode', 'unit_cost');
    fd.set('amount', '0');
    fd.set('reason', state.reason);
    return fetch(b.getAttribute('data-action'), { method: 'POST', body: fd, credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error('平均原価の設定で送信エラー HTTP ' + r.status);
      return r.text();
    }).then(function (t) {
      return getProduct(p.cat, p.name).then(function (p2) {
        if (p2.avgCost == null) throw new Error('平均原価を0円にできませんでした：' + (pageMessage(t) || '理由不明'));
        return p2;
      });
    });
  }

  // 1商品：直前に在庫を読み直す → 「削減」「追加」で個数を送る → 在庫履歴で確かめる
  function one(it) {
    return getProduct(it.product.cat, it.product.name).then(function (p) {
      // 平均原価が未設定で「原価を設定」ボタンがある時だけ先に0円にする（在庫0の商品はボタンが無いので、そのまま単価0円で足す）
      return state.sign > 0 && p.avgCost == null && p.costBtn ? setZeroCost(p) : p;
    }).then(function (p) {
      var before = p.stock, after = before + delta(it);
      it.before = before; it.after = after;
      var form = state.sign > 0 ? p.add : p.reduce;
      var fd = new FormData();
      Array.prototype.forEach.call(form.elements, function (el) {
        if (!el.name || el.type === 'checkbox' || el.type === 'submit' || el.type === 'button') return;
        fd.append(el.name, el.value);
      });
      fd.set('product_id', p.pid);
      fd.set('expected_before_stock', String(before)); // 読み直した後に在庫が動いていたらサイト側で止めてもらう
      fd.set('quantity', String(it.qty));
      fd.set('reason', state.reason);
      // 足すときは「単価（整数円）」が必須（2026-10-27 サイト更新で 追加合計原価 total_cost → 単価 unit_cost）。
      // 原価は全部0円で入れる（ユーザー指定 2026-10-31）
      if (state.sign > 0) fd.set('unit_cost', '0');
      var siteMsg = '';
      return fetch(form.action, { method: 'POST', body: fd, credentials: 'same-origin' }).then(function (r) {
        if (!r.ok) throw new Error('送信エラー HTTP ' + r.status);
        return r.text();
      }).then(function (t) {
        siteMsg = pageMessage(t);
        return historyToday(p);
      }).then(function (hs) {
        var mine = hs.filter(function (h) { return isOurs(h) && h.after === after; })[0];
        if (!mine) return { result: '要確認', msg: '在庫履歴に記録が見つかりません。サイトの返事：「' + (siteMsg || 'なし') + '」（送信前の在庫 ' + before + '）' };
        if (mine.diff !== delta(it)) {
          return { result: '要確認', msg: '入庫と重なった可能性：履歴の変更数は ' + signed(mine.diff) + '（' + mine.before + '→' + mine.after + '）。本来の変更数は ' + signed(delta(it)) };
        }
        return { result: '成功', msg: before + ' → ' + after };
      });
    });
  }

  function saveLog() {
    var rows = [['日付', '入力行', '商品ID', 'JAN', '商品名', '変更数', '変更前', '変更後', '詳細理由', '結果', 'メッセージ']].concat(state.log);
    var csv = '﻿' + rows.map(function (r) { return r.map(function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    var d = new Date();
    a.download = 'sig_在庫引き_' + d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '_' + ('0' + d.getHours()).slice(-2) + ('0' + d.getMinutes()).slice(-2) + '.csv';
    a.click();
  }

  // ---------- 小窓の移動 ----------
  var POS_KEY = 'sigStockOutPos';
  function place(left, top) {
    var maxL = window.innerWidth - 80, maxT = window.innerHeight - 40;
    panel.style.left = Math.max(0, Math.min(left, maxL)) + 'px';
    panel.style.top = Math.max(0, Math.min(top, maxT)) + 'px';
    panel.style.right = 'auto';
  }
  try {
    var saved = JSON.parse(localStorage.getItem(POS_KEY) || 'null');
    if (saved) place(saved.left, saved.top);
  } catch (e) { }
  $('handle').addEventListener('mousedown', function (e) {
    if (e.button !== 0) return;
    e.preventDefault();
    var rect = panel.getBoundingClientRect();
    var dx = e.clientX - rect.left, dy = e.clientY - rect.top;
    function move(ev) { place(ev.clientX - dx, ev.clientY - dy); }
    function up() {
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', up);
      try { localStorage.setItem(POS_KEY, JSON.stringify({ left: parseInt(panel.style.left, 10), top: parseInt(panel.style.top, 10) })); } catch (e) { }
    }
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
  });

  // ---------- イベント ----------
  panel.addEventListener('click', function (e) {
    var act = e.target.getAttribute && e.target.getAttribute('data-act');
    if (act === 'close') panel.remove();
    else if (act === 'check') check();
    else if (act === 'run') run();
    else if (act === 'log') saveLog();
  });
  panel.addEventListener('change', function (e) {
    var t = e.target;
    if (t.name === 'sig-loc') {
      // 拠点を変えたら照合し直す（在庫も送信先も拠点ごとに別）。次に開いた時も同じ拠点にする
      LOCATION_ID = t.value;
      try { localStorage.setItem(LOC_KEY, LOCATION_ID); } catch (e2) { }
      $('locname').textContent = locName();
      $('movedir').textContent = locName() + ' → ' + LOCATIONS[otherLoc()];
      state.items = [];
      $('preview').innerHTML = ''; $('result').innerHTML = ''; $('run').style.display = 'none';
      setStatus('<b class="info">拠点を「' + esc(locName()) + '」に切り替えました。「照合する」を押してください。</b>');
      return;
    }
    if (t.name === 'sig-mode') {
      // 照合した時の「引く／足す」で確認一覧を作っているので、切り替えたら照合し直す
      state.items = [];
      $('preview').innerHTML = ''; $('result').innerHTML = ''; $('run').style.display = 'none';
      setStatus('<b class="info">「' + (t.value === '1' ? '足す' : t.value === '0' ? '移動' : '引く') + '」に切り替えました。もう一度「照合する」を押してください。</b>');
      return;
    }
    if (t.hasAttribute('data-idx')) { state.items[+t.getAttribute('data-idx')].use = t.checked; return; }
    if (t.hasAttribute('data-pick') && t.value !== '') {
      var it = state.items[+t.getAttribute('data-pick')];
      it.pick = it.cands[+t.value];
      it.use = true;
      it.info = '入力「' + it.input + '」→ 候補から選択';
      setStatus('読み込み中…');
      lock(true);
      load(it).then(function () { setStatus(''); lock(false); render(); });
    }
  });
})();
