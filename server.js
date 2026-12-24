// 3N company - 셋이서 로블록스 맵 공동작업 사이트
// 의존성 없음: Node.js 내장 http + 내장 SQLite(node:sqlite)만 사용
const http = require('http');
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const PORT = process.env.PORT || 3000;
const ROOM_CODE = process.env.ROOM_CODE || '3n1234';
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data.db');

const db = new DatabaseSync(DB_PATH);
db.exec(`
CREATE TABLE IF NOT EXISTS ideas(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL, desc TEXT DEFAULT '', author TEXT DEFAULT '',
  status TEXT DEFAULT '검토중', created TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS votes(
  idea_id INTEGER NOT NULL, name TEXT NOT NULL,
  PRIMARY KEY(idea_id, name)
);
CREATE TABLE IF NOT EXISTS tasks(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL, desc TEXT DEFAULT '', prompt TEXT DEFAULT '',
  author TEXT DEFAULT '', status TEXT DEFAULT '다음 작업',
  created TEXT DEFAULT (datetime('now','localtime')),
  updated TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS templates(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL, body TEXT DEFAULT '', author TEXT DEFAULT ''
);
`);

const TASK_STATUSES = ['아이디어', '다음 작업', '제작 중', '검수', '완료'];
const IDEA_STATUSES = ['검토중', '채택', '보류'];

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 1e6) req.destroy(); });
    req.on('end', () => {
      try { resolve(JSON.parse(data || '{}')); } catch { resolve({}); }
    });
  });
}
const s = (v, max = 2000) => String(v ?? '').slice(0, max).trim();

function state() {
  const ideas = db.prepare('SELECT * FROM ideas ORDER BY id DESC').all();
  const votes = db.prepare('SELECT * FROM votes').all();
  for (const i of ideas) i.voters = votes.filter(v => v.idea_id === i.id).map(v => v.name);
  const tasks = db.prepare('SELECT * FROM tasks ORDER BY id DESC').all();
  const templates = db.prepare('SELECT * FROM templates ORDER BY id DESC').all();
  return { ideas, tasks, templates };
}

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  // 정적 파일
  if (req.method === 'GET' && !p.startsWith('/api/')) {
    const file = p === '/' ? 'index.html' : p.slice(1);
    const full = path.join(__dirname, 'public', file);
    if (!full.startsWith(path.join(__dirname, 'public')) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.writeHead(404); return res.end('not found');
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream' });
    return fs.createReadStream(full).pipe(res);
  }

  // 입장 코드 확인 (로그인 포함 모든 API)
  if (p.startsWith('/api/')) {
    const body = req.method === 'GET' ? {} : await readBody(req);
    const code = req.headers['x-room-code'] || body.code || '';
    if (code !== ROOM_CODE) return sendJson(res, 401, { error: '입장 코드가 맞지 않아요' });

    try {
      if (p === '/api/login' && req.method === 'POST') return sendJson(res, 200, { ok: true });
      if (p === '/api/state' && req.method === 'GET') return sendJson(res, 200, state());

      let m;
      if (p === '/api/ideas' && req.method === 'POST') {
        if (!s(body.title)) return sendJson(res, 400, { error: '제목을 적어주세요' });
        db.prepare('INSERT INTO ideas(title,desc,author) VALUES(?,?,?)')
          .run(s(body.title, 200), s(body.desc), s(body.author, 50));
        return sendJson(res, 200, state());
      }
      if ((m = p.match(/^\/api\/ideas\/(\d+)\/vote$/)) && req.method === 'POST') {
        const name = s(body.name, 50);
        if (!name) return sendJson(res, 400, { error: '이름이 필요해요' });
        const exists = db.prepare('SELECT 1 FROM votes WHERE idea_id=? AND name=?').get(m[1], name);
        if (exists) db.prepare('DELETE FROM votes WHERE idea_id=? AND name=?').run(m[1], name);
        else db.prepare('INSERT INTO votes(idea_id,name) VALUES(?,?)').run(m[1], name);
        return sendJson(res, 200, state());
      }
      if ((m = p.match(/^\/api\/ideas\/(\d+)\/status$/)) && req.method === 'POST') {
        if (!IDEA_STATUSES.includes(body.status)) return sendJson(res, 400, { error: '잘못된 상태' });
        db.prepare('UPDATE ideas SET status=? WHERE id=?').run(body.status, m[1]);
        return sendJson(res, 200, state());
      }
      if ((m = p.match(/^\/api\/ideas\/(\d+)\/to-task$/)) && req.method === 'POST') {
        const idea = db.prepare('SELECT * FROM ideas WHERE id=?').get(m[1]);
        if (!idea) return sendJson(res, 404, { error: '아이디어가 없어요' });
        db.prepare("UPDATE ideas SET status='채택' WHERE id=?").run(m[1]);
        db.prepare('INSERT INTO tasks(title,desc,author,status) VALUES(?,?,?,?)')
          .run(idea.title, idea.desc, idea.author, '다음 작업');
        return sendJson(res, 200, state());
      }
      if ((m = p.match(/^\/api\/ideas\/(\d+)$/)) && req.method === 'DELETE') {
        db.prepare('DELETE FROM votes WHERE idea_id=?').run(m[1]);
        db.prepare('DELETE FROM ideas WHERE id=?').run(m[1]);
        return sendJson(res, 200, state());
      }

      if (p === '/api/tasks' && req.method === 'POST') {
        if (!s(body.title)) return sendJson(res, 400, { error: '제목을 적어주세요' });
        const status = TASK_STATUSES.includes(body.status) ? body.status : '다음 작업';
        db.prepare('INSERT INTO tasks(title,desc,prompt,author,status) VALUES(?,?,?,?,?)')
          .run(s(body.title, 200), s(body.desc), s(body.prompt, 5000), s(body.author, 50), status);
        return sendJson(res, 200, state());
      }
      if ((m = p.match(/^\/api\/tasks\/(\d+)$/)) && req.method === 'PATCH') {
        const t = db.prepare('SELECT * FROM tasks WHERE id=?').get(m[1]);
        if (!t) return sendJson(res, 404, { error: '작업이 없어요' });
        const title = body.title !== undefined ? s(body.title, 200) : t.title;
        const desc = body.desc !== undefined ? s(body.desc) : t.desc;
        const prompt = body.prompt !== undefined ? s(body.prompt, 5000) : t.prompt;
        const status = TASK_STATUSES.includes(body.status) ? body.status : t.status;
        db.prepare("UPDATE tasks SET title=?,desc=?,prompt=?,status=?,updated=datetime('now','localtime') WHERE id=?")
          .run(title, desc, prompt, status, m[1]);
        return sendJson(res, 200, state());
      }
      if ((m = p.match(/^\/api\/tasks\/(\d+)$/)) && req.method === 'DELETE') {
        db.prepare('DELETE FROM tasks WHERE id=?').run(m[1]);
        return sendJson(res, 200, state());
      }

      if (p === '/api/templates' && req.method === 'POST') {
        if (!s(body.title)) return sendJson(res, 400, { error: '제목을 적어주세요' });
        db.prepare('INSERT INTO templates(title,body,author) VALUES(?,?,?)')
          .run(s(body.title, 200), s(body.body, 5000), s(body.author, 50));
        return sendJson(res, 200, state());
      }
      if ((m = p.match(/^\/api\/templates\/(\d+)$/)) && req.method === 'DELETE') {
        db.prepare('DELETE FROM templates WHERE id=?').run(m[1]);
        return sendJson(res, 200, state());
      }

      return sendJson(res, 404, { error: '없는 주소예요' });
    } catch (e) {
      console.error(e);
      return sendJson(res, 500, { error: '서버 오류가 났어요' });
    }
  }
});

server.listen(PORT, () => console.log(`3N company 서버 실행 중: http://localhost:${PORT}`));
