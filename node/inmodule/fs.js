// 引入 Node.js 内置的 http 模块，用于创建 HTTP 服务器
const http = require('node:http');
// 引入 Node.js 内置的 fs 文件系统模块，用于读取本地文件
const fs = require('node:fs');
//创建http服务器
const server = http.createServer((req, res) => {//创建一个 HTTP 服务器，用于处理客户端的请求

    //req是客户端的请求对象，包含请求路径、请求方法、请求头等信息
    //res是服务器的响应对象，用于向客户端发送响应

    // 判断请求路径是否为 /info
    if (req.url === '/info') {
        // 设置响应状态码 200 与响应头 Content-Type 为纯文本（utf-8 编码）
        res.writeHead(200, { 'Content-Type': 'text/plain;charset=utf-8' });
        // 同步读取当前目录下的 info.txt 文件内容，返回的是 Buffer
        const info = fs.readFileSync('./info.txt');
        // 结束响应，把读到的文件内容发送给客户端
        res.end(info.toString());//将 Buffer 转换为字符串并发送给客户端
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







