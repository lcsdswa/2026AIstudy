const Router = require('@koa/router')//引入koa-router模块，用于创建路由
const router = new Router()//创建路由实例
const fs = require('fs')//引入fs模块，用于读取文件

router.get('/home', (ctx) => {
    const page = fs.readFileSync('./template/home.html', 'utf-8')
    ctx.body = page
})//接口：首页
router.get('/about', (ctx) => {
    const page = fs.readFileSync('./template/about.html', 'utf-8')
    ctx.body = page
})//接口：关于我们

module.exports = router//导出路由实例
