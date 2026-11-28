const express = require('express');
const cors = require('cors');
const path = require('path');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

const pool = new Pool({
  connectionString: "postgresql://quizz_time_win_user:gOGVU7bG8TVm0OMdZI1xQE1C1xoY1vO9@dpg-dc5c8onf3r2c73ebes5g-a/quizz_time_win",
  ssl: { rejectUnauthorized: false }
});

const port = process.env.PORT || 3000;

// Cria e atualiza as tabelas automaticamente
async function initDB() {
  try {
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

// Página inicial
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Rota de teste
app.get('/api/test', (req, res) => {
  res.json({ message: 'API is working!' });
});

// Submeter várias questões com o nome do autor
app.post('/api/submit-questions', async (req, res) => {
  const { questions } = req.body;

  if (!Array.isArray(questions) || questions.length === 0) {
    return res.status(400).json({ error: 'Nenhuma questão enviada.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const queryText = 'INSERT INTO questions (question, option1, option2, correct_answer, author) VALUES ($1, $2, $3, $4, $5)';

    for (const q of questions) {
      await client.query(queryText, [
        q.question,
        q.option1,
        q.option2,
        q.correctAnswer,
        q.author || 'Anónimo'
      ]);
    }

    await client.query('COMMIT');
    res.status(201).json({ message: `${questions.length} questões adicionadas com sucesso!` });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error inserting questions:', error);
    res.status(500).json({ error: 'Falha ao adicionar questões.' });
  } finally {
    client.release();
  }
});

// Obter 10 questões aleatórias para o jogo
app.get('/api/questions', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM questions ORDER BY RANDOM() LIMIT 10');
    res.json(result.rows);
  } catch (error) {
    console.error('Error retrieving questions:', error);
    res.status(500).json({ error: 'Erro ao carregar questões.' });
  }
});

// Guardar pontuação de um jogador
app.post('/api/scores', async (req, res) => {
  const { playerName, score, totalQuestions } = req.body;
  try {
    await pool.query(
      'INSERT INTO scores (player_name, score, total_questions) VALUES ($1, $2, $3)',
      [playerName, score, totalQuestions]
    );
    res.status(201).json({ message: 'Pontuação guardada com sucesso!' });
  } catch (error) {
    console.error('Error saving score:', error);
    res.status(500).json({ error: 'Erro ao guardar pontuação.' });
  }
});

// Listar ranking das pontuações
app.get('/api/scores', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT player_name, score, total_questions, played_at FROM scores ORDER BY score DESC, played_at DESC LIMIT 20'
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error retrieving scores:', error);
    res.status(500).json({ error: 'Erro ao carregar pontuações.' });
  }
});

// Gerar e descarregar o ficheiro de pontuações (.csv)
app.get('/api/scores/download', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT player_name, score, total_questions, played_at FROM scores ORDER BY played_at DESC'
    );
    let csv = 'Jogador,Pontuacao,Total Perguntas,Data\n';
    result.rows.forEach(row => {
      const dataFormatada = new Date(row.played_at).toLocaleString('pt-PT');
      csv += `"${row.player_name}",${row.score},${row.total_questions},"${dataFormatada}"\n`;
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="pontuacoes_quiz.csv"');
    res.status(200).send('\uFEFF' + csv);
  } catch (error) {
    console.error('Error generating CSV:', error);
    res.status(500).send('Erro ao gerar ficheiro de pontuações.');
  }
});

app.listen(port, () => {
  console.log(`Server running on port ${port}`);
});
