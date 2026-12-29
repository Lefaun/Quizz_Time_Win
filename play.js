let questions = [];
let currentQuestionIndex = 0;
let score = 0;
let playerName = '';

// Pede o nome do jogador assim que a página carrega (ou lê do localStorage se veio do index.html)
function initPlayer() {
    const savedName = localStorage.getItem('quizPlayerName');
    if (savedName && savedName.trim() !== '') {
        playerName = savedName.trim();
        localStorage.removeItem('quizPlayerName'); // Limpa para perguntar na próxima vez
    } else {
        const inputName = prompt('Qual é o teu nome para jogar o Quiz?');
        playerName = (inputName && inputName.trim() !== '') ? inputName.trim() : 'Jogador Anónimo';
    }

    const playerDisplay = document.getElementById('playerNameDisplay');
    if (playerDisplay) {
        playerDisplay.textContent = `Jogador: ${playerName}`;
    }
}

async function fetchQuestions() {
    try {
        const response = await fetch('/api/questions');
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        questions = await response.json();

        if (!Array.isArray(questions) || questions.length === 0) {
            document.getElementById('questionContainer').innerHTML = 
                '<p>Ainda não existem questões na base de dados. Adiciona algumas primeiro!</p>';
            return;
        }

        shuffleQuestions();
        displayQuestion();
    } catch (error) {
        console.error('Error fetching questions:', error);
        document.getElementById('questionContainer').innerHTML = 
            '<p>Erro ao carregar questões. Por favor, tente novamente mais tarde.</p>';
    }
}

function shuffleQuestions() {
    for (let i = questions.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [questions[i], questions[j]] = [questions[j], questions[i]];
    }
}

function displayQuestion() {
    const questionContainer = document.getElementById('questionContainer');
    const scoreEl = document.getElementById('scoreValue');
    if (scoreEl) scoreEl.textContent = score;

    if (currentQuestionIndex >= questions.length) {
        showGameOver();
        return;
    }

    const question = questions[currentQuestionIndex];
    const options = [question.option1, question.option2];

    questionContainer.replaceChildren();
    const card = document.createElement('div');
    card.className = 'question-card';

    const author = document.createElement('p');
    author.className = 'question-author';
    const authorSmall = document.createElement('small');
    authorSmall.textContent = 'Submetida por: ';
    const authorName = document.createElement('strong');
    authorName.textContent = question.author || 'Anónimo';
    authorSmall.appendChild(authorName);
    author.appendChild(authorSmall);

    const heading = document.createElement('h2');
    heading.textContent = `Questão ${currentQuestionIndex + 1}`;
    const text = document.createElement('p');
    text.textContent = question.question;
    card.append(author, heading, text);

    options.forEach((option, index) => {
        const button = document.createElement('button');
        button.className = 'option-button';
        button.type = 'button';
        button.textContent = option;
        button.addEventListener('click', () => checkAnswer(index));
        card.appendChild(button);
    });
    questionContainer.appendChild(card);
}

function checkAnswer(selectedOption) {
    const question = questions[currentQuestionIndex];
    const buttons = document.querySelectorAll('.option-button');
    
    buttons.forEach(button => button.disabled = true);
    
    if (selectedOption === question.correct_answer) {
        score++;
        buttons[selectedOption].classList.add('correct');
    } else {
        buttons[selectedOption].classList.add('incorrect');
        if (buttons[question.correct_answer]) {
            buttons[question.correct_answer].classList.add('correct');
        }
    }

    setTimeout(() => {
        currentQuestionIndex++;
        displayQuestion();
    }, 1500);
}

async function showGameOver() {
    document.getElementById('questionContainer').style.display = 'none';
    document.getElementById('gameOver').style.display = 'block';
    document.getElementById('finalScore').textContent = `${score} / ${questions.length}`;

    // Guarda a pontuação na base de dados
    try {
        const response = await fetch('/api/scores', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                playerName: playerName,
                score: score,
                totalQuestions: questions.length
            })
        });
        if (!response.ok) throw new Error('Falha ao guardar pontuação');
        await loadScores();
    } catch (error) {
        console.error('Erro ao guardar pontuação:', error);
    }
}

async function loadScores() {
    const scoresList = document.getElementById('scoresList');
    if (!scoresList) return;

    try {
        const res = await fetch('/api/scores');
        const scores = await res.json();
        scoresList.replaceChildren();
        scores.forEach(score => {
            const item = document.createElement('li');
            const name = document.createElement('strong');
            name.textContent = score.player_name;
            item.append(name, document.createTextNode(`: ${score.score}/${score.total_questions} pontos`));
            scoresList.appendChild(item);
        });
    } catch (error) {
        console.error('Erro ao carregar ranking:', error);
    }
}

function restartGame() {
    const newName = prompt('Nome do jogador para a nova partida:', playerName);
    if (newName && newName.trim() !== '') {
        playerName = newName.trim();
        const playerDisplay = document.getElementById('playerNameDisplay');
        if (playerDisplay) playerDisplay.textContent = `Jogador: ${playerName}`;
    }

    currentQuestionIndex = 0;
    score = 0;
    document.getElementById('questionContainer').style.display = 'block';
    document.getElementById('gameOver').style.display = 'none';
    shuffleQuestions();
    displayQuestion();
}

initPlayer();
fetchQuestions();
loadScores();
