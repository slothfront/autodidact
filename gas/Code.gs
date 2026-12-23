/** AUTODIDACT の本体 v24（2026-12-23・合格したらその時刻にすぐ次の段階が開く・音声ができていなくても待たない＝本人「次の配信合格したらすぐにして。テストもすぐ可能に」）／v23（2026-12-22・音声を小分けで渡す action 'audio'＝Googleがブラウザの他サイトからのDriveの音声の読み込みを403で断るため・確かめ窓口に &chk=1）／v22（2026-12-07・段階が開いたらタスクカレンダーにテストのタスクを足し、合格で✅＝taskSync_・マニフェストに calendar）／v21（2026-12-07・v20（できしだい開く）を取り消して v19 に戻した＝本人「翌朝3時のままで大丈夫」）／v19（2026-12-07・物理の第1段階を12/10 21:00→今（12/7 12:35）に＝音声ができていたので本人「できてるなら今」）／v18（2026-12-07・次の段階が開く朝の時刻を5時→3時に）／v17（2026-12-07・延ばす先を化学・物理とも次の朝5時に）／v16（2026-12-07・開く時刻に音声ができていなければ1日ずつ延ばす＝ad_delay・確かめ窓口に delay）／v15（2026-12-07・物理を足した＝科目ごとに第1段階の開く時刻（STARTS・物理は12/10 21:00）と計画（plan_P.json）・アプリへは plans と starts も渡す・金曜のまとめに科目ごとの current_by／last_attempt_by／week_attempts_by・読み上げは開く時刻が早い段階から＝化学と物理で1日の回数を分け合う）／v14（2026-12-07・チャットのテストの結果（Drive の chat_C002_YYYYMMDD_HHMM.json）を記録に取り込む＝第2段階からはClaudeが説明させて採点し、合格で次の朝に次の段階が開く。10分おきの読み上げのついでに取り込んでまとめも書き直す）／v13（2026-12-06・読み上げを gemini-3.8-flash-tts へ（2.5のプレビューは12/18に終わる・無料枠の1日10回はモデルごと）＝返ってくるWAVの頭を外してつなぐ・指示文は付けない（3.8は指示文まで読む）・＜間＞の間の長い段落は MAX_CHARS 字までにまとめる・1回にかかった秒を記録／v12 最後の429の中身を消さずに残す（ad_last_429）／v11 読み上げの間を25秒空ける＝1分3回の上限対策・1分の上限なら3分だけ休む／v10 429のときにどの上限か（quotaId）を記録／v9 読み上げは朝ニュースの4:20〜7:00だけ避けて、夜も読む＝夜22:00〜4:20はほかのGASが読まない／v8 読み上げの状態を記録して確かめ窓口に出す／v7 共有の確かめを6時間覚えて速く／v6 確かめ窓口 ?info=1＝版と開く時刻だけ・中身は出さない／v5 第1段階を12/6 05:00に前倒し／v4 金曜のまとめに last_attempt と未合格の段階の記録／v3 番組のカバー＝cover.jpg／v2 資料の中の絵＝figUrls）。Drive「GASスクリプト/自動更新/AUTODIDACT」の src_*.json として置き、「読み込み役」が読んで動かす。
 *  - アプリの受け口（doPost）：data＝段階のデータ／pull・push＝記録（テストの結果・合格・復習）
 *  - 番組（doGet）＝RSS。**開いた段階の音声だけ**を出す
 *  - 読み上げ（ttsJob・10分おき）：Drive「ポッドキャスト/AUTODIDACT」の 原稿_C001.txt などを Gemini TTS で audio_C001.wav に（作り置き）
 *  - 開く決まり：第1段階＝START。合格した時刻にすぐ次の段階が開く（その段階のデータができていれば。音声がまだでも資料とテストは開き、音声はできしだい出る）。補足は置かれた次の朝に開く
 *  合言葉＝スクリプトプロパティ APP_KEY。読み上げのキー＝GEMINI_API_KEY（sub-brainには書かない） */
const DATA_FOLDER_ID = '1SAxM-GanaJslFaHEnWkRFNW-8NR319vH';   // ポッドキャスト/AUTODIDACT
const AUDIO_FOLDER_ID = '1DsULqC-NA7j5RARkCo7ADKsHoMnl9lRw';  // ポッドキャスト/AUTODIDACT/音声
const TZ = 'Asia/Tokyo';
const FEED_TITLE = 'AUTODIDACT';
const START = '2026-12-06T05:00:00+09:00';   // 化学の第1段階が開く時刻（本人「化学の初回明日配信したい」で12/12→12/6に前倒し）
// 科目ごとの第1段階が開く時刻（v15・2026-12-07 物理を足した。本人「物理は木曜夜配信」「初回だけ木曜夜」「21:00」）
const STARTS = { C: START, P: '2026-12-07T12:35:00+09:00' };
const PLAN_FILES = { C: 'plan.json', P: 'plan_P.json' };
const OPEN_HOUR = 3;                          // 補足の回が開く朝の時刻（v24から、合格した次の段階は朝を待たずすぐ開く。v18：5→3時＝本人「5時だと通勤に間に合わないかもしれないからもっと早く」）
const STATE_FILE = 'state.json', SUMMARY_FILE = 'summary.json', PLAN_FILE = 'plan.json', COVER_FILE = 'cover.jpg';
const SCRIPT_RE = /^原稿_([A-Z])(\d{3})(?:_補足(\d+))?\.txt$/;
const STAGE_RE = /^stage_([A-Z])(\d{3})\.json$/;
const CHAT_RE = /^chat_([A-Z]\d{3})_(\d{8})_(\d{4})\.json$/;   // チャットのテストの結果（Claude が置く）

const VOICE = 'Leda';
// 3.8は指示文まで声にするので付けない（sub-brainの gemini.py で2026-11-16に確認）。2.5に戻すときだけ STYLE を使う
const STYLE_25 = '落ち着いた明るい女性の講師が、大人の独学者に向けて、要点を押さえながら分かりやすく語るトーンで。' +
  '聞き取りやすいはっきりした発音と、自然でややゆっくりめの速さで読んでください。\n\n';
const DAILY_TTS_LIMIT = 15;             // 1日に使ってよいTTSの回数（上限はCloudプロジェクト単位でニュース・教養と共有なので控えめに）
const TTS_COOLDOWN_MS = 30 * 60 * 1000; // 429を受けたら30分待つ
const BLOCKS_PER_RUN = 3;
const GAP_SEC = 0.6, PAUSE_SEC = 4;
const TTS_MODEL = 'gemini-3.8-flash-tts';   // スクリプトプロパティ ad_tts_model があればそちら（戻す＝gemini-2.5-flash-preview-tts。12/18まで）
const MAX_CHARS = 1500;                      // 1回に読ませる字数の上限（＜間＞の区切りの中を段落でまとめる。約4〜5分）。時間切れが出たら半分にする（ad_max_chars）
const VERSION_TAG = 'v24';

// ---------- 入口 ----------
function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'ttsJob') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('ttsJob').timeBased().everyMinutes(10).create();
  Logger.log('OK: 10分おきの読み上げを入れました。データ＝' + folder_().getName() + '／音声＝' + audio_().getName());
}
function ttsJob() { try { syncChat_(); } catch (e) { console.error(e); } try { taskSync_(); } catch (e) { console.error(e); } runJob_(false); }
function testNow() { runJob_(true); }   // 時間帯・1日の上限を無視して最大 BLOCKS_PER_RUN ブロック
/** 作り直したい回：引数に 'C001' や 'C001_補足1'（関数の選択から実行するときは下の1行の既定を書き換える） */
function redo(key) {
  key = key || '';
  const p = PropertiesService.getScriptProperties();
  p.setProperty('ad_done', JSON.stringify(JSON.parse(p.getProperty('ad_done') || '[]').filter(function (x) { return x !== key; })));
  p.deleteProperty('ad_blk_' + key);
  const eps = JSON.parse(p.getProperty('episodes') || '[]').filter(function (ep) {
    if (ep.key !== key) return true;
    try { DriveApp.getFileById(ep.id).setTrashed(true); } catch (e) {}
    return false;
  });
  p.setProperty('episodes', JSON.stringify(eps));
  Logger.log('OK: ' + key + ' を作り直し待ちにしました');
}

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'bad request' }); }
  const key = PropertiesService.getScriptProperties().getProperty('APP_KEY');
  if (!key) return out_({ ok: false, error: 'APP_KEY is not set' });
  if (req.key !== key) return out_({ ok: false, error: 'key' });
  try {
    if (req.action === 'data') return out_(data_(req.state || null));
    if (req.action === 'pull') return out_({ ok: true, state: state_() });
    if (req.action === 'push') return out_(push_(req.state || {}));
    if (req.action === 'audio') return out_(audioPart_(String(req.id || ''), Number(req.from) || 0, AUDIO_PART));
    return out_({ ok: false, error: 'unknown action' });
  } catch (err) {
    console.error(err);
    return out_({ ok: false, error: String(err).slice(0, 200) });
  }
}

// 音声を小分けで渡す（v23）。渡すのは開いた段階の音声だけ
// ブラウザのページから drive.usercontent.google.com を読むと Sec-Fetch-Site: cross-site を見て403になる（curlでは通るので気づきにくい）
const AUDIO_PART = 4 * 1024 * 1024;
function openEpisodes_() {
  const opens = openTimes_(state_(), builtStages_()), now = new Date();
  return JSON.parse(PropertiesService.getScriptProperties().getProperty('episodes') || '[]').filter(function (ep) { return opens[ep.key] && opens[ep.key] <= now; });
}
function audioPart_(id, from, size) {
  const c = CacheService.getScriptCache(), ck = 'au_' + id;   // 小分けのたびに段階を調べ直さないように、10分覚える
  var total = Number(c.get(ck)) || 0;
  if (!total) {
    const ep = openEpisodes_().filter(function (x) { return x.id === id; })[0];
    if (!ep) return { ok: false, error: 'no audio' };
    total = Number(ep.bytes) || DriveApp.getFileById(id).getSize();
    c.put(ck, String(total), 600);
  }
  if (!(from >= 0 && from < total)) return { ok: false, error: 'range' };
  const to = Math.min(total, from + size) - 1;
  const res = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?alt=media', {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), Range: 'bytes=' + from + '-' + to }, muteHttpExceptions: true });
  const code = res.getResponseCode();
  if (code !== 206 && code !== 200) return { ok: false, error: 'Drive HTTP ' + code };
  const bytes = res.getContent();
  if (bytes.length !== to - from + 1) return { ok: false, error: 'size ' + bytes.length };
  return { ok: true, total: total, from: from, n: bytes.length, b64: Utilities.base64Encode(bytes) };
}

// 番組（RSS）：開いた段階の音声だけ
const VERSION = 'v24';
function doGet(e) {
  if (e && e.parameter && e.parameter.info && e.parameter.chk) {   // 音声の小分けが動くか：大きさと秒だけ（中身は出さない）
    try {
      return out_({ ok: true, version: VERSION, chk: openEpisodes_().slice(-1).map(function (ep) {
        const t = Date.now(), r = audioPart_(ep.id, 0, AUDIO_PART);
        return { key: ep.key, ok: r.ok, error: r.error || '', total: r.total || 0, n: r.n || 0, b64: (r.b64 || '').length, ms: Date.now() - t };
      }) });
    } catch (err) { return out_({ ok: false, version: VERSION, error: String(err).slice(0, 200) }); }
  }
  if (e && e.parameter && e.parameter.info) {   // 確かめ窓口：版・第1段階の時刻・段階ごとの開く時刻だけ（合言葉なし・中身は出さない）
    try {
      const d = data_(null), pp = PropertiesService.getScriptProperties(), today = Utilities.formatDate(new Date(), TZ, 'yyyyMMdd');
      const tts = { delay: JSON.parse(pp.getProperty('ad_delay') || '{}'), tasks: JSON.parse(pp.getProperty('ad_tasks') || '{}'), task_err: pp.getProperty('ad_task_err') || '', triggers: ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); }), key: !!pp.getProperty('GEMINI_API_KEY'),
        used_today: Number(pp.getProperty('ad_tts_' + today) || 0), done: JSON.parse(pp.getProperty('ad_done') || '[]'),
        scripts: scripts_().map(function (s) { return s.key + ':' + JSON.parse(pp.getProperty('ad_blk_' + s.key) || '[]').length + '/' + splitBlocks_(s.file.getBlob().getDataAsString('UTF-8')).length; }),
        last_run: pp.getProperty('ad_last_run') || '', last_status: pp.getProperty('ad_last_status') || '', last_err: pp.getProperty('ad_last_err') || '', last_429: pp.getProperty('ad_last_429') || '', wait_429_until: pp.getProperty('ad_wait_until') || '', model: model_(), max_chars: maxChars_(), last_ms: pp.getProperty('ad_last_ms') || '' };
      return out_({ ok: true, version: VERSION, start: START, starts: STARTS, now: d.at, tts: tts, stages: d.stages.map(function (s) { return { key: s.key, opensAt: s.opensAt, audio: (s.audio || []).length }; }) });
    }
    catch (err) { return out_({ ok: false, version: VERSION, start: START, error: String(err).slice(0, 200) }); }
  }
  const p = PropertiesService.getScriptProperties();
  const st = state_();
  const opens = openTimes_(st, builtStages_());
  const now = new Date();
  const eps = JSON.parse(p.getProperty('episodes') || '[]').filter(function (ep) { return opens[ep.key] && opens[ep.key] <= now; });
  eps.sort(function (a, b) { return opens[b.key] - opens[a.key]; });
  const items = eps.map(function (ep) {
    return '<item><title>' + esc_(ep.t) + '</title>' +
      '<enclosure url="https://drive.google.com/uc?export=download&amp;id=' + ep.id + '" length="' + ep.bytes + '" type="audio/wav"/>' +
      '<guid isPermaLink="false">' + ep.id + '</guid><pubDate>' + opens[ep.key].toUTCString() + '</pubDate>' +
      '<itunes:duration>' + ep.dur + '</itunes:duration></item>';
  }).join('');
  var cover = p.getProperty('COVER_ID');
  if (!cover) { const cf = newest_(folder_(), COVER_FILE); if (cf) cover = share_(cf); }   // データのフォルダの cover.jpg（アイコンと同じ絵）
  const coverUrl = cover ? 'https://drive.google.com/uc?export=download&amp;id=' + cover : '';
  const xml = '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel>' +
    '<title>' + FEED_TITLE + '</title><description>分かるまで次に進まない独学の段階学習（sub-brain自動生成・Leda）</description>' +
    '<language>ja</language><link>https://drive.google.com/</link>' +
    (coverUrl ? '<itunes:image href="' + coverUrl + '"/><image><url>' + coverUrl + '</url><title>' + FEED_TITLE + '</title></image>' : '') +
    '<itunes:explicit>false</itunes:explicit>' + items + '</channel></rss>';
  return ContentService.createTextOutput(xml).setMimeType(ContentService.MimeType.RSS);
}

// ---------- Drive ----------
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function folder_() { return DriveApp.getFolderById(DATA_FOLDER_ID); }
function audio_() { return DriveApp.getFolderById(AUDIO_FOLDER_ID); }
function newest_(folder, name) {
  const it = folder.getFilesByName(name);
  var best = null;
  while (it.hasNext()) { const f = it.next(); if (!f.isTrashed() && (!best || f.getLastUpdated() > best.getLastUpdated())) best = f; }
  return best;
}
function readJson_(name) {
  const f = newest_(folder_(), name);
  return f ? JSON.parse(f.getBlob().getDataAsString('UTF-8')) : null;
}
function writeJson_(name, obj) {
  const f = newest_(folder_(), name), text = JSON.stringify(obj);
  if (f) f.setContent(text); else folder_().createFile(name, text, 'application/json');
}
function share_(f) {   // 共有済みかの確かめは1ファイルごとに遅いので、6時間覚えておく
  const id = f.getId(), c = CacheService.getScriptCache();
  if (c.get('sh_' + id)) return id;
  try { if (f.getSharingAccess() !== DriveApp.Access.ANYONE_WITH_LINK) f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); c.put('sh_' + id, '1', 21600); } catch (e) {}
  return id;
}

// できている段階：{ 'C001': {file, first:最初に見つけた時刻} }
function builtStages_() {
  const p = PropertiesService.getScriptProperties();
  const seen = JSON.parse(p.getProperty('ad_built') || '{}');
  const out = {}, it = folder_().getFiles();
  var changed = false;
  while (it.hasNext()) {
    const f = it.next(), m = STAGE_RE.exec(f.getName());
    if (!m || f.isTrashed()) continue;
    const k = m[1] + m[2];
    if (!out[k] || f.getLastUpdated() > out[k].file.getLastUpdated()) out[k] = { file: f, field: m[1], n: Number(m[2]) };
    if (!seen[k]) { seen[k] = new Date().toISOString(); changed = true; }
  }
  if (changed) p.setProperty('ad_built', JSON.stringify(seen));
  Object.keys(out).forEach(function (k) { out[k].first = new Date(seen[k]); });
  return out;
}

// ---------- タスクの自動追加・完了（v22・本人「自動でタスク追加と完了して欲しい」→「AUTODIDACTだけ」2026-12-07） ----------
// 段階が開いたら、タスクカレンダー（sa2.ultra）に「T〇〇〇 AUTODIDACT 物理 第1段階のテスト(〆M/D)」を開いた日の終日で足す（〆＝開いた日の2日後）。
// 合格したら「✅ 」を頭に付け、合格した日へ移し、グラファイト（8）に（常駐シート§6の完了の残し方）。T番号はカレンダーの最大＋1。
// カレンダーの権限（マニフェストの calendar）が無いあいだは何もしない（ad_task_err に理由）
const TASK_CAL = 'sa2.ultra@gmail.com';
const FIELD_NAMES = { C: '化学', P: '物理' };
function taskSync_() {
  const p = PropertiesService.getScriptProperties();
  var cal;
  try { cal = CalendarApp.getCalendarById(TASK_CAL); if (!cal) throw new Error('タスクカレンダーが見つからない'); }
  catch (e) { p.setProperty('ad_task_err', Utilities.formatDate(new Date(), TZ, 'MM-dd HH:mm ') + String(e).slice(0, 120)); return; }
  const st = state_(), opens = openTimes_(st, builtStages_()), now = new Date(), passed = st.passed || {};
  const tasks = JSON.parse(p.getProperty('ad_tasks') || '{}');
  var changed = false;
  const ymdOf = function (d) { return Utilities.formatDate(d, TZ, 'yyyy-MM-dd'); };
  const dayOf = function (d) { const a = ymdOf(d).split('-'); return new Date(Number(a[0]), Number(a[1]) - 1, Number(a[2])); };
  Object.keys(opens).sort().forEach(function (k) {
    if (k.indexOf('_') >= 0 || opens[k] > now) return;
    const t = tasks[k];
    if (passed[k]) {   // 合格 → ✅
      if (!t || t.done) return;
      const ev = cal.getEventById(t.id);
      if (ev) {
        if (ev.getTitle().indexOf('✅') !== 0) ev.setTitle('✅ ' + ev.getTitle());
        ev.setAllDayDate(dayOf(new Date(passed[k])));
        ev.setColor(CalendarApp.EventColor.GRAY);
      }
      t.done = true; changed = true;
      return;
    }
    if (t) return;
    const n = Number(k.slice(1, 4)), name = FIELD_NAMES[k.charAt(0)] || k.charAt(0);
    const phrase = 'AUTODIDACT ' + name + ' 第' + n + '段階のテスト';
    const open = opens[k];
    const found = cal.getEvents(new Date(open.getTime() - 7 * 86400000), new Date(now.getTime() + 60 * 86400000), { search: '第' + n + '段階のテスト' })
      .filter(function (ev) { return ev.getTitle().indexOf(phrase) >= 0; })[0];
    if (found) { tasks[k] = { id: found.getId(), title: found.getTitle(), done: found.getTitle().indexOf('✅') === 0 }; changed = true; return; }
    const due = new Date(open.getTime() + 2 * 86400000);
    const title = 'T' + nextTaskNo_(cal) + ' ' + phrase + '(〆' + Utilities.formatDate(due, TZ, 'M/d') + ')';
    const ev = cal.createAllDayEvent(title, dayOf(open));
    try { ev.removeAllReminders(); } catch (e) {}
    tasks[k] = { id: ev.getId(), title: title, done: false }; changed = true;
  });
  if (changed) p.setProperty('ad_tasks', JSON.stringify(tasks));
  p.setProperty('ad_task_err', '');
}
function nextTaskNo_(cal) {   // タスクカレンダーの全期間（2025〜2028年）で T〇〇〇 の最大＋1
  var max = 0;
  cal.getEvents(new Date(2025, 0, 1), new Date(2029, 0, 1)).forEach(function (ev) {
    const m = /(?:^|\s|✅\s?|✖\s?)T(\d{3,})\b/.exec(ev.getTitle());
    if (m && Number(m[1]) > max) max = Number(m[1]);
  });
  return ('00' + (max + 1)).slice(-3);
}

// ---------- 開く時刻 ----------
function nextMorning_(t) {   // t のあとの、最初の OPEN_HOUR 時（日本時間）
  const d = new Date(t.getTime() + 9 * 3600000);   // 日本時間の暦で数える
  var m = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), OPEN_HOUR) - 9 * 3600000;
  if (m <= t.getTime()) m += 86400000;
  return new Date(m);
}
// { 'C001': Date, 'C001_補足1': Date, … }（開く時刻。まだ開く見込みが無いものは入れない）
function openTimes_(st, built) {
  const passed = st.passed || {}, supp = st.supp || {}, opens = {};
  const keys = Object.keys(built).sort();
  keys.forEach(function (k) {
    const b = built[k], prevKey = b.field + ('00' + (b.n - 1)).slice(-3);
    var t = null;
    if (b.n === 1) t = new Date(STARTS[b.field] || START);
    else if (passed[prevKey]) t = new Date(passed[prevKey]);   // v24：合格したらすぐ
    if (t && b.first > t) t = b.first;   // 作り置きが追いつかず、あとからできたときは、できた時刻に開く
    if (t) opens[k] = t;
  });
  // 補足の回：音声の一覧にあるもの（原稿が置かれた次の朝に開く。本編が開いていること）
  JSON.parse(PropertiesService.getScriptProperties().getProperty('episodes') || '[]').forEach(function (ep) {
    if (!ep.supp) return;
    const base = opens[ep.stage];
    if (!base) return;
    var t = nextMorning_(new Date(ep.placed || ep.made));
    if (t < base) t = base;
    opens[ep.key] = t;
  });
  // 補足の原稿が音声より先に置かれたとき用（原稿の置かれた時刻）
  Object.keys(supp).forEach(function (k) { if (!opens[k] && opens[supp[k].stage]) opens[k] = nextMorning_(new Date(supp[k].placed)); });
  return postpone_(opens);
}
// v16〜17：開く時刻に音声ができていなければ、次の朝 OPEN_HOUR 時（3時）へ延ばす（v17 本人「両方翌朝にして」）。できるまで1朝ずつ（本人「無料枠に収まらなさそうだったら翌日に延期して」2026-12-07）。
// 延ばした時刻は ad_delay に覚える（あとで音声ができても、もとの時刻にさかのぼって開かず、延ばした時刻に開く）。原稿の無いものは延ばさない
// v24：合格で開く本編（第2段階から）は延ばさない＝前に覚えた ad_delay も使わない。延ばすのは第1段階と補足の回だけ
function postpone_(opens) {
  const p = PropertiesService.getScriptProperties(), now = new Date();
  const done = JSON.parse(p.getProperty('ad_done') || '[]'), delay = JSON.parse(p.getProperty('ad_delay') || '{}');
  var scripted = null, changed = false;
  Object.keys(opens).forEach(function (k) {
    if (k.indexOf('_') < 0 && Number(k.slice(1)) > 1) return;
    var t = opens[k];
    if (delay[k] && new Date(delay[k]) > t) t = new Date(delay[k]);
    if (t <= now && done.indexOf(k) < 0) {
      if (!scripted) { scripted = {}; scripts_().forEach(function (s) { scripted[s.key] = 1; }); }
      if (scripted[k]) {
        while (t <= now) t = nextMorning_(t);   // v17：延ばす先は次の朝 OPEN_HOUR 時（物理の21時も、翌朝3時に）
        delay[k] = t.toISOString(); changed = true;
      }
    }
    opens[k] = t;
  });
  if (changed) p.setProperty('ad_delay', JSON.stringify(delay));
  return opens;
}

// ---------- アプリへのデータ ----------
function data_(clientState) {
  const st = mergeState_(state_(), clientState || {});
  const built = builtStages_(), opens = openTimes_(st, built), now = new Date();
  const p = PropertiesService.getScriptProperties();
  const eps = JSON.parse(p.getProperty('episodes') || '[]');
  const plans = {};
  Object.keys(PLAN_FILES).forEach(function (f) { const pl = readJson_(PLAN_FILES[f]); if (pl) plans[f] = pl; });
  const plan = plans.C || { field: '', stages: [] };
  const stages = [];
  const openKeys = Object.keys(opens).filter(function (k) { return k.indexOf('_') < 0 && opens[k] <= now; }).sort();
  const lastBy = {};   // 科目ごとの、最後に開いた段階
  openKeys.forEach(function (k) { lastBy[k.charAt(0)] = k; });
  Object.keys(built).sort().forEach(function (k) {
    const b = built[k], last = lastBy[b.field];
    const isOpen = opens[k] && opens[k] <= now;
    const isNext = last && b.n === Number(last.slice(1)) + 1;   // 1つ先までは持たせる（ネット無しでも朝に開けるように）
    if (!isOpen && !isNext && !(b.n === 1 && !last)) return;
    const s = JSON.parse(b.file.getBlob().getDataAsString('UTF-8'));
    s.key = k;
    s.opensAt = opens[k] ? opens[k].toISOString() : null;
    if (s.pdf) { const f = newest_(folder_(), s.pdf); s.pdfUrl = f ? 'https://drive.google.com/file/d/' + share_(f) + '/view' : ''; }
    if (s.img) { const f = newest_(folder_(), s.img); s.imgUrl = f ? 'https://drive.google.com/thumbnail?id=' + share_(f) + '&sz=w960' : ''; }
    s.figUrls = {};   // 資料の中の絵（fig_C001_1.jpg …）。図（svg）は doc_html に中身ごと入っている
    (s.figs || []).forEach(function (fn) { const f = newest_(folder_(), fn); if (f) s.figUrls[fn] = 'https://drive.google.com/thumbnail?id=' + share_(f) + '&sz=w960'; });
    s.audio = eps.filter(function (ep) { return ep.stage === k && opens[ep.key] && opens[ep.key] <= now; })
      .map(function (ep) { return { key: ep.key, title: ep.t, url: 'https://drive.google.com/uc?export=download&id=' + ep.id, dur: ep.dur }; });
    stages.push(s);
  });
  return { ok: true, field: plan.field, plan: plan.stages, plans: plans, stages: stages, start: START, starts: STARTS, openHour: OPEN_HOUR, at: now.toISOString() };
}

// ---------- 記録 ----------
// state = { attempts: { 'C001': [{t, score, qids, wrong, keys}] }, passed: { 'C001': 時刻 }, review: { qid: {stage, due, iv, t} }, supp: {…}, updated }
function mergeState_(a, b) {
  const out = { attempts: {}, passed: {}, review: {}, supp: Object.assign({}, a.supp || {}, b.supp || {}), updated: new Date().toISOString() };
  [a.attempts || {}, b.attempts || {}].forEach(function (m) {
    Object.keys(m).forEach(function (k) {
      const seen = {};
      (out.attempts[k] || []).forEach(function (x) { seen[x.t] = 1; });
      out.attempts[k] = (out.attempts[k] || []).concat((m[k] || []).filter(function (x) { return !seen[x.t]; }));
      out.attempts[k].sort(function (x, y) { return x.t < y.t ? -1 : 1; });
    });
  });
  [a.passed || {}, b.passed || {}].forEach(function (m) {
    Object.keys(m).forEach(function (k) { if (!out.passed[k] || m[k] < out.passed[k]) out.passed[k] = m[k]; });
  });
  [a.review || {}, b.review || {}].forEach(function (m) {
    Object.keys(m).forEach(function (q) { if (!out.review[q] || (m[q].t || '') > (out.review[q].t || '')) out.review[q] = m[q]; });
  });
  return out;
}
// ---------- チャットのテスト（v14） ----------
// Claude が置く chat_C002_YYYYMMDD_HHMM.json = { stage, t, pass, score, total, marks, wrong_keys }
// → attempts に { t, score, total, chat:true, pass, qids:[], wrong:[], keys } ・合格なら passed
function chatState_() {
  const out = { attempts: {}, passed: {} }, it = folder_().searchFiles("title contains 'chat_' and trashed = false");
  while (it.hasNext()) {
    const f = it.next(), m = CHAT_RE.exec(f.getName());
    if (!m) continue;
    var r;
    try { r = JSON.parse(f.getBlob().getDataAsString('UTF-8')); } catch (e) { console.error('chat ' + f.getName() + ': ' + e); continue; }
    const k = m[1];
    if (r.stage && r.stage !== k) continue;
    const t = new Date(r.t || (m[2].slice(0, 4) + '-' + m[2].slice(4, 6) + '-' + m[2].slice(6) + 'T' + m[3].slice(0, 2) + ':' + m[3].slice(2) + ':00+09:00'));
    if (isNaN(t.getTime())) continue;
    const iso = t.toISOString(), pass = r.pass === true;
    (out.attempts[k] = out.attempts[k] || []).push({ t: iso, score: Number(r.score) || 0, total: Number(r.total) || 0, chat: true, pass: pass,
      marks: r.marks || [], qids: [], wrong: [], keys: r.wrong_keys || [] });
    if (pass && (!out.passed[k] || iso < out.passed[k])) out.passed[k] = iso;
  }
  return out;
}
function state_() { return mergeState_(readJson_(STATE_FILE) || {}, chatState_()); }
// 新しいチャットの結果があれば state.json と summary.json を書き直す（10分おきの読み上げのついで）
function syncChat_() {
  const chat = chatState_();
  const n = Object.keys(chat.attempts).reduce(function (a, k) { return a + chat.attempts[k].length; }, 0);
  if (!n) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
    const st = readJson_(STATE_FILE) || {}, merged = mergeState_(st, chat);
    const cnt = function (x) { return Object.keys(x.attempts || {}).reduce(function (a, k) { return a + (x.attempts[k] || []).length; }, 0) + ':' + Object.keys(x.passed || {}).length; };
    if (cnt(st) === cnt(merged)) return;
    writeJson_(STATE_FILE, merged);
    writeJson_(SUMMARY_FILE, summary_(merged));
  } finally { lock.releaseLock(); }
}
function push_(incoming) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const merged = mergeState_(state_(), incoming);
    writeJson_(STATE_FILE, merged);
    writeJson_(SUMMARY_FILE, summary_(merged));
    return { ok: true, state: merged };
  } finally { lock.releaseLock(); }
}
// 金曜の定期実行が読むまとめ（小さく保つ）
function summary_(st) {
  const built = builtStages_(), opens = openTimes_(st, built), now = new Date();
  const passed = Object.keys(st.passed || {}).sort();
  const openKeys = Object.keys(opens).filter(function (k) { return k.indexOf('_') < 0 && opens[k] <= now; }).sort();
  const cur = openKeys.filter(function (k) { return k.charAt(0) === 'C' && !(st.passed || {})[k]; })[0] || (openKeys.filter(function (k) { return k.charAt(0) === 'C'; }).slice(-1)[0] || 'C001');
  const currentBy = {}, lastBy = {}, weekBy = {};   // 科目ごと（v15）。金曜の定期実行は科目ごとに「止める・作る」を決める
  Object.keys(STARTS).forEach(function (f) {
    const ok = openKeys.filter(function (k) { return k.charAt(0) === f; });
    currentBy[f] = ok.filter(function (k) { return !(st.passed || {})[k]; })[0] || ok.slice(-1)[0] || (f + '001');
    lastBy[f] = ''; weekBy[f] = 0;
  });
  const week = now.getTime() - 7 * 86400000;
  var weekAttempts = 0;
  var lastAttempt = '';
  const attempts = {};   // まだ合格していない段階の、最近5回（金曜の定期実行が「今の段階」を自分で決めるので、1つに絞らない）
  Object.keys(st.attempts || {}).forEach(function (k) {
    const f = k.charAt(0);
    (st.attempts[k] || []).forEach(function (a) {
      if (new Date(a.t).getTime() >= week) { weekAttempts++; weekBy[f] = (weekBy[f] || 0) + 1; }
      if (a.t > lastAttempt) lastAttempt = a.t;
      if (a.t > (lastBy[f] || '')) lastBy[f] = a.t;
    });
    if (!(st.passed || {})[k]) attempts[k] = st.attempts[k].slice(-5).map(function (a) { return { t: a.t, score: a.score, wrong: a.wrong, wrong_keys: a.keys, chat: a.chat, pass: a.pass, total: a.total }; });
  });
  return { updated: now.toISOString(), current: cur, current_by: currentBy, passed: passed, open: openKeys, built: Object.keys(built).sort(),
           attempts: attempts, last_attempt: lastAttempt, last_attempt_by: lastBy,
           week_attempts: weekAttempts, week_attempts_by: weekBy, review_due: Object.keys(st.review || {}).filter(function (q) { return new Date(st.review[q].due) <= now; }).length };
}

// ---------- 読み上げ（世界の教養のGASと同じ作り。原稿は段階ごと） ----------
function runJob_(force) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  const pr = PropertiesService.getScriptProperties();
  pr.setProperty('ad_last_run', Utilities.formatDate(new Date(), TZ, 'MM-dd HH:mm'));
  try { runJobBody_(force, lock); pr.setProperty('ad_last_err', ''); }
  catch (e) {
    const s = String(e), q = s.match(/"quotaId":\s*"([^"]+)"/g), v = s.match(/"quotaValue":\s*"([^"]+)"/g), r = s.match(/"retryDelay":\s*"([^"]+)"/);
    pr.setProperty('ad_last_err', Utilities.formatDate(new Date(), TZ, 'HH:mm ') + s.slice(0, 120) + (q ? ' ｜' + q.join(',') : '') + (v ? ' ｜' + v.join(',') : '') + (r ? ' ｜retry ' + r[1] : ''));
    if (s.indexOf('HTTP 429') >= 0) pr.setProperty('ad_last_429', Utilities.formatDate(new Date(), TZ, 'MM-dd HH:mm ') + (s.match(/"(quotaId|quotaValue|quotaMetric)":\s*"[^"]+"/g) || [s.slice(0, 160)]).join(' '));
    throw e;
  }
}
function runJobBody_(force, lock) {
  try {
    const hm = Number(Utilities.formatDate(new Date(), TZ, 'HHmm'));
    if (!force && hm >= 420 && hm < 700) return;   // 朝ニュース（4:30〜6:00ごろ）とだけぶつけない。夜22:00〜4:20はほかのGAS（ニュース4:30〜22:00・教養7:00〜22:00）が読まないので空いている（本人「もっと早い時間に始めてもいい」2026-12-06）
    const p = PropertiesService.getScriptProperties();
    if (p.getProperty('ad_ver') !== VERSION_TAG) { p.deleteProperty('ad_wait_until'); p.setProperty('ad_ver', VERSION_TAG); }   // 版を変えたら前のモデルの待ちを持ち越さない（無料枠はモデルごと）
    if (!force && Number(p.getProperty('ad_wait_until') || 0) > Date.now()) return;
    const startMs = Date.now();
    for (var n = 0; n < BLOCKS_PER_RUN; n++) {
      if (Date.now() - startMs > 240000) break;
      var status;
      try { status = processOneBlock_(p, force); }
      catch (e) {
        const s = String(e);
        if (s.indexOf('HTTP 429') >= 0) {   // 1日の上限（PerDay）なら長く、1分の上限なら3分だけ休む
          const perDay = /PerDay/i.test(s);
          p.setProperty('ad_wait_until', String(Date.now() + (perDay ? TTS_COOLDOWN_MS * 2 : 3 * 60 * 1000)));
        } else if (/timeout|timed out|時間/i.test(s) && maxChars_() > 400) {   // 長すぎて時間切れなら、次から半分の長さで読む
          p.setProperty('ad_max_chars', String(Math.floor(maxChars_() / 2)));
        }
        throw e;
      }
      PropertiesService.getScriptProperties().setProperty('ad_last_status', status);
      if (status !== 'ok') break;
      if (n < BLOCKS_PER_RUN - 1) Utilities.sleep(25000);   // 1分に3回の上限（ほかのGASと共有）に当たらないよう間を空ける（朝ニュースのGASは21秒）
    }
  } finally { lock.releaseLock(); }
}
function scripts_() {   // 原稿の一覧（段階の順・補足はその段階のあと）
  const out = [], it = folder_().getFiles();
  while (it.hasNext()) {
    const f = it.next(), m = SCRIPT_RE.exec(f.getName());
    if (!m || f.isTrashed()) continue;
    const stage = m[1] + m[2], key = stage + (m[3] ? '_補足' + m[3] : '');
    out.push({ key: key, stage: stage, supp: m[3] ? Number(m[3]) : 0, file: f });
  }
  out.sort(function (a, b) { return a.key < b.key ? -1 : 1; });
  return out;
}
// 読み上げの順番（v15）：開く時刻が早いものから。まだ開く見込みが無いものは、その科目で最後に開いた段階からの近さの順
//（化学と物理で1日の回数を分け合うので、作り置きの先の段階より、もうすぐ開く段階を先に読む）
function ttsOrder_(list) {
  if (list.length < 2) return list;
  const opens = openTimes_(state_(), builtStages_()), now = new Date(), lastN = {};
  Object.keys(opens).forEach(function (k) { if (k.indexOf('_') < 0 && opens[k] <= now) { const f = k.charAt(0), n = Number(k.slice(1, 4)); if (!(lastN[f] >= n)) lastN[f] = n; } });
  const far = Date.UTC(2100, 0, 1);
  const pri = function (s) {
    const t = opens[s.key] || opens[s.stage];
    if (t) return t.getTime();
    return far + ((Number(s.stage.slice(1, 4)) - (lastN[s.stage.charAt(0)] || 0)) * 86400000);
  };
  return list.map(function (s) { return { s: s, p: pri(s) }; }).sort(function (a, b) { return a.p - b.p || (a.s.key < b.s.key ? -1 : 1); }).map(function (x) { return x.s; });
}
function processOneBlock_(p, force) {
  const done = JSON.parse(p.getProperty('ad_done') || '[]');
  const target = ttsOrder_(scripts_().filter(function (s) { return done.indexOf(s.key) < 0; }))[0];
  if (!target) return 'wait';
  const raw = target.file.getBlob().getDataAsString('UTF-8').replace(/^﻿/, '');
  const nl = raw.indexOf('\n'), first = nl >= 0 ? raw.slice(0, nl) : raw;
  const title = first.indexOf('タイトル：') === 0 ? first.slice(5).trim() : target.key;
  const text = first.indexOf('タイトル：') === 0 ? raw.slice(nl + 1) : raw;
  if (text.length < 200) return 'wait';
  const segs = splitBlocks_(text), blocks = segs.map(function (s) { return s.t; }), pauses = segs.map(function (s) { return s.pause; });
  const blkKey = 'ad_blk_' + target.key, blkDone = JSON.parse(p.getProperty(blkKey) || '[]');
  var bi = -1;
  for (var j = 0; j < blocks.length; j++) { if (blkDone.indexOf(j) < 0) { bi = j; break; } }
  if (bi < 0) { assemble_(p, target, title, pauses); return 'ok'; }
  const today = Utilities.formatDate(new Date(), TZ, 'yyyyMMdd');
  const used = Number(p.getProperty('ad_tts_' + today) || 0);
  if (!force && used + 1 > DAILY_TTS_LIMIT) return 'wait';
  const apiKey = p.getProperty('GEMINI_API_KEY');
  if (!apiKey) throw new Error('スクリプトプロパティ GEMINI_API_KEY を設定してください');
  const part = tts_(apiKey, blocks[bi]);
  p.setProperty('ad_tts_' + today, String(used + 1));
  p.setProperty('ad_rate', String(part.rate));
  audio_().createFile(Utilities.newBlob(part.bytes, 'application/octet-stream', 'ad_tmp_' + target.key + '_' + ('0' + bi).slice(-2) + '.pcm'));
  blkDone.push(bi);
  p.setProperty(blkKey, JSON.stringify(blkDone));
  if (blkDone.length >= blocks.length) assemble_(p, target, title, pauses);
  return 'ok';
}
function splitBlocks_(text) {
  const parts = text.split(/(＜分割＞|＜間＞)/), out = [];
  for (var i = 0; i < parts.length; i += 2) {
    var t = parts[i].trim(), sec = parts[i + 1] === '＜間＞' ? PAUSE_SEC : GAP_SEC;
    if (!t) { if (out.length && sec > out[out.length - 1].pause) out[out.length - 1].pause = sec; continue; }
    var pieces = packParas_(t, maxChars_());
    for (var k = 0; k < pieces.length; k++) out.push({ t: pieces[k], pause: k < pieces.length - 1 ? GAP_SEC : sec });
  }
  return out;
}
function packParas_(t, limit) {   // 段落（空行）で切り、limit字までをひとまとめに（1段落が長すぎるときは文で切る）
  const paras = t.split(/\n\s*\n/), out = [];
  var cur = '';
  function push_(x) { if (cur && cur.length + x.length > limit) { out.push(cur); cur = ''; } cur = cur ? cur + '\n\n' + x : x; }
  for (var i = 0; i < paras.length; i++) {
    var q = paras[i].trim();
    if (!q) continue;
    if (q.length <= limit) { push_(q); continue; }
    var sents = q.split(/(?<=[。！？])/);
    for (var j = 0; j < sents.length; j++) if (sents[j].trim()) push_(sents[j].trim());
  }
  if (cur) out.push(cur);
  return out.length ? out : [t];
}
function model_() { return PropertiesService.getScriptProperties().getProperty('ad_tts_model') || TTS_MODEL; }
function maxChars_() { return Number(PropertiesService.getScriptProperties().getProperty('ad_max_chars') || MAX_CHARS); }
function assemble_(p, target, title, pauses) {
  const folder = audio_(), nBlocks = pauses.length, rate = Number(p.getProperty('ad_rate') || 24000);
  const gaps = [];
  var total = 0;
  for (var g = 0; g < nBlocks - 1; g++) { gaps.push(Math.floor(rate * pauses[g]) * 2); total += gaps[g]; }
  const parts = [];
  for (var b = 0; b < nBlocks; b++) {
    var it = folder.getFilesByName('ad_tmp_' + target.key + '_' + ('0' + b).slice(-2) + '.pcm');
    if (!it.hasNext()) return;
    var f = it.next();
    parts.push(f);
    total += f.getSize();
  }
  const fileId = uploadWav_(folder, 'audio_' + target.key + '.wav', parts, total, rate, gaps);
  DriveApp.getFileById(fileId).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  for (var b2 = 0; b2 < nBlocks; b2++) {
    var it2 = folder.getFilesByName('ad_tmp_' + target.key + '_' + ('0' + b2).slice(-2) + '.pcm');
    while (it2.hasNext()) it2.next().setTrashed(true);
  }
  var eps = JSON.parse(p.getProperty('episodes') || '[]').filter(function (ep) { return ep.key !== target.key; });
  eps.push({ key: target.key, stage: target.stage, supp: target.supp, t: title, id: fileId, bytes: 44 + total, dur: Math.round(total / (rate * 2)),
             placed: target.file.getDateCreated().toISOString(), made: new Date().toISOString() });
  p.setProperty('episodes', JSON.stringify(eps));
  const done = JSON.parse(p.getProperty('ad_done') || '[]');
  if (done.indexOf(target.key) < 0) done.push(target.key);
  p.setProperty('ad_done', JSON.stringify(done));
  p.deleteProperty('ad_blk_' + target.key);
}
function uploadWav_(folder, name, parts, dataLen, rate, gaps) {
  const CHUNK = 262144 * 16;
  const init = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable', {
    method: 'post', contentType: 'application/json', headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    payload: JSON.stringify({ name: name, parents: [folder.getId()], mimeType: 'audio/wav' }), muteHttpExceptions: true });
  if (init.getResponseCode() !== 200) throw new Error('upload開始 HTTP ' + init.getResponseCode() + ': ' + init.getContentText().slice(0, 200));
  const session = init.getAllHeaders()['Location'] || init.getAllHeaders()['location'];
  const totalLen = 44 + dataLen, head = new Array(44);
  writeWavHeader_(head, dataLen, rate);
  var carry = head, sent = 0;
  for (var i = 0; i < parts.length; i++) {
    carry = carry.concat(parts[i].getBlob().getBytes());
    if (i < parts.length - 1) { var sil = new Array(gaps[i]); for (var s = 0; s < gaps[i]; s++) sil[s] = 0; carry = carry.concat(sil); }
    while (carry.length > CHUNK) { putChunk_(session, carry.slice(0, CHUNK), sent, totalLen, false); carry = carry.slice(CHUNK); sent += CHUNK; }
  }
  return JSON.parse(putChunk_(session, carry, sent, totalLen, true).getContentText()).id;
}
function putChunk_(session, bytes, sent, totalLen, isFinal) {
  const res = UrlFetchApp.fetch(session, { method: 'put', headers: { 'Content-Range': 'bytes ' + sent + '-' + (sent + bytes.length - 1) + '/' + totalLen },
    payload: Utilities.newBlob(bytes, 'audio/wav'), muteHttpExceptions: true });
  const code = res.getResponseCode();
  if (isFinal ? (code !== 200 && code !== 201) : code !== 308) throw new Error('uploadチャンク HTTP ' + code + ': ' + res.getContentText().slice(0, 200));
  return res;
}
function tts_(apiKey, text) {
  const model = model_(), t0 = Date.now();
  const body = { contents: [{ parts: [{ text: (/^gemini-2\.5/.test(model) ? STYLE_25 : '') + text }] }],
    generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } } } };
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + apiKey;
  var lastErr = '';
  for (var attempt = 0; attempt < 4; attempt++) {
    if (attempt > 0) Utilities.sleep(3000 * attempt);
    const res = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true });
    const code = res.getResponseCode();
    if (code === 200) {
      const part = JSON.parse(res.getContentText()).candidates[0].content.parts[0].inlineData;
      const m = (part.mimeType || '').match(/rate=(\d+)/);
      PropertiesService.getScriptProperties().setProperty('ad_last_ms', String(Date.now() - t0) + 'ms/' + text.length + '字');
      return pcmOf_(Utilities.base64Decode(part.data), m ? Number(m[1]) : 24000);
    }
    const txt = res.getContentText();
    lastErr = 'HTTP ' + code + ': ' + txt.slice(0, 200) + (code === 429 ? ' ' + (txt.match(/"(quotaId|quotaValue|quotaMetric|retryDelay)":\s*"[^"]+"/g) || []).join(' ') : '');
    if (code === 429 || (code !== 500 && code !== 503)) break;
  }
  throw new Error('TTS ' + lastErr);
}
function pcmOf_(b, rate) {   // 3.8はWAV（RIFFの頭つき）で返す。頭を外して中のPCMだけにする（2.5は生のPCM）
  if (!(b.length > 44 && b[0] === 82 && b[1] === 73 && b[2] === 70 && b[3] === 70)) return { bytes: b, rate: rate };
  var off = 12, r = rate;
  while (off + 8 <= b.length) {
    var id = String.fromCharCode(b[off], b[off + 1], b[off + 2], b[off + 3]);
    var size = ((b[off + 4] & 255) | ((b[off + 5] & 255) << 8) | ((b[off + 6] & 255) << 16) | ((b[off + 7] & 255) << 24)) >>> 0;
    if (id === 'fmt ') {
      r = ((b[off + 12] & 255) | ((b[off + 13] & 255) << 8) | ((b[off + 14] & 255) << 16) | ((b[off + 15] & 255) << 24)) >>> 0;
      var ch = (b[off + 10] & 255), bits = (b[off + 22] & 255);
      if (ch !== 1 || bits !== 16) throw new Error('TTS 想定外のWAV（' + ch + 'ch・' + bits + 'bit）');
    }
    if (id === 'data') { var end = Math.min(b.length, off + 8 + size); return { bytes: b.slice(off + 8, end - ((end - off - 8) % 2)), rate: r }; }
    off += 8 + size + (size % 2);
  }
  throw new Error('TTS WAVの中にdataが見つかりません');
}
function writeWavHeader_(a, dataLen, rate) {
  const bytes = [].concat([0x52, 0x49, 0x46, 0x46], u32_(36 + dataLen), [0x57, 0x41, 0x56, 0x45], [0x66, 0x6d, 0x74, 0x20], u32_(16), u16_(1), u16_(1),
    u32_(rate), u32_(rate * 2), u16_(2), u16_(16), [0x64, 0x61, 0x74, 0x61], u32_(dataLen));
  for (var i = 0; i < 44; i++) a[i] = bytes[i] > 127 ? bytes[i] - 256 : bytes[i];
}
function u32_(v) { return [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255]; }
function u16_(v) { return [v & 255, (v >> 8) & 255]; }
function esc_(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
