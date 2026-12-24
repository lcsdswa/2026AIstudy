let a: any = 10
a = 'hello'
a = true


let b: unknown = 10
b = 'hello'
b = true
b = []

let z: number = 10
z = a//将a赋值给z
// z=b不允许

let c: never//空类型
