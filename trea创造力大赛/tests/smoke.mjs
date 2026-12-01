// 《这一班》冒烟测试
// 运行：node tests/smoke.mjs
// 第一部分：静态检查（体积、外部引用、隐私字段、关键结构）。
// 第二部分：Edge 无头 CDP 交互测试，真实走完「选岗位 → 执行 → 记异常 → 交接 → 接手」闭环。
// 完整验收仍以 docs/03-development-guide.md 第十节的手工测试矩阵为准。

import { readFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const htmlPath = join(root, "index.html");
const pageUrl = "file:///" + htmlPath.replace(/\\/g, "/");
const html = readFileSync(htmlPath, "utf8");

let failed = 0;
function check(name, ok, detail) {
  console.log((ok ? "PASS" : "FAIL") + "  " + name + (ok || detail === undefined ? "" : "  -> " + detail));
  if (!ok) failed++;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- 第一部分：静态检查 ----------
const sizeKB = Buffer.byteLength(html, "utf8") / 1024;
check("单文件体积 ≤ 250KB（实际 " + sizeKB.toFixed(1) + "KB）", sizeKB <= 250);
check("无外部 src/href 引用", !/(?:src|href)\s*=\s*["']https?:\/\//i.test(html));
// xmlns 是 SVG 命名空间标识符，不会发起网络请求，检查前剔除
const urlScan = html.replace(/xmlns="http:\/\/www\.w3\.org\/[0-9a-z/]+"/gi, "");
check("无外部 URL 字符串", !/https?:\/\//i.test(urlScan));
check("不使用 XHR / WebSocket / sendBeacon",
  !/XMLHttpRequest|WebSocket|sendBeacon/i.test(html));
check("fetch 只允许调用同源 /api 接口", !/fetch\(\s*["'`]https?:/i.test(html));
for (const key of [
  "TEMPLATES", "ISSUE_DEFS", "INITIAL_STATE", "storage", "reducer",
  "this-shift:v1", "this-shift:settings:v1",
  "入口引导", "分类核对", "暂存交接",
  "让下一班", "接住这一班", "以现场负责人核定为准",
  "下一班先做", "我接手这一班", "未结事项"
]) {
  check("包含 " + key, html.includes(key));
}
// 剔除免责声明文案后检查隐私字段
const stripped = html.replace(/不填写姓名、电话或证件信息|不上传、不收集个人信息|不收集姓名、电话或证件信息/g, "");
check("无姓名/电话/证件等隐私字段",
  !/(姓名|电话|手机号|身份证|证件号|health|phone|idcard)/i.test(stripped));

// ---------- 第二部分：Edge 无头 CDP 交互测试 ----------
const edgeCandidates = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe"
];
const edge = edgeCandidates.find((p) => existsSync(p));
if (!edge) {
  console.log("SKIP  未找到 Edge，跳过无头交互测试");
} else {
  await runHeadlessTests(edge);
}

await runApiTests();

if (failed) {
  console.log("\n" + failed + " 项检查未通过");
  process.exit(1);
}
console.log("\n全部冒烟检查通过");
process.exit(0);

// ---------- 无头交互测试主流程 ----------
async function runHeadlessTests(edgePath) {
  const profile = mkdtempSync(join(tmpdir(), "this-shift-edge-"));
  const proc = spawn(edgePath, [
    "--headless=new", "--disable-gpu", "--no-first-run",
    "--remote-debugging-port=0",
    "--user-data-dir=" + profile,
    "about:blank"
  ], { stdio: ["ignore", "ignore", "pipe"] });

  try {
    const port = await getDebugPort(proc);
    const wsUrl = await findPageTarget(port);
    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => {
      ws.onopen = res;
      ws.onerror = () => rej(new Error("WebSocket 连接失败"));
    });
    const cdp = makeCDP(ws);
    await cdp.send("Runtime.enable");
    await cdp.send("Page.enable");

    const consoleErrors = [];
    cdp.on((msg) => {
      if (msg.method === "Runtime.exceptionThrown") {
        consoleErrors.push(msg.params.exceptionDetails?.exception?.description
          || msg.params.exceptionDetails?.text || "unknown exception");
      }
      if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
        consoleErrors.push(msg.params.args.map(String).join(" "));
      }
    });

    await navigate(cdp, pageUrl);
    const evalPage = (expr) => evalExpr(cdp, expr);
    const click = async (sel) => { await evalPage(clickExpr(sel)); await sleep(120); };

    // 1. 首页渲染
    let v = await evalPage("document.querySelectorAll('.station-card').length");
    check("首页渲染三个岗位卡片", v === 3, "实际 " + v);
    v = await evalPage("document.getElementById('home-title').textContent.includes('接住这一班')");
    check("首页主标语可见", v === true);

    // 2. 选择入口岗位
    await click('[data-station="entry"]');
    v = await evalPage("document.body.dataset.view");
    check("选择岗位后进入执行页", v === "run", "实际 " + v);
    v = await evalPage("document.getElementById('step-title').textContent");
    check("第一步为「站到指定入口」", v === "站到指定入口", "实际 " + v);
    v = await evalPage("document.getElementById('step-counter').textContent.includes('第 1 / 4 步')");
    check("步骤计数为第 1 / 4 步", v === true);

    // 3. 步骤前进
    await click('[data-action="next-step"]');
    v = await evalPage("document.getElementById('step-counter').textContent.includes('第 2 / 4 步')");
    check("完成后进入第 2 步", v === true);

    // 4. 刷新续办
    await navigate(cdp, pageUrl);
    v = await evalPage("document.body.dataset.view");
    check("刷新后仍停留在执行页", v === "run", "实际 " + v);
    v = await evalPage("document.getElementById('step-counter').textContent.includes('第 2 / 4 步')");
    check("刷新后回到第 2 步", v === true);

    // 5. 记录未结事项
    await click('[data-action="open-issues"]');
    v = await evalPage("document.getElementById('dlg-issues').open");
    check("未结事项弹窗打开", v === true);
    await click('.issue-opt[data-code="uncertain_item"]');
    v = await evalPage("document.querySelector('.issue-opt[data-code=\"uncertain_item\"]').getAttribute('aria-pressed')");
    check("可选中异常类型", v === "true");
    await click('[data-action="save-issues"]');
    v = await evalPage("JSON.parse(localStorage.getItem('this-shift:v1')).issues.filter(i => !i.resolvedAt).length");
    check("异常已写入 localStorage", v === 1, "实际 " + v);
    v = await evalPage("!document.getElementById('dlg-issues').open");
    check("保存后弹窗关闭", v === true);

    // 6. 提前结束并生成交接卡
    await click('[data-action="end-shift"]');
    v = await evalPage("document.body.dataset.view");
    check("结束后进入交接卡页", v === "handoff", "实际 " + v);
    v = await evalPage("document.getElementById('ho-issues').textContent.includes('物品类别不确定')");
    check("交接卡列出未结异常", v === true);
    v = await evalPage("document.getElementById('ho-next').textContent.includes('不要自行处理')");
    check("交接卡包含下一班先做", v === true);
    v = await evalPage("document.getElementById('ho-progress').textContent.includes('本班完成 1 / 4 步')");
    check("交接卡显示本班进度", v === true);

    // 7. 接手交接
    await click('[data-action="accept-handoff"]');
    v = await evalPage("document.body.dataset.view");
    check("接手后回到执行页", v === "run", "实际 " + v);
    v = await evalPage("document.getElementById('step-counter').textContent.includes('第 1 / 4 步')");
    check("接手后从第 1 步重新开始", v === true);
    v = await evalPage("document.getElementById('btn-issue').textContent.includes('（1）')");
    check("接手后旧异常保留", v === true);

    // 8. 导航闭环：执行页 → 首页 → 继续当前班次
    await click('[data-action="go-home"]');
    v = await evalPage("document.body.dataset.view");
    check("执行页可返回首页", v === "home", "实际 " + v);
    await click('[data-action="continue-shift"]');
    v = await evalPage("document.body.dataset.view");
    check("首页可继续当前班次", v === "run", "实际 " + v);

    // 9. blocker 优先级与异常去重
    await click('[data-action="open-issues"]');
    await click('.issue-opt[data-code="unsafe_item"]');
    await click('[data-action="save-issues"]');
    await click('[data-action="end-shift"]');
    v = await evalPage("document.getElementById('ho-first').textContent.includes('危险或不明物品')");
    check("blocker 异常优先于 warning 出现在「下一班先做」", v === true);
    v = await evalPage("document.querySelector('#ho-issues li .t').textContent.includes('危险或不明物品')");
    check("交接卡异常列表按 blocker 排序", v === true);
    await click('[data-action="open-issues"]');
    v = await evalPage("document.querySelector('.issue-opt[data-code=\"unsafe_item\"]').disabled === true");
    check("同一异常不可重复添加", v === true);
    v = await evalPage("JSON.parse(localStorage.getItem('this-shift:v1')).issues.filter(function(i){ return i.code === 'unsafe_item' && !i.resolvedAt; }).length");
    check("localStorage 中同类异常只有一条", v === 1, "实际 " + v);
    await click('[data-action="close-issues"]');

    // 10. localStorage 损坏时安全回退
    await evalPage("localStorage.setItem('this-shift:v1', '{broken-json')");
    await navigate(cdp, pageUrl);
    v = await evalPage("document.querySelectorAll('.station-card').length");
    check("数据损坏后仍渲染首页", v === 3, "实际 " + v);
    v = await evalPage("localStorage.getItem('this-shift:v1')");
    check("数据损坏后清除无效记录", v === null, "实际 " + v);

    // 11. localStorage 仅存预期键名（设置键在用户修改设置后才会出现）
    v = await evalPage("Object.keys(localStorage).filter(function(k){ return k.indexOf('this-shift:') !== 0; }).join(',')");
    check("localStorage 仅含 this-shift 前缀的键", v === "", "实际 " + v);

    // 9. 无运行时错误
    check("无运行时异常与控制台错误", consoleErrors.length === 0, consoleErrors.join(" | "));
  } finally {
    try { proc.kill(); } catch (e) { /* 忽略 */ }
    await sleep(200);
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch (e) { /* 忽略 */ }
  }
}

// ---------- 第三部分：后端 API ----------
async function runApiTests() {
  const port = 3900 + Math.floor(Math.random() * 300);
  const shiftsPath = join(root, "server", "data", "shifts.json");
  const proc = spawn(process.execPath, [join(root, "server", "index.mjs")], {
    cwd: root,
    // 显式清空模型凭据，保证 503 分支可稳定复现
    env: Object.assign({}, process.env, { PORT: String(port), LLM_API_KEY: "" }),
    stdio: ["ignore", "ignore", "pipe"]
  });

  try {
    let ready = false;
    for (let i = 0; i < 50; i++) {
      try {
        const res = await fetch("http://127.0.0.1:" + port + "/api/healthz");
        if (res.ok) { ready = true; break; }
      } catch (e) { /* 等待服务启动 */ }
      await sleep(150);
    }
    check("后端健康检查可用", ready);
    if (!ready) return;

    const cfg = await (await fetch("http://127.0.0.1:" + port + "/api/config")).json();
    check("配置接口返回活动信息", !!(cfg && cfg.activity && cfg.activity.name));
    check("配置接口返回班次表", !!(cfg && Array.isArray(cfg.shifts) && cfg.shifts.length >= 3));
    check("配置接口返回岗位位置", !!(cfg && cfg.stations && cfg.stations.sorting));

    const postRes = await fetch("http://127.0.0.1:" + port + "/api/shifts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: "test-record-1", deviceId: "dev-test", stationId: "sorting",
        shiftLabel: "上午班", stepIndex: 2, phase: "running",
        issues: [{ code: "unsafe_item", createdAt: "2026-12-01T04:18:00.000Z" }]
      })
    });
    const rec = await postRes.json();
    check("班次上报返回记录", postRes.ok && rec.id === "test-record-1");

    const oneRes = await fetch("http://127.0.0.1:" + port + "/api/shifts/test-record-1");
    const oneBody = await oneRes.json();
    check("按 id 查询班次记录", oneRes.ok && oneBody.id === "test-record-1" && oneBody.stationId === "sorting");
    check("按 id 查询返回完整字段", oneRes.ok && oneBody.phase === "running" && oneBody.stepIndex === 2);

    const missingRes = await fetch("http://127.0.0.1:" + port + "/api/shifts/not-exist-id");
    check("查询不存在的班次返回 404", missingRes.status === 404);

    const list = await (await fetch("http://127.0.0.1:" + port + "/api/shifts")).json();
    const saved = Array.isArray(list) ? list.find((s) => s.id === "test-record-1") : null;
    check("班次记录已持久化", !!saved);
    check("持久化记录保留异常条目", !!(saved && saved.issues.length === 1 && saved.issues[0].code === "unsafe_item"));

    const pageRes = await fetch("http://127.0.0.1:" + port + "/");
    const pageHtml = await pageRes.text();
    check("根路径返回前端单文件", pageRes.ok && pageHtml.includes("让下一班"));

    const nf = await fetch("http://127.0.0.1:" + port + "/api/nothing");
    check("未知接口返回 404", nf.status === 404);

    const bad = await fetch("http://127.0.0.1:" + port + "/api/shifts", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "{oops"
    });
    check("非法 JSON 请求返回 400", bad.status === 400);

    const llmNoPrompt = await fetch("http://127.0.0.1:" + port + "/api/llm", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({})
    });
    check("模型代理缺少 prompt 返回 400", llmNoPrompt.status === 400);

    const llmNoKey = await fetch("http://127.0.0.1:" + port + "/api/llm", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: "测试" })
    });
    const llmNoKeyBody = await llmNoKey.json();
    check("未配置模型密钥时返回 503", llmNoKey.status === 503 && llmNoKeyBody.error === "llm_not_configured");
    check("错误响应不包含密钥", !JSON.stringify(llmNoKeyBody).includes("sk-"));
  } finally {
    try { proc.kill(); } catch (e) { /* 忽略 */ }
    await sleep(200);
    writeFileSync(shiftsPath, "[]\n", "utf8");
  }

  await runLlmProxyTest();
}

// 用本地 mock 上游验证模型代理的真实链路：鉴权头、请求体、响应提取
async function runLlmProxyTest() {
  const mockPort = 4600 + Math.floor(Math.random() * 300);
  const port = mockPort + 1;
  let seenAuth = null;
  let seenBody = null;

  const mock = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => { raw += chunk; });
    req.on("end", () => {
      seenAuth = req.headers.authorization || null;
      try { seenBody = raw ? JSON.parse(raw) : null; } catch (e) { seenBody = null; }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ choices: [{ message: { content: "MOCK_OK" } }] }));
    });
  });
  await new Promise((resolve) => mock.listen(mockPort, resolve));

  const proc = spawn(process.execPath, [join(root, "server", "index.mjs")], {
    cwd: root,
    env: Object.assign({}, process.env, {
      PORT: String(port),
      LLM_API_KEY: "test-key-abc123",
      LLM_BASE_URL: "http://127.0.0.1:" + mockPort + "/v1",
      LLM_MODEL: "test-model"
    }),
    stdio: ["ignore", "ignore", "pipe"]
  });

  try {
    let ready = false;
    for (let i = 0; i < 50; i++) {
      try {
        const res = await fetch("http://127.0.0.1:" + port + "/api/healthz");
        if (res.ok) { ready = true; break; }
      } catch (e) { /* 等待服务启动 */ }
      await sleep(150);
    }
    check("模型代理服务可启动", ready);
    if (!ready) return;

    const res = await fetch("http://127.0.0.1:" + port + "/api/llm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "交接卡第一行应该写什么", system: "你是现场交接助手" })
    });
    const body = await res.json();
    check("模型代理返回上游文本", res.ok && body.text === "MOCK_OK");
    check("上游收到 Bearer 鉴权头", seenAuth === "Bearer test-key-abc123", "实际 " + seenAuth);
    check("上游收到指定模型名", !!(seenBody && seenBody.model === "test-model"));
    check("上游收到系统提示与用户提示", !!(seenBody && seenBody.messages && seenBody.messages.length === 2
      && seenBody.messages[0].role === "system" && seenBody.messages[1].role === "user"));
  } finally {
    try { proc.kill(); } catch (e) { /* 忽略 */ }
    await sleep(150);
    mock.close();
  }
}

// ---------- CDP 辅助 ----------
function makeCDP(ws) {
  let nextId = 0;
  const pending = new Map();
  const listeners = [];
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else {
      for (const l of [...listeners]) l(msg);
    }
  });
  return {
    send(method, params = {}) {
      const id = ++nextId;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    },
    on(fn) { listeners.push(fn); },
    removeListener(fn) {
      const i = listeners.indexOf(fn);
      if (i >= 0) listeners.splice(i, 1);
    }
  };
}

function waitForEvent(cdp, method, timeout = 15000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("等待事件超时: " + method));
    }, timeout);
    const listener = (msg) => {
      if (msg.method === method) {
        clearTimeout(timer);
        cleanup();
        resolve(msg.params);
      }
    };
    function cleanup() { cdp.removeListener(listener); }
    cdp.on(listener);
  });
}

async function evalExpr(cdp, expression) {
  const r = await cdp.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) {
    throw new Error("页面执行出错: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  }
  return r.result.value;
}

function clickExpr(sel) {
  return "(function(){ const el = document.querySelector(" + JSON.stringify(sel) + ");" +
    " if (!el) throw new Error('element not found: " + sel + "'); el.click(); return true; })()";
}

async function navigate(cdp, url) {
  const loaded = waitForEvent(cdp, "Page.loadEventFired");
  await cdp.send("Page.navigate", { url });
  await loaded;
  await sleep(300);
}

// --remote-debugging-port=0 时，从 stderr 的 DevTools listening 行解析端口
function getDebugPort(proc) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("未从 stderr 解析到调试端口")), 15000);
    proc.stderr.setEncoding("utf8");
    proc.stderr.on("data", (chunk) => {
      const m = chunk.match(/DevTools listening on ws:\/\/[^/]+:(\d+)/);
      if (m) {
        clearTimeout(timer);
        proc.stderr.removeAllListeners("data");
        resolve(m[1]);
      }
    });
  });
}

async function findPageTarget(port, timeoutMs = 15000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch("http://127.0.0.1:" + port + "/json/list");
      const targets = await res.json();
      const page = targets.find((t) => t.type === "page");
      if (page && page.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch (e) { /* 端口未就绪，继续等待 */ }
    await sleep(300);
  }
  throw new Error("未发现 Edge 调试目标");
}
