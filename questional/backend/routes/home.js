import Router from '@koa/router';
const router = new Router();
import db from '../config/db.js';



router.get('/text', async (ctx) => {//定义首页接口
    //从questions表中找到第一条数据
    const [rows] = await db.query('SELECT * FROM questions LIMIT 1');
    // console.log(rows);
    ctx.body = rows[0];
});
router.get('/home', async (ctx) => {
    //查询总共有多少道题目
    const [rows] = await db.query('SELECT count(*) as total FROM questions');
    console.log(rows);
    ctx.body = {
        total: rows[0].total,
        question_list_count: 5,
    };
});

export default router;
