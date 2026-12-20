// 改Line部隊用「reシン・トレカ」タブ（H〜R 列）から、値段なしのトレカ JAN 一覧を作る。
// values の各行は H 列から始まる配列：0=H 商品名, 1=I, 9=Q BOX JAN, 10=R パック JAN。
// Apps Script（tcg_jan_update.gs）とブラウザでの確認の両方で同じ関数を使う。
function buildTcgRows(values) {
  var SKIP_SECTIONS = /STARBUCKS|POPMART|クーポン/;
  var SECTION_NAMES = [
    [/^ポケモンカード$/, 'ポケモンカード'],
    [/^ワンピース$/, 'ワンピース'],
    [/^遊戯王/, '遊戯王'],
    [/^ドラゴンボール/, 'ドラゴンボール'],
    [/^ロルカナ/, 'ロルカナ'],
    [/^絶版パック/, 'ポケモンカード絶版パック'],
    [/^UNION ARENA$/, 'UNION ARENA'],
    [/^鳴潮$/, '鳴潮'],
    [/^ヴァイス/, 'ヴァイスシュヴァルツ'],
    [/^その他$/, 'カードダス']
  ];
  function clean(s) { return String(s == null ? '' : s).replace(/[\s\u3000]+/g, ' ').trim(); }
  function digits(s) { return clean(s).replace(/\s/g, ''); }
  // EAN-13 のチェック数字が合うか
  function eanOk(j) {
    if (!/^\d{13}$/.test(j)) return false;
    var s = 0;
    for (var i = 0; i < 12; i++) s += (+j[i]) * (i % 2 ? 3 : 1);
    return (10 - s % 10) % 10 === +j[12];
  }
  // 社内用の番号を外す（4500000000xxx・4900000000xxx・4582700000xxx など）
  function realJan(j) {
    j = digits(j);
    var first = '';
    if (/^S\d{13}$/.test(j)) { j = j.slice(1); first = '初版'; }
    if (!eanOk(j)) return null;
    if (/^(4500000000|4900000000|4582700000|800000020)/.test(j)) return null;
    return { jan: j, first: first };
  }
  var out = [];
  var section = null, skip = true, pokeSets = false;
  for (var r = 0; r < values.length; r++) {
    var row = values[r] || [];
    var name = clean(row[0]);
    if (!name) continue;
    var colI = clean(row[1]);
    var boxRaw = digits(row[9]), packRaw = digits(row[10]);
    // 見出し行：JAN が無く、I 列が値段や「-」でない
    if (!boxRaw && !packRaw && !/^(¥|-)/.test(colI)) {
      var found = null;
      for (var k = 0; k < SECTION_NAMES.length; k++) if (SECTION_NAMES[k][0].test(name)) { found = SECTION_NAMES[k][1]; break; }
      if (found) { section = found; skip = false; pokeSets = false; continue; }
      if (SKIP_SECTIONS.test(name)) { section = null; skip = true; continue; }
      continue;
    }
    if (skip || !section) continue;
    if (/G-SHOCK/i.test(name)) continue;
    var box = realJan(boxRaw), pack = realJan(packRaw);
    if (!box && !pack) continue;
    var cat = section;
    if (section === 'ポケモンカード') {
      if (/カードセット/.test(name)) pokeSets = true;
      if (/ワンピース|ONE PIECE|モンキー・D・ルフィ|Whole Cake|五老星/i.test(name)) cat = 'ワンピース（その他）';
      else if (pokeSets) cat = 'ポケモンカード（セット・デッキ）';
    }
    if (section === 'ワンピース' && !/^(OP|EB|PRB)-\d+/.test(name)) cat = 'ワンピース（その他）';
    if (section === '遊戯王') {
      if (/プレミアムカードコレクション|ONE PIECE|Anniversary set|ANNIVERSARY SET/i.test(name)) cat = 'ワンピース（その他）';
      else if ((box || pack).jan.indexOf('4904810') === 0) cat = 'デュエル・マスターズ';
    }
    var notes = [];
    var first = (box && box.first) || (pack && pack.first) || /【初版】/.test(name) ? '初版' : '';
    var second = /【第2版】/.test(name);
    var disp = name.replace(/【初版】|【第2版】/g, '').trim();
    if (section === 'UNION ARENA') disp = disp.replace(/^UNION ARENA\s*/, '');
    if (section === 'ヴァイスシュヴァルツ') disp = disp.replace(/^ヴァイスシュヴァルツ\s*/, '');
    var b = box ? box.jan : '', p = pack ? pack.jan : '';
    // 絶版パックは BOX 列にパックの JAN が入っている
    if (section === 'ポケモンカード絶版パック' && b && !p) { p = b; b = ''; }
    if (b && p && b === p) notes.push('元表で BOX・パック同じ');
    if (boxRaw && !box && p) notes.push('BOX は社内コードのため省略');
    if (/^978/.test(b || p)) notes.push('書籍コード');
    // 初版と第2版で同じ JAN の行は 1 行にまとめる
    var dup = null;
    for (var d = 0; d < out.length; d++) if (out[d].name === disp && out[d].box === b) { dup = out[d]; break; }
    if (dup) {
      if (!dup.pack && p) dup.pack = p;
      if ((first || second) && dup.note.indexOf('初版・第2版') < 0) dup.note = '初版・第2版とも同じ JAN';
      continue;
    }
    if (first && !second) notes.push('初版');
    out.push({ cat: cat, name: disp, box: b, pack: p, note: notes.join(' / ') });
  }
  // ワンピース（その他）・デュエマはそれぞれの本体の後ろに並べる
  var order = ['ポケモンカード', 'ポケモンカード（セット・デッキ）', 'ワンピース', 'ワンピース（その他）', '遊戯王', 'デュエル・マスターズ', 'ドラゴンボール', 'ロルカナ', 'UNION ARENA', 'ヴァイスシュヴァルツ', '鳴潮', 'カードダス', 'ポケモンカード絶版パック'];
  return out.map(function (x, i) { return [order.indexOf(x.cat), i, x]; })
    .sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; })
    .map(function (a) { return a[2]; });
}
if (typeof module !== 'undefined') module.exports = buildTcgRows;
