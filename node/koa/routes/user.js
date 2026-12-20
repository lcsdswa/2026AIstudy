const Router = require('@koa/router')//引入koa-router模块，用于创建路由
const router = new Router()//创建路由实例

router.get('/login', (ctx) => {
    ctx.body = '登录成功'
})//接口：登录
router.get('/register', (ctx) => {
    ctx.body = {
        code: 200,
        msg: '注册成功'
    }
})//作用是返回注册成功的信息，包含状态码和成功信息  


module.exports = router//导出路路由实例

