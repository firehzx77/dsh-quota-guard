import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';

export const name = 'dsh-quota-guard';
export const inject = ['webServer'];

export function apply(ctx, config = {}) {
  const workspace = config.workspace || process.cwd();
  const threshold = Number(config.threshold ?? 15);
  const quotaFile = path.join(workspace, 'state', 'quota.json');
  const script = path.join(workspace, 'scripts', 'quota-check.ps1');

  function readQuota() {
    try { return JSON.parse(fs.readFileSync(quotaFile, 'utf8')); }
    catch { return { checkedAt: null, rows: [] }; }
  }

  function statusPayload() {
    const q = readQuota();
    const rows = (q.rows || []).map((r) => {
      const low = r.remaining !== null && r.remaining !== undefined && Number(r.remaining) <= threshold;
      const dead = r.status === 'quota-dead';
      return { ...r, alert: low || dead };
    });
    return { checkedAt: q.checkedAt || null, threshold, rows };
  }

  function sendJson(res, code, obj) {
    const body = JSON.stringify(obj, null, 2);
    res.statusCode = code;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(body);
  }

  function pageHtml() {
    return [
      '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width,initial-scale=1">',
      '<title>额度哨兵 · DSH</title>',
      '<style>',
      ':root{color-scheme:dark}body{margin:0;background:#0f1512;color:#e6efe8;font:14px/1.6 -apple-system,"Segoe UI","Microsoft YaHei",sans-serif}',
      '.wrap{max-width:1040px;margin:0 auto;padding:32px 24px}header{display:flex;align-items:baseline;gap:12px;margin-bottom:8px}',
      'h1{font-size:22px;margin:0}.muted{color:#8fa398;font-size:12.5px}',
      '.bar{display:flex;gap:10px;align-items:center;margin:18px 0}',
      'button{background:#18A303;color:#fff;border:0;border-radius:8px;padding:8px 16px;font-size:13px;cursor:pointer}',
      'button:disabled{opacity:.5;cursor:wait}',
      'table{width:100%;border-collapse:collapse;background:#141d18;border:1px solid #24322a;border-radius:12px;overflow:hidden}',
      'th,td{padding:11px 14px;text-align:left;border-bottom:1px solid #1e2b23;font-size:13px}',
      'th{background:#18241d;color:#9fb4a6;font-weight:600}',
      'tr:last-child td{border-bottom:0}',
      '.alert td{background:#2a1515}.alert td:first-child{box-shadow:inset 3px 0 0 #e05252}',
      '.badge{display:inline-block;padding:1px 8px;border-radius:999px;font-size:11.5px;background:#24322a}',
      '.badge.dead{background:#4a1d1d;color:#ffb4b4}.badge.ok{background:#173322;color:#9fe38c}',
      '.low{color:#ff8f8f;font-weight:700}.ok{color:#9fe38c}',
      'footer{margin-top:18px;color:#7c8f83;font-size:12px}',
      '</style></head><body><div class="wrap">',
      '<header><h1>额度哨兵</h1><span class="muted" id="ts">读取中…</span></header>',
      '<div class="muted">低于阈值标红；Cursor 额度耗尽会直接拦截派车（需确认降级）。</div>',
      '<div class="bar"><button id="check">立即检查</button><span class="muted" id="msg"></span></div>',
      '<table><thead><tr><th>引擎</th><th>分组</th><th>窗口</th><th>剩余</th><th>状态</th></tr></thead><tbody id="rows"></tbody></table>',
      '<footer>数据源：state/quota.json · 每 30 秒自动刷新 · 阈值 <span id="th"></span>%</footer>',
      '<script>',
      'async function load(){',
      '  const r = await fetch("/quota-guard/status",{cache:"no-store"});',
      '  const d = await r.json();',
      '  document.getElementById("ts").textContent = d.checkedAt ? ("更新于 "+new Date(d.checkedAt).toLocaleString()) : "尚未检查";',
      '  document.getElementById("th").textContent = d.threshold;',
      '  const tb = document.getElementById("rows"); tb.innerHTML="";',
      '  (d.rows||[]).forEach(function(x){',
      '    const tr=document.createElement("tr"); if(x.alert) tr.className="alert";',
      '    const rem=(x.remaining===null||x.remaining===undefined)?"—":(x.remaining+"%");',
      '    const remCls=(x.remaining!==null&&x.remaining<=d.threshold)?"low":"ok";',
      '    const badge=(x.status==="quota-dead")?"<span class=badge dead>已用尽</span>":("<span class=badge ok>"+x.status+"</span>");',
      '    tr.innerHTML="<td>"+x.engine+"</td><td>"+x.group+"</td><td>"+x.window+"</td><td class="+remCls+">"+rem+"</td><td>"+badge+"</td>";',
      '    tb.appendChild(tr);',
      '  });',
      '}',
      'document.getElementById("check").onclick=async function(){',
      '  const b=this; b.disabled=true; document.getElementById("msg").textContent="检查中（约 10-30 秒）…";',
      '  try{ await fetch("/quota-guard/check",{method:"POST"}); await load(); document.getElementById("msg").textContent="已更新"; }',
      '  catch(e){ document.getElementById("msg").textContent="检查失败："+e; }',
      '  finally{ b.disabled=false; }',
      '};',
      'load(); setInterval(load, 30000);',
      '</script></div></body></html>'
    ].join('');
  }

  ctx.inject(['webServer', 'connection'], (scope) => {
    scope.effect(() => scope.webServer.register({
      kind: 'exact', path: '/quota-guard/status',
      handler(req, res) { sendJson(res, 200, statusPayload()); }
    }));
    scope.effect(() => scope.webServer.register({
      kind: 'exact', path: '/quota-guard',
      handler(req, res) { res.statusCode = 200; res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(pageHtml()); }
    }));
    scope.effect(() => scope.webServer.register({
      kind: 'exact', path: '/quota-guard/check',
      handler(req, res) {
        if (req.method !== 'POST') { sendJson(res, 405, { ok: false, error: 'POST only' }); return; }
        const child = execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, '-Json'], { cwd: workspace, timeout: 60000 }, (err, stdout) => {
          if (err) { sendJson(res, 500, { ok: false, error: String(err.message || err) }); return; }
          try { sendJson(res, 200, { ok: true, data: JSON.parse(stdout) }); }
          catch { sendJson(res, 200, { ok: true, raw: String(stdout).slice(0, 4000) }); }
        });
        child.on('error', (e) => { try { sendJson(res, 500, { ok: false, error: String(e) }); } catch {} });
      }
    }));
  });
}
