const { Pool } = require('pg');

const pool = new Pool({
    user: 'postgres',
    host: 'localhost',
    database: 'krikbuzz_live',
    password: '@Jarh2029',
    port: 5432,
});

pool.connect()
    .then(() => console.log('PostgreSQL Database Connected!'))
    .catch((error) => console.error('Database Connection Error:', error));

module.exports = pool;