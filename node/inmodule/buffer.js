// const { Buffer } = require('node:buffer');

// const buf = Buffer.from('hello world', 'utf-8');
// console.log(buf.toString());

const { Blob } = require('node:buffer');

const buf = new Blob(['hello world']);
console.log(buf);


