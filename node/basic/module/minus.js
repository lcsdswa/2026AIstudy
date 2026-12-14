// 具名导出 formateDate 函数，接收一个 Date 对象，返回格式化后的 年-月-日 字符串
export function formateDate(date) {
    // 取日期对象的年份
    const year = date.getFullYear();
    // 取月份（getMonth 从 0 开始，所以要加 1），转成字符串并左侧补零到两位
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    // 取日，转成字符串并左侧补零到两位
    const day = date.getDate().toString().padStart(2, '0');
    // 用模板字符串拼成 YYYY-MM-DD 格式返回
    return `${year}-${month}-${day}`;
}
// 具名导出 minus 函数，接收两个数值参数，返回它们的差
export function minus(a, b) {
    return a - b;
}
// 默认导出 minus 函数，导入时可以不写具体名字
export default minus;

//导出formateDate和minus函数
// export { formateDate, minus };
