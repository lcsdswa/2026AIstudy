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
