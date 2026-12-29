const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

const databaseUrl = process.env.DATABASE_URL;
const pool = databaseUrl
  ? new Pool({
      connectionString: databaseUrl,
      ssl: { rejectUnauthorized: false }
    })
  : null;

const memoryQuestions = [
  { id: 1, question: 'Qual é a capital de Portugal?', option1: 'Lisboa', option2: 'Porto', correct_answer: 0, author: 'Quiz' },
  { id: 2, question: 'Quanto é 5 + 3?', option1: '8', option2: '10', correct_answer: 0, author: 'Quiz' },
  { id: 3, question: 'Qual planeta é conhecido como o planeta vermelho?', option1: 'Vénus', option2: 'Marte', correct_answer: 1, author: 'Quiz' },
  { id: 4, question: 'Quantos dias tem uma semana?', option1: '7', option2: '5', correct_answer: 0, author: 'Quiz' },
  { id: 5, question: 'Qual é o maior oceano da Terra?', option1: 'Pacífico', option2: 'Atlântico', correct_answer: 0, author: 'Quiz' }
];
let memoryScores = [];
const fallbackDataFile = path.join(__dirname, 'data', 'quiz-state.json');
let nextMemoryQuestionId = memoryQuestions.length + 1;
let databaseAvailable = Boolean(pool);

function loadFallbackState() {
  try {
    if (!fs.existsSync(fallbackDataFile)) return;
    const saved = JSON.parse(fs.readFileSync(fallbackDataFile, 'utf8'));
    if (Array.isArray(saved.questions) && saved.questions.length > 0) {
      memoryQuestions.splice(0, memoryQuestions.length, ...saved.questions);
      nextMemoryQuestionId = Math.max(0, ...memoryQuestions.map(question => Number(question.id) || 0)) + 1;
    }
    if (Array.isArray(saved.scores)) memoryScores = saved.scores;
  } catch (error) {
    console.error('Erro ao restaurar dados locais do quiz:', error);
  }
}

function saveFallbackState() {
  try {
    fs.mkdirSync(path.dirname(fallbackDataFile), { recursive: true });
    fs.writeFileSync(fallbackDataFile, JSON.stringify({
      questions: memoryQuestions,
      scores: memoryScores
    }, null, 2));
  } catch (error) {
    console.error('Erro ao guardar dados locais do quiz:', error);
  }
}

loadFallbackState();

const port = process.env.PORT || 3000;

// Cria e atualiza as tabelas automaticamente
async function initDB() {
  if (!pool) {
    databaseAvailable = false;
    console.log('DATABASE_URL não definida: a utilizar perguntas e pontuações em ficheiro local.');
    saveFallbackState();
    return;
  }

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
    for (const question of memoryQuestions) {
      await pool.query(
        `INSERT INTO questions (question, option1, option2, correct_answer, author)
         SELECT $1, $2, $3, $4, $5
         WHERE NOT EXISTS (
           SELECT 1 FROM questions
           WHERE question = $1 AND option1 = $2 AND option2 = $3
         )`,
        [question.question, question.option1, question.option2, question.correct_answer, question.author]
      );
    }
    databaseAvailable = true;
    console.log('Tabelas "questions" e "scores" prontas!');
  } catch (err) {
    databaseAvailable = false;
    saveFallbackState();
    console.error('Erro ao inicializar base de dados:', err);
  }
}

// Página inicial
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/pontuacoes.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'pontuacoes.html'));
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

  const invalidQuestion = questions.some(q =>
    !q.question?.trim() ||
    !q.option1?.trim() ||
    !q.option2?.trim() ||
    ![0, 1].includes(Number(q.correctAnswer))
  );
  if (invalidQuestion) {
    return res.status(400).json({ error: 'Preenche todas as questões e opções corretamente.' });
  }

  if (!databaseAvailable) {
    for (const question of questions) {
      memoryQuestions.push({
        id: nextMemoryQuestionId++,
        question: question.question.trim(),
        option1: question.option1.trim(),
        option2: question.option2.trim(),
        correct_answer: Number(question.correctAnswer),
        author: typeof question.author === 'string' && question.author.trim()
          ? question.author.trim().slice(0, 80)
          : 'Anónimo'
      });
    }
    saveFallbackState();
    return res.status(201).json({ message: `${questions.length} questões adicionadas com sucesso!` });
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
        Number(q.correctAnswer),
        typeof q.author === 'string' && q.author.trim() ? q.author.trim().slice(0, 80) : 'Anónimo'
      ]);
    }

    await client.query('COMMIT');
    res.status(201).json({ message: `${questions.length} questões adicionadas com sucesso!` });
  } catch (error) {
    await client.query('ROLLBACK');
    databaseAvailable = false;
    for (const question of questions) {
      memoryQuestions.push({
        id: nextMemoryQuestionId++,
        question: question.question.trim(),
        option1: question.option1.trim(),
        option2: question.option2.trim(),
        correct_answer: Number(question.correctAnswer),
        author: typeof question.author === 'string' && question.author.trim()
          ? question.author.trim().slice(0, 80)
          : 'Anónimo'
      });
    }
    saveFallbackState();
    console.error('Error inserting questions:', error);
    res.status(201).json({ message: `${questions.length} questões guardadas localmente após falha da base de dados.` });
  } finally {
    client.release();
  }
});

// Obter 10 questões aleatórias para o jogo
app.get('/api/questions', async (req, res) => {
  if (!databaseAvailable) {
    return res.json([...memoryQuestions].sort(() => Math.random() - 0.5).slice(0, 10));
  }

  try {
    const result = await pool.query('SELECT * FROM questions ORDER BY RANDOM() LIMIT 10');
    res.json(result.rows);
  } catch (error) {
    databaseAvailable = false;
    saveFallbackState();
    console.error('Error retrieving questions:', error);
    res.json([...memoryQuestions].sort(() => Math.random() - 0.5).slice(0, 10));
  }
});

// Guardar pontuação de um jogador
app.post('/api/scores', async (req, res) => {
  const { playerName, score, totalQuestions } = req.body;
  const cleanName = typeof playerName === 'string' ? playerName.trim().slice(0, 80) : '';
  const cleanScore = Number(score);
  const cleanTotal = Number(totalQuestions);

  if (!cleanName || !Number.isInteger(cleanScore) || !Number.isInteger(cleanTotal) ||
      cleanScore < 0 || cleanTotal < 1 || cleanScore > cleanTotal) {
    return res.status(400).json({ error: 'Dados de pontuação inválidos.' });
  }

  if (!databaseAvailable) {
    memoryScores.push({
      player_name: cleanName,
      score: cleanScore,
      total_questions: cleanTotal,
      played_at: new Date().toISOString()
    });
    memoryScores.sort((a, b) => b.score - a.score || new Date(b.played_at) - new Date(a.played_at));
    memoryScores = memoryScores.slice(0, 20);
    saveFallbackState();
    return res.status(201).json({ message: 'Pontuação guardada com sucesso!' });
  }

  try {
    await pool.query(
      'INSERT INTO scores (player_name, score, total_questions) VALUES ($1, $2, $3)',
      [cleanName, cleanScore, cleanTotal]
    );
    res.status(201).json({ message: 'Pontuação guardada com sucesso!' });
  } catch (error) {
    databaseAvailable = false;
    memoryScores.push({
      player_name: cleanName,
      score: cleanScore,
      total_questions: cleanTotal,
      played_at: new Date().toISOString()
    });
    memoryScores.sort((a, b) => b.score - a.score || new Date(b.played_at) - new Date(a.played_at));
    memoryScores = memoryScores.slice(0, 20);
    saveFallbackState();
    console.error('Error saving score:', error);
    res.status(201).json({ message: 'Pontuação guardada localmente.' });
  }
});

// Listar ranking das pontuações
app.get('/api/scores', async (req, res) => {
  if (!databaseAvailable) {
    return res.json(memoryScores);
  }

  try {
    const result = await pool.query(
      'SELECT player_name, score, total_questions, played_at FROM scores ORDER BY score DESC, played_at DESC LIMIT 20'
    );
    res.json(result.rows);
  } catch (error) {
    databaseAvailable = false;
    console.error('Error retrieving scores:', error);
    res.json(memoryScores);
  }
});

async function startServer() {
  await initDB();
  app.listen(port, () => {
    console.log(`Server running on port ${port}`);
  });
}

startServer();
