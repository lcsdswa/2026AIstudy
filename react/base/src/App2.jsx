import React, { useState } from 'react'
import Home from './Home'
import About from './About'

function App2() {
    const [nav, Setnav] = useState('home')

    return (
        <div>
            <div className="header" style={{ display: 'flex', gap: '20px' }}>
                <div onClick={() => { Setnav('home') }}>首页</div>
                <div onClick={() => { Setnav('about') }}>关于</div>
            </div>
            <div className="content">{
                nav === 'home' ? <Home></Home> : <About></About>
            }
            </div>
        </div>
    )
}

export default App2
