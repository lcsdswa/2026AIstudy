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
