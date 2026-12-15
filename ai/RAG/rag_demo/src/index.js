//项目入口
import { getEmbeddings, getVector } from './utils/index.js';
import { fileURLToPath } from 'url'
import path from 'path'
import { LocalIndex } from 'vectra'



//构建向量数据库
//往向量数据库中插入向量
export class SimpleRag {
    db = undefined//向量数据库
    indexPath = ''//数据库索引路径

    constructor(indexPath = '.vectra') {
        this.indexPath = path.join(fileURLToPath(import.meta.url), '..', indexPath)
    }

    async initialize() {
        const index = new LocalIndex(this.indexPath)//初始化索引
        if (!(await index.isIndexCreated())) {
            await index.createIndex()
        }
        this.db = index
    }

    async add(text) {
        const embeddings = await getEmbeddings(text)
        const res = []
        for (const embedding of embeddings) {
            res.push(await this.db.insertItem(embedding))
        }
        return res.map((item) => ({ id: item.id }))
    }

    async del(items) {
        if (!Array.isArray(items)) item = [items]
        const res = []
        for (const item of items) {
            await this.db.deleteItem(item.id)
            res.push(item.id)
        }
        return res
    }

    async query(text, topK = 5) {
        const vector = await getVector(text)
        const result = await this.db.queryItems(vector, text, topK)//做向量相似度查找
        return result.map(({ item, score }) => ({
            text: item.metadata.text,
            query: text,
            id: item.id,
            similarity: score,
        }))
    }

}
let rag = new SimpleRag()
rag.initialize()
rag.add('123434sdfrst42tsdfg4tsefwett2wrtsdfg4ttsfwe4wrsf')
rag.query('')