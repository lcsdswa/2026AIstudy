import Koa from 'koa';

const app = new Koa();

import cors from '@koa/cors';

import homeRouter from './routes/home.js';

app.use(cors());// 开启CORS

app.use(homeRouter.routes());


// app.use((ctx) => {
//     ctx.body = 'Hello World!';
// });

app.listen(3000, () => {
    console.log('Server is running on port 3000');
});
