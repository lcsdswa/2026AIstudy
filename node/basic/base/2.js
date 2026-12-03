//用户输入(不传参数时随机出拳)
const input = process.argv[process.argv.length - 1];
//电脑输入
const arr = ['rock', 'paper', 'scissors'];
//随机数
const random = Math.floor(Math.random() * arr.length);
//随机用户出拳
const playeraction = arr.includes(input) ? input : arr[Math.floor(Math.random() * arr.length)];
//电脑输入
const computeraction = arr[random];
//打印出拳结果
console.log('用户出拳:', playeraction);
console.log('电脑出拳:', computeraction);
//判断结果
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
