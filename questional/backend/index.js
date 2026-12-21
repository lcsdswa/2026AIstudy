import Koa from 'koa';

const app = new Koa();

import cors from '@koa/cors';// 引入CORS中间件，用于允许所有域名访问后端接口

import homeRouter from './routes/home.js';
import questionRouter from './routes/question.js';

app.use(cors());// 开启CORS，允许所有域名访问

app.use(homeRouter.routes());
app.use(questionRouter.routes());
//app.use的作用是挂载路由，将路由实例挂载到app实例上，使路由生效
// 挂载路由后，app实例就会监听指定端口，等待前端请求到达

// app.use((ctx) => {
//     ctx.body = 'Hello World!';
// });

app.listen(3000, () => {
    console.log('Server is running on port 3000');
});
