# Node.js 内部模块实战：buffer、http、fs、https、axios 从入门到踩坑

> 本文所有代码均来自我的练习项目 `node/inmodule`，包含 5 个可直接运行的 `.js` 文件，覆盖 Buffer/Blob、HTTP 服务端、文件读写、HTTPS 客户端请求、axios 请求封装。
> 文中所有终端指令都可以直接复制执行。

---

## 一、前置：环境准备与常用终端指令

### 1.1 检查 Node 环境

```bash
# 查看 Node.js 版本（建议 18+，内置 fetch 与 Blob）
node -v

# 查看 npm 版本
npm -v
```

输出示例：

```
v20.11.1
10.2.4
```

### 1.2 创建项目目录并初始化

```bash
# 创建并进入项目目录
mkdir node-inmodule
cd node-inmodule

# 初始化 package.json（-y 一路确认默认值）
npm init -y
```

生成的 `package.json` 关键字段：

```json
{
  "name": "node-inmodule",
  "version": "1.0.0",
  "type": "commonjs",
  "dependencies": {}
}
```

> `type: "commonjs"` 决定了本项目所有 `.js` 文件使用 `require()` 引入模块。

### 1.3 安装 axios（第三方库）

```bash
# 在项目根目录安装 axios
npm install axios

# 安装指定版本
npm install axios@1.22.0

# 安装开发依赖（如 nodemon，用于自动重启）
npm install -D nodemon
```

安装后 `package.json` 变成：

```json
{
  "type": "commonjs",
  "dependencies": {
    "axios": "^1.22.0"
  }
}
```

同时会自动生成 `package-lock.json`，并在 `node_modules/` 目录下存放 axios 源码。

### 1.4 package-lock.json 是怎么来的？

**`package-lock.json` 是 `npm install` 自动生成的，不需要手写。**

在 `axios/` 目录下执行：

```bash
cd axios
npm install axios
```

这一条命令同时产生三样东西：

| 产物 | 由谁生成 | 作用 |
|---|---|---|
| `package.json` 的 `"dependencies"` | npm 写入 | 声明"我需要 axios，版本范围 ^1.22.0" |
| `package-lock.json` | npm 自动生成 | 锁定每个包的**精确版本** + 下载地址 + 校验码 |
| `node_modules/` | npm 下载解压 | 真正被 `require` 加载的代码 |

npm 相关的全部指令：

```bash
npm install            # 按 package.json 装依赖，同时同步更新 lock 文件
npm i axios            # install 简写，同时改写 package.json
npm ci                 # 严格照 lock 文件安装，一个字节都不改
npm uninstall axios    # 卸载依赖，同时更新两个 json
npm update             # 在 package.json 的版本范围内更新 lock 中的版本
```

#### lock 文件的关键字段

```json
{
  "lockfileVersion": 3,
  "packages": {
    "": {
      "name": "axios",
      "version": "1.0.0",
      "dependencies": { "axios": "^1.22.0" }
    },
    "node_modules/axios": {
      "version": "1.22.0",
      "resolved": "https://registry.npmjs.org/axios/-/axios-1.22.0.tgz",
      "integrity": "sha512-lVasoE0vI6ep7jo1dAsukB7lV6VO7uqQZv03ylIc4g7Y2Vamnl0Fim+EBPgp24gUPgqbDXRAMvynAW4KK119g==",
      "license": "MIT"
    }
  }
}
```

- `lockfileVersion` —— 锁文件格式版本。本项目是 `3`，对应 **npm 7+**（npm 6 及以下是 v1，npm 7~8 是 v2）。用新版 npm 生成的 lock 交给旧 npm 会不兼容。
- `resolved` —— 该包 tarball 的下载地址。
- `integrity` —— 哈希校验值，npm 靠它验证下载的文件未被篡改或损坏。
- `packages` —— **扁平结构**（不再嵌套依赖树），键名就是 `node_modules/xxx` 的实际安装路径，这是 lockfileVersion 3 相比 v1 最大的改进。
- 根节点 `""` —— 对应项目根目录的 `package.json` 内容。

#### npm install 与 npm ci 的区别

| | `npm install` | `npm ci` |
|---|---|---|
| 是否修改 lock 文件 | 会（发现不一致会顺手更新） | **绝不修改** |
| package.json 与 lock 不一致时 | 照常安装并更新 lock | **直接报错退出** |
| 是否删掉已有 node_modules | 否 | 是，先清空再装 |
| 典型使用场景 | 本地开发 | CI / Docker / 生产部署 |

> 一句话记忆：本地开发用 `npm install`，自动化流水线用 `npm ci`——后者保证「本地能跑，线上就能跑」。

#### .gitignore 该怎么配

```gitignore
node_modules/   # 本地生成的依赖，不入库
# package-lock.json 必须提交！
```

**lock 文件要提交到 Git**，它记录了精确版本，保证团队成员和线上环境装到完全一致的依赖；`node_modules/` 则应忽略，因为体积大且可以由 lock 文件还原。

### 1.5 运行与调试

```bash
# 直接运行
node buffer.js

# 只做语法检查，不执行（写代码时非常有用）
node --check https.js

# 使用 nodemon 自动重启（改动文件后无需手动重跑）
npx nodemon http.js

# 查看某个模块的文档
node -p "require('node:fs').readFileSync.length"

# 列出模块的所有导出方法
node -p "Object.keys(require('node:fs')).join('\n')"
```

### 1.6 目录结构

```
node-inmodule/
├── buffer.js          # Buffer / Blob 缓冲区
├── http.js            # HTTP 服务端：返回文本
├── fs.js              # HTTP 服务端：读取 txt 与图片
├── https.js           # HTTPS 客户端：请求第三方接口
├── axios/
│   ├── index.js       # axios 客户端：请求第三方接口
│   ├── package.json   # 依赖声明（^1.22.0）—— npm install 时被修改
│   ├── package-lock.json # 精确版本锁定 —— npm install 时自动生成
│   └── node_modules/  # 实际安装的包 —— 不应提交到 Git
├── info.txt           # 被 fs.js 读取
├── 头像巳月.jpg        # 被 fs.js 读取
└── readme.md
```

---

## 二、CommonJS 与 `node:` 前缀：一切的起点

Node 把一些与操作系统强相关的能力做成了**内置模块**，开箱即用，无需 `npm install`。

```js
const http = require('node:http');
const fs = require('node:fs');
const https = require('node:https');
const { Blob } = require('node:buffer');
```

三个要点：

1. `require()` 是 CommonJS 的加载方法，返回模块导出的对象；
2. `node:` 前缀是官方推荐写法（Node 14.18+），能明确区分内置模块和 npm 同名包；
3. `const { Blob } = require('node:buffer')` 是**解构赋值**，只取出模块里的 `Blob` 一个属性。

### 内置模块 vs 第三方包

| | 内置模块 | 第三方包 |
|---|---|---|
| 引入 | `require('node:http')` | `require('axios')` |
| 安装 | 无需 | `npm install axios` |
| 本项目例子 | http、fs、https、buffer | axios |

---

## 三、Buffer：Node 世界的"字节容器"

### 3.1 Buffer 是什么

Buffer（缓冲区）表示**一段原始二进制数据**：

- 基于 `Uint8Array`，内部是一段连续内存；
- 有长度、有下标，但**没有字符编码概念**——它只认识字节；
- 网络传输和文件读写的底层都是字节，Buffer 就是处理字节的工具。

```js
// 字符串 → Buffer
const buf = Buffer.from('hello world', 'utf-8');
console.log(buf);          // <Buffer 68 65 6c 6c 6f 20 77 6f 72 6c 64>

// Buffer → 字符串
console.log(buf.toString()); // hello world
```

### 3.2 字符数 ≠ 字节数（中文乱码的根源）

utf-8 下一个中文占 **3 字节**，一个英文字母占 **1 字节**：

```js
console.log('中'.length);               // 1  字符串按字符算
console.log(Buffer.from('中').length);   // 3  Buffer 按字节算
```

这就是为什么 HTTP 响应中文时必须显式写 `charset=utf-8`（第四节会详细讲）。

### 3.3 常用方法速查

| 方法 | 作用 |
|---|---|
| `Buffer.from(str, enc)` | 字符串 → Buffer |
| `buf.toString(enc)` | Buffer → 字符串 |
| `buf.toString('hex')` | 转十六进制字符串 |
| `buf.length` | 字节长度 |
| `Buffer.alloc(size)` | 分配指定大小的零填充 Buffer |
| `buf.slice(a, b)` | 截取一段（**共享内存**，非拷贝） |

### 3.4 Blob：Web 标准的二进制大对象

```js
const { Blob } = require('node:buffer');

const buf = new Blob(['hello world']);
console.log(buf);
```

- `Blob` 是 Web 标准对象，Node 18+ 已内置进 `node:buffer`；
- 构造参数是**内容片段数组**，会拼接成一个整体；
- 读取是异步的：`await blob.text()`、`await blob.arrayBuffer()`；
- 属性：`blob.size`（字节数）、`blob.type`（MIME 类型）。

对比表：

| | Buffer | Blob |
|---|---|---|
| 定位 | Node 特有 | Web 标准 |
| 读取 | 同步 `buf.toString()` | 异步 `await blob.text()` |
| 取值 | 可随意取下标 | 只能整体读或切片 |
| 场景 | 底层数据处理、网络流 | 表单文件、上传下载 |

### 3.5 项目文件 buffer.js

```js
// 从 Node.js 内置的 buffer 模块中解构出 Buffer 类（另一种可选写法，当前未启用）
// const { Buffer } = require('node:buffer');

// 按 utf-8 编码把字符串 'hello world' 转换成 Buffer 实例
// const buf = Buffer.from('hello world', 'utf-8');
// 再把 Buffer 转回字符串并输出
// console.log(buf.toString());

// 从内置 buffer 模块中解构出 Blob 类（Node 18+ 内置的 Blob 实现）
const { Blob } = require('node:buffer');

// 用数组形式的内容新建一个 Blob 对象
const buf = new Blob(['hello world']);
// 输出这个 Blob 实例
console.log(buf);
```

运行：

```bash
node buffer.js
```

### 3.6 Buffer 的典型场景

1. 读文件：`fs.readFileSync()` 读出来就是 Buffer；
2. 网络传输：http 请求/响应数据流都是 Buffer；
3. 图片、音视频等二进制处理；
4. 加密、压缩、哈希：`crypto.createHash('md5').update(buf)`。

---

## 四、http 模块：写一个能响应请求的服务器

### 4.1 三步走

```js
const http = require('node:http');

// ① 创建服务器
const server = http.createServer((req, res) => {
    // ② 在这里处理请求、生成响应
});

// ③ 监听端口
server.listen(3000, () => {
    console.log('http服务器 is running at http://localhost:3000');
});
```

`listen` 的回调在服务器**成功启动后**执行，所以能打印出可访问的地址。

### 4.2 req 与 res

| | 全称 | 说明 |
|---|---|---|
| `req` | request | 请求对象（`IncomingMessage` 实例） |
| `res` | response | 响应对象（`ServerResponse` 实例） |

req 常用属性：

| 属性 | 说明 | 示例 |
|---|---|---|
| `req.url` | 路径 + 查询字符串 | `'/home'`、`'/search?q=1'` |
| `req.method` | 请求方法 | `'GET'`、`'POST'` |
| `req.headers` | 请求头对象 | `{ host: 'localhost:3000' }` |

res 常用方法：

| 方法 | 说明 |
|---|---|
| `res.writeHead(status, headers)` | 设置状态码和响应头，必须在 `end()` 前 |
| `res.setHeader(name, value)` | 单独设置一个响应头 |
| `res.write(chunk)` | 写出一块数据（可多次） |
| `res.end([chunk])` | 结束响应，可选写出最后一块 |

### 4.3 状态码与响应头

```js
res.writeHead(200, { 'Content-Type': 'text/plain;charset=utf-8' });
```

常见 Content-Type：

| 值 | 用途 |
|---|---|
| `text/plain;charset=utf-8` | 纯文本（**中文必须加 charset**） |
| `text/html;charset=utf-8` | HTML 页面 |
| `application/json;charset=utf-8` | JSON |
| `image/jpeg` / `image/png` | 图片 |

### 4.4 路由：if / else if / else

```js
if (req.url === '/home') {
    res.end('welcome to home page');
}
else if (req.url === '/about') {
    res.writeHead(200, { 'Content-Type': 'text/plain;charset=utf-8' });
    res.end('欢迎来到关于页面');
}
else {
    res.end('404 not found');
}
```

⚠️ `req.url` **包含查询字符串**。访问 `/about?a=1` 时 `req.url` 是 `'/about?a=1'`，严格等于判断会失效。正确做法：

```js
const { pathname } = new URL(req.url, 'http://localhost');
if (pathname === '/about') { /* ... */ }
```

### 4.5 项目文件 http.js 完整代码

```js
// 引入 Node.js 内置的 http 模块，用于创建 HTTP 服务器
const http = require('node:http');
// 创建一个 http 服务器，请求到达时会自动执行回调函数
const server = http.createServer((req, res) => {//req 请求对象 res 响应对象
    // 打印请求的 URL（当前被注释掉，未生效）
    // console.log(req.url);
    // 直接结束响应并返回 hello world（当前被注释掉，未生效）
    // res.end('hello world');
    // 判断请求路径是否为 /home
    if (req.url === '/home') {
        // 结束响应，返回首页文本内容
        res.end('welcome to home page');
    }
    // 否则判断请求路径是否为 /about
    else if (req.url === '/about') {
        // 设置响应状态码 200 和响应头 Content-Type 为纯文本（指定 utf-8 编码）
        res.writeHead(200, { 'Content-Type': 'text/plain;charset=utf-8' });
        // 结束响应，返回关于页面的中文内容
        res.end('欢迎来到关于页面');
    }
    // 以上路径都不匹配时走 else 分支
    else {
        // 结束响应，返回 404 提示
        res.end('404 not found');
    }
});
//监听端口
server.listen(3000, () => {
    // 服务器启动成功后打印访问地址
    console.log('http服务器 is running at http://localhost:3000');
});
```

运行并验证：

```bash
node http.js
# server is running at http://localhost:3000

# 另开一个终端测试
curl http://localhost:3000/home
# welcome to home page

curl http://localhost:3000/about
# 欢迎来到关于页面

curl http://localhost:3000/others
# 404 not found
```

也可以直接在浏览器打开 `http://localhost:3000/home`。

### 4.6 三个必须注意的细节

1. **中文乱码**：响应头没写 `charset=utf-8`。
2. **404 没设置状态码**：只 `res.end('404')`，浏览器仍认为请求成功。规范写法：
   ```js
   res.writeHead(404, { 'Content-Type': 'text/plain;charset=utf-8' });
   res.end('404 not found');
   ```
3. **忘记 `res.end()`**：响应永远不会结束，客户端一直转圈直到超时。每个分支都必须 `end()`。

---

## 五、fs 模块：让服务器读本地文件

### 5.1 引入与同步读文件

```js
const fs = require('node:fs');

const info = fs.readFileSync('./info.txt');       // 返回 Buffer
const data = fs.readFileSync('./头像巳月.jpg');     // 返回 Buffer
```

三个关键点：

1. `readFileSync` 是**同步**方法，会**阻塞事件循环**。Node 是单线程，同步 I/O 会让整个服务器卡住。
   - 小文件、教学示例：可以；
   - 正式项目：请用 `fs.promises.readFile()`（Promise）或 `fs.readFile()`（回调）。
2. 返回值是 **Buffer**，不是字符串。想直接拿字符串：
   ```js
   fs.readFileSync('./info.txt', 'utf-8');
   ```
   而 `res.end(buffer)` 会按字节原样发送，正好适合传图片。
3. **相对路径基于 `process.cwd()`（运行时的当前工作目录）**，不是脚本所在目录。在别的目录下执行 `node fs.js` 会报 `ENOENT: no such file or directory`。稳妥写法是用 `path.join(__dirname, ...)`：
   ```js
   const path = require('node:path');
   const info = fs.readFileSync(path.join(__dirname, 'info.txt'));
   ```

### 5.2 目录与文件操作 API

```js
fs.writeFileSync('./out.txt', 'hello');               // 写入（覆盖）
fs.appendFileSync('./out.txt', '\nworld');            // 追加
fs.unlinkSync('./out.txt');                           // 删除文件
fs.mkdirSync('./test');                               // 创建目录
fs.readdirSync('./');                                 // 列出目录内容
fs.existsSync('./info.txt');                          // 判断存在
fs.statSync('./info.txt');                            // 文件详情
fs.rmSync('./test', { recursive: true });             // 删除目录（递归）
```

### 5.3 path 模块：处理路径的正确姿势

```js
const path = require('node:path');

path.join(__dirname, '头像巳月.jpg');  // 拼路径，自动处理分隔符
path.extname('a/b/c.txt');             // '.txt'
path.basename('a/b/c.txt', '.txt');    // 'c'
path.resolve('/a', 'b', '../c');       // 绝对路径
```

`__dirname` = 当前模块所在目录的绝对路径；`__filename` = 当前文件绝对路径。

### 5.4 大文件必须用流

```js
const stream = fs.createReadStream('./big.mp4');
stream.on('data', chunk => { /* 处理分片 */ });
stream.on('end', () => { /* 完成 */ });
```

`createReadStream` 依靠**背压（backpressure）**机制按需读取，不会一次性把大文件读进内存。

### 5.5 项目文件 fs.js 完整代码

```js
// 引入 Node.js 内置的 http 模块，用于创建 HTTP 服务器
const http = require('node:http');
// 引入 Node.js 内置的 fs 文件系统模块，用于读取本地文件
const fs = require('node:fs');
//创建http服务器
const server = http.createServer((req, res) => {

    // 判断请求路径是否为 /info
    if (req.url === '/info') {
        // 设置响应状态码 200 与响应头 Content-Type 为纯文本（utf-8 编码）
        res.writeHead(200, { 'Content-Type': 'text/plain;charset=utf-8' });
        // 同步读取当前目录下的 info.txt 文件内容，返回的是 Buffer
        const info = fs.readFileSync('./info.txt');
        // 结束响应，把读到的文件内容发送给客户端
        res.end(info);
    }
    // 否则判断请求路径是否为 /111
    else if (req.url === '/111') {
        // 同步读取当前目录下的图片文件，返回的是 Buffer
        const data = fs.readFileSync('./头像巳月.jpg');
        // 结束响应，把图片二进制内容发送给客户端
        res.end(data);
    }
    // 其余路径走 else 分支
    else {
        // 结束响应，返回 404 提示
        res.end('404 not found');
    }
});
//监听端口
server.listen(3000, () => {
    // 服务器启动成功后打印访问地址
    console.log('server is running at http://localhost:3000');
});
```

运行验证：

```bash
node fs.js
# server is running at http://localhost:3000

curl http://localhost:3000/info
# 张三
#
# 18岁
#
# 升高一米八

# 下载图片到本地
curl http://localhost:3000/111 -o test.jpg
```

> 小提示：返回图片时**最好**补上 `res.writeHead(200, { 'Content-Type': 'image/jpeg' })`，否则浏览器可能把它当纯文本显示成乱码。

---

## 六、https 模块：向第三方接口发请求

### 6.1 基本用法

```js
const https = require('node:https');

https.get(url, (res) => {
    let chunk = '';
    res.on('data', (data) => {
        chunk += data;
    });
    res.on('end', () => {
        console.log(chunk);
    });
});
```

`https.get` 做了三件事：
1. 建立连接（https 还要做 TLS 握手）；
2. 收到响应后调用第二个参数（回调）；
3. **返回一个 `ClientRequest` 对象**，可以 `.write()`、`.end()`。

回调里的 `res` 是 `IncomingMessage`（和服务端的 req 是同一个类），它是一个**可读流（Readable Stream）**。

### 6.2 为什么必须监听 data + end

HTTP 响应是**分块传输**的：网络不会一次性把整个响应体交给你，可能分成几十上百块到达。

```js
let chunk = '';
res.on('data', data => { chunk += data; });  // 累加每块
res.on('end', () => { /* 此时 chunk 才是完整内容 */ });
```

要二进制内容（图片、压缩包）就别用字符串累加，改用数组：

```js
const chunks = [];
res.on('data', d => chunks.push(d));
res.on('end', () => {
    const buf = Buffer.concat(chunks);  // 合并成完整 Buffer
});
```

### 6.3 判断状态码

```js
https.get(url, (res) => {
    console.log(res.statusCode);   // 200 表示成功
    if (res.statusCode !== 200) {
        res.resume();              // 消费掉数据，避免连接挂着
        return;
    }
    // ...
});
```

### 6.4 http 与 https 的区别

两者 API 完全一致，只是默认端口与加密方式不同：

| | http | https |
|---|---|---|
| 默认端口 | 80 | 443 |
| 加密 | 无 | TLS/SSL |
| 模块 | `node:http` | `node:https` |

另外 http/https 模块**只能发 GET 请求**。POST 需要用 `http.request()`：

```js
const req = http.request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
}, res => { /* ... */ });
req.write(JSON.stringify({ name: '张三' }));
req.end();
```

### 6.5 ⚠️ 一个不报错却也不执行的"坑"

```js
https.get(url, (res) => {
    (res) => {          // ← 这是一个没有被调用的箭头函数字面量
        let chunk = '';
        res.on('data', ...);
    }
});
```

`(res) => { ... }` 只是一个**表达式语句**：创建了一个函数对象，然后立刻丢弃。里面的 `res.on(...)` 永远不会执行。

后果：
- **不报错**（语法合法），但响应体永远不会被打印；
- 事件监听器没注册，数据流没被消费，连接可能挂起。

正确写法是去掉多余的箭头函数，让代码直接写在回调体里。

> 这个 bug 用 `node --check` **查不出来**，语法检查只验证语法不验证逻辑，只能靠读代码发现。

### 6.6 现代替代：fetch

Node 18+ 内置了 `fetch`（和浏览器行为一致），代码量大幅减少：

```js
fetch(url)
    .then(res => res.json())
    .then(data => console.log(data));
```

| | https.get | fetch |
|---|---|---|
| 手动拼接分片 | 是 | 否，自动收集 |
| 手动 JSON.parse | 是 | `res.json()` 直接解析 |
| POST / 超时 / Abort | 需手写 | 原生支持 |
| 代码量 | 多 | 少 |

### 6.7 项目文件 https.js 完整代码

```js
// 引入 Node.js 内置的 https 模块（node: 前缀表示核心模块），用于发起 HTTPS 网络请求
const https = require('node:https');

// 调用 https.get 发起 GET 请求，第一个参数是完整的请求 URL（含查询参数）
https.get('https://api.juejin.cn/content_api/v1/content/article_rank?category_id=1&type=hot&count=3&from=1&aid=2608&uuid=7145810834685003271&spider=0', (res) => {
    // 回调函数：接收服务器返回的 IncomingMessage 响应对象 res
    // 注意：这里是一个独立的箭头函数字面量，并未调用它，属于无效写法（但语法合法）
    (res) => {
        // 定义 chunk 变量，用于累计拼接接收到的分片数据，初始为空字符串
        let chunk = '';
        // 监听响应的 data 事件：每次收到一块数据就追加到 chunk 末尾
        res.on('data', (data) => {
            chunk += data;
        });
        // 监听响应的 end 事件：表示数据接收完毕，此时 chunk 为完整的响应体
        res.on('end', () => {
            // 打印完整的响应内容
            console.log(chunk);
        });
    }
});

// 下面是使用 fetch API 写法的等价示例（当前被注释掉，未生效）
// fetch('https://api.juejin.cn/content_api/v1/content/article_rank?category_id=1&type=hot&count=3&from=1&aid=2608&uuid=7145810834685003271&spider=0')
//     .then(res => res.json())       // 将响应体解析为 JSON 对象
//     .then(data => console.log(data)); // 打印解析后的数据
```

运行：

```bash
node https.js
```

---

## 七、axios：更顺手的请求库

### 7.1 安装与引入

```bash
cd axios
npm install axios
```

执行后 `axios/` 目录下会出现三个关键产物：

```
axios/
├── index.js            # 你的业务代码
├── package.json        # 依赖声明
├── package-lock.json   # 精确版本锁定（npm install 自动生成）
└── node_modules/       # 实际安装的 axios@1.22.0 及其依赖
```

`axios/package.json`：

```json
{
  "name": "axios",
  "version": "1.0.0",
  "main": "index.js",
  "type": "commonjs",
  "dependencies": {
    "axios": "^1.22.0"
  }
}
```

> 注意 `^1.22.0` 里的 `^` 表示"允许 1.x 的任意更高版本"，所以最终真正装上哪个版本由 `package-lock.json` 决定。想完全复现别人的环境，就用 `npm ci`。

```js
const axios = require('axios');
```

### 7.2 基本用法

```js
axios.get(url)
    .then(res => console.log(res.data));
```

axios 自动帮你做了这些事：
1. 拼 URL、设置默认请求头；
2. **自动把 JSON 响应体解析成对象**（所以 `res.data` 直接就是对象，不用 `JSON.parse`）；
3. 统一处理超时、错误码、拦截器。

### 7.3 响应对象结构

```js
{
  data: {...},      // 响应体（自动解析后的数据）★ 最常用
  status: 200,      // HTTP 状态码
  statusText: 'OK',
  headers: {...},   // 响应头
  config: {...},    // 本次请求的配置
  request: {...}    // 底层请求对象
}
```

### 7.4 https.get 与 axios 对比

| | https.get | axios |
|---|---|---|
| 是否第三方 | 否，内置 | 是，需要安装 |
| JSON 解析 | 手动 `JSON.parse(chunk)` | 自动，`res.data` 直接是对象 |
| 状态码 | `res.statusCode` | `res.status` |
| 超时控制 | 需手动 `req.setTimeout` | `{ timeout: 5000 }` |
| 错误处理 | 手动判断状态码 | 非 2xx 自动 reject |
| 拦截器 | 无 | 有（请求/响应拦截器） |
| 写法 | 回调 + 事件 | Promise / async-await |

### 7.5 更推荐的 async/await 写法

```js
const axios = require('axios');

async function getData() {
    try {
        const res = await axios.get(url, { timeout: 5000 });
        console.log(res.data);
    } catch (err) {
        console.error('请求失败：', err.message);
    }
}
getData();
```

### 7.6 关于跨域

浏览器访问别的域名接口会受**同源策略**限制（CORS 报错），这是浏览器的安全限制；**Node.js 服务端请求不受同源策略约束**，所以本项目在 Node 里能直接请求掘金接口。换句话说：**CORS 是浏览器的限制，不是 Node 的限制**。

### 7.7 项目文件 axios/index.js 完整代码

```js
// 引入第三方 axios 库（CommonJS 方式引入，axios 本身同时支持 CJS 与 ESM）
const axios = require('axios');

// 使用 axios 发起 GET 请求，请求掘金的热榜文章接口
axios.get('https://api.juejin.cn/content_api/v1/content/article_rank?category_id=1&type=hot&count=3&from=1&aid=2608&uuid=7145810834685003271&spider=0')
    // 请求成功后进入 then 回调，res 是完整的响应对象，其中 res.data 为响应体数据
    .then(res => console.log(res.data));
```

运行：

```bash
cd axios
npm install     # 首次运行前需要安装依赖
node index.js
```

---

## 八、串起来：一次请求的完整生命周期

### 8.1 服务端处理请求（http.js / fs.js）

```
浏览器/客户端
   │  ① 发送 HTTP 请求（GET /home）
   ▼
┌─────────────────────────────────┐
│ Node.js HTTP 服务器             │
│  ② listen(3000) 监听端口        │
│  ③ 收到请求 → 执行 createServer 回调 │
│  ④ 读 req.url 判断分支          │
│  ⑤ res.writeHead() 设置状态码/头   │
│  ⑥ res.end(data) 写出并结束      │
└─────────────────────────────────┘
   │  ⑦ 返回 HTTP 响应
   ▼
客户端
```

### 8.2 客户端发起请求（https.js / axios/index.js）

```
我们的代码
   │  ① https.get(url, cb) 或 axios.get(url)
   ▼
┌─────────────────────────────────┐
│  ② 建立 TCP 连接 + TLS 握手（https）│
│  ③ 发送请求行 + 请求头            │
│  ④ 收到响应 → 触发回调            │
│  ⑤ res.on('data') 收集分片        │
│  ⑥ res.on('end')  → 完整数据      │
│  ⑦ console.log(chunk) 或 res.data │
└─────────────────────────────────┘
   ▼
api.juejin.cn（掘金接口）
```

### 8.3 两端角色对照

| | 服务端 | 客户端 |
|---|---|---|
| 模块 | http / https | https.get、axios |
| 创建方式 | `http.createServer()` | `https.get()` / `axios.get()` |
| 监听 | `server.listen(3000)` | 无需监听，主动连接 |
| 数据处理 | 同步写响应 | 流式接收（data/end） |

---

## 九、踩坑清单（血泪总结）

1. **中文乱码** —— 响应头漏了 `charset=utf-8`。
2. **404 没状态码** —— 只 `res.end('404')`，浏览器仍认为是 200。
3. **忘记 `res.end()`** —— 请求挂起，客户端一直转圈。
4. **多写了一层箭头函数** —— `(res) => { ... }` 不执行也不报错，最难发现的一类 bug。
5. **`req.url` 带查询字符串** —— `/about?x=1` 不等于 `/about`。
6. **同步 API 阻塞事件循环** —— `readFileSync` 处理大文件会让服务器整体卡顿。
7. **相对路径依赖运行目录** —— 用 `path.join(__dirname, ...)` 兜底。
8. **`res.write()` 之后再 `writeHead()`** —— 抛 `ERR_HTTP_HEADERS_SENT`。
9. **不消费错误响应** —— 非 2xx 时要 `res.resume()`，否则连接不释放。
10. **Buffer 按字节、字符串按字符** —— 中文长度对不上是高频困惑来源。

### 最佳实践

- 生产项目用 `fs.promises` 或流式 API 替代同步 I/O；
- 路由解析用 `new URL(req.url, base).pathname`；
- 错误统一 try/catch 并返回合适的状态码（400/401/404/500）；
- 接口请求务必加超时：`axios.get(url, { timeout: 5000 })`；
- 开发期用 `npx nodemon` 自动重启。

---

## 十、一页速查

```bash
# 环境
node -v && npm -v

# 初始化项目
mkdir node-inmodule && cd node-inmodule && npm init -y

# 安装依赖（同时生成 package-lock.json）
npm install axios
npm install -D nodemon

# 依赖相关
npm i axios            # install 简写，同时改 package.json
npm ci                 # 严格按 lock 安装（CI/生产用，不修改 lock）
npm uninstall axios    # 卸载依赖
npm update             # 更新 lock 中的版本

# 运行
node buffer.js
node http.js
node fs.js
node https.js
cd axios && npm install && node index.js

# 语法检查
node --check https.js

# 热重启
npx nodemon http.js
```

```js
// 五个文件的核心 API 一览
require('node:buffer');   // Buffer.from / toString / Blob
require('node:http');     // http.createServer / server.listen / req.url / res.writeHead / res.end
require('node:fs');       // readFileSync / writeFileSync / mkdirSync / createReadStream
require('node:https');    // https.get / res.on('data') / res.on('end')
require('axios');         // axios.get(url).then(res => res.data)
```

---

> **小结**：Node 的内部模块本质上就是 Node 帮你封装好的"和操作系统打交道的能力"。`buffer` 解决字节问题，`http`/`https` 解决网络问题，`fs` 解决磁盘问题，`axios` 是网络请求的舒适区。把这四件事串起来，你就能写出"接收请求 → 读文件 → 返回响应"这种最常见的后端服务了。

**互动环节**：你在写 Node 服务端时还踩过哪些坑？欢迎在评论区分享，一起补充这份清单 👇
