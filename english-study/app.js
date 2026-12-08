/* 쉐도잉 연습실: 플레이어, 구간 반복, 저장, 표현장, 간격 반복 복습, 학습 기록 */
{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = t => { t = Math.max(0, Math.floor(t)); const h = Math.floor(t/3600), m = Math.floor(t%3600/60), s = t%60;
  return (h ? h + ':' + String(m).padStart(2,'0') : m) + ':' + String(s).padStart(2,'0'); };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { status('브라우저 저장 공간이 꽉 찼어요. 백업 후 정리해 주세요.', true); } };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const ymd = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const today = () => ymd(new Date());
const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return ymd(new Date(y, m - 1, d + n)); };
const dayDiff = (a, b) => { const p = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }; return Math.round((p(b) - p(a)) / 864e5); };
const dayLabel = s => { const n = dayDiff(s, today()); if (n === 0) return '오늘'; if (n === 1) return '어제'; if (n === -1) return '내일';
  const [, m, d] = s.split('-').map(Number); return `${m}월 ${d}일`; };

/* ---------- 상태 ---------- */
let player = null, ready = false, vid = '', title = '';
let raw = [], lines = [], idx = -1;
let cur = null;          // 지금 연습 중인 문장 {vid,title,start,end,text}
let A = null, B = null, looping = false, count = 0, waiting = false, waitTimer = null, askRate = false;
let queue = null;        // 연속 연습 목록 (저장 문장 또는 복습)
const INTERVALS = [1, 2, 4, 7, 15, 30, 60];   // 단계별 다음 복습까지 날짜

let saved = load('sh_saved', []);
let exprs = load('sh_exprs', []);
let log = load('sh_log', {});
let recent = load('sh_recent', []);
saved.forEach(s => { s.box ??= 0; s.due ??= ymd(new Date(s.at || Date.now())); s.status ??= 'new'; s.hist ??= []; });

const RATES = [0.5, 0.6, 0.7, 0.75, 0.8, 0.9, 1, 1.25];
let rate = load('sh_rate', 1);
const opts = Object.assign({reps:'3', gap:'1', auto:true, blur:false, overlay:false}, load('sh_opts', {}));
$('reps').value = opts.reps; $('gap').value = opts.gap; $('auto').checked = opts.auto;
$('blur').checked = opts.blur; $('overlay').checked = opts.overlay;

function status(msg, keep) {
  $('status').textContent = msg || '';
  clearTimeout(status.t);
  if (msg && !keep) status.t = setTimeout(() => $('status').textContent = '', 3000);
}
if (location.protocol === 'file:') status('파일로 직접 열면 유튜브가 재생을 막을 수 있어요. 웹사이트 주소로 열어 주세요.', true);

const saveAll = () => { store('sh_saved', saved); store('sh_exprs', exprs); store('sh_log', log); };
const dayLog = d => (log[d] ??= {p: [], r: []});
const sameSeg = (a, b) => a && b && a.vid === b.vid && Math.abs(a.start - b.start) < 0.5;
const findSaved = c => saved.find(s => sameSeg(s, c));
const isAuto = c => !c || /^구간 \d/.test(c.text);

/* ---------- 유튜브 ---------- */
function parseId(u) {
  u = u.trim();
  if (/^[\w-]{11}$/.test(u)) return u;
  const m = u.match(/(?:youtu\.be\/|v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/);
  return m ? m[1] : '';
}
function parseStart(u) {
  const m = u.match(/[?&#]t=(\d+h)?(\d+m)?(\d+)s?/);
  return m ? (parseInt(m[1]||0)*3600 + parseInt(m[2]||0)*60 + parseInt(m[3]||0)) : 0;
}
let pendingOpen = null, onLoaded = null;
function openVideo(id, at, then) {
  if (!id) { status('유튜브 링크를 알아보지 못했어요'); return; }
  onLoaded = then || null;
  if (id !== vid) {
    vid = id; title = (recent.find(r => r.id === id) || {}).title || '';
    const data = load('sh_t_' + id, null);
    raw = data ? data.raw : []; $('merge').value = data ? data.merge : '0';
    rebuild();
  } else if (then && ready) { onLoaded = null; then(); return; }
  if (!window.YT || !YT.Player) { pendingOpen = [id, at, then]; status('유튜브 플레이어를 불러오는 중이에요...', true); return; }
  if (!player) {
    player = new YT.Player('player', {
      videoId: id, playerVars: {playsinline: 1, rel: 0, start: Math.floor(at || 0)},
      events: {
        onReady: () => { ready = true; player.setPlaybackRate(rate); gotVideo(); },
        onStateChange: e => {
          $('play').textContent = e.data === 1 ? '❚❚ 정지' : '▶ 재생';
          if (e.data === 1 || e.data === 5 || e.data === -1) { player.setPlaybackRate(rate); gotVideo(); }
        },
        onError: e => status([101, 150, 153].includes(e.data)
          ? '이 영상은 다른 사이트에서 재생이 막혀 있어요 (영상 주인이 설정)' : '영상을 재생하지 못했어요 (오류 ' + e.data + ')', true)
      }
    });
  } else {
    player.loadVideoById({videoId: id, startSeconds: at || 0});
  }
}
window.onYouTubeIframeAPIReady = () => {
  status('');
  if (pendingOpen) { const [i, a, t] = pendingOpen; pendingOpen = null; vid = ''; openVideo(i, a, t); }
};
function gotVideo() {
  const d = player.getVideoData && player.getVideoData();
  if (!d || d.video_id !== vid) return;
  if (d.title && title !== d.title) {
    title = d.title;
    recent = [{id: vid, title}, ...recent.filter(r => r.id !== vid)].slice(0, 15);
    store('sh_recent', recent); drawRecent();
    saved.forEach(s => { if (s.vid === vid && !s.title) s.title = title; });
  }
  if (onLoaded) { const f = onLoaded; onLoaded = null; f(); }
}
function drawRecent() {
  $('recent').innerHTML = '<option value="">최근 영상</option>' + recent.map(r => `<option value="${esc(r.id)}">${esc(r.title)}</option>`).join('');
}
$('urlForm').addEventListener('submit', e => { e.preventDefault(); const u = $('url').value; stopLoop(); openVideo(parseId(u), parseStart(u)); });
$('url').addEventListener('paste', () => setTimeout(() => { const u = $('url').value; if (parseId(u)) { stopLoop(); openVideo(parseId(u), parseStart(u)); } }, 0));
$('recent').addEventListener('change', e => { if (e.target.value) { stopLoop(); openVideo(e.target.value, 0); } e.target.value = ''; });

/* ---------- 자막 ---------- */
const toSec = s => s.replace(',', '.').split(':').reduce((a, p) => a * 60 + parseFloat(p), 0);
function parseTranscript(text) {
  text = text.replace(/\r/g, '');
  const out = [];
  if (text.includes('-->')) {
    for (const b of text.split(/\n\s*\n/)) {
      const ls = b.trim().split('\n'); const i = ls.findIndex(l => l.includes('-->'));
      if (i < 0) continue;
      const body = ls.slice(i + 1).join(' ').replace(/<[^>]+>/g, '').trim();
      if (body) out.push({start: toSec(ls[i].split('-->')[0].trim()), text: body});
    }
    return out.filter((c, i) => i === 0 || c.text !== out[i - 1].text);
  }
  const TS = /^\[?((?:\d{1,2}:)?\d{1,2}:\d{2})\]?$/;
  const INLINE = /^\[?((?:\d{1,2}:)?\d{1,2}:\d{2})\]?\s+(.+)$/;
  const DUR = /^(\d+\s*(시간|분|초|hours?|minutes?|seconds?),?\s*)+$/i;
  let c = null;
  for (let l of text.split('\n')) {
    l = l.trim();
    if (!l || l === '·' || DUR.test(l)) continue;
    let m;
    if ((m = l.match(TS))) { c = {start: toSec(m[1]), text: ''}; out.push(c); }
    else if ((m = l.match(INLINE))) { c = {start: toSec(m[1]), text: m[2]}; out.push(c); }
    else if (c) c.text = (c.text + ' ' + l).trim();
  }
  return out.filter(x => x.text);
}
function rebuild() {
  const min = +$('merge').value;
  const src = raw.slice().sort((a, b) => a.start - b.start);
  lines = [];
  for (let i = 0; i < src.length; i++) {
    const end = i + 1 < src.length ? src[i + 1].start : src[i].start + 5;
    const last = lines[lines.length - 1];
    if (min && last && last.end - last.start < min && !/[.?!]["')]?$/.test(last.text)) { last.text += ' ' + src[i].text; last.end = end; }
    else lines.push({start: src[i].start, end, text: src[i].text});
  }
  idx = -1;
  $('pasteBox').hidden = lines.length > 0;
  $('tools').hidden = lines.length === 0;
  drawLines();
}
const saveTranscript = () => { if (vid) store('sh_t_' + vid, {raw, merge: $('merge').value}); };
function useText(text) {
  if (!vid) { status('먼저 유튜브 링크를 열어 주세요'); return; }
  const r = parseTranscript(text);
  if (!r.length) { status('시간이 들어 있는 자막을 찾지 못했어요. 시간까지 함께 복사해 주세요.', true); return; }
  raw = r; saveTranscript(); rebuild(); status(`문장 ${lines.length}개를 만들었어요`);
}
$('build').addEventListener('click', () => useText($('paste').value));
$('file').addEventListener('change', async e => { const f = e.target.files[0]; if (f) useText(await f.text()); e.target.value = ''; });
$('autoSeg').addEventListener('click', () => {
  if (!ready) { status('먼저 영상을 열어 주세요'); return; }
  const d = player.getDuration(), n = +$('chunk').value;
  if (!d) { status('영상 길이를 아직 몰라요. 재생을 한 번 누른 뒤 다시 해 주세요.'); return; }
  raw = []; for (let t = 0; t < d; t += n) raw.push({start: t, text: `구간 ${raw.length + 1}`});
  saveTranscript(); rebuild();
});
$('merge').addEventListener('change', () => { saveTranscript(); rebuild(); });
$('editT').addEventListener('click', () => { $('pasteBox').hidden = false; $('paste').value = raw.map(r => fmt(r.start) + '\n' + r.text).join('\n'); });

/* ---------- 자막 목록 ---------- */
function drawLines() {
  $('lines').innerHTML = lines.map((l, i) => {
    const s = findSaved({vid, ...l});
    return `<div class="ln${i === idx ? ' now' : ''}" data-i="${i}">
      <span class="t">${fmt(l.start)}</span><span class="s">${esc(l.text)}</span>
      <span class="x"><button data-a="loop" title="이 문장 반복">⟲</button><button data-a="save" title="저장" class="${s ? 'saved' : ''}">${s ? '★' : '☆'}</button></span>
    </div>`; }).join('');
}
$('lines').addEventListener('click', e => {
  const row = e.target.closest('.ln'); if (!row) return;
  const i = +row.dataset.i, a = e.target.dataset.a;
  if (a === 'save') { toggleSave({vid, title, ...lines[i]}); return; }
  goLine(i, a === 'loop' || looping);
});

/* ---------- 지금 문장 ---------- */
function setCur(c) {
  cur = c;
  $('cur').textContent = c ? c.text : ''; $('cue').textContent = c ? c.text : '';
  drawRate(); drawAna();
}
function setIdx(i) {
  idx = i;
  document.querySelectorAll('#lines .ln.now').forEach(n => n.classList.remove('now'));
  const row = document.querySelector(`#lines .ln[data-i="${i}"]`);
  if (row) { row.classList.add('now'); const box = $('lines'); if (box.scrollHeight > box.clientHeight + 4) box.scrollTop = row.offsetTop - box.offsetTop - box.clientHeight / 3; }
  const l = lines[i];
  setCur(l ? {vid, title, ...l} : null);
}

/* ---------- 저장 · 평가 (간격 반복) ---------- */
function toggleSave(c) {
  if (!c || !c.vid) return;
  const hit = findSaved(c);
  if (hit) { saved = saved.filter(s => s !== hit); status('저장을 취소했어요'); }
  else { addSaved(c); status('저장했어요 ★ 오늘 복습 목록에 들어갔어요'); }
  saveAll(); refresh();
}
function addSaved(c) {
  const s = {id: uid(), vid: c.vid, title: c.title || title, start: c.start, end: c.end, text: c.text, note: '',
    at: Date.now(), box: 0, due: today(), status: 'new', hist: []};
  saved.unshift(s); return s;
}
function curRange() {
  if (cur) return cur;
  if (!ready) return null;
  const t = player.getCurrentTime();
  return A != null && B != null ? {vid, title, start: A, end: B, text: `구간 ${fmt(A)}–${fmt(B)}`} : {vid, title, start: Math.max(0, t - 4), end: t + 1, text: `구간 ${fmt(t - 4)}`};
}
$('star').addEventListener('click', () => toggleSave(curRange()));

function rateItem(r) {
  const c = curRange(); if (!c) return;
  let s = findSaved(c) || addSaved(c);
  const d = today();
  const last = s.hist[s.hist.length - 1];
  if (last && last.d === d && s.prev) { s.box = s.prev.box; }   // 같은 날 다시 평가하면 고쳐 쓰기
  else s.prev = {box: s.box};
  if (r === 'good') { s.box = Math.min(s.box + 1, INTERVALS.length); s.due = addDays(d, INTERVALS[s.box - 1]); }
  else if (r === 'hard') { s.box = Math.max(1, s.box); s.due = addDays(d, 1); }
  else { s.box = 0; s.due = addDays(d, 1); }
  s.status = s.box >= 3 ? 'mastered' : 'learning';
  if (last && last.d === d) last.r = r; else s.hist.push({d, r});
  const L = dayLog(d); L.r = L.r.filter(x => x.id !== s.id); L.r.push({id: s.id, r, text: s.text});
  saveAll();
  const msg = {good: `좋아요! ${dayLabel(s.due)} 다시 볼게요` + (s.status === 'mastered' ? ' · 완벽히 익힌 문장' : ''),
    hard: '내일 한 번 더 복습해요', again: '내일 복습 목록 맨 앞에 넣어 둘게요'}[r];
  status(msg); askRate = false;
  refresh();
  if (queue) nextInQueue();
}
$('rate').addEventListener('click', e => { if (e.target.dataset.r) rateItem(e.target.dataset.r); });
function drawRate() {
  const c = cur;
  $('rate').hidden = !c;
  $('rate').classList.toggle('ask', askRate);
  if (!c) return;
  const s = findSaved(c);
  const st = s ? {new: '새 문장', learning: '익히는 중', mastered: '완벽'}[s.status] : '';
  $('rateInfo').textContent = askRate ? '어땠어요? 평가하면 다음 문장으로 넘어가요' :
    s ? `${st} · 다음 복습 ${dayLabel(s.due)}` : '이 문장 따라 해 보니 어땠어요?';
}

/* ---------- 문장 분석 ---------- */
const TYPE = {sound: '소리', phrase: '표현', grammar: '문법', word: '단어'};
const exprKey = (type, k) => type + '|' + k.toLowerCase();
function drawAna() {
  const c = cur;
  if (!c || isAuto(c)) { $('ana').innerHTML = '<p class="help">자막 문장을 고르면 소리, 표현, 문법, 단어가 여기에 정리돼요.</p>'; return; }
  const r = window.ShadowAnalyze(c.text);
  const have = new Set(exprs.map(e => exprKey(e.type, e.k)));
  const sec = (key, items) => !items.length ? '' : `<h4>${TYPE[key]}</h4>` + items.map(it => {
    const k = exprKey(TYPE[key], it.k), on = have.has(k);
    const extra = key === 'word' ? ` · <a href="https://en.dict.naver.com/#/search?query=${encodeURIComponent(it.k)}" target="_blank" rel="noopener">사전</a>` : '';
    return `<div class="it"><span><b>${esc(it.k)}</b>${it.m ? ' — ' + esc(it.m) : ''}${extra}${it.hit && it.hit !== it.k ? `<small>문장 속: ${esc(it.hit)}</small>` : ''}</span>
      <button data-t="${esc(TYPE[key])}" data-k="${esc(it.k)}" data-m="${esc(it.m)}" class="${on ? 'saved' : ''}" title="표현장에 저장">${on ? '★' : '☆'}</button></div>`;
  }).join('');
  const body = sec('sound', r.sound) + sec('phrase', r.phrase) + sec('grammar', r.grammar) + sec('word', r.word);
  const prompt = `다음 영어 문장을 한국인 영어 학습자에게 설명해 줘. 자연스러운 해석, 문법 포인트, 구동사·표현, 어려운 단어 뜻, 발음(연음·축약·강세) 포인트, 비슷한 예문 2개를 정리해 줘.\n\n"${c.text}"`;
  $('ana').innerHTML = (body || '<p class="help">자동으로 찾은 포인트가 없어요. 아래에서 직접 추가하거나 Claude에게 물어보세요.</p>') + `
    <h4>직접 추가</h4>
    <div class="row"><input id="myK" placeholder="표현 (예: figure out)" style="flex:1 1 160px"><input id="myM" placeholder="뜻 / 메모" style="flex:1 1 160px">
      <select id="myT" aria-label="종류"><option>표현</option><option>단어</option><option>문법</option><option>소리</option></select><button id="myAdd">추가</button></div>
    <div class="row"><a href="https://claude.ai/new?q=${encodeURIComponent(prompt)}" target="_blank" rel="noopener">Claude에게 자세히 묻기 ↗</a>
      <button id="cpPrompt">질문 복사</button></div>`;
  $('cpPrompt').onclick = () => navigator.clipboard.writeText(prompt).then(() => status('복사했어요. Claude 채팅에 붙여 넣으세요'), () => status('복사하지 못했어요'));
  $('myAdd').onclick = () => { const k = $('myK').value.trim(); if (!k) return; addExpr($('myT').value, k, $('myM').value.trim()); };
}
function addExpr(type, k, m) {
  const c = cur || {};
  const key = exprKey(type, k);
  const hit = exprs.find(e => exprKey(e.type, e.k) === key);
  if (hit) { exprs = exprs.filter(e => e !== hit); status('표현장에서 뺐어요'); }
  else { exprs.unshift({id: uid(), type, k, m, ex: c.text || '', vid: c.vid, title: c.title, start: c.start, end: c.end, at: Date.now()}); status('표현장에 저장했어요 ★'); }
  saveAll(); drawAna(); drawExprs(); counts();
}
$('ana').addEventListener('click', e => { const b = e.target.closest('button[data-k]'); if (b) addExpr(b.dataset.t, b.dataset.k, b.dataset.m); });

/* ---------- 연습 동작 ---------- */
function goLine(i, loop) {
  if (!ready || !lines.length) return;
  i = Math.max(0, Math.min(lines.length - 1, i));
  queue = null; cancelWait(); askRate = false;
  setIdx(i);
  if (loop) { A = lines[i].start; B = lines[i].end; count = 0; setLoop(true); }
  player.seekTo(lines[i].start, true); player.playVideo();
}
function playItem(s) {
  cancelWait(); askRate = false;
  const go = () => {
    A = s.start; B = s.end; count = 0; setLoop(true);
    const i = lines.findIndex(l => Math.abs(l.start - s.start) < 0.5);
    if (i >= 0) setIdx(i); else setCur({vid: s.vid, title: s.title, start: s.start, end: s.end, text: s.text});
    player.seekTo(s.start, true); player.playVideo();
  };
  if (s.vid !== vid || !ready) openVideo(s.vid, s.start, go); else go();
}
function startQueue(list, label) {
  if (!list.length) { status('연습할 문장이 없어요'); return; }
  queue = list.slice(); queue.pos = 0; queue.label = label;
  status(`${label} ${queue.length}개를 차례로 연습해요`, true);
  playItem(queue[0]);
}
function nextInQueue() {
  if (!queue) return;
  queue.pos++;
  if (queue.pos >= queue.length) { const l = queue.label; queue = null; setLoop(false); player.pauseVideo(); status(`${l}을 다 했어요! 수고했어요`, true); return; }
  const q = queue; playItem(q[q.pos]); queue = q;
}
function setLoop(on) {
  looping = on; $('loop').textContent = on ? '반복 켬' : '반복 끔'; $('loop').classList.toggle('on', on);
  $('ab').textContent = A != null && B != null ? `구간: ${fmt(A)} – ${fmt(B)}` : '구간: 없음';
  if (!on) cancelWait();
}
function stopLoop() { A = B = null; queue = null; askRate = false; setLoop(false); }
function cancelWait() { if (waitTimer) clearInterval(waitTimer); waitTimer = null; waiting = false; }

$('play').addEventListener('click', () => { if (!ready) return; cancelWait(); player.getPlayerState() === 1 ? player.pauseVideo() : player.playVideo(); });
$('prev').addEventListener('click', () => goLine(idx < 0 ? 0 : idx - 1, looping));
$('next').addEventListener('click', () => goLine(idx + 1, looping));
$('loop').addEventListener('click', () => {
  if (looping) { setLoop(false); return; }
  if (!ready) return;
  if (A == null || B == null) {
    const t = player.getCurrentTime();
    let i = lines.findIndex(l => t >= l.start && t < l.end);
    if (i < 0 && idx >= 0) i = idx;
    if (i >= 0) { A = lines[i].start; B = lines[i].end; setIdx(i); }
    else { A = Math.max(0, t - 5); B = t; setCur({vid, title, start: A, end: B, text: `구간 ${fmt(A)}–${fmt(B)}`}); }
  }
  count = 0; setLoop(true); player.seekTo(A, true); player.playVideo();
});
$('setA').addEventListener('click', () => { if (!ready) return; A = player.getCurrentTime(); if (B != null && B <= A) B = null; setLoop(looping); status('A 지점 ' + fmt(A)); });
$('setB').addEventListener('click', () => {
  if (!ready) return; const t = player.getCurrentTime();
  if (A == null || t <= A) { status('먼저 A 지점을 찍어 주세요'); return; }
  B = t; count = 0; setLoop(true);
  const i = lines.findIndex(l => Math.abs(l.start - A) < 0.5 && Math.abs(l.end - B) < 0.5);
  if (i < 0) setCur({vid, title, start: A, end: B, text: lines.filter(l => l.end > A && l.start < B).map(l => l.text).join(' ') || `구간 ${fmt(A)}–${fmt(B)}`});
  player.seekTo(A, true);
});
$('back').addEventListener('click', () => ready && player.seekTo(player.getCurrentTime() - 2, true));
$('fwd').addEventListener('click', () => ready && player.seekTo(player.getCurrentTime() + 2, true));
$('tape').addEventListener('click', e => { if (!ready) return; const r = e.currentTarget.getBoundingClientRect(); player.seekTo((e.clientX - r.left) / r.width * player.getDuration(), true); });

function drawSpeed() { $('speed').innerHTML = '<label>속도</label>' + RATES.map(r => `<button data-r="${r}" class="${r === rate ? 'on' : ''}">${r}x</button>`).join(''); }
function setRate(r) { rate = r; store('sh_rate', r); if (ready) player.setPlaybackRate(r); drawSpeed(); status('속도 ' + r + 'x'); }
$('speed').addEventListener('click', e => { if (e.target.dataset.r) setRate(+e.target.dataset.r); });
['reps', 'gap', 'auto', 'blur', 'overlay'].forEach(k => $(k).addEventListener('change', () => {
  opts[k] = $(k).type === 'checkbox' ? $(k).checked : $(k).value; store('sh_opts', opts); applyView();
}));
function applyView() { document.body.classList.toggle('hide-text', opts.blur); $('cue').style.display = opts.overlay ? 'block' : 'none'; }

function logPractice(c) {
  if (!c || !c.vid) return;
  const L = dayLog(today());
  if (!L.p.some(p => sameSeg(p, c))) { L.p.push({vid: c.vid, title: c.title || title, start: c.start, end: c.end, text: c.text}); store('sh_log', log); if (!$('paneL').hidden) drawLog(); }
}
function segDone() {
  count++;
  if (count === 1) logPractice(cur);
  const reps = +opts.reps;
  if (reps && count >= reps) {
    count = 0;
    if (queue) { player.pauseVideo(); waiting = true; askRate = true; drawRate(); status('어땠어요? 평가하면 다음 문장으로 넘어가요 (1·2·3)', true); return; }
    if (opts.auto && idx >= 0 && idx < lines.length - 1 && Math.abs(lines[idx].start - A) < 0.5) {
      setIdx(idx + 1); A = lines[idx].start; B = lines[idx].end; setLoop(true); pauseThen(A); return;
    }
    setLoop(false); player.pauseVideo(); status(`${reps}번 반복했어요. 아래에서 평가해 보세요`); return;
  }
  pauseThen(A);
}
function pauseThen(to) {
  const g = +opts.gap;
  if (!g) { player.seekTo(to, true); return; }
  let left = Math.max(1, Math.ceil((B - A) * g / rate));
  player.pauseVideo(); waiting = true;
  $('status').textContent = `따라 말해 보세요 ${left}`;
  waitTimer = setInterval(() => {
    left--;
    if (left > 0) { $('status').textContent = `따라 말해 보세요 ${left}`; return; }
    cancelWait(); $('status').textContent = ''; player.seekTo(to, true); player.playVideo();
  }, 1000);
}
const tick = setInterval(() => {
  if (!ready || !player.getCurrentTime) return;
  const t = player.getCurrentTime(), d = player.getDuration() || 1;
  $('time').textContent = `${fmt(t)} / ${fmt(d)}` + (looping ? ` · ${count + 1}${+opts.reps ? '/' + opts.reps : ''}회` : '');
  $('head').style.left = (t / d * 100) + '%';
  if (A != null && B != null) { $('seg').style.left = (A / d * 100) + '%'; $('seg').style.width = ((B - A) / d * 100) + '%'; }
  else $('seg').style.width = '0';
  if (looping && !waiting && A != null && B != null && player.getPlayerState() === 1) {
    if (t >= B - 0.05) segDone();
    else if (t < A - 1 || t > B + 2) player.seekTo(A, true);
  }
  if (!looping && lines.length && player.getPlayerState() === 1) {
    const i = lines.findIndex(l => t >= l.start && t < l.end);
    if (i >= 0 && i !== idx) setIdx(i);
  }
}, 100);

/* ---------- 탭 내용 ---------- */
const badge = s => `<span class="badge b-${s.status}">${{new: '새 문장', learning: '익히는 중', mastered: '완벽'}[s.status]}</span>`;
const dueList = () => saved.filter(s => s.due <= today()).sort((a, b) => a.due.localeCompare(b.due) || a.box - b.box);

function drawReview() {
  const due = dueList(), t = today();
  const carried = due.filter(s => s.due < t).length;
  const tmr = saved.filter(s => s.due === addDays(t, 1)).length;
  $('revHead').innerHTML = `<p><b>오늘 복습할 문장 ${due.length}개</b>${carried ? ` · 지난날에서 넘어온 문장 ${carried}개 포함` : ''}<br><span class="help">내일 예정 ${tmr}개 · "다시 할래요"나 "헷갈려요"를 누른 문장은 내일 다시 나와요.</span></p>`;
  $('revStart').hidden = !due.length;
  $('review').innerHTML = due.length ? due.map(s => itemRow(s, true)).join('') :
    `<p class="help">${saved.length ? '오늘 복습은 끝! 🎉 새 문장을 저장하면 여기에 들어와요.' : '자막에서 ☆로 문장을 저장하면, 날짜에 맞춰 여기서 복습하게 돼요.'}</p>`;
}
function itemRow(s, rev) {
  const late = dayDiff(s.due, today());
  return `<div class="ln" data-id="${esc(s.id)}">
    <span class="t">${fmt(s.start)}</span>
    <span>${badge(s)}<span class="s">${esc(s.text)}</span>
      <small>${esc(s.title || s.vid)}${rev && late > 0 ? ` · ${late}일 밀림` : ''}${!rev ? ` · 다음 복습 ${dayLabel(s.due)}` : ''}</small>
      ${rev ? '' : `<textarea data-a="note" placeholder="메모 (뜻, 발음 포인트 등)">${esc(s.note || '')}</textarea>`}</span>
    <span class="x"><button data-a="play" title="그 부분 재생">▶</button>${rev ? '' : '<button data-a="del" title="삭제">✕</button>'}</span>
  </div>`;
}
function drawSaved() {
  const q = $('q').value.trim().toLowerCase(), f = $('fS').value;
  const list = saved.filter(s => (!f || s.status === f) && (!q || (s.text + ' ' + (s.note || '') + ' ' + (s.title || '')).toLowerCase().includes(q)));
  $('saved').innerHTML = list.length ? list.map(s => itemRow(s, false)).join('') :
    `<p class="help">${q || f ? '조건에 맞는 문장이 없어요' : '자막 옆 ☆ 또는 S 키로 문장을 저장하면 여기에 모여요. 누르면 영상의 그 부분이 바로 재생돼요.'}</p>`;
}
function onItemClick(e) {
  const row = e.target.closest('.ln'); if (!row || e.target.tagName === 'TEXTAREA') return;
  const s = saved.find(x => x.id === row.dataset.id); if (!s) return;
  if (e.target.dataset.a === 'del') { saved = saved.filter(x => x !== s); saveAll(); refresh(); return; }
  queue = null; playItem(s);
}
$('saved').addEventListener('click', onItemClick);
$('review').addEventListener('click', onItemClick);
$('saved').addEventListener('input', e => {
  if (e.target.dataset.a !== 'note') return;
  const s = saved.find(x => x.id === e.target.closest('.ln').dataset.id);
  if (s) { s.note = e.target.value; store('sh_saved', saved); }
});
$('q').addEventListener('input', drawSaved); $('fS').addEventListener('change', drawSaved);
$('playAll').addEventListener('click', () => {
  const f = $('fS').value; startQueue(saved.filter(s => !f || s.status === f).slice().reverse(), '저장 문장');
});
$('revStart').addEventListener('click', () => startQueue(dueList(), '오늘 복습'));
$('duePill').addEventListener('click', () => { tab('R'); startQueue(dueList(), '오늘 복습'); });

function drawExprs() {
  const q = $('qE').value.trim().toLowerCase(), f = $('fE').value;
  const list = exprs.filter(e => (!f || e.type === f) && (!q || (e.k + ' ' + e.m + ' ' + e.ex).toLowerCase().includes(q)));
  $('exprs').innerHTML = list.length ? list.map(e => `<div class="ln" data-id="${esc(e.id)}">
      <span class="t">${esc(e.type)}</span>
      <span><b>${esc(e.k)}</b><input data-a="m" value="${esc(e.m)}" placeholder="뜻 / 메모를 적어 두세요" aria-label="뜻">
        ${e.ex ? `<small>예문: ${esc(e.ex)}</small>` : ''}</span>
      <span class="x">${e.vid ? '<button data-a="play" title="예문 재생">▶</button>' : ''}<button data-a="del" title="삭제">✕</button></span>
    </div>`).join('') : `<p class="help">${q || f ? '조건에 맞는 표현이 없어요' : '문장 분석에서 ☆를 누르면 구동사, 문법, 단어가 여기에 모여요.'}</p>`;
}
$('exprs').addEventListener('click', e => {
  const row = e.target.closest('.ln'); if (!row) return;
  const x = exprs.find(v => v.id === row.dataset.id); if (!x) return;
  if (e.target.dataset.a === 'del') { exprs = exprs.filter(v => v !== x); saveAll(); drawExprs(); drawAna(); counts(); }
  else if (e.target.dataset.a === 'play') { queue = null; playItem({vid: x.vid, title: x.title, start: x.start, end: x.end, text: x.ex}); }
});
$('exprs').addEventListener('input', e => {
  if (e.target.dataset.a !== 'm') return;
  const x = exprs.find(v => v.id === e.target.closest('.ln').dataset.id); if (x) { x.m = e.target.value; store('sh_exprs', exprs); }
});
$('qE').addEventListener('input', drawExprs); $('fE').addEventListener('change', drawExprs);

function streak() {
  let n = 0, d = today();
  const active = s => log[s] && (log[s].p.length || log[s].r.length);
  if (!active(d)) d = addDays(d, -1);
  while (active(d)) { n++; d = addDays(d, -1); }
  return n;
}
function drawLog() {
  const t = today(), L = log[t] || {p: [], r: []};
  const cnt = r => L.r.filter(x => x.r === r).length;
  const stat = (n, label) => `<div class="stat"><b>${n}</b><span>${label}</span></div>`;
  $('stats').innerHTML = stat(L.p.length, '오늘 연습한 문장') + stat(cnt('good'), '오늘 완벽') + stat(cnt('hard') + cnt('again'), '내일 다시 볼 문장') +
    stat(saved.filter(s => s.due === addDays(t, 1)).length, '내일 복습 예정') + stat(streak() + '일', '연속 학습') +
    stat(saved.filter(s => s.status === 'mastered').length, '완벽히 익힌 문장');
  const days = Object.keys(log).filter(d => log[d].p.length || log[d].r.length).sort().reverse().slice(0, 30);
  const R = {good: ['완벽', 'b-mastered'], hard: ['헷갈림', 'b-learning'], again: ['다시', 'b-again']};
  $('days').innerHTML = days.length ? days.map((d, i) => {
    const D = log[d];
    const rated = D.r.map(x => `<li><span class="badge ${R[x.r][1]}">${R[x.r][0]}</span>${esc(x.text)}</li>`).join('');
    const prac = D.p.map((p, j) => `<li><button data-d="${d}" data-j="${j}" title="재생" style="min-height:32px;padding:0 8px">▶</button> ${esc(p.text)} <span class="meta">${esc(p.title || '')} · ${fmt(p.start)}</span></li>`).join('');
    return `<details class="day"${i === 0 ? ' open' : ''}><summary>${dayLabel(d)} · 연습 ${D.p.length} · 평가 ${D.r.length} (완벽 ${D.r.filter(x => x.r === 'good').length})</summary>
      ${rated ? `<b>평가한 문장</b><ul>${rated}</ul>` : ''}${prac ? `<b>연습한 문장</b><ul style="list-style:none;padding-left:0">${prac}</ul>` : ''}</details>`;
  }).join('') : '<p class="help">문장을 반복 연습하거나 평가하면 날짜별로 기록이 쌓여요.</p>';
}
$('days').addEventListener('click', e => {
  const b = e.target.closest('button[data-d]'); if (!b) return;
  const p = log[b.dataset.d].p[+b.dataset.j]; if (p) { queue = null; playItem(p); }
});

function counts() {
  const due = dueList().length;
  $('cR').textContent = due ? `(${due})` : ''; $('cS').textContent = saved.length ? `(${saved.length})` : ''; $('cE').textContent = exprs.length ? `(${exprs.length})` : '';
  $('duePill').hidden = !due; $('duePill').textContent = `오늘 복습 ${due}`;
}
function refresh() { counts(); drawLines(); drawSaved(); drawReview(); drawRate(); if (!$('paneL').hidden) drawLog(); }

/* ---------- 탭 ---------- */
function tab(k) {
  for (const p of ['T', 'R', 'S', 'E', 'L']) $('pane' + p).hidden = p !== k;
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === k));
  if (k === 'L') drawLog(); if (k === 'R') drawReview(); if (k === 'E') drawExprs();
}
document.querySelector('.tabs').addEventListener('click', e => { const b = e.target.closest('button[data-tab]'); if (b) tab(b.dataset.tab); });

/* ---------- 녹음 ---------- */
let rec = null, chunks = [];
$('rec').addEventListener('click', async () => {
  if (rec && rec.state === 'recording') { rec.stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({audio: true});
    rec = new MediaRecorder(stream); chunks = [];
    rec.ondataavailable = e => chunks.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      const a = $('myVoice'); a.src = URL.createObjectURL(new Blob(chunks, {type: rec.mimeType})); a.hidden = false;
      $('rec').textContent = '● 다시 녹음'; $('rec').classList.remove('on');
    };
    rec.start(); $('rec').textContent = '■ 녹음 멈추기'; $('rec').classList.add('on');
  } catch { status('마이크를 쓸 수 없어요. 브라우저에서 마이크를 허용해 주세요.', true); }
});

/* ---------- 백업 ---------- */
$('exp').addEventListener('click', () => {
  const trans = {}; recent.forEach(r => { const t = load('sh_t_' + r.id, null); if (t) trans[r.id] = t; });
  const blob = new Blob([JSON.stringify({v: 2, saved, exprs, log, recent, trans})], {type: 'application/json'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `shadowing-backup-${today()}.json`; a.click();
});
$('imp').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    const merge = (mine, theirs) => { const have = new Set(mine.map(x => x.id)); return [...mine, ...(theirs || []).filter(x => x && x.id && !have.has(x.id))]; };
    saved = merge(saved, d.saved); exprs = merge(exprs, d.exprs);
    saved.forEach(s => { s.box ??= 0; s.due ??= today(); s.status ??= 'new'; s.hist ??= []; });
    for (const [day, L] of Object.entries(d.log || {})) { const M = dayLog(day); M.p = [...M.p, ...L.p.filter(p => !M.p.some(q => sameSeg(p, q)))]; M.r = [...M.r, ...L.r.filter(r => !M.r.some(q => q.id === r.id))]; }
    for (const [id, t] of Object.entries(d.trans || {})) if (!localStorage.getItem('sh_t_' + id)) store('sh_t_' + id, t);
    (d.recent || []).forEach(r => { if (!recent.some(x => x.id === r.id)) recent.push(r); });
    store('sh_recent', recent); saveAll(); drawRecent(); refresh(); drawExprs(); drawLog(); status('백업을 불러왔어요');
  } catch { status('백업 파일을 읽지 못했어요'); }
  e.target.value = '';
});

/* ---------- 단축키 ---------- */
document.addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key;
  if (k === ' ') { e.preventDefault(); $('play').click(); }
  else if (k === 'ArrowLeft') { e.preventDefault(); lines.length ? $('prev').click() : $('back').click(); }
  else if (k === 'ArrowRight') { e.preventDefault(); lines.length ? $('next').click() : $('fwd').click(); }
  else if (k === 'r' || k === 'R') $('loop').click();
  else if (k === 's' || k === 'S') $('star').click();
  else if (k === '[') $('setA').click();
  else if (k === ']') $('setB').click();
  else if (k === '1' || k === '2' || k === '3') { if (cur) rateItem(['good', 'hard', 'again'][+k - 1]); }
  else if (k === ',' || k === '.') { const i = RATES.indexOf(rate) + (k === '.' ? 1 : -1); if (RATES[i]) setRate(RATES[i]); }
});

drawSpeed(); drawRecent(); applyView(); refresh(); drawExprs();
if (matchMedia('(max-width:900px)').matches) $('anaBox').open = false;
}
