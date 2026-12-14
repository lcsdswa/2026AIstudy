// 读取命令行传入的最后一个参数作为用户输入（不传参数时为 undefined）
const input = process.argv[process.argv.length - 1];
// 定义三种可选出拳：rock 石头、paper 布、scissors 剪刀
const arr = ['rock', 'paper', 'scissors'];
// 用 Math.random 生成 0 到 arr.length - 1 之间的随机整数，作为数组下标
const random = Math.floor(Math.random() * arr.length);
// 用户出拳：传入的是合法选项就用它，否则随机生成一个
const playeraction = arr.includes(input) ? input : arr[Math.floor(Math.random() * arr.length)];
// 电脑出拳：用随机下标从数组中取出
const computeraction = arr[random];
// 打印双方的出拳结果
console.log('用户出拳:', playeraction);
console.log('电脑出拳:', computeraction);
// 判断结果：先排除非法输入，再依次判断平局和三种用户获胜的组合
if (playeraction === computeraction) {
    console.log('平局');
} else if (playeraction === 'rock' && computeraction === 'scissors') {
    console.log('用户赢');
} else if (playeraction === 'paper' && computeraction === 'rock') {
    console.log('用户赢');
} else if (playeraction === 'scissors' && computeraction === 'paper') {
    console.log('用户赢');
} else {
    console.log('电脑赢');
}
