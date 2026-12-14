// 下面两行是 CommonJS 的引入方式，已被注释掉，改用 ES Module 的 import
const main = require('./add.js');
// 引入 add.js 导出的 add 函数并调用，打印 3
console.log(main.add(1, 2));
// 使用 ES Module 默认导入方式引入 minus.js 的默认导出
// import minus from './minus.js';
// 调用 minus 函数，打印 -1
// console.log(minus(1, 2));

// 使用具名导入，引入 minus.js 中导出的 formateDate 和 minus
// import { formateDate, minus } from './minus.js';
// 调用 formateDate 格式化当前时间并打印
// console.log(formateDate(new Date()));
// 调用 minus 函数并打印结果
// console.log(minus(1, 2));
