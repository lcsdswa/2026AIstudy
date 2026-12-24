//类型系统
//boolean\string\number\object\null\undefined\symbol\bigint

let a = 'hello'//string类型
let b = new String('hello')//String
b = '123'
// a=b不允许,
// b=a允许

let obj: Object
obj = true
obj = {}
obj = []
obj = 1
obj = 'hello'
// obj=null null没有构造函数

let obj2: {}
obj2 = {}
obj2 = []
obj2 = 1
obj2 = 'hello'


let obj3: object
obj3 = {}
obj3 = []
obj3 = function () { }
// obj3=1 不成立
// obj3='hello' 不成立


let s: 'hello'
s = 'hello'
// s='world' 不成立


let f: number | string//联合类型
f = 10
f = 'hello'

let gender: 'male' | 'female'
gender = 'male'
gender = 'female'

let h: string & number //交叉类型


let j: { name: string } & { age: number }
j = { name: '小明', age: 10 }


type Age = number | string//type类型
let age: Age = 10
const k = { x: 0 }
type t0 = typeof k


console.log(typeof age)
