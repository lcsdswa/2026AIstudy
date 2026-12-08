let list = [1, 2, 3]
let newList = list.map((item, _index, _array) => {
    return item * 10
})//map 方法返回一个新的新数组，而不是修改原数组。
//index 是当前元素的索引，array 是当前元素所属数组。item 是当前元素
//array 是当前元素所属数组
console.log(newList)
