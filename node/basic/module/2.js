const math = require('./1.js');
console.log(math.add(1, 2)); // 3

// 解构导入
const { add, sub } = require('./1.js');
console.log(add(3, 4)); // 7