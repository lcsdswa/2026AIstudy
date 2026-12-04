const http = require('node:http');
const fs = require('node:fs');
//创建http服务器
const server = http.createServer((req, res) => {

    if (req.url === '/info') {
        res.writeHead(200, { 'Content-Type': 'text/plain;charset=utf-8' });
        const info = fs.readFileSync('./info.txt');
        res.end(info);
    }
    else if (req.url === '/111') {
        const data = fs.readFileSync('./头像巳月.jpg');
        res.end(data);
    }
    else {
        res.end('404 not found');
    }



});
//监听端口
server.listen(3000, () => {
    console.log('server is running at http://localhost:3000');
});