import React, { useRef, useState } from 'react'
import './app.css'

function App() {
    const inputRef = useRef(null)
    const [output, setOutput] = useState('')
    const send = async () => {
        if (!inputRef.current.value) {
            return
        }
        setOutput('思考中...')
        //将用户的输入发送给LLM
        const endPoint = 'https://api.deepseek.com/chat/completions'
        const headers = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer `,
        }
        const response = await fetch(endPoint, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                model: 'deepseek-flash',
                messages: [{
                    role: 'user',
                    content: inputRef.current.value,
                }],
                stream: true,
            })
        })
        // const data = await response.json()
        // console.log(data)
        // setOutput(data.choices[0].message.content)

        //获取LLM的流式反应
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let done = false
        let buffer = ''
        while (!done) {
            const { done: doneFlag, value } = await reader.read()
            done = doneFlag
            const chunkValue = buffer + decoder.decode(value)
            buffer = ''
            const lines = chunkValue.split('\n').filter(line => line.startsWith('data:'))
            for (let i = 0; i < lines.length; i++) {
                const line = lines[i]
                const incoming = line.slice(6)
                if () { }
            }
        }

    }
    setOutput(buffer)
}

return (
    < div >
        <div className="input">
            <input type="text" placeholder='请输入' ref={inputRef} />
            <button onClick={send}>发送</button>
        </div>

        <div className="output">{output}</div>
    </div >
)


export default App