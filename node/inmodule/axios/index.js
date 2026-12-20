// 引入第三方 axios 库（CommonJS 方式引入，axios 本身同时支持 CJS 与 ESM）
const axios = require('axios');

// 使用 axios 发起 GET 请求，请求掘金的热榜文章接口
axios.get('https://api.juejin.cn/content_api/v1/content/article_rank?category_id=1&type=hot&count=3&from=1&aid=2608&uuid=7145810834685003271&spider=0')//调用 axios 库的 get 方法，发起 GET 请求，第一个参数是完整的请求 URL（含查询参数）
    // 请求成功后进入 then 回调，res 是完整的响应对象，其中 res.data 为响应体数据
    .then(res => console.log(res.data));//调用 axios 库的 then 方法，打印响应体数据







//axios库的使用 
//1. 引入axios库
const axios = require('axios');
//2. 发起请求
axios.get('https://www.baidu.com')
    .then(res => console.log(res.data));
