//interface 接口
interface Person {
    name: string,
    age: number,
    readonly gender: 'male' | 'female'//只读属性
    girlfriend?: boolean//可选属性?
}

const c: Person = {
    name: '张三',
    age: 18,
    gender: 'male',
    girlfriend: true
}

function sayHello(obj: Person) {
    obj.age = obj.age + 1
    // obj.height=1.88
}
sayHello(c)