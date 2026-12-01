// 《这一班》响应式与打印验收
// 运行：node tests/responsive.mjs
// 用 Edge 无头 CDP 在 360 / 390 / 768 / 1440 四种视口下验证无横向滚动，
// 验证 124% 字号与高对比度模式，验证打印媒体下只出现交接卡，并检查可访问名称与触控尺寸。
// 对应 docs/03-development-guide.md 第十节的「手工测试矩阵」中可自动化的部分。

import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const htmlPath = join(root, "index.html");
const pageUrl = "file:///" + htmlPath.replace(/\\/g, "/");

let failed = 0;
function check(name, ok, detail) {
  console.log((ok ? "PASS" : "FAIL") + "  " + name + (ok || detail === undefined ? "" : "  -> " + detail));
  if (!ok) failed++;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const edgeCandidates = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe"
];
const edge = edgeCandidates.find((p) => existsSync(p));
if (!edge) {
  console.log("SKIP  未找到 Edge，跳过响应式与打印验收");
  process.exit(0);
}

const WIDTHS = [360, 390, 768, 1440];

await run();

if (failed) {
  console.log("\n" + failed + " 项检查未通过");
  process.exit(1);
}
console.log("\n响应式与打印验收全部通过");
process.exit(0);

async function run() {
  const profile = mkdtempSync(join(tmpdir(), "this-shift-responsive-"));
  const proc = spawn(edge, [
    "--headless=new", "--disable-gpu", "--no-first-run",
    "--remote-debugging-port=0",
    "--user-data-dir=" + profile,
    "about:blank"
  ], { stdio: ["ignore", "ignore", "pipe"] });

  try {
    const port = await getDebugPort(proc);
    const wsUrl = await findPageTarget(port);
    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("WebSocket 连接失败")); });
    const cdp = makeCDP(ws);
    await cdp.send("Runtime.enable");
    await cdp.send("Page.enable");

    const errors = [];
    cdp.on((msg) => {
      if (msg.method === "Runtime.exceptionThrown") {
        errors.push(msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text || "unknown");
      }
    });

    const evalPage = (expr) => evalExpr(cdp, expr);
    const click = async (sel) => { await evalPage(clickExpr(sel)); await sleep(120); };
    const setWidth = async (w) => {
      await cdp.send("Emulation.setDeviceMetricsOverride", {
        width: w, height: 900, deviceScaleFactor: 1, mobile: w <= 768
      });
      await sleep(200);
    };

    await navigate(cdp, pageUrl);

    // ---------- 1. 首页在各视口无横向滚动 ----------
    for (const w of WIDTHS) {
      await setWidth(w);
      const r = await evalPage(overflowExpr());
      check(w + "px 首页无横向滚动", r.overflow === false, r.detail);
    }

    // ---------- 2. 执行页在各视口无横向滚动 ----------
    await setWidth(390);
    await click('[data-station="sorting"]');
    for (const w of WIDTHS) {
      await setWidth(w);
      const r = await evalPage(overflowExpr());
      check(w + "px 执行页无横向滚动", r.overflow === false, r.detail);
    }

    // ---------- 3. 触控目标尺寸与可访问名称 ----------
    let v = await evalPage(
      "Math.min.apply(null, Array.from(document.querySelectorAll('.btn')).filter(function(el){ return el.offsetParent !== null; })" +
      ".map(function(el){ return Math.round(el.getBoundingClientRect().height); }))"
    );
    check("可见主按钮高度 ≥ 44px", v >= 44, "实际 " + v + "px");

    v = await evalPage(
      "Array.from(document.querySelectorAll('button, a[href], input'))" +
      ".filter(function(el){ return el.offsetParent !== null; })" +
      ".filter(function(el){ return !(el.getAttribute('aria-label') || el.textContent || '').trim(); }).length"
    );
    check("所有可见控件都有可访问名称", v === 0, "实际 " + v + " 个缺少名称");

    // ---------- 4. 124% 字号无横向滚动 ----------
    await setWidth(360);
    await evalPage("localStorage.setItem('this-shift:settings:v1', JSON.stringify({ fontScale: '124', highContrast: false }))");
    await navigate(cdp, pageUrl);
    v = await evalPage("document.documentElement.dataset.fs");
    check("字号设置生效（124%）", v === "124", "实际 " + v);
    let r = await evalPage(overflowExpr());
    check("360px + 124% 字号无横向滚动", r.overflow === false, r.detail);

    // ---------- 5. 高对比度模式 ----------
    await evalPage("localStorage.setItem('this-shift:settings:v1', JSON.stringify({ fontScale: '100', highContrast: true }))");
    await navigate(cdp, pageUrl);
    v = await evalPage("document.body.classList.contains('hc')");
    check("高对比度模式生效", v === true);
    r = await evalPage(overflowExpr());
    check("高对比度下无横向滚动", r.overflow === false, r.detail);
    await evalPage("localStorage.removeItem('this-shift:settings:v1')");
    await navigate(cdp, pageUrl);

    // ---------- 6. 打印媒体下只出现交接卡 ----------
    const currentView = await evalPage("document.body.dataset.view");
    if (currentView !== "run") await click('[data-station="sorting"]');
    await click('[data-action="end-shift"]');
    await sleep(200);
    await cdp.send("Emulation.setEmulatedMedia", { media: "print" });
    await sleep(200);

    v = await evalPage("getComputedStyle(document.querySelector('.site-header')).display");
    check("打印时隐藏顶部工具栏", v === "none", "实际 " + v);
    v = await evalPage("getComputedStyle(document.querySelector('.site-footer')).display");
    check("打印时隐藏页脚", v === "none", "实际 " + v);
    v = await evalPage("getComputedStyle(document.querySelector('.handoff-actions')).display");
    check("打印时隐藏操作按钮", v === "none", "实际 " + v);
    v = await evalPage("getComputedStyle(document.querySelector('#handoff-paper')).display");
    check("打印时显示交接卡", v !== "none", "实际 " + v);
    v = await evalPage("getComputedStyle(document.querySelector('#view-home')).display");
    check("打印时隐藏首页", v === "none", "实际 " + v);
    v = await evalPage("document.querySelector('#handoff-paper').getBoundingClientRect().width > 0");
    check("打印时交接卡有实际宽度", v === true);

    await cdp.send("Emulation.setEmulatedMedia", { media: "" });
    await sleep(150);

    // ---------- 7. 无运行时错误 ----------
    check("无运行时异常", errors.length === 0, errors.join(" | "));
  } finally {
    try { proc.kill(); } catch (e) { /* 忽略 */ }
    await sleep(200);
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch (e) { /* 忽略 */ }
  }
}

function overflowExpr() {
  return "(function(){ var d = document.documentElement;" +
    " var over = d.scrollWidth > d.clientWidth + 1;" +
    " var detail = over ? ('scrollWidth ' + d.scrollWidth + ' > clientWidth ' + d.clientWidth) : '';" +
    " return { overflow: over, detail: detail }; })()";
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
    const timer = setTimeout(() => { cleanup(); reject(new Error("等待事件超时: " + method)); }, timeout);
    const listener = (msg) => { if (msg.method === method) { clearTimeout(timer); cleanup(); resolve(msg.params); } };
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

function getDebugPort(proc) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("未从 stderr 解析到调试端口")), 15000);
    proc.stderr.setEncoding("utf8");
    proc.stderr.on("data", (chunk) => {
      const m = chunk.match(/DevTools listening on ws:\/\/[^/]+:(\d+)/);
      if (m) { clearTimeout(timer); proc.stderr.removeAllListeners("data"); resolve(m[1]); }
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
    } catch (e) { /* 端口未就绪 */ }
    await sleep(300);
  }
  throw new Error("未发现 Edge 调试目标");
}
