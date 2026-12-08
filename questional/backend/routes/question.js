//答题页面需要的接口
//1.先到数据库表 questions 随机获取一题，同时又到数据库表 options 获取这题的
// 所有选项返回给前端

//2.当前端点击下一题时，
//将当前前端回答的题的答案提交到数据库表 response_answers 中
// 需要到数据库表 questions 随机获取下一题，但是不能重复获取已经出现过的题目，
// 同时又到数据库表 options 获取这题的所有选项,返回给前端

//3. 当前端提交完了所有题的答案时，根据response_answers表中的数据，
// 计算出用户的得分
//并将得分返回给前端
import Router from '@koa/router';
const router = new Router();
import db from '../config/db.js';

router.get('/question', async (ctx) => {//定义答题页面接口
    //从questions表中随机获取一题
    const [rows] = await db.query('SELECT * FROM questions ORDER BY RAND() LIMIT 1');
    const data = rows[0];
    const [optionsRows] = await db.query('SELECT * FROM options WHERE question_id=? ORDER BY sort_order', [data.id]);
    //不下发 is_correct 和 analysis，避免正确答案泄漏给前端
    data.options = optionsRows.map(({ id, question_id, label, content, sort_order }) => ({
        id,
        question_id,
        label,
        content,
        sort_order,
    }));
    delete data.analysis;
    ctx.body = data;
});
export default router;

router.get('/answer', async (ctx) => {//定义提交答案接口
    //从ctx.query中获取answer参数
    const answer = ctx.query.answer;
    //先去options表中根据answer确定用户的回答属于哪一道题
    const [optionRows] = await db.query('SELECT question_id FROM options WHERE id=?', [answer]);
    console.log(optionRows);
    //将用户的回答存入数据库response_answers表
    const isCorrect = optionRows[0].is_correct;
    //将用户的回答存入数据库response_answers表
    const [result] = await db.query('INSERT INTO response_answers (question_id, is_correct) VALUES (?, ?, ?)', [answer, isCorrect]);
    console.log(result);

});
