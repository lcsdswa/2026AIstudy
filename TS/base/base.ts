//声明变量
let a: number = 10;
let b: string = 'hello';

//类型推导
let c = 'hello'
let d: any = 10
d = 'hello'


function add(a: number, b: number) {
    return a + b
}
console.log(add(1, 2))
