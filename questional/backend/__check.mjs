import mysql from 'mysql2/promise';
const pool = mysql.createPool({
    host: 'localhost', user: 'root', password: '123456', database: 'survey_db', port: 3306,
});
const [rows] = await pool.query('SELECT * FROM response_answers ORDER BY id DESC LIMIT 5');
console.log('--- response_answers (latest 5) ---');
console.log(JSON.stringify(rows, null, 2));
const [cnt] = await pool.query('SELECT COUNT(*) c FROM response_answers');
console.log('total rows:', cnt[0].c);
await pool.end();
