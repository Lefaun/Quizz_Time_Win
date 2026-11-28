const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

const pool = new Pool({
  connectionString: "postgresql://quizz_time_win_user:gOGVU7bG8TVm0OMdZI1xQE1C1xoY1vO9@dpg-dc5c8onf3r2c73ebes5g-a/quizz_time_win",
  ssl: { rejectUnauthorized: false }
});

const port = process.env.PORT || 3000;

app.use(express.static(__dirname));


// Se o HTML e o styles.css estão na pasta raiz (junto ao servidor):
app.use(express.static(__dirname));
// Ajusta 'public' e 'nome-do-teu-ficheiro.html' conforme a tua estrutura de pastas
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Test route
app.get('/api/test', (req, res) => {
    res.json({ message: 'API is working!' });
});

// Submit multiple questions
app.post('/api/submit-questions', async (req, res) => {
    const { questions } = req.body;
    
    if (!Array.isArray(questions) || questions.length === 0) {
        return res.status(400).json({ error: 'No questions provided' });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        
        const queryText = 'INSERT INTO questions (question, option1, option2, correct_answer) VALUES ($1, $2, $3, $4)';
        
        for (const q of questions) {
            await client.query(queryText, [q.question, q.option1, q.option2, q.correctAnswer]);
        }
        
        await client.query('COMMIT');
        res.status(201).json({ message: `${questions.length} questions added successfully` });
    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Error inserting questions:', error);
        res.status(500).json({ error: 'Failed to add questions' });
    } finally {
        client.release();
    }
});
// Cria a tabela automaticamente se ela ainda não existir na base de dados
async function initDB() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS questions (
        id SERIAL PRIMARY KEY,
        question TEXT NOT NULL,
        option1 TEXT NOT NULL,
        option2 TEXT NOT NULL,
        correct_answer INTEGER NOT NULL
      );
    `);
    console.log('Tabela "questions" verificada/criada com sucesso!');
  } catch (err) {
    console.error('Erro ao criar tabela:', err);
  }
}

initDB();
// Get random questions
app.get('/api/questions', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM questions ORDER BY RANDOM() LIMIT 10');
        res.json(result.rows);
    } catch (error) {
        console.error('Error retrieving questions:', error);
        res.status(500).json({ error: 'Failed to retrieve questions' });
    }
});

app.listen(port, () => {
    console.log(`Server running on port ${port}`);
});
async function initDB() {
  try {
    // 1. Tabela de questões (adiciona a coluna author se ainda não existir)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS questions (
        id SERIAL PRIMARY KEY,
        question TEXT NOT NULL,
        option1 TEXT NOT NULL,
        option2 TEXT NOT NULL,
        correct_answer INTEGER NOT NULL,
        author TEXT DEFAULT 'Anónimo'
      );
    `);
    await pool.query(`ALTER TABLE questions ADD COLUMN IF NOT EXISTS author TEXT DEFAULT 'Anónimo';`);

    // 2. Tabela de pontuações
    await pool.query(`
      CREATE TABLE IF NOT EXISTS scores (
        id SERIAL PRIMARY KEY,
        player_name TEXT NOT NULL,
        score INTEGER NOT NULL,
        total_questions INTEGER NOT NULL,
        played_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Tabelas "questions" e "scores" prontas!');
  } catch (err) {
    console.error('Erro ao inicializar base de dados:', err);
  }
}
initDB();
