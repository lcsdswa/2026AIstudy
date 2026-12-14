// 声明一个值为 10 的变量 a（let 声明的变量可以重新赋值）
let a = 10;

// 定义一个名为 add 的函数，接收两个参数 a、b，函数内部返回两数之和
function add(a, b) {
    return a + b;
}

// 定义一个空函数 foo 的箭头函数写法（等价于 function foo() {}）
const foo = () => { }

// 输出当前文件所在目录的路径
console.log(__dirname);//当前文件所在目录的路径
// 输出当前文件的完整路径
console.log(__filename);//当前文件的路径

// 输出当前进程对象的 argv 数组，它包含 node 可执行文件路径、脚本路径以及传入的命令行参数
console.log(process.argv);//当前进程对象
