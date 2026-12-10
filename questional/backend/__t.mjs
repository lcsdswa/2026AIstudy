import mysql from 'mysql2/promise';
const pool = mysql.createPool({
    host: 'localhost', user: 'root', password: '123456', database: 'survey_db', port: 3306,
});
// 复刻当前 question.js /answer 里的两条 SQL
const answer = 45;
try {
    const [optionRows] = await pool.query('SELECT * FROM options WHERE id = ?', [answer]);
    console.log('optionRows =', JSON.stringify(optionRows));
    const isCorrect = optionRows[0].is_correct;
    const [result] = await pool.query(
        'INSERT INTO response_answers (question_id, is_correct) VALUES (?, ?)',
        [optionRows[0].question_id, isCorrect]
    );
    console.log('insert result =', JSON.stringify(result));
} catch (e) {
    console.log('SQL ERROR:', e.message);
}
await pool.end();
