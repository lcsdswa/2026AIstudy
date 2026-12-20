// 从 Node.js 内置的 buffer 模块中解构出 Buffer 类（另一种可选写法，当前未启用）
const { Buffer } = require('node:buffer');//

// 按 utf-8 编码把字符串 'hello world' 转换成 Buffer 实例
const buf = Buffer.from('hello world', 'utf-8');
// 再把 Buffer 转回字符串并输出
console.log(buf.toString());

// 从内置 buffer 模块中解构出 Blob 类（Node 18+ 内置的 Blob 实现）
const { Blob } = require('node:buffer');//引入 Blob 类，用于创建二进制数据的实例

// 用数组形式的内容新建一个 Blob 对象，数组里的每一项都会作为一段内容拼接
const abc = new Blob(['hello world']);//创建一个 Blob 实例，包含字符串 'hello world'
// 输出这个 Blob 实例
console.log(abc);//打印 Blob 实例，包含字符串 'hello world'
//打印Blob{size: 11, type: ''}


