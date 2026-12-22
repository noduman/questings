(() => {
  "use strict";

  const STORAGE_MISTAKES = "netquiz_mistakes_v1";
  const STORAGE_SESSION = "netquiz_session_v1";
  const STORAGE_THEME = "netquiz_theme_v1";
  const STORAGE_SEEN = "netquiz_seen_v1";
  const STORAGE_PREFS = "netquiz_prefs_v1";

  const el = {
    homeBtn: document.getElementById("homeBtn"),
    mistakesNavBtn: document.getElementById("mistakesNavBtn"),
    mistakesCountBadge: document.getElementById("mistakesCountBadge"),
    themeToggleBtn: document.getElementById("themeToggleBtn"),
    themeIcon: document.getElementById("themeIcon"),

    loadingView: document.getElementById("loadingView"),
    errorView: document.getElementById("errorView"),
    errorMessage: document.getElementById("errorMessage"),
    retryLoadBtn: document.getElementById("retryLoadBtn"),

    startView: document.getElementById("startView"),
    totalQuestionsInfo: document.getElementById("totalQuestionsInfo"),
    statTotal: document.getElementById("statTotal"),
    statMistakes: document.getElementById("statMistakes"),
    statSession: document.getElementById("statSession"),
    categorySelector: document.getElementById("categorySelector"),
    categoryHint: document.getElementById("categoryHint"),
    countSelector: document.getElementById("countSelector"),
    shuffleOptionsToggle: document.getElementById("shuffleOptionsToggle"),
    noRepeatToggle: document.getElementById("noRepeatToggle"),
    noRepeatLabel: document.getElementById("noRepeatLabel"),
    cycleStatusRow: document.getElementById("cycleStatusRow"),
    cycleStatusText: document.getElementById("cycleStatusText"),
    resetCycleBtn: document.getElementById("resetCycleBtn"),
    cycleProgressBar: document.getElementById("cycleProgressBar"),
    startBtn: document.getElementById("startBtn"),
    resumeBtn: document.getElementById("resumeBtn"),
    startMistakesFromHomeBtn: document.getElementById("startMistakesFromHomeBtn"),

    quizView: document.getElementById("quizView"),
    modeTag: document.getElementById("modeTag"),
    progressText: document.getElementById("progressText"),
    liveCorrect: document.getElementById("liveCorrect"),
    liveWrong: document.getElementById("liveWrong"),
    progressBar: document.getElementById("progressBar"),
    questionIdLabel: document.getElementById("questionIdLabel"),
    questionText: document.getElementById("questionText"),
    optionsList: document.getElementById("optionsList"),
    feedbackBar: document.getElementById("feedbackBar"),
    feedbackIcon: document.getElementById("feedbackIcon"),
    feedbackText: document.getElementById("feedbackText"),
    finishEarlyBtn: document.getElementById("finishEarlyBtn"),
    nextBtn: document.getElementById("nextBtn"),

    resultsView: document.getElementById("resultsView"),
    resultsEyebrow: document.getElementById("resultsEyebrow"),
    resultsTitle: document.getElementById("resultsTitle"),
    resultsSubtitle: document.getElementById("resultsSubtitle"),
    resCorrect: document.getElementById("resCorrect"),
    resWrong: document.getElementById("resWrong"),
    resPercent: document.getElementById("resPercent"),
    reviewMistakesAfterBtn: document.getElementById("reviewMistakesAfterBtn"),
    restartBtn: document.getElementById("restartBtn"),
    backHomeFromResultsBtn: document.getElementById("backHomeFromResultsBtn"),
    sessionMistakesBlock: document.getElementById("sessionMistakesBlock"),
    sessionMistakesList: document.getElementById("sessionMistakesList"),

    mistakesView: document.getElementById("mistakesView"),
    mistakesSubtitle: document.getElementById("mistakesSubtitle"),
    practiceMistakesBtn: document.getElementById("practiceMistakesBtn"),
    clearMistakesBtn: document.getElementById("clearMistakesBtn"),
    clearConfirmBar: document.getElementById("clearConfirmBar"),
    confirmClearYes: document.getElementById("confirmClearYes"),
    confirmClearNo: document.getElementById("confirmClearNo"),
    mistakesEmpty: document.getElementById("mistakesEmpty"),
    goStartFromEmptyBtn: document.getElementById("goStartFromEmptyBtn"),
    mistakesList: document.getElementById("mistakesList"),
    backHomeFromMistakesBtn: document.getElementById("backHomeFromMistakesBtn"),
    mistakesFooterInfo: document.getElementById("mistakesFooterInfo"),
  };

  let allQuestions = [];
  let noPatternQuestions = [];
  let questionsById = new Map();
  let selectedCategory = "all"; // "all" | "no-pattern"
  let selectedCount = 0; // 0 = all
  let mistakesMap = new Map(); // id -> { id, lastWrongText, wrongCount, updatedAt }
  let seenIds = new Set(); // answered question IDs in the current no-repeat cycle
  let activeSession = null;
  let currentView = "loading";

  const RE_TOLKO = /(^|[^а-яё])только([^а-яё]|$)/i;
  const RE_ILI = /(^|[^а-яё])или([^а-яё]|$)/i;
  const RE_I = /(^|[^а-яё])и([^а-яё]|$)/i;

  function isPatternFree(q) {
    if (!q || !Array.isArray(q.options) || q.options.length < 2) return false;
    const correct = q.options.find((o) => o.isCorrect);
    const wrongs = q.options.filter((o) => !o.isCorrect);
    if (!correct || wrongs.length === 0) return false;

    const cT = correct.text.trim();
    const cL = cT.length;
    const cW = cT.split(/\s+/).filter(Boolean).length;
    const lens = q.options.map((o) => o.text.trim().length).sort((a, b) => b - a);
    const gap = lens[0] - lens[1];
    const avgW = wrongs.reduce((sum, o) => sum + o.text.trim().length, 0) / wrongs.length;

    if (gap >= 11 && cL === lens[0]) return false;
    if (cL >= 51) return false;
    if (cW >= 8) return false;
    if (avgW > 0 && cL >= 1.5 * avgW && cL >= 20) return false;
    if (cT.includes("(") && !wrongs.some((o) => o.text.includes("("))) return false;
    if (RE_ILI.test(cT)) return false;
    if (wrongs.some((o) => RE_TOLKO.test(o.text)) && !RE_TOLKO.test(cT)) return false;
    if (RE_I.test(cT) && !wrongs.some((o) => RE_I.test(o.text)) && cL >= 20) return false;

    return true;
  }

  function getCategoryPool(category) {
    return category === "no-pattern" ? noPatternQuestions : allQuestions;
  }

  function updateCategoryUI() {
    el.categorySelector.querySelectorAll(".seg-btn").forEach((b) => {
      const cat = b.dataset.category;
      const isActive = cat === selectedCategory;
      b.classList.toggle("active", isActive);
      if (cat === "all") {
        b.textContent = `Все вопросы (${allQuestions.length})`;
      } else if (cat === "no-pattern") {
        b.textContent = `Без паттернов (${noPatternQuestions.length})`;
      }
    });

    const pool = getCategoryPool(selectedCategory);
    el.statTotal.textContent = String(pool.length);

    if (selectedCategory === "no-pattern") {
      el.categoryHint.textContent =
        "Порты, уровни OSI, IP/CIDR, команды, протоколы, числа — ответы нельзя вычислить по длине или словам-маркерам.";
      el.totalQuestionsInfo.textContent =
        `Категория «Без паттернов»: ${pool.length} из ${allQuestions.length} вопросов, где длина и маркеры не подсказывают ответ.`;
    } else {
      el.categoryHint.textContent = "Все вопросы из базы";
      el.totalQuestionsInfo.textContent =
        `В базе ${allQuestions.length} вопросов. При нажатии «Начать» порядок перемешивается.`;
    }

    el.noRepeatLabel.textContent = `Без повторов (пройти все ${pool.length})`;
  }

  function safeReadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function safeWriteJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore storage quota errors
    }
  }

  function shuffle(array) {
    const arr = array.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function initTheme() {
    const saved = localStorage.getItem(STORAGE_THEME);
    if (saved === "light" || saved === "dark") {
      document.documentElement.setAttribute("data-theme", saved);
    }
    updateThemeIcon();
  }

  function isDarkActive() {
    const explicit = document.documentElement.getAttribute("data-theme");
    if (explicit) return explicit === "dark";
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  }

  function updateThemeIcon() {
    el.themeIcon.textContent = isDarkActive() ? "☀️" : "🌙";
  }

  function toggleTheme() {
    const next = isDarkActive() ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem(STORAGE_THEME, next);
    } catch {
      // ignore
    }
    updateThemeIcon();
  }

  function loadMistakes() {
    const raw = safeReadJSON(STORAGE_MISTAKES, []);
    mistakesMap = new Map();
    if (Array.isArray(raw)) {
      for (const item of raw) {
        if (item && questionsById.has(item.id)) {
          mistakesMap.set(item.id, item);
        }
      }
    }
    updateMistakeBadges();
  }

  function saveMistakes() {
    safeWriteJSON(STORAGE_MISTAKES, Array.from(mistakesMap.values()));
    updateMistakeBadges();
  }

  function updateMistakeBadges() {
    const count = mistakesMap.size;
    el.mistakesCountBadge.textContent = String(count);
    el.statMistakes.textContent = String(count);
    el.startMistakesFromHomeBtn.classList.toggle("hidden", count === 0);
    el.startMistakesFromHomeBtn.textContent = `Работа над ошибками (${count})`;
  }

  function loadSeen() {
    const raw = safeReadJSON(STORAGE_SEEN, []);
    seenIds = new Set();
    if (Array.isArray(raw)) {
      for (const id of raw) {
        if (questionsById.has(id)) {
          seenIds.add(id);
        }
      }
    }
  }

  function saveSeen() {
    safeWriteJSON(STORAGE_SEEN, Array.from(seenIds));
  }

  function loadPrefs() {
    const prefs = safeReadJSON(STORAGE_PREFS, null);
    if (!prefs || typeof prefs !== "object") return;
    if (typeof prefs.shuffleOptions === "boolean") {
      el.shuffleOptionsToggle.checked = prefs.shuffleOptions;
    }
    if (typeof prefs.noRepeat === "boolean") {
      el.noRepeatToggle.checked = prefs.noRepeat;
    }
    if (typeof prefs.selectedCategory === "string" && ["all", "no-pattern"].includes(prefs.selectedCategory)) {
      selectedCategory = prefs.selectedCategory;
    }
    if (typeof prefs.selectedCount === "number" && [0, 25, 50, 100].includes(prefs.selectedCount)) {
      selectedCount = prefs.selectedCount;
      el.countSelector.querySelectorAll(".seg-btn").forEach((b) => {
        b.classList.toggle("active", Number(b.dataset.count) === selectedCount);
      });
    }
  }

  function savePrefs() {
    safeWriteJSON(STORAGE_PREFS, {
      shuffleOptions: el.shuffleOptionsToggle.checked,
      noRepeat: el.noRepeatToggle.checked,
      selectedCategory,
      selectedCount,
    });
  }

  function updateCycleUI() {
    const pool = getCategoryPool(selectedCategory);
    const total = pool.length;
    const seen = pool.reduce((cnt, q) => cnt + (seenIds.has(q.id) ? 1 : 0), 0);
    const remaining = Math.max(0, total - seen);
    const pct = total > 0 ? Math.round((seen / total) * 100) : 0;
    const enabled = el.noRepeatToggle.checked;

    el.cycleStatusRow.classList.toggle("disabled", !enabled);
    el.cycleProgressBar.style.width = `${pct}%`;
    el.resetCycleBtn.classList.toggle("hidden", seen === 0);

    if (seen >= total && total > 0) {
      el.cycleStatusText.textContent = `Цикл завершён: ${seen} из ${total}. Следующий запуск начнёт новый круг.`;
    } else {
      el.cycleStatusText.textContent = `Пройдено без повторов: ${seen} из ${total} (осталось ${remaining})`;
    }
  }

  function loadSession() {
    const s = safeReadJSON(STORAGE_SESSION, null);
    if (
      s &&
      Array.isArray(s.items) &&
      s.items.length > 0 &&
      typeof s.index === "number" &&
      s.index >= 0 &&
      s.index < s.items.length
    ) {
      activeSession = s;
    } else {
      activeSession = null;
    }
  }

  function saveSession() {
    if (activeSession) {
      safeWriteJSON(STORAGE_SESSION, activeSession);
    } else {
      try {
        localStorage.removeItem(STORAGE_SESSION);
      } catch {
        // ignore
      }
    }
  }

  function showView(name) {
    currentView = name;
    el.loadingView.classList.toggle("hidden", name !== "loading");
    el.errorView.classList.toggle("hidden", name !== "error");
    el.startView.classList.toggle("hidden", name !== "start");
    el.quizView.classList.toggle("hidden", name !== "quiz");
    el.resultsView.classList.toggle("hidden", name !== "results");
    el.mistakesView.classList.toggle("hidden", name !== "mistakes");
    el.clearConfirmBar.classList.add("hidden");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function renderStartView() {
    updateCategoryUI();
    updateMistakeBadges();
    updateCycleUI();

    if (activeSession) {
      const done = activeSession.correct + activeSession.wrong;
      el.statSession.textContent = `${done}/${activeSession.items.length}`;
      el.resumeBtn.classList.remove("hidden");
      el.resumeBtn.textContent = `Продолжить (${done} из ${activeSession.items.length})`;
    } else {
      el.statSession.textContent = "Нет";
      el.resumeBtn.classList.add("hidden");
    }

    showView("start");
  }

  function buildSessionItems(questionList, shuffleOptions) {
    return shuffle(questionList).map((q) => {
      const indices = q.options.map((_, idx) => idx);
      return {
        id: q.id,
        optionOrder: shuffleOptions ? shuffle(indices) : indices,
      };
    });
  }

  function startQuiz(mode) {
    const shuffleOptions = el.shuffleOptionsToggle.checked;
    let pool = [];
    const category = mode === "mistakes" ? "all" : selectedCategory;
    if (mode === "mistakes") {
      pool = Array.from(mistakesMap.keys())
        .map((id) => questionsById.get(id))
        .filter(Boolean);
      if (pool.length === 0) {
        renderMistakesView();
        return;
      }
    } else {
      const basePool = getCategoryPool(category);
      const noRepeat = el.noRepeatToggle.checked;
      let candidates = basePool;
      if (noRepeat) {
        let unseen = basePool.filter((q) => !seenIds.has(q.id));
        if (unseen.length === 0) {
          basePool.forEach((q) => seenIds.delete(q.id));
          saveSeen();
          unseen = basePool;
        }
        candidates = unseen;
      }
      pool = shuffle(candidates);
      if (selectedCount > 0 && selectedCount < pool.length) {
        pool = pool.slice(0, selectedCount);
      }
    }

    activeSession = {
      mode,
      category,
      items: buildSessionItems(pool, shuffleOptions),
      index: 0,
      answered: false,
      selectedOptionIdx: null,
      correct: 0,
      wrong: 0,
      sessionMistakes: [], // { id, wrongText }
    };
    saveSession();
    renderCurrentQuestion();
  }

  function renderCurrentQuestion() {
    if (!activeSession || activeSession.index >= activeSession.items.length) {
      finishQuiz();
      return;
    }

    const entry = activeSession.items[activeSession.index];
    const q = questionsById.get(entry.id);
    if (!q) {
      activeSession.index++;
      renderCurrentQuestion();
      return;
    }

    const total = activeSession.items.length;
    const num = activeSession.index + 1;
    const answeredCount = activeSession.correct + activeSession.wrong;

    const isHardMode =
      activeSession.mode !== "mistakes" && activeSession.category === "no-pattern";
    el.modeTag.textContent =
      activeSession.mode === "mistakes"
        ? "Работа над ошибками"
        : isHardMode
          ? "Без паттернов"
          : "Основной тест";
    el.modeTag.classList.toggle("mistakes-mode", activeSession.mode === "mistakes");
    el.modeTag.classList.toggle("hard-mode", isHardMode);
    el.progressText.textContent = `Вопрос ${num} из ${total}`;
    el.liveCorrect.textContent = String(activeSession.correct);
    el.liveWrong.textContent = String(activeSession.wrong);
    el.progressBar.style.width = `${Math.round((answeredCount / total) * 100)}%`;

    el.questionIdLabel.textContent = `Вопрос #${q.id}`;
    el.questionText.textContent = q.question;

    el.optionsList.innerHTML = "";
    const wasAnswered = activeSession.answered;
    const chosenOrigIdx = activeSession.selectedOptionIdx;

    entry.optionOrder.forEach((origIdx, displayIdx) => {
      const opt = q.options[origIdx];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "option-btn";
      btn.dataset.origIdx = String(origIdx);

      const key = document.createElement("span");
      key.className = "option-key";
      key.textContent = String(displayIdx + 1);

      const txt = document.createElement("span");
      txt.className = "option-text";
      txt.textContent = opt.text;

      const state = document.createElement("span");
      state.className = "option-state";

      if (wasAnswered) {
        btn.disabled = true;
        if (opt.isCorrect) {
          btn.classList.add("correct");
          state.textContent = "✓";
        } else if (origIdx === chosenOrigIdx) {
          btn.classList.add("wrong");
          state.textContent = "✕";
        } else {
          btn.classList.add("dimmed");
        }
      } else {
        btn.addEventListener("click", () => selectOption(origIdx));
      }

      btn.appendChild(key);
      btn.appendChild(txt);
      btn.appendChild(state);
      el.optionsList.appendChild(btn);
    });

    if (wasAnswered) {
      const chosenOpt = q.options[chosenOrigIdx];
      const isRight = Boolean(chosenOpt && chosenOpt.isCorrect);
      showFeedback(isRight, activeSession.mode === "mistakes");
      el.nextBtn.disabled = false;
      el.nextBtn.textContent = num === total ? "Показать результат" : "Далее →";
    } else {
      el.feedbackBar.className = "feedback-bar hidden";
      el.nextBtn.disabled = true;
      el.nextBtn.textContent = num === total ? "Показать результат" : "Далее →";
    }

    showView("quiz");
  }

  function showFeedback(isCorrect, isMistakesMode) {
    el.feedbackBar.classList.remove("hidden", "correct", "wrong");
    if (isCorrect) {
      el.feedbackBar.classList.add("correct");
      el.feedbackIcon.textContent = "✓";
      el.feedbackText.textContent = isMistakesMode
        ? "Верно! Вопрос убран из списка «Работа над ошибками»."
        : "Верно!";
    } else {
      el.feedbackBar.classList.add("wrong");
      el.feedbackIcon.textContent = "✕";
      el.feedbackText.textContent =
        "Неверно. Правильный ответ подсвечен зелёным, вопрос добавлен в «Работу над ошибками».";
    }
  }

  function selectOption(origIdx) {
    if (!activeSession || activeSession.answered) return;

    const entry = activeSession.items[activeSession.index];
    const q = questionsById.get(entry.id);
    if (!q || !q.options[origIdx]) return;

    const chosen = q.options[origIdx];
    activeSession.answered = true;
    activeSession.selectedOptionIdx = origIdx;

    if (activeSession.mode === "all" && el.noRepeatToggle.checked) {
      seenIds.add(q.id);
      saveSeen();
    }

    if (chosen.isCorrect) {
      activeSession.correct++;
      if (activeSession.mode === "mistakes" && mistakesMap.has(q.id)) {
        mistakesMap.delete(q.id);
        saveMistakes();
      }
    } else {
      activeSession.wrong++;
      const prev = mistakesMap.get(q.id);
      mistakesMap.set(q.id, {
        id: q.id,
        lastWrongText: chosen.text,
        wrongCount: prev ? prev.wrongCount + 1 : 1,
        updatedAt: Date.now(),
      });
      saveMistakes();
      activeSession.sessionMistakes.push({ id: q.id, wrongText: chosen.text });
    }

    saveSession();

    const buttons = el.optionsList.querySelectorAll(".option-btn");
    buttons.forEach((btn) => {
      const idx = Number(btn.dataset.origIdx);
      const opt = q.options[idx];
      const state = btn.querySelector(".option-state");
      btn.disabled = true;
      if (opt.isCorrect) {
        btn.classList.add("correct");
        state.textContent = "✓";
      } else if (idx === origIdx) {
        btn.classList.add("wrong");
        state.textContent = "✕";
      } else {
        btn.classList.add("dimmed");
      }
    });

    const total = activeSession.items.length;
    const answeredCount = activeSession.correct + activeSession.wrong;
    el.liveCorrect.textContent = String(activeSession.correct);
    el.liveWrong.textContent = String(activeSession.wrong);
    el.progressBar.style.width = `${Math.round((answeredCount / total) * 100)}%`;

    showFeedback(chosen.isCorrect, activeSession.mode === "mistakes");
    el.nextBtn.disabled = false;
    el.nextBtn.textContent =
      activeSession.index + 1 === total ? "Показать результат" : "Далее →";
  }

  function nextQuestion() {
    if (!activeSession || !activeSession.answered) return;
    activeSession.index++;
    activeSession.answered = false;
    activeSession.selectedOptionIdx = null;
    if (activeSession.index >= activeSession.items.length) {
      finishQuiz();
    } else {
      saveSession();
      renderCurrentQuestion();
    }
  }

  function createMistakeCard(q, wrongText, removable, onRemove) {
    const card = document.createElement("div");
    card.className = "mistake-card";

    const top = document.createElement("div");
    top.className = "mistake-top";

    const title = document.createElement("div");
    title.className = "mistake-q";
    title.textContent = `#${q.id}. ${q.question}`;
    top.appendChild(title);

    if (removable) {
      const rmBtn = document.createElement("button");
      rmBtn.type = "button";
      rmBtn.className = "remove-btn";
      rmBtn.textContent = "Убрать";
      rmBtn.title = "Убрать из списка ошибок";
      rmBtn.addEventListener("click", onRemove);
      top.appendChild(rmBtn);
    }

    const answers = document.createElement("div");
    answers.className = "mistake-answers";

    if (wrongText) {
      const wrongLine = document.createElement("div");
      wrongLine.className = "ans-line wrong";
      wrongLine.textContent = `✕ Ваш ответ: ${wrongText}`;
      answers.appendChild(wrongLine);
    }

    const correctOpt = q.options.find((o) => o.isCorrect);
    if (correctOpt) {
      const rightLine = document.createElement("div");
      rightLine.className = "ans-line correct";
      rightLine.textContent = `✓ Правильный ответ: ${correctOpt.text}`;
      answers.appendChild(rightLine);
    }

    card.appendChild(top);
    card.appendChild(answers);
    return card;
  }

  function finishQuiz() {
    if (!activeSession) {
      renderStartView();
      return;
    }

    const correct = activeSession.correct;
    const wrong = activeSession.wrong;
    const answered = correct + wrong;
    const pct = answered > 0 ? Math.round((correct / answered) * 100) : 0;
    const mode = activeSession.mode;
    const category = activeSession.category || "all";
    const sessionMistakes = activeSession.sessionMistakes.slice();

    activeSession = null;
    saveSession();

    const pool = getCategoryPool(category);
    const seenInPool = pool.reduce((cnt, q) => cnt + (seenIds.has(q.id) ? 1 : 0), 0);

    el.resultsEyebrow.textContent =
      mode === "mistakes"
        ? "Работа над ошибками завершена"
        : category === "no-pattern"
          ? "Категория «Без паттернов» завершена"
          : "Попытка завершена";
    el.resultsTitle.textContent =
      pct >= 90 ? "Отличный результат!" : pct >= 70 ? "Хороший результат" : "Есть над чем поработать";
    const cycleComplete =
      mode === "all" &&
      el.noRepeatToggle.checked &&
      pool.length > 0 &&
      seenInPool >= pool.length;

    el.resultsSubtitle.textContent =
      answered > 0
        ? cycleComplete
          ? `Вы ответили на ${answered} вопросов и полностью завершили круг из ${pool.length} вопросов без повторов! Следующая попытка начнёт новый цикл.`
          : el.noRepeatToggle.checked && mode === "all"
            ? `Вы ответили на ${answered} вопросов. В цикле без повторов пройдено ${seenInPool} из ${pool.length} (осталось ${Math.max(0, pool.length - seenInPool)}).`
            : `Вы ответили на ${answered} вопросов. Неверные ответы автоматически сохранены в «Работу над ошибками».`
        : "Вы завершили попытку без ответов.";

    el.resCorrect.textContent = String(correct);
    el.resWrong.textContent = String(wrong);
    el.resPercent.textContent = `${pct}%`;

    const mistakesTotal = mistakesMap.size;
    el.reviewMistakesAfterBtn.classList.toggle("hidden", mistakesTotal === 0);
    el.reviewMistakesAfterBtn.textContent = `Пройти работу над ошибками (${mistakesTotal})`;

    el.sessionMistakesList.innerHTML = "";
    if (sessionMistakes.length > 0) {
      el.sessionMistakesBlock.classList.remove("hidden");
      sessionMistakes.forEach((m) => {
        const q = questionsById.get(m.id);
        if (q) {
          el.sessionMistakesList.appendChild(
            createMistakeCard(q, m.wrongText, false)
          );
        }
      });
    } else {
      el.sessionMistakesBlock.classList.add("hidden");
    }

    showView("results");
  }

  function renderMistakesView() {
    const items = Array.from(mistakesMap.values()).sort(
      (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
    );

    el.mistakesList.innerHTML = "";
    const hasItems = items.length > 0;
    el.mistakesEmpty.classList.toggle("hidden", hasItems);
    el.practiceMistakesBtn.classList.toggle("hidden", !hasItems);
    el.clearMistakesBtn.classList.toggle("hidden", !hasItems);
    el.mistakesFooterInfo.textContent = hasItems
      ? `Всего в списке: ${items.length}. Верный ответ в режиме работы над ошибками автоматически удаляет вопрос отсюда.`
      : "";

    el.mistakesSubtitle.textContent = hasItems
      ? "Повторите неверные вопросы — при правильном ответе они убираются из списка."
      : "Сюда автоматически попадают все вопросы, на которые вы ответили неверно.";

    items.forEach((m) => {
      const q = questionsById.get(m.id);
      if (!q) return;
      const card = createMistakeCard(q, m.lastWrongText, true, () => {
        mistakesMap.delete(m.id);
        saveMistakes();
        renderMistakesView();
      });
      el.mistakesList.appendChild(card);
    });

    showView("mistakes");
  }

  async function loadQuestions() {
    showView("loading");
    try {
      const res = await fetch("./tests.json", { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      if (!Array.isArray(data) || data.length === 0) {
        throw new Error("Файл tests.json пуст или имеет неверный формат.");
      }
      allQuestions = data;
      noPatternQuestions = data.filter(isPatternFree);
      questionsById = new Map(data.map((q) => [q.id, q]));
      loadPrefs();
      loadMistakes();
      loadSeen();
      loadSession();
      renderStartView();
    } catch (err) {
      el.errorMessage.textContent =
        err instanceof Error ? err.message : "Проверьте наличие файла tests.json.";
      showView("error");
    }
  }

  // Event listeners
  el.homeBtn.addEventListener("click", () => renderStartView());
  el.mistakesNavBtn.addEventListener("click", () => renderMistakesView());
  el.themeToggleBtn.addEventListener("click", () => toggleTheme());
  el.retryLoadBtn.addEventListener("click", () => loadQuestions());

  el.categorySelector.addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    selectedCategory = btn.dataset.category === "no-pattern" ? "no-pattern" : "all";
    savePrefs();
    updateCategoryUI();
    updateCycleUI();
  });

  el.countSelector.addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    selectedCount = Number(btn.dataset.count) || 0;
    el.countSelector.querySelectorAll(".seg-btn").forEach((b) => {
      b.classList.toggle("active", b === btn);
    });
    savePrefs();
  });

  el.shuffleOptionsToggle.addEventListener("change", () => savePrefs());
  el.noRepeatToggle.addEventListener("change", () => {
    savePrefs();
    updateCycleUI();
  });
  el.resetCycleBtn.addEventListener("click", () => {
    const pool = getCategoryPool(selectedCategory);
    pool.forEach((q) => seenIds.delete(q.id));
    saveSeen();
    updateCycleUI();
  });

  el.startBtn.addEventListener("click", () => startQuiz("all"));
  el.resumeBtn.addEventListener("click", () => {
    if (activeSession) renderCurrentQuestion();
  });
  el.startMistakesFromHomeBtn.addEventListener("click", () => renderMistakesView());

  el.nextBtn.addEventListener("click", () => nextQuestion());
  el.finishEarlyBtn.addEventListener("click", () => finishQuiz());

  el.reviewMistakesAfterBtn.addEventListener("click", () => startQuiz("mistakes"));
  el.restartBtn.addEventListener("click", () => startQuiz("all"));
  el.backHomeFromResultsBtn.addEventListener("click", () => renderStartView());

  el.practiceMistakesBtn.addEventListener("click", () => startQuiz("mistakes"));
  el.clearMistakesBtn.addEventListener("click", () => {
    el.clearConfirmBar.classList.remove("hidden");
  });
  el.confirmClearNo.addEventListener("click", () => {
    el.clearConfirmBar.classList.add("hidden");
  });
  el.confirmClearYes.addEventListener("click", () => {
    mistakesMap.clear();
    saveMistakes();
    el.clearConfirmBar.classList.add("hidden");
    renderMistakesView();
  });
  el.goStartFromEmptyBtn.addEventListener("click", () => renderStartView());
  el.backHomeFromMistakesBtn.addEventListener("click", () => renderStartView());

  // Keyboard shortcuts during quiz
  document.addEventListener("keydown", (e) => {
    if (currentView !== "quiz" || !activeSession) return;
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) {
      return;
    }

    if (!activeSession.answered && e.key >= "1" && e.key <= "5") {
      const idx = Number(e.key) - 1;
      const btn = el.optionsList.querySelectorAll(".option-btn")[idx];
      if (btn && !btn.disabled) {
        e.preventDefault();
        btn.click();
      }
      return;
    }

    if (activeSession.answered && (e.key === "Enter" || e.key === "ArrowRight")) {
      e.preventDefault();
      nextQuestion();
    }
  });

  initTheme();
  loadQuestions();
})();
