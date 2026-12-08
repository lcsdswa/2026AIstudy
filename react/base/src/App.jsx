import React, { useState, useRef } from 'react'
import './App.css'

function App() {
    const [age, setAge] = useState(18)//定义一个状态变量，初始值为18，setAge 是一个函数，用于更新状态变量的值。
    const list = ['red', 'green', 'blue']
    const usernameRef = useRef(null)
    const passwordRef = useRef(null)
    const login = () => {
        console.log(usernameRef.current.value, passwordRef.current.value)
    }


    return (<div>
        <h1>hello world</h1>
        <div>age:{age}</div>
        <button className="btn" onClick={() => { setAge(age + 1) }}>add</button>

        {
            list.map((item) => {
                return <div key={item}>{item}</div>
            })
        }

        <div className="login">
            <input placeholder="请输入用户名" ref={usernameRef} />
            <input placeholder="请输入密码" ref={passwordRef} />
            <button onClick={login}>登录</button>
        </div>

    </div>)
}

export default App