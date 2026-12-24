// 3N company - 셋이서 로블록스 맵 공동작업 사이트 (Cloudflare Workers 버전)
// 카드 없이 무료 배포용. 데이터는 Cloudflare KV 바인딩 DB에 JSON 하나로 저장한다.
//
// 주의(동시성 한계): 상태 전체를 JSON 하나로 읽고-고치고-쓰는 단순 구조라,
// 두 사람이 정확히 같은 순간에 저장하면 나중 저장이 앞 저장을 덮을 수 있다.
// KV는 전 세계로 퍼지는 데 시간이 걸려(최종 일관성), 다른 사람 화면에
// 변경이 몇 초~최대 1분 늦게 보일 수 있다. 셋이 쓰는 용도로는 충분하지만
// 많은 사람이 동시에 쓰는 서비스에는 맞지 않는다.

const HTML = "<!DOCTYPE html>\n<html lang=\"ko\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<title>3N company</title>\n<style>\n  *{box-sizing:border-box} body{margin:0;font-family:-apple-system,\"Malgun Gothic\",sans-serif;background:#f4f6fb;color:#1c2333}\n  header{background:#232946;color:#fff;padding:16px 20px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between}\n  header h1{margin:0;font-size:24px;letter-spacing:.5px}\n  header .sub{opacity:.8;font-size:13px}\n  .wrap{max-width:1100px;margin:0 auto;padding:16px}\n  .card{background:#fff;border-radius:14px;padding:16px;margin-bottom:14px;box-shadow:0 1px 4px rgba(0,0,0,.08)}\n  input,textarea,select{width:100%;padding:10px;border:1px solid #ccd;border-radius:9px;font-size:15px;margin:4px 0 10px;font-family:inherit}\n  textarea{min-height:70px;resize:vertical}\n  button{background:#4f6df5;color:#fff;border:0;border-radius:9px;padding:9px 15px;font-size:14px;cursor:pointer}\n  button:hover{background:#3d5be0} button.ghost{background:#e8ecf7;color:#334} button.danger{background:#fde8e8;color:#b33}\n  button.small{padding:5px 10px;font-size:13px}\n  .tabs{display:flex;gap:8px;margin:14px 0;flex-wrap:wrap}\n  .tabs button{background:#e8ecf7;color:#334} .tabs button.on{background:#232946;color:#fff}\n  .badge{display:inline-block;padding:2px 9px;border-radius:20px;font-size:12px;background:#e8ecf7}\n  .badge.채택{background:#d9f5e0;color:#176b33}.badge.보류{background:#fdeeda;color:#9a5b00}\n  .meta{font-size:13px;color:#778} .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}\n  .board{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;align-items:start}\n  .col{background:#eef1f9;border-radius:12px;padding:10px;min-height:120px}\n  .col h3{margin:2px 0 10px;font-size:15px}\n  .task{background:#fff;border-radius:10px;padding:10px;margin-bottom:9px;box-shadow:0 1px 3px rgba(0,0,0,.08)}\n  .task b{display:block;margin-bottom:4px}\n  .prompt{background:#f6f7fb;border:1px dashed #bbc;border-radius:8px;padding:8px;font-size:13px;white-space:pre-wrap;word-break:break-word;margin:7px 0}\n  .bar{height:14px;background:#e3e8f5;border-radius:8px;overflow:hidden}\n  .bar>div{height:100%;background:#43b581;transition:width .4s}\n  #gate{max-width:420px;margin:8vh auto;padding:16px}\n  .hidden{display:none} .toast{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#232946;color:#fff;padding:11px 18px;border-radius:24px;font-size:14px;opacity:0;transition:opacity .3s;pointer-events:none;z-index:9}\n  @media(max-width:820px){.board{grid-template-columns:1fr 1fr}}\n  @media(max-width:520px){.board{grid-template-columns:1fr}}\n</style>\n</head>\n<body>\n\n<div id=\"gate\">\n  <div class=\"card\">\n    <h1 style=\"margin:0 0 4px\">3N company</h1>\n    <p class=\"meta\">셋이서 로블록스 맵 만드는 우리 작업실이에요.</p>\n    <label>내 이름</label>\n    <input id=\"g-name\" placeholder=\"예: 공지호\">\n    <label>입장 코드</label>\n    <input id=\"g-code\" placeholder=\"셋만 아는 코드\" type=\"password\">\n    <button style=\"width:100%\" onclick=\"enter()\">들어가기</button>\n    <p id=\"g-err\" style=\"color:#c33;font-size:14px\"></p>\n  </div>\n</div>\n\n<div id=\"app\" class=\"hidden\">\n  <header>\n    <div><h1>3N company</h1><div class=\"sub\">로블록스 맵 공동작업 · AI에게 시켜서 만드는 우리 팀</div></div>\n    <div class=\"row\"><span id=\"who\"></span><button class=\"ghost small\" onclick=\"logout()\">나가기</button></div>\n  </header>\n  <div class=\"wrap\">\n    <div class=\"card\">\n      <div class=\"row\" style=\"justify-content:space-between\"><b>전체 진행률</b><span id=\"prog-text\" class=\"meta\"></span></div>\n      <div class=\"bar\" style=\"margin-top:8px\"><div id=\"prog\" style=\"width:0%\"></div></div>\n    </div>\n\n    <div class=\"tabs\">\n      <button id=\"tab-ideas\" class=\"on\" onclick=\"show('ideas')\">💡 아이디어</button>\n      <button id=\"tab-board\" onclick=\"show('board')\">📌 작업보드</button>\n      <button id=\"tab-templates\" onclick=\"show('templates')\">📋 AI 지시문 양식</button>\n    </div>\n\n    <section id=\"sec-ideas\">\n      <div class=\"card\">\n        <b>새 아이디어 올리기</b>\n        <input id=\"i-title\" placeholder=\"아이디어 제목 (예: 땅굴 3층에 용암 구역 추가)\">\n        <textarea id=\"i-desc\" placeholder=\"자세한 설명 (어떻게 재밌어지는지 적어주세요)\"></textarea>\n        <button onclick=\"addIdea()\">아이디어 올리기</button>\n      </div>\n      <div id=\"idea-list\"></div>\n    </section>\n\n    <section id=\"sec-board\" class=\"hidden\">\n      <div class=\"card\">\n        <b>새 작업 추가</b>\n        <input id=\"t-title\" placeholder=\"다음에 만들 것 (예: 화석알 부화 이펙트 만들기)\">\n        <textarea id=\"t-prompt\" placeholder=\"AI(클로드)에게 시킬 지시문을 여기 적어두세요. 복사 버튼으로 바로 붙여넣을 수 있어요.\"></textarea>\n        <button onclick=\"addTask()\">작업 추가</button>\n      </div>\n      <div class=\"board\" id=\"board\"></div>\n    </section>\n\n    <section id=\"sec-templates\" class=\"hidden\">\n      <p class=\"meta\">양식을 복사해서 빈칸만 채워 클로드에게 붙여넣으세요.</p>\n      <div id=\"template-list\"></div>\n      <div class=\"card\">\n        <b>우리 팀 양식 저장</b>\n        <input id=\"tpl-title\" placeholder=\"양식 이름\">\n        <textarea id=\"tpl-body\" placeholder=\"양식 내용\"></textarea>\n        <button onclick=\"addTemplate()\">양식 저장</button>\n      </div>\n    </section>\n  </div>\n</div>\n<div class=\"toast\" id=\"toast\"></div>\n\n<script>\nlet me = localStorage.getItem('3n-name') || '';\nlet code = localStorage.getItem('3n-code') || '';\nlet state = { ideas: [], tasks: [], templates: [] };\nconst STATUSES = ['아이디어','다음 작업','제작 중','검수','완료'];\nconst BUILTIN = [\n {title:'맵 구역 만들기', body:'로블록스 스튜디오에서 [구역 이름] 구역을 만들어줘.\\n- 분위기: [예: 어두운 땅굴, 횃불 조명]\\n- 크기: [예: 가로 60, 세로 60 스터드]\\n- 꼭 들어갈 것: [예: 입구, 보물상자, 함정]\\n- 플레이어가 어디서 들어와 어디로 나가는지 동선도 같이 정해줘.\\n초보자도 따라 할 수 있게 순서대로 알려줘.'},\n {title:'에셋(모델) 만들기', body:'로블록스 게임에 쓸 [모델 이름] 모델을 만들어줘.\\n- 생김새: [예: 둥글고 부드러운 곡선, 블록 느낌 없이]\\n- 색: [예: 금색 + 보라색 빛]\\n- 크기: 캐릭터 키의 [예: 2배]\\n- 빛나거나 움직이는 효과가 있으면 같이 넣어줘.'},\n {title:'스크립트 짜기', body:'로블록스 Luau 스크립트를 짜줘.\\n- 하고 싶은 것: [예: 알을 클릭하면 부화 연출이 나오고 공룡이 나타남]\\n- 어디에 넣는지: [예: ServerScriptService / 알 모델 안]\\n- 초보자용으로, 코드에 한국어 주석을 달아줘.\\n- 안 될 때 확인할 점도 같이 알려줘.'},\n {title:'UI(화면 버튼) 만들기', body:'로블록스 게임 화면 UI를 만들어줘.\\n- 필요한 화면: [예: 상점 창, 인벤토리]\\n- 버튼: [예: 닫기, 구매, 장착]\\n- 폰에서도 잘 보이게 크기를 맞춰줘.\\n- 버튼을 누르면 무슨 일이 일어나는지 스크립트까지 같이 줘.'},\n {title:'버그 고치기', body:'로블록스 게임에서 버그가 생겼어. 고쳐줘.\\n- 무슨 일이 일어나는지: [예: 부화 후 캐릭터가 안 움직임]\\n- 언제부터: [예: 새 스크립트를 넣은 뒤부터]\\n- 오류 메시지(Output 창): [그대로 붙여넣기]\\n- 관련 코드: [붙여넣기]\\n원인과 고친 코드를 초보자도 이해하게 설명해줘.'},\n {title:'재미 점검하기', body:'우리 로블록스 게임이 재미있는지 점검해줘.\\n- 게임 설명: [예: 땅굴을 파서 화석을 캐고 알을 부화시키는 수집 게임]\\n- 지금 고민: [예: 초반이 지루한 것 같음]\\n- 플레이어가 계속 하고 싶게 만드는 방법 5가지를, 만들기 쉬운 순서로 알려줘.'}\n];\nconst $ = id => document.getElementById(id);\nconst esc = s => String(s??'').replace(/[&<>\"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'}[c]));\nfunction toast(msg){ const t=$('toast'); t.textContent=msg; t.style.opacity=1; setTimeout(()=>t.style.opacity=0,1800); }\nasync function api(path, method='GET', body){\n  const r = await fetch(path,{method,headers:{'Content-Type':'application/json','x-room-code':code},body:body?JSON.stringify(body):undefined});\n  const data = await r.json().catch(()=>({}));\n  if(!r.ok) throw new Error(data.error||'오류가 났어요');\n  return data;\n}\nasync function enter(){\n  me = $('g-name').value.trim(); code = $('g-code').value.trim();\n  if(!me) return $('g-err').textContent='이름을 적어주세요';\n  try{\n    await api('/api/login','POST',{code,name:me});\n    localStorage.setItem('3n-name',me); localStorage.setItem('3n-code',code);\n    start();\n  }catch(e){ $('g-err').textContent=e.message; }\n}\nfunction logout(){ localStorage.removeItem('3n-code'); location.reload(); }\nasync function start(){\n  $('gate').classList.add('hidden'); $('app').classList.remove('hidden');\n  $('who').textContent = me + ' 님';\n  await refresh();\n  setInterval(()=>refresh(true), 5000);\n}\nasync function refresh(quiet){\n  try{ state = await api('/api/state'); render(); }\n  catch(e){ if(!quiet) toast(e.message); }\n}\nfunction show(tab){\n  for(const t of ['ideas','board','templates']){\n    $('sec-'+t).classList.toggle('hidden', t!==tab);\n    $('tab-'+t).classList.toggle('on', t===tab);\n  }\n}\nfunction render(){\n  const done = state.tasks.filter(t=>t.status==='완료').length;\n  const pct = state.tasks.length ? Math.round(done/state.tasks.length*100) : 0;\n  $('prog').style.width = pct+'%';\n  $('prog-text').textContent = `작업 ${state.tasks.length}개 중 ${done}개 완료 (${pct}%)`;\n\n  $('idea-list').innerHTML = state.ideas.length ? state.ideas.map(i=>`\n    <div class=\"card\">\n      <div class=\"row\" style=\"justify-content:space-between\">\n        <b>${esc(i.title)}</b><span class=\"badge ${esc(i.status)}\">${esc(i.status)}</span>\n      </div>\n      ${i.desc?`<p style=\"margin:8px 0\">${esc(i.desc)}</p>`:''}\n      <div class=\"meta\">${esc(i.author)} 님 제안 · ${esc(i.created)}</div>\n      <div class=\"row\" style=\"margin-top:10px\">\n        <button class=\"small ${i.voters.includes(me)?'':'ghost'}\" onclick=\"vote(${i.id})\">👍 좋아요 ${i.voters.length}</button>\n        <span class=\"meta\">${i.voters.map(esc).join(', ')}</span>\n      </div>\n      <div class=\"row\" style=\"margin-top:8px\">\n        <button class=\"small ghost\" onclick=\"ideaStatus(${i.id},'채택')\">채택</button>\n        <button class=\"small ghost\" onclick=\"ideaStatus(${i.id},'보류')\">보류</button>\n        <button class=\"small ghost\" onclick=\"ideaStatus(${i.id},'검토중')\">검토중</button>\n        <button class=\"small\" onclick=\"ideaToTask(${i.id})\">작업보드에 넣기</button>\n        <button class=\"small danger\" onclick=\"delIdea(${i.id})\">삭제</button>\n      </div>\n    </div>`).join('') : '<div class=\"card meta\">아직 아이디어가 없어요. 첫 아이디어를 올려보세요.</div>';\n\n  $('board').innerHTML = STATUSES.map(st=>`\n    <div class=\"col\"><h3>${st} (${state.tasks.filter(t=>t.status===st).length})</h3>\n    ${state.tasks.filter(t=>t.status===st).map(t=>`\n      <div class=\"task\">\n        <b>${esc(t.title)}</b>\n        ${t.desc?`<div style=\"font-size:14px\">${esc(t.desc)}</div>`:''}\n        <div class=\"meta\">${esc(t.author)} 님 제안</div>\n        ${t.prompt?`<div class=\"prompt\">${esc(t.prompt)}</div>\n        <button class=\"small\" onclick=\"copyText(${JSON.stringify(t.prompt).replace(/\"/g,'&quot;')})\">지시문 복사</button>`:''}\n        <div class=\"row\" style=\"margin-top:8px\">\n          <select onchange=\"moveTask(${t.id},this.value)\" style=\"width:auto;margin:0;padding:5px\">\n            ${STATUSES.map(x=>`<option ${x===t.status?'selected':''}>${x}</option>`).join('')}\n          </select>\n          <button class=\"small ghost\" onclick=\"editPrompt(${t.id})\">지시문 쓰기</button>\n          <button class=\"small danger\" onclick=\"delTask(${t.id})\">삭제</button>\n        </div>\n      </div>`).join('')}\n    </div>`).join('');\n\n  const all = [...BUILTIN.map(b=>({...b,builtin:true})), ...state.templates];\n  $('template-list').innerHTML = all.map((t,idx)=>`\n    <div class=\"card\">\n      <b>${esc(t.title)}</b> ${t.builtin?'':'<span class=\"meta\">· '+esc(t.author)+' 님 저장</span>'}\n      <div class=\"prompt\">${esc(t.body)}</div>\n      <div class=\"row\">\n        <button class=\"small\" onclick=\"copyText(${JSON.stringify(t.body).replace(/\"/g,'&quot;')})\">복사하기</button>\n        <button class=\"small ghost\" onclick=\"templateToTask(${idx})\">작업 카드로 만들기</button>\n        ${t.builtin?'':`<button class=\"small danger\" onclick=\"delTemplate(${t.id})\">삭제</button>`}\n      </div>\n    </div>`).join('');\n  window._templates = all;\n}\nasync function copyText(text){\n  try{ await navigator.clipboard.writeText(text); toast('복사했어요. 클로드에게 붙여넣으세요'); }\n  catch{ prompt('아래 내용을 복사하세요', text); }\n}\nasync function act(fn){ try{ state = await fn(); render(); }catch(e){ toast(e.message); } }\nfunction addIdea(){ const title=$('i-title').value.trim(); if(!title) return toast('제목을 적어주세요');\n  act(async()=>{ const r=await api('/api/ideas','POST',{title,desc:$('i-desc').value,author:me});\n    $('i-title').value='';$('i-desc').value=''; toast('아이디어를 올렸어요'); return r; }); }\nfunction vote(id){ act(()=>api(`/api/ideas/${id}/vote`,'POST',{name:me})); }\nfunction ideaStatus(id,status){ act(()=>api(`/api/ideas/${id}/status`,'POST',{status})); }\nfunction ideaToTask(id){ act(async()=>{ const r=await api(`/api/ideas/${id}/to-task`,'POST',{}); toast('작업보드에 넣었어요'); show('board'); return r; }); }\nfunction delIdea(id){ if(confirm('이 아이디어를 삭제할까요?')) act(()=>api(`/api/ideas/${id}`,'DELETE')); }\nfunction addTask(){ const title=$('t-title').value.trim(); if(!title) return toast('제목을 적어주세요');\n  act(async()=>{ const r=await api('/api/tasks','POST',{title,prompt:$('t-prompt').value,author:me,status:'다음 작업'});\n    $('t-title').value='';$('t-prompt').value=''; toast('작업을 추가했어요'); return r; }); }\nfunction moveTask(id,status){ act(()=>api(`/api/tasks/${id}`,'PATCH',{status})); }\nfunction editPrompt(id){ const t=state.tasks.find(x=>x.id===id);\n  const p=prompt('AI에게 시킬 지시문을 적어주세요', t.prompt||'');\n  if(p!==null) act(()=>api(`/api/tasks/${id}`,'PATCH',{prompt:p})); }\nfunction delTask(id){ if(confirm('이 작업을 삭제할까요?')) act(()=>api(`/api/tasks/${id}`,'DELETE')); }\nfunction addTemplate(){ const title=$('tpl-title').value.trim(); if(!title) return toast('양식 이름을 적어주세요');\n  act(async()=>{ const r=await api('/api/templates','POST',{title,body:$('tpl-body').value,author:me});\n    $('tpl-title').value='';$('tpl-body').value=''; toast('양식을 저장했어요'); return r; }); }\nfunction delTemplate(id){ if(confirm('이 양식을 삭제할까요?')) act(()=>api(`/api/templates/${id}`,'DELETE')); }\nfunction templateToTask(idx){ const t=window._templates[idx];\n  act(async()=>{ const r=await api('/api/tasks','POST',{title:t.title,prompt:t.body,author:me,status:'다음 작업'});\n    toast('작업 카드를 만들었어요'); show('board'); return r; }); }\n\nif(me && code){ $('g-name').value=me; $('g-code').value=code; enter(); }\n</script>\n</body>\n</html>\n";

const TASK_STATUSES = ['아이디어', '다음 작업', '제작 중', '검수', '완료'];
const IDEA_STATUSES = ['검토중', '채택', '보류'];
const KV_KEY = 'state';

const s = (v, max = 2000) => String(v ?? '').slice(0, max).trim();
const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');

function json(code, obj) {
  return new Response(JSON.stringify(obj), {
    status: code,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

async function loadState(env) {
  const raw = await env.DB.get(KV_KEY);
  if (!raw) return { seq: 0, ideas: [], tasks: [], templates: [], votes: [] };
  try {
    const st = JSON.parse(raw);
    return {
      seq: st.seq || 0,
      ideas: st.ideas || [],
      tasks: st.tasks || [],
      templates: st.templates || [],
      votes: st.votes || [],
    };
  } catch {
    return { seq: 0, ideas: [], tasks: [], templates: [], votes: [] };
  }
}

async function saveState(env, st) {
  await env.DB.put(KV_KEY, JSON.stringify(st));
}

// 화면에 보낼 형태: 아이디어마다 voters(이름 목록)를 붙인다
function view(st) {
  const ideas = [...st.ideas].sort((a, b) => b.id - a.id).map((i) => ({
    ...i,
    voters: st.votes.filter((v) => v.idea_id === i.id).map((v) => v.name),
  }));
  const tasks = [...st.tasks].sort((a, b) => b.id - a.id);
  const templates = [...st.templates].sort((a, b) => b.id - a.id);
  return { ideas, tasks, templates };
}

async function handleApi(request, env, url) {
  const p = url.pathname;
  const method = request.method;

  let body = {};
  if (method !== 'GET') {
    try { body = await request.json(); } catch { body = {}; }
  }

  // 입장 코드 확인 (로그인 포함 모든 API)
  const roomCode = env.ROOM_CODE || '3n1234';
  const code = request.headers.get('x-room-code') || body.code || '';
  if (code !== roomCode) return json(401, { error: '입장 코드가 맞지 않아요' });

  if (p === '/api/login' && method === 'POST') return json(200, { ok: true });

  const st = await loadState(env);
  const nextId = () => ++st.seq;
  let m;

  if (p === '/api/state' && method === 'GET') return json(200, view(st));

  // ---- 아이디어 ----
  if (p === '/api/ideas' && method === 'POST') {
    if (!s(body.title)) return json(400, { error: '제목을 적어주세요' });
    st.ideas.push({
      id: nextId(), title: s(body.title, 200), desc: s(body.desc),
      author: s(body.author, 50), status: '검토중', created: now(),
    });
    await saveState(env, st);
    return json(200, view(st));
  }
  if ((m = p.match(/^\/api\/ideas\/(\d+)\/vote$/)) && method === 'POST') {
    const name = s(body.name, 50);
    if (!name) return json(400, { error: '이름이 필요해요' });
    const id = Number(m[1]);
    const idx = st.votes.findIndex((v) => v.idea_id === id && v.name === name);
    if (idx >= 0) st.votes.splice(idx, 1);
    else st.votes.push({ idea_id: id, name });
    await saveState(env, st);
    return json(200, view(st));
  }
  if ((m = p.match(/^\/api\/ideas\/(\d+)\/status$/)) && method === 'POST') {
    if (!IDEA_STATUSES.includes(body.status)) return json(400, { error: '잘못된 상태' });
    const idea = st.ideas.find((i) => i.id === Number(m[1]));
    if (idea) idea.status = body.status;
    await saveState(env, st);
    return json(200, view(st));
  }
  if ((m = p.match(/^\/api\/ideas\/(\d+)\/to-task$/)) && method === 'POST') {
    const idea = st.ideas.find((i) => i.id === Number(m[1]));
    if (!idea) return json(404, { error: '아이디어가 없어요' });
    idea.status = '채택';
    st.tasks.push({
      id: nextId(), title: idea.title, desc: idea.desc, prompt: '',
      author: idea.author, status: '다음 작업', created: now(), updated: now(),
    });
    await saveState(env, st);
    return json(200, view(st));
  }
  if ((m = p.match(/^\/api\/ideas\/(\d+)$/)) && method === 'DELETE') {
    const id = Number(m[1]);
    st.votes = st.votes.filter((v) => v.idea_id !== id);
    st.ideas = st.ideas.filter((i) => i.id !== id);
    await saveState(env, st);
    return json(200, view(st));
  }

  // ---- 작업보드 ----
  if (p === '/api/tasks' && method === 'POST') {
    if (!s(body.title)) return json(400, { error: '제목을 적어주세요' });
    st.tasks.push({
      id: nextId(), title: s(body.title, 200), desc: s(body.desc),
      prompt: s(body.prompt, 5000), author: s(body.author, 50),
      status: TASK_STATUSES.includes(body.status) ? body.status : '다음 작업',
      created: now(), updated: now(),
    });
    await saveState(env, st);
    return json(200, view(st));
  }
  if ((m = p.match(/^\/api\/tasks\/(\d+)$/)) && method === 'PATCH') {
    const t = st.tasks.find((x) => x.id === Number(m[1]));
    if (!t) return json(404, { error: '작업이 없어요' });
    if (body.title !== undefined) t.title = s(body.title, 200);
    if (body.desc !== undefined) t.desc = s(body.desc);
    if (body.prompt !== undefined) t.prompt = s(body.prompt, 5000);
    if (TASK_STATUSES.includes(body.status)) t.status = body.status;
    t.updated = now();
    await saveState(env, st);
    return json(200, view(st));
  }
  if ((m = p.match(/^\/api\/tasks\/(\d+)$/)) && method === 'DELETE') {
    st.tasks = st.tasks.filter((x) => x.id !== Number(m[1]));
    await saveState(env, st);
    return json(200, view(st));
  }

  // ---- 지시문 양식 ----
  if (p === '/api/templates' && method === 'POST') {
    if (!s(body.title)) return json(400, { error: '제목을 적어주세요' });
    st.templates.push({
      id: nextId(), title: s(body.title, 200),
      body: s(body.body, 5000), author: s(body.author, 50),
    });
    await saveState(env, st);
    return json(200, view(st));
  }
  if ((m = p.match(/^\/api\/templates\/(\d+)$/)) && method === 'DELETE') {
    st.templates = st.templates.filter((x) => x.id !== Number(m[1]));
    await saveState(env, st);
    return json(200, view(st));
  }

  return json(404, { error: '없는 주소예요' });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith('/api/')) return await handleApi(request, env, url);
      // 그 외 모든 주소는 화면(HTML)을 보여준다
      return new Response(HTML, {
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    } catch (e) {
      console.error(e);
      return json(500, { error: '서버 오류가 났어요' });
    }
  },
};
