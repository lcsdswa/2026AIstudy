// 《这一班》后端服务
// 运行：node server/index.mjs（默认端口 3000，可用 PORT 环境变量覆盖）
// 零依赖：只用 Node 内置模块。职责仅三件——静态托管单文件前端、下发活动配置、接收班次记录。
// 不做账号、不做鉴权、不做跨设备同步、不做任何业务判断。

import { createServer } from "node:http";
import { readFileSync, renameSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const dataDir = join(here, "data");
const configPath = join(dataDir, "config.json");
const shiftsPath = join(dataDir, "shifts.json");
const port = Number(process.env.PORT || 3000);

// 模型服务凭据只从环境变量读取，绝不落盘、绝不下发到前端
const llmKey = process.env.LLM_API_KEY || "";
const llmBase = (process.env.LLM_BASE_URL || "https://api.deepseek.com/v1").replace(/\/+$/, "");
const llmModel = process.env.LLM_MODEL || "deepseek-chat";

if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });
if (!existsSync(shiftsPath)) writeFileSync(shiftsPath, "[]\n", "utf8");

function readJson(path, fallback) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    return fallback;
  }
}

// 原子写：先写临时文件再改名，避免进程中断留下半截 JSON
function writeJson(path, value) {
  const tmp = path + ".tmp";
  writeFileSync(tmp, JSON.stringify(value, null, 2) + "\n", "utf8");
  renameSync(tmp, path);
}

function send(res, status, body, isJson) {
  const payload = isJson ? JSON.stringify(body) : body;
  res.writeHead(status, {
    "Content-Type": isJson ? "application/json; charset=utf-8" : "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(payload)
  });
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 512 * 1024) {
        reject(new Error("payload_too_large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(new Error("invalid_json"));
      }
    });
    req.on("error", reject);
  });
}

const ALLOWED_PHASES = ["idle", "running", "handoff"];

function normalizeShift(body) {
  if (!body || typeof body !== "object") throw new Error("invalid_body");
  const issues = Array.isArray(body.issues) ? body.issues : [];
  return {
    id: String(body.id || "").slice(0, 64),
    deviceId: String(body.deviceId || "unknown").slice(0, 64),
    stationId: body.stationId ? String(body.stationId).slice(0, 32) : null,
    shiftLabel: body.shiftLabel ? String(body.shiftLabel).slice(0, 32) : null,
    stepIndex: Number.isInteger(body.stepIndex) && body.stepIndex >= 0 ? body.stepIndex : 0,
    phase: ALLOWED_PHASES.indexOf(body.phase) >= 0 ? body.phase : "idle",
    issues: issues.slice(0, 50).map((issue) => ({
      code: String(issue.code || "").slice(0, 32),
      createdAt: String(issue.createdAt || "").slice(0, 40),
      resolvedAt: issue.resolvedAt ? String(issue.resolvedAt).slice(0, 40) : undefined
    })),
    handoffReason: body.handoffReason ? String(body.handoffReason).slice(0, 32) : null,
    updatedAt: new Date().toISOString()
  };
}

// 模型代理：服务端持有密钥，前端只与本服务通信
async function callLlm(body) {
  const prompt = String(body.prompt || "").trim().slice(0, 4000);
  const system = String(body.system || "").trim().slice(0, 1000);
  if (!prompt) throw Object.assign(new Error("prompt_required"), { code: 400 });
  if (!llmKey) throw Object.assign(new Error("llm_not_configured"), { code: 503 });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const upstream = await fetch(llmBase + "/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + llmKey
      },
      body: JSON.stringify({
        model: llmModel,
        messages: system
          ? [{ role: "system", content: system }, { role: "user", content: prompt }]
          : [{ role: "user", content: prompt }],
        temperature: 0.3,
        max_tokens: Number.isInteger(body.maxTokens) ? Math.min(body.maxTokens, 1024) : 512
      }),
      signal: controller.signal
    });

    if (!upstream.ok) {
      // 不回传上游原始错误体，避免泄露凭据或内部细节
      throw Object.assign(new Error("llm_upstream_error"), { code: 502 });
    }
    const data = await upstream.json();
    const text = data && data.choices && data.choices[0] && data.choices[0].message
      ? data.choices[0].message.content
      : "";
    if (!text) throw Object.assign(new Error("llm_empty_response"), { code: 502 });
    return { text: String(text), model: llmModel };
  } catch (error) {
    if (error && error.name === "AbortError") {
      throw Object.assign(new Error("llm_timeout"), { code: 504 });
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://" + (req.headers.host || "localhost"));
  const path = url.pathname;

  try {
    if (path === "/api/healthz") {
      return send(res, 200, { status: "ok" }, true);
    }

    if (path === "/api/config" && req.method === "GET") {
      const config = readJson(configPath, null);
      if (!config) return send(res, 500, { error: "config_unavailable" }, true);
      return send(res, 200, config, true);
    }

    if (path === "/api/shifts" && req.method === "GET") {
      return send(res, 200, readJson(shiftsPath, []), true);
    }

    // 按 id 查询单条班次记录；id 只用于查表，不参与文件路径拼接
    if (req.method === "GET" && path.indexOf("/api/shifts/") === 0) {
      let id = "";
      try {
        id = decodeURIComponent(path.slice("/api/shifts/".length)).trim();
      } catch (e) {
        return send(res, 400, { error: "invalid_id" }, true);
      }
      if (!id) return send(res, 400, { error: "id_required" }, true);
      const list = readJson(shiftsPath, []);
      const found = list.find((s) => s.id === id);
      if (!found) return send(res, 404, { error: "shift_not_found" }, true);
      return send(res, 200, found, true);
    }

    if (path === "/api/shifts" && req.method === "POST") {
      const record = normalizeShift(await readBody(req));
      if (!record.id) return send(res, 400, { error: "id_required" }, true);
      const list = readJson(shiftsPath, []);
      const index = list.findIndex((s) => s.id === record.id);
      if (index >= 0) list[index] = record;
      else list.push(record);
      writeJson(shiftsPath, list);
      return send(res, 200, record, true);
    }

    if (path === "/api/llm" && req.method === "POST") {
      try {
        const body = await readBody(req);
        const result = await callLlm(body);
        return send(res, 200, result, true);
      } catch (error) {
        const code = (error && error.code) || 500;
        return send(res, code, { error: String((error && error.message) || "llm_error") }, true);
      }
    }

    if (path === "/" || path === "/index.html") {
      const html = readFileSync(join(root, "index.html"), "utf8");
      return send(res, 200, html, false);
    }

    return send(res, 404, { error: "not_found" }, true);
  } catch (error) {
    const code = error && error.message === "invalid_json" ? 400 : 500;
    return send(res, code, { error: String((error && error.message) || "server_error") }, true);
  }
});

server.listen(port, () => {
  console.log("《这一班》服务已启动：http://localhost:" + port);
});
