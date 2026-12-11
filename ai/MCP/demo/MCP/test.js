import { createClient } from './client.js'

const client = await createClient()


// console.log('sever 提供的 tools:');
// console.log(JSON.stringify(await client.listTools(), null, 2));//发现工具

const result = await client.callTool({//客户端指明调用某个工具函数
    // 调用ListFiles工具，查找当前目录下的所有文件
    name: 'ListFiles',
    arguments: {
        path: '.'
    }
})

console.log(result);
