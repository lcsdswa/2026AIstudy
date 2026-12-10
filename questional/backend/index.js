import Koa from 'koa';

const app = new Koa();

import cors from '@koa/cors';
import serve from 'koa-static';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

import homeRouter from './routes/home.js';
import questionRouter from './routes/question.js';

app.use(cors());// 开启CORS

// 访问根路径时直接跳转到问卷首页
app.use(async (ctx, next) => {
    if (ctx.path === '/') {
        ctx.redirect('/frontend/index.html');
        return;
    }
    await next();
});

app.use(homeRouter.routes());
app.use(questionRouter.routes());

// 提供前端静态文件，托管 frontend 目录
app.use(serve(path.join(__dirname, '../frontend')));

app.listen(3000, () => {
    console.log('Server is running on port 3000');
    console.log('Open http://localhost:3000 to visit the survey');
});
