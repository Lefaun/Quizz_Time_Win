async function loadScoresPage() {
    const status = document.getElementById('scoresStatus');
    const table = document.getElementById('scoresTable');
    const body = document.getElementById('scoresTableBody');

    try {
        const response = await fetch('/api/scores');
        if (!response.ok) throw new Error('Falha ao carregar pontuações');

        const scores = await response.json();
        body.replaceChildren();

        if (!Array.isArray(scores) || scores.length === 0) {
            status.textContent = 'Ainda não existem pontuações.';
            table.hidden = true;
            return;
        }

        status.hidden = true;
        table.hidden = false;

        scores.forEach((score, index) => {
            const row = document.createElement('tr');

            const position = document.createElement('td');
            position.textContent = String(index + 1);

            const player = document.createElement('td');
            player.textContent = score.player_name;

            const result = document.createElement('td');
            result.textContent = `${score.score}/${score.total_questions}`;

            const date = document.createElement('td');
            date.textContent = score.played_at
                ? new Date(score.played_at).toLocaleString('pt-PT')
                : '-';

            row.append(position, player, result, date);
            body.appendChild(row);
        });
    } catch (error) {
        console.error(error);
        status.textContent = 'Não foi possível carregar as pontuações.';
        table.hidden = true;
    }
}

loadScoresPage();
