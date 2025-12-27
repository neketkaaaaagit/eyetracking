document.addEventListener('DOMContentLoaded', () => {
  const PASS_SCORE = 85;
  const slideElements = Array.from(document.querySelectorAll('.slide'));
  const infoSlides = slideElements.filter(slide => slide.dataset.type === 'info');
  const testSlide = slideElements.find(slide => slide.dataset.type === 'test');
  const totalSlides = slideElements.length;
  const testTotal = Number(testSlide.dataset.points);
  const testIndex = slideElements.indexOf(testSlide);

  const state = {
    currentIndex: 0,
    completedSlides: new Set(),
    testScore: 0,
    testCompleted: false,
    terminated: false
  };

  const hasAPI = window.scorm_api && typeof window.scorm_api.Initialize === 'function';
  const learnerNameEl = document.getElementById('learner-name');

  if (hasAPI) {
    window.scorm_api.Initialize('');
    const name = window.scorm_api.GetValue('cmi.learner_name') || 'слушатель';
    learnerNameEl.textContent = name;
  }

  const nav = document.getElementById('slide-nav');
  slideElements.forEach((slide, index) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nav-btn';
    btn.textContent = index + 1;
    btn.addEventListener('click', () => showSlide(index));
    nav.appendChild(btn);
  });

  const navButtons = Array.from(nav.querySelectorAll('.nav-btn'));
  const prevBtn = document.getElementById('prev-slide');
  const nextBtn = document.getElementById('next-slide');
  const finishBtn = document.getElementById('finish-attempt');
  const progressFill = document.getElementById('progress-fill');
  const progressText = document.getElementById('progress-text');

  const scoreSlidesEl = document.getElementById('score-slides');
  const scoreSlidesTotalEl = document.getElementById('score-slides-total');
  const scoreTestEl = document.getElementById('score-test');
  const scoreTestTotalEl = document.getElementById('score-test-total');
  const scoreTotalEl = document.getElementById('score-total');
  const scoreStatusEl = document.getElementById('score-status');

  const infoTotal = infoSlides.reduce((sum, slide) => sum + Number(slide.dataset.points), 0);
  scoreSlidesTotalEl.textContent = infoTotal;
  scoreTestTotalEl.textContent = testTotal;

  const completeButtons = Array.from(document.querySelectorAll('[data-complete]'));
  completeButtons.forEach(button => {
    button.addEventListener('click', () => {
      const slide = button.closest('.slide');
      const slideIndex = slideElements.indexOf(slide);
      if (!state.completedSlides.has(slideIndex)) {
        state.completedSlides.add(slideIndex);
        button.disabled = true;
        button.textContent = 'Слайд засчитан';
        slide.classList.add('done');
      }
      updateScores();
      updateNav();
    });
  });

  const quizButton = document.getElementById('check-quiz');
  const quizResult = document.getElementById('quiz-result');
  const quizQuestions = Array.from(document.querySelectorAll('[data-question]'));

  quizButton.addEventListener('click', () => {
    let score = 0;
    quizQuestions.forEach(question => {
      const points = Number(question.dataset.points);
      const result = evaluateQuestion(question);
      question.classList.remove('correct', 'wrong');
      if (result.hasSelection) {
        question.classList.add(result.isCorrect ? 'correct' : 'wrong');
      }
      if (result.isCorrect) {
        score += points;
      }
    });
    state.testScore = score;
    state.testCompleted = true;
    quizResult.textContent = `Результат теста: ${score}/${testTotal} баллов.`;
    updateScores();
    updateNav();
  });

  prevBtn.addEventListener('click', () => showSlide(state.currentIndex - 1));
  nextBtn.addEventListener('click', () => showSlide(state.currentIndex + 1));

  finishBtn.addEventListener('click', () => {
    updateScores();
    if (hasAPI && !state.terminated) {
      window.scorm_api.Terminate('');
      state.terminated = true;
      finishBtn.disabled = true;
      finishBtn.textContent = 'Попытка завершена';
    }
  });

  function evaluateQuestion(question) {
    const correctRaw = question.dataset.correct || '';
    const correctValues = correctRaw.split(';').filter(Boolean).sort();
    if (question.dataset.type === 'multi') {
      const selectedValues = Array.from(question.querySelectorAll('input:checked'))
        .map(input => input.value)
        .sort();
      const hasSelection = selectedValues.length > 0;
      const isCorrect =
        hasSelection &&
        selectedValues.length === correctValues.length &&
        selectedValues.every((value, index) => value === correctValues[index]);
      return { isCorrect, hasSelection };
    }
    const selected = question.querySelector('input[type="radio"]:checked');
    const hasSelection = Boolean(selected);
    const isCorrect = hasSelection && selected.value === correctRaw;
    return { isCorrect, hasSelection };
  }

  function showSlide(index) {
    if (index < 0 || index >= slideElements.length) {
      return;
    }
    slideElements[state.currentIndex].classList.remove('active');
    state.currentIndex = index;
    slideElements[state.currentIndex].classList.add('active');
    updateProgress();
    updateNav();
    updateScormLocation();
  }

  function updateProgress() {
    const percent = ((state.currentIndex + 1) / totalSlides) * 100;
    progressFill.style.width = `${percent}%`;
    progressText.textContent = `Слайд ${state.currentIndex + 1} из ${totalSlides}`;
  }

  function updateNav() {
    navButtons.forEach((btn, index) => {
      btn.classList.toggle('active', index === state.currentIndex);
      btn.classList.toggle('done', state.completedSlides.has(index) || (index === testIndex && state.testCompleted));
    });
  }

  function getSlidesScore() {
    let total = 0;
    infoSlides.forEach(slide => {
      const index = slideElements.indexOf(slide);
      if (state.completedSlides.has(index)) {
        total += Number(slide.dataset.points);
      }
    });
    return total;
  }

  function updateScores() {
    const slideScore = getSlidesScore();
    const totalScore = slideScore + state.testScore;
    scoreSlidesEl.textContent = slideScore;
    scoreTestEl.textContent = state.testScore;
    scoreTotalEl.textContent = totalScore;

    if (totalScore >= PASS_SCORE) {
      scoreStatusEl.textContent = 'зачет';
      scoreStatusEl.style.color = 'var(--success)';
    } else {
      const missing = PASS_SCORE - totalScore;
      scoreStatusEl.textContent = `нужно еще ${missing}`;
      scoreStatusEl.style.color = 'var(--warning)';
    }

    updateScormScore(totalScore);
  }

  function updateScormScore(totalScore) {
    if (!hasAPI || state.terminated) {
      return;
    }
    const allInfoDone = infoSlides.every(slide => state.completedSlides.has(slideElements.indexOf(slide)));
    const completed = allInfoDone && state.testCompleted;
    const success = completed ? (totalScore >= PASS_SCORE ? 'passed' : 'failed') : 'unknown';

    window.scorm_api.SetValue('cmi.score.raw', String(totalScore));
    window.scorm_api.SetValue('cmi.score.min', '0');
    window.scorm_api.SetValue('cmi.score.max', '100');
    window.scorm_api.SetValue('cmi.score.scaled', (totalScore / 100).toFixed(2));
    window.scorm_api.SetValue('cmi.completion_status', completed ? 'completed' : 'incomplete');
    window.scorm_api.SetValue('cmi.success_status', success);
    if (typeof window.scorm_api.Commit === 'function') {
      window.scorm_api.Commit('');
    }
  }

  function updateScormLocation() {
    if (!hasAPI || state.terminated) {
      return;
    }
    window.scorm_api.SetValue('cmi.location', String(state.currentIndex + 1));
  }

  showSlide(0);
  updateScores();
});
