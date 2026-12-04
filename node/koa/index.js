const Koa = require('koa')//引入koa模块，用于创建koa服务器
const app = new Koa()//创建koa服务器

const userRouter = require('./routes/user.js')//引入user路由模块
const homeRouter = require('./routes/home.js')//引入home路由模块

app.use(userRouter.routes())//使用user路由模块
app.use(homeRouter.routes())//使用home路由模块  

// const router = new Router()//创建路由实例
// const Router = require('@koa/router')//引入koa-router模块，用于创建路由

// router.get('/login', (ctx) => {
//     ctx.body = '登录成功'
// })
// app.use(router.routes())


// function main(ctx) { //中间件
//     // console.log(ctx.req.url)

//     ctx.body = 'hello koa'
// }
// app.use(main)

app.listen(3000, () => {
    console.log('koa服务器启动成功，监听端口3000')
})