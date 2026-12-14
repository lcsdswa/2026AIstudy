// // 定义一个名为 add 的函数，接收两个数值参数，返回它们的和
// function add(a, b) {
//     return a + b;
// }
// // 使用 CommonJS 的方式导出，把 add 函数作为一个属性暴露出去
// module.exports = {
//     add: add
// };

export function add(a, b) {
    return a + b;
}