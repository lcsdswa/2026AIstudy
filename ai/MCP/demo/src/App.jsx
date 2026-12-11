import React, { useState } from 'react'
import './app.css'


function App() {
    const [input, setInput] = useState('你好，帮我列出目录下的文件')
    const [result, setResult] = useState('')
    const send = async () => {
        setResult('思考中...')
        const response = await fetch('http://localhost:3000/chat', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ msg: input })
        })
        const data = await response.json()
        console.log(data)
    }


    return (
        <div>
            <div className="app">
                <input type="text" defaultValue={input} onChange={e => setInput(e.target.value)} />
                <button onClick={send}>提交</button>
            </div>
            <div className="output" >{result}</div>
        </div>
    )
}

export default App