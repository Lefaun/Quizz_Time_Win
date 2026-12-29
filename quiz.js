document.getElementById('addQuestion').addEventListener('click', function() {
    const container = document.createElement('div');
    container.className = 'submit-form';
    container.innerHTML = `
        <div class="form-group">
            <label>Questão:</label>
            <input type="text" class="question" required>
        </div>
        <div class="form-group">
            <label>Opção 1:</label>
            <input type="text" class="option1" required>
        </div>
        <div class="form-group">
            <label>Opção 2:</label>
            <input type="text" class="option2" required>
        </div>
        <div class="form-group">
            <label>Resposta Correta:</label>
            <select class="correctAnswer" required>
                <option value="0">Opção 1</option>
                <option value="1">Opção 2</option>
            </select>
        </div>
    `;
    document.getElementById('questionsContainer').appendChild(container);
});

document.getElementById('startPlayBtn')?.addEventListener('click', () => {
    window.location.href = 'play.html';
});
let currentPlayer = '';

document.getElementById('playQuizBtn').addEventListener('click', async () => {
    const name = prompt('Qual é o teu nome para começares o Quiz?');
    if (!name || !name.trim()) {
        alert('Por favor, insere o teu nome para jogar!');
        return;
    }

    currentPlayer = name.trim();
    document.getElementById('welcomePlayer').textContent = `Jogador: ${currentPlayer}`;
    document.getElementById('quizPlayArea').style.display = 'block';

    // Busca as questões ao servidor
    const res = await fetch('/api/questions');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const questions = await res.json();
    iniciarJogo(questions);
});

function iniciarJogo(questions) {
    const container = document.getElementById('gameContainer');
    let currentIndex = 0;
    let score = 0;

    function mostrarPergunta() {
        if (currentIndex >= questions.length) {
            finalizarJogo(score, questions.length);
            return;
        }

        const q = questions[currentIndex];
        container.innerHTML = `
            <p><small>Criada por: <strong>${q.author || 'Anónimo'}</strong></small></p>
            <h4>${currentIndex + 1}. ${q.question}</h4>
            <button type="button" onclick="responder(0)">${q.option1}</button>
            <button type="button" onclick="responder(1)">${q.option2}</button>
        `;
    }

    window.responder = (escolha) => {
        if (escolha === questions[currentIndex].correct_answer) {
            score++;
        }
        currentIndex++;
        mostrarPergunta();
    };

    mostrarPergunta();
}

async function finalizarJogo(score, total) {
    document.getElementById('gameContainer').innerHTML = `
        <h4>Fim do Quiz, ${currentPlayer}!</h4>
        <p>Acertaste <strong>${score}</strong> de <strong>${total}</strong> perguntas.</p>
    `;

    // Guarda a pontuação na base de dados
    await fetch('/api/scores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            playerName: currentPlayer,
            score: score,
            totalQuestions: total
        })
    });

    carregarPontuacoes();
}

async function carregarPontuacoes() {
    const res = await fetch('/api/scores');
    const scores = await res.json();
    const list = document.getElementById('scoresList');
    list.innerHTML = scores
        .map(s => `<li><strong>${s.player_name}</strong>: ${s.score}/${s.total_questions} pontos</li>`)
        .join('');
}

// Carrega o ranking assim que a página abre
carregarPontuacoes();
document.getElementById('quizForm').addEventListener('submit', async function(e) {
    e.preventDefault();
    
    const statusMessage = document.getElementById('submitResult');
    statusMessage.textContent = 'Enviando questões...';
    statusMessage.className = '';

    const questions = [];
    const forms = document.getElementsByClassName('submit-form');
    const author = document.getElementById('authorName')?.value.trim();
    if (!author) {
        statusMessage.textContent = 'Indica o teu nome antes de enviar.';
        statusMessage.className = 'error';
        return;
    }
    
    for (let form of forms) {
        questions.push({
            question: form.querySelector('.question').value,
            option1: form.querySelector('.option1').value,
            option2: form.querySelector('.option2').value,
            correctAnswer: parseInt(form.querySelector('.correctAnswer').value),
            author
        });
    }

    try {
        const response = await fetch('/api/submit-questions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ questions })
        });

        const result = await response.json();
        
        if (response.ok) {
            statusMessage.textContent = `${questions.length} questões adicionadas com sucesso!`;
            statusMessage.className = 'success';
            this.reset();
            // Remove additional question forms
            const container = document.getElementById('questionsContainer');
            while (container.children.length > 1) {
                container.removeChild(container.lastChild);
            }
        } else {
            statusMessage.textContent = `Erro: ${result.error}`;
            statusMessage.className = 'error';
        }
    } catch (error) {
        statusMessage.textContent = 'Falha ao enviar questões. Por favor, tente novamente.';
        statusMessage.className = 'error';
        console.error('Erro:', error);
    }
});
