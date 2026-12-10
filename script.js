(function () {
  "use strict";

  const STORAGE_ORDER_KEY = "qbank_order_v1";
  const STORAGE_OPTION_ORDER_KEY = "qbank_option_order_v1";
  const STORAGE_SHUFFLE_Q_KEY = "qbank_shuffle_q_v1";
  const STORAGE_SHUFFLE_OPT_KEY = "qbank_shuffle_opt_v1";
  const STORAGE_PROGRESS_KEY = "qbank_progress_v1";
  const STORAGE_FLAGGED_KEY = "qbank_flagged_v1";
  const STORAGE_THEME_KEY = "qbank_theme_v1";
  const STORAGE_SYNC_ID_KEY = "qbank_sync_id_v1";

  const rawQuestions = Array.isArray(window.QUESTION_BANK) ? window.QUESTION_BANK : [];
  const questionById = new Map(rawQuestions.map((q) => [q.id, q]));

  const state = {
    orderedQuestions: [],
    optionOrders: {},
    shuffleQuestions: loadJSON(STORAGE_SHUFFLE_Q_KEY, true),
    shuffleOptions: loadJSON(STORAGE_SHUFFLE_OPT_KEY, true),
    progress: loadJSON(STORAGE_PROGRESS_KEY, {}),
    flagged: loadJSON(STORAGE_FLAGGED_KEY, {}),
    set: "all",
    course: "all",
    topic: "all",
    status: "all",
    search: "",
    statsScope: "filtered", // "filtered" | "all"
    resetStep: 1,
    activeIndex: 0,
    revealAll: false,
  };

  const els = {
    activeCourseLabel: document.getElementById("active-course-label"),
    btnSync: document.getElementById("btn-sync"),
    btnRevealAll: document.getElementById("btn-reveal-all"),
    syncModal: document.getElementById("sync-modal"),
    syncIdInput: document.getElementById("sync-id-input"),
    syncStatusText: document.getElementById("sync-status-text"),
    btnSyncClose: document.getElementById("btn-sync-close"),
    btnSyncDisconnect: document.getElementById("btn-sync-disconnect"),
    btnSyncSave: document.getElementById("btn-sync-save"),
    btnTheme: document.getElementById("btn-theme"),
    btnToggleSidebar: document.getElementById("btn-toggle-sidebar"),
    sidebar: document.getElementById("sidebar"),
    sidebarBackdrop: document.getElementById("sidebar-backdrop"),
    btnToggleFilters: document.getElementById("btn-toggle-filters"),
    filterChevron: document.getElementById("filter-chevron"),
    controlsPanel: document.getElementById("controls-panel"),
    chkShuffleQuestions: document.getElementById("chk-shuffle-questions"),
    chkShuffleOptions: document.getElementById("chk-shuffle-options"),
    btnToggleNav: document.getElementById("btn-toggle-nav"),
    navChevron: document.getElementById("nav-chevron"),
    navPanel: document.getElementById("nav-panel"),
    statTotal: document.getElementById("stat-total"),
    statAnswered: document.getElementById("stat-answered"),
    statUnanswered: document.getElementById("stat-unanswered"),
    statCorrect: document.getElementById("stat-correct"),
    statIncorrect: document.getElementById("stat-incorrect"),
    btnStatsScope: document.getElementById("btn-stats-scope"),
    progressCorrect: document.getElementById("progress-correct"),
    progressIncorrect: document.getElementById("progress-incorrect"),
    progressPct: document.getElementById("progress-pct"),
    searchInput: document.getElementById("search-input"),
    dropdownCourse: document.getElementById("dropdown-course"),
    dropdownSet: document.getElementById("dropdown-set"),
    dropdownTopic: document.getElementById("dropdown-topic"),
    dropdownStatus: document.getElementById("dropdown-status"),
    questionGrid: document.getElementById("question-grid"),
    gridCount: document.getElementById("grid-count"),
    btnReset: document.getElementById("btn-reset"),
    resetModal: document.getElementById("reset-modal"),
    resetStep1: document.getElementById("reset-step-1"),
    resetFilteredCount: document.getElementById("reset-filtered-count"),
    resetAllCount: document.getElementById("reset-all-count"),
    resetStep2: document.getElementById("reset-step-2"),
    resetStep2Summary: document.getElementById("reset-step2-summary"),
    resetConfirmInput: document.getElementById("reset-confirm-input"),
    btnResetCancel: document.getElementById("btn-reset-cancel"),
    btnResetConfirm: document.getElementById("btn-reset-confirm"),
    btnScrollTop: document.getElementById("btn-scroll-top"),
    feed: document.getElementById("question-feed"),
  };

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch (_) {}
    return fallback;
  }

  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {}
    if (key === STORAGE_PROGRESS_KEY || key === STORAGE_FLAGGED_KEY) {
      scheduleCloudSync();
    }
  }

  let db = null;
  let syncTimer = null;
  let isApplyingCloudData = false;

  function getSyncId() {
    try {
      return (localStorage.getItem(STORAGE_SYNC_ID_KEY) || "").trim();
    } catch (_) {
      return "";
    }
  }

  function updateSyncButtonUI(statusMsg) {
    const syncId = getSyncId();
    if (els.btnSync) {
      els.btnSync.innerHTML = syncId
        ? '<span class="sync-dot connected" aria-hidden="true"></span>Sync'
        : "Sync";
      els.btnSync.title = syncId
        ? `Tersinkron ke cloud (${syncId})`
        : "Sinkronisasi Cloud";
      els.btnSync.classList.toggle("active", Boolean(syncId));
    }
    if (els.syncStatusText && statusMsg !== undefined) {
      els.syncStatusText.textContent = statusMsg;
    }
    if (els.btnSyncDisconnect) {
      els.btnSyncDisconnect.classList.toggle("hidden", !syncId);
    }
  }

  function scheduleCloudSync() {
    if (isApplyingCloudData || !db) return;
    const syncId = getSyncId();
    if (!syncId) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      pushToCloud(syncId);
    }, 600);
  }

  async function pushToCloud(syncId) {
    if (!db || !syncId) return;
    try {
      await db.collection("cbt_progress").doc(syncId).set({
        progress: state.progress || {},
        flagged: state.flagged || {},
        updatedAt: Date.now(),
      });
      updateSyncButtonUI(`Tersinkron ke cloud (${syncId})`);
    } catch (err) {
      updateSyncButtonUI("Gagal menyinkronkan ke cloud: " + (err && err.message ? err.message : "Error"));
    }
  }

  async function syncFromCloud(syncId) {
    if (!db || !syncId) return false;
    try {
      updateSyncButtonUI("Menyinkronkan...");
      const docRef = db.collection("cbt_progress").doc(syncId);
      const snap = await docRef.get();
      if (snap.exists) {
        const data = snap.data() || {};
        isApplyingCloudData = true;
        if (data.progress && typeof data.progress === "object") {
          state.progress = data.progress;
          localStorage.setItem(STORAGE_PROGRESS_KEY, JSON.stringify(state.progress));
        }
        if (data.flagged && typeof data.flagged === "object") {
          state.flagged = data.flagged;
          localStorage.setItem(STORAGE_FLAGGED_KEY, JSON.stringify(state.flagged));
        }
        isApplyingCloudData = false;
        renderFeed();
        updateSyncButtonUI(`Terhubung & tersinkron (${syncId})`);
      } else {
        await pushToCloud(syncId);
      }
      return true;
    } catch (err) {
      isApplyingCloudData = false;
      updateSyncButtonUI("Gagal terhubung ke cloud: " + (err && err.message ? err.message : "Error"));
      return false;
    }
  }

  function initCloudSync() {
    try {
      if (typeof firebase !== "undefined" && firebase.apps) {
        if (!firebase.apps.length) {
          firebase.initializeApp({
            apiKey: "AIzaSyD6RlyLjbUZImhwC7_jneQEJzrDXyLGFG0",
            authDomain: "bank-soal-a67e4.firebaseapp.com",
            projectId: "bank-soal-a67e4",
            storageBucket: "bank-soal-a67e4.firebasestorage.app",
            messagingSenderId: "637392952333",
            appId: "1:637392952333:web:1d1ddd1cf8ee5cff484944",
            measurementId: "G-KF7V926WWX",
          });
        }
        db = firebase.firestore();
      }
    } catch (_) {
      db = null;
    }

    const syncId = getSyncId();
    updateSyncButtonUI(syncId ? `Terhubung (${syncId})` : "Belum terhubung ke cloud.");
    if (syncId && db) {
      syncFromCloud(syncId);
    }
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function initQuestionOrder(forceReshuffle = false) {
    if (!state.shuffleQuestions) {
      state.orderedQuestions = [...rawQuestions];
      return;
    }

    if (!forceReshuffle) {
      try {
        const saved = localStorage.getItem(STORAGE_ORDER_KEY);
        if (saved) {
          const ids = JSON.parse(saved);
          if (Array.isArray(ids) && ids.length === rawQuestions.length) {
            const mapped = ids.map((id) => questionById.get(id)).filter(Boolean);
            if (mapped.length === rawQuestions.length) {
              state.orderedQuestions = mapped;
              return;
            }
          }
        }
      } catch (_) {}
    }

    const shuffled = shuffleArray(rawQuestions);
    state.orderedQuestions = shuffled;
    saveJSON(STORAGE_ORDER_KEY, shuffled.map((q) => q.id));
  }

  function initOptionOrders(forceReshuffle = false) {
    if (!state.shuffleOptions) {
      const orders = {};
      rawQuestions.forEach((q) => {
        const len = Array.isArray(q.options) ? q.options.length : 0;
        if (len > 0) {
          orders[q.id] = Array.from({ length: len }, (_, i) => i);
        }
      });
      state.optionOrders = orders;
      return;
    }

    let saved = {};
    if (!forceReshuffle) {
      saved = loadJSON(STORAGE_OPTION_ORDER_KEY, {});
    }

    const orders = {};
    let changed = forceReshuffle;

    rawQuestions.forEach((q) => {
      const len = Array.isArray(q.options) ? q.options.length : 0;
      if (len === 0) return;

      const existing = saved[q.id];
      const validExisting =
        !forceReshuffle &&
        Array.isArray(existing) &&
        existing.length === len &&
        existing.every((idx) => Number.isInteger(idx) && idx >= 0 && idx < len) &&
        new Set(existing).size === len;

      if (validExisting) {
        orders[q.id] = existing;
      } else {
        orders[q.id] = shuffleArray(Array.from({ length: len }, (_, i) => i));
        changed = true;
      }
    });

    state.optionOrders = orders;
    if (changed) {
      saveJSON(STORAGE_OPTION_ORDER_KEY, orders);
    }
  }

  // Custom Dropdown Component (Poin 3a & 3b)
  function closeAllDropdowns(exceptEl = null) {
    document.querySelectorAll(".custom-dropdown-menu").forEach((menu) => {
      if (!exceptEl || !exceptEl.contains(menu)) {
        menu.classList.add("hidden");
      }
    });
  }

  function renderCustomDropdown(container, options, currentValue, onChange, { searchable = false } = {}) {
    container.innerHTML = "";
    const selectedOpt = options.find((o) => o.value === currentValue) || options[0];

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "custom-dropdown-trigger";
    trigger.innerHTML = `<span>${escapeHtml(selectedOpt ? selectedOpt.label : "")}</span><span>▾</span>`;

    const menu = document.createElement("div");
    menu.className = "custom-dropdown-menu hidden";

    let searchBox = null;
    if (searchable) {
      searchBox = document.createElement("input");
      searchBox.type = "search";
      searchBox.className = "custom-dropdown-search";
      searchBox.placeholder = "Cari bab / topik...";
      searchBox.addEventListener("click", (e) => e.stopPropagation());
      menu.appendChild(searchBox);
    }

    const list = document.createElement("div");
    list.className = "custom-dropdown-list";

    function buildItems(filterText = "") {
      list.innerHTML = "";
      const term = filterText.trim().toLowerCase();
      options.forEach((opt) => {
        if (term && !opt.label.toLowerCase().includes(term)) return;
        const item = document.createElement("button");
        item.type = "button";
        item.className = "custom-dropdown-item" + (opt.value === currentValue ? " selected" : "");
        item.textContent = opt.label;
        item.addEventListener("click", (e) => {
          e.stopPropagation();
          menu.classList.add("hidden");
          if (opt.value !== currentValue) {
            onChange(opt.value);
          }
        });
        list.appendChild(item);
      });
    }

    buildItems();
    if (searchBox) {
      searchBox.addEventListener("input", () => buildItems(searchBox.value));
    }

    trigger.addEventListener("click", (e) => {
      e.stopPropagation();
      const isHidden = menu.classList.contains("hidden");
      closeAllDropdowns(container);
      if (isHidden) {
        menu.classList.remove("hidden");
        if (searchBox) {
          searchBox.value = "";
          buildItems("");
          setTimeout(() => searchBox.focus(), 10);
        }
      } else {
        menu.classList.add("hidden");
      }
    });

    menu.appendChild(list);
    container.appendChild(trigger);
    container.appendChild(menu);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function naturalSort(a, b) {
    return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
  }

  function populateCourseFilter() {
    const courses = Array.from(new Set(rawQuestions.map((q) => q.course).filter(Boolean))).sort(naturalSort);
    const opts = [{ value: "all", label: "Semua Mata Kuliah" }].concat(
      courses.map((c) => ({ value: c, label: c }))
    );
    renderCustomDropdown(els.dropdownCourse, opts, state.course, (val) => {
      state.course = val;
      state.set = "all";
      state.topic = "all";
      populateCourseFilter();
      populateSetFilter();
      populateTopicFilter();
      renderFeed();
    });
  }

  function populateSetFilter() {
    if (state.course === "all") {
      state.set = "all";
      renderCustomDropdown(
        els.dropdownSet,
        [{ value: "all", label: "Semua Set (Pilih Mata Kuliah dahulu)" }],
        "all",
        () => {}
      );
      return;
    }

    function getQuestionSets(q) {
      if (Array.isArray(q.set)) return q.set.filter(Boolean);
      return q.set ? [q.set] : [];
    }

    function hasSet(q, setName) {
      return getQuestionSets(q).includes(setName);
    }

    const sets = Array.from(
      new Set(
        rawQuestions
          .filter((q) => q.course === state.course)
          .flatMap((q) => getQuestionSets(q))
      )
    ).sort(naturalSort);

    const opts = [{ value: "all", label: "Semua Set Soal" }].concat(
      sets.map((s) => ({ value: s, label: s }))
    );
    if (!opts.some((o) => o.value === state.set)) state.set = "all";

    renderCustomDropdown(els.dropdownSet, opts, state.set, (val) => {
      state.set = val;
      state.topic = "all";
      populateSetFilter();
      populateTopicFilter();
      renderFeed();
    });
  }

  function populateTopicFilter() {
    if (state.course === "all") {
      state.topic = "all";
      renderCustomDropdown(
        els.dropdownTopic,
        [{ value: "all", label: "Semua Bab (Pilih Mata Kuliah dahulu)" }],
        "all",
        () => {}
      );
      return;
    }

    const topics = Array.from(
      new Set(
        rawQuestions
          .filter((q) => q.course === state.course && (state.set === "all" || (Array.isArray(q.set) ? q.set.includes(state.set) : q.set === state.set)))
          .map((q) => q.topic)
          .filter(Boolean)
      )
    ).sort(naturalSort);

    const opts = [{ value: "all", label: "Semua Bab / Topik" }].concat(
      topics.map((t) => ({ value: t, label: t }))
    );
    if (!opts.some((o) => o.value === state.topic)) state.topic = "all";

    renderCustomDropdown(
      els.dropdownTopic,
      opts,
      state.topic,
      (val) => {
        state.topic = val;
        populateTopicFilter();
        renderFeed();
      },
      { searchable: true }
    );
  }

  function populateStatusFilter() {
    const opts = [
      { value: "all", label: "Semua Status" },
      { value: "unanswered", label: "Belum Dijawab" },
      { value: "answered", label: "Sudah Dijawab" },
      { value: "correct", label: "Benar" },
      { value: "incorrect", label: "Salah" },
      { value: "flagged", label: "Ragu-ragu (Flagged)" },
    ];
    renderCustomDropdown(els.dropdownStatus, opts, state.status, (val) => {
      state.status = val;
      populateStatusFilter();
      renderFeed();
    });
  }

  function getQuestionStatus(q) {
    const entry = state.progress[q.id];
    if (!entry) return "unanswered";
    if (entry.isCorrect === true) return "correct";
    if (entry.isCorrect === false) return "incorrect";
    return "answered";
  }

  function matchesSearch(q, term) {
    if (!term) return true;
    const hay = [
      q.question,
      q.course,
      ...(Array.isArray(q.set) ? q.set : [q.set]),
      q.topic,
      q.subtopic,
      q.explanation,
      ...(Array.isArray(q.options) ? q.options : []),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return hay.includes(term);
  }

  function getFilteredQuestions() {
    const term = state.search.trim().toLowerCase();
    return state.orderedQuestions.filter((q) => {
      if (state.course !== "all" && q.course !== state.course) return false;
      if (state.set !== "all" && !(Array.isArray(q.set) ? q.set.includes(state.set) : q.set === state.set)) return false;
      if (state.topic !== "all" && q.topic !== state.topic) return false;

      if (state.status === "flagged") {
        if (!state.flagged[q.id]) return false;
      } else if (state.status !== "all") {
        const st = getQuestionStatus(q);
        if (state.status === "answered" && st === "unanswered") return false;
        if (state.status !== "answered" && st !== state.status) return false;
      }

      if (!matchesSearch(q, term)) return false;
      return true;
    });
  }

  function computeStats(questions) {
    let answered = 0;
    let correct = 0;
    let incorrect = 0;

    questions.forEach((q) => {
      const entry = state.progress[q.id];
      if (!entry) return;
      answered += 1;
      if (entry.isCorrect === true) correct += 1;
      else if (entry.isCorrect === false) incorrect += 1;
    });

    return {
      total: questions.length,
      answered,
      unanswered: questions.length - answered,
      correct,
      incorrect,
    };
  }

  function updateStatsUI(filteredQuestions) {
    const targetQuestions = state.statsScope === "filtered" ? filteredQuestions : state.orderedQuestions;
    const stats = computeStats(targetQuestions);

    els.statTotal.textContent = stats.total;
    els.statAnswered.textContent = stats.answered;
    els.statUnanswered.textContent = stats.unanswered;

    const hideFeedback = false;
    els.statCorrect.textContent = hideFeedback ? "-" : stats.correct;
    els.statIncorrect.textContent = hideFeedback ? "-" : stats.incorrect;

    const total = stats.total || 1;
    const correctPct = hideFeedback ? 0 : (stats.correct / total) * 100;
    const incorrectPct = hideFeedback ? 0 : (stats.incorrect / total) * 100;
    const answeredPct = Math.round((stats.answered / total) * 100);

    els.progressCorrect.style.width = `${correctPct}%`;
    els.progressIncorrect.style.width = `${incorrectPct}%`;
    els.progressPct.textContent = `${answeredPct}%`;

    els.activeCourseLabel.textContent =
      state.course === "all" ? "Semua Mata Kuliah" : state.course;

    els.btnStatsScope.textContent =
      state.statsScope === "filtered" ? "Filter Aktif" : "Semua Soal";
  }

  function renderQuestionGrid(filteredQuestions) {
    els.questionGrid.innerHTML = "";
    els.gridCount.textContent = `${filteredQuestions.length} soal`;
    const hideFeedback = false;

    const frag = document.createDocumentFragment();
    filteredQuestions.forEach((q, idx) => {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "grid-cell";
      cell.textContent = String(idx + 1);

      const entry = state.progress[q.id];
      if (state.flagged[q.id]) {
        cell.classList.add("status-flagged");
      } else if (entry && !hideFeedback) {
        if (entry.isCorrect === true) cell.classList.add("status-correct");
        else if (entry.isCorrect === false) cell.classList.add("status-incorrect");
      } else if (entry && hideFeedback) {
        cell.style.borderColor = "var(--accent)";
      }

      cell.addEventListener("click", () => {
        const card = els.feed.querySelector(`[data-id="${q.id}"]`);
        if (card) {
          card.scrollIntoView({ behavior: "smooth", block: "center" });
          card.classList.add("highlight-jump");
          setTimeout(() => card.classList.remove("highlight-jump"), 1200);
        }
        closeMobileSidebar();
      });

      frag.appendChild(cell);
    });
    els.questionGrid.appendChild(frag);
  }

  function renderMedia(media) {
    if (!media) return null;
    const wrap = document.createElement("div");
    wrap.className = "media-wrap";
    if (media.type === "image" && media.src) {
      const img = document.createElement("img");
      img.src = media.src;
      img.alt = media.alt || "Ilustrasi soal";
      img.loading = "lazy";
      wrap.appendChild(img);
    }
    return wrap.children.length > 0 ? wrap : null;
  }

  function renderDiscussion(q, entry) {
    const box = document.createElement("div");
    box.className = "discussion-box";
    if (entry.isCorrect === true) box.classList.add("correct");
    else if (entry.isCorrect === false) box.classList.add("incorrect");
    else box.classList.add("note");

    const title = document.createElement("div");
    title.className = "discussion-title";
    title.textContent =
      entry.isCorrect === true
        ? "Pembahasan (Jawaban Benar)"
        : entry.isCorrect === false
          ? "Pembahasan (Jawaban Kurang Tepat)"
          : "Kunci & Pembahasan";
    box.appendChild(title);

    const body = document.createElement("div");
    body.className = "discussion-body";
    if (q.explanation) {
      const p = document.createElement("p");
      p.textContent = q.explanation;
      body.appendChild(p);
    } else if (q.discussion && typeof q.discussion === "object") {
      const d = q.discussion;
      const sections = [
        ["Jawaban Tepat", d.jawabanTepat],
        ["Pembahasan", d.mekanisme],
        ["Analisis Opsi", d.eliminasi],
        ["Referensi", d.rujukan],
      ];
      let added = false;
      for (const [label, val] of sections) {
        if (val && val !== "-") {
          const p = document.createElement("p");
          p.style.marginBottom = "8px";
          const strong = document.createElement("strong");
          strong.textContent = label + ": ";
          p.appendChild(strong);
          p.appendChild(document.createTextNode(val));
          body.appendChild(p);
          added = true;
        }
      }
      if (!added) {
        const p = document.createElement("p");
        p.textContent = "Tidak ada pembahasan tambahan.";
        body.appendChild(p);
      }
    } else {
      const p = document.createElement("p");
      p.textContent = "Tidak ada pembahasan tambahan.";
      body.appendChild(p);
    }
    box.appendChild(body);
    return box;
  }

  function isOptionCorrect(q, idx) {
    if (q.answer === null || q.answer === undefined || q.answer === "") return true;
    const ansIdx = Number(q.answer);
    const optCount = Array.isArray(q.options) ? q.options.length : 0;
    if (Number.isNaN(ansIdx) || ansIdx < 0 || ansIdx >= optCount) return true;
    return ansIdx === idx;
  }

  function handleAnswer(questionId, selectedIndex) {
    const q = questionById.get(questionId);
    if (!q) return;

    let isCorrect = null;
    if (selectedIndex !== null) {
      isCorrect = isOptionCorrect(q, selectedIndex);
    }

    state.progress[questionId] = {
      selectedAnswer: selectedIndex,
      isCorrect,
      timestamp: Date.now(),
    };
    saveJSON(STORAGE_PROGRESS_KEY, state.progress);
    renderFeed();
  }

  function toggleFlag(questionId) {
    if (state.flagged[questionId]) {
      delete state.flagged[questionId];
    } else {
      state.flagged[questionId] = true;
    }
    saveJSON(STORAGE_FLAGGED_KEY, state.flagged);
    renderFeed();
  }

  function createQuestionCard(q, displayIndex) {
    const entry = state.progress[q.id] || null;
    const isAnswered = Boolean(entry);
    const hideFeedback = false;

    const card = document.createElement("article");
    card.className = "question-card";
    card.dataset.id = q.id;

    if (isAnswered && !hideFeedback) {
      if (entry.isCorrect === true) card.classList.add("state-correct");
      else if (entry.isCorrect === false) card.classList.add("state-incorrect");
      else card.classList.add("state-note");
    }

    // Extract [Asli: ...] tag (Poin 4a)
    let cleanQuestion = q.question || "";
    const internalCodes = [];
    cleanQuestion = cleanQuestion.replace(/\s*\[Asli:\s*([^\]]+)\]/gi, (_, code) => {
      internalCodes.push(code.trim());
      return "";
    }).trim();

    // Header
    const header = document.createElement("div");
    header.className = "card-header";

    const numEl = document.createElement("span");
    numEl.className = "card-number";
    numEl.textContent = `SOAL ${displayIndex}`;
    header.appendChild(numEl);

    const metaWrap = document.createElement("div");
    metaWrap.className = "card-meta";

    internalCodes.forEach((code) => {
      const codeBadge = document.createElement("span");
      codeBadge.className = "meta-badge internal-code-badge";
      codeBadge.textContent = `Asli: ${code}`;
      metaWrap.appendChild(codeBadge);
    });

    const qSets = Array.isArray(q.set) ? q.set.filter(Boolean) : (q.set ? [q.set] : []);
    qSets.forEach((setName) => {
      const setBadge = document.createElement("span");
      setBadge.className = "meta-badge";
      setBadge.textContent = setName;
      metaWrap.appendChild(setBadge);
    });

    const courseBadge = document.createElement("span");
    courseBadge.className = "meta-badge";
    courseBadge.textContent = q.course;
    metaWrap.appendChild(courseBadge);

    const topicBadge = document.createElement("span");
    topicBadge.className = "meta-badge";
    topicBadge.textContent = q.subtopic ? `${q.topic} — ${q.subtopic}` : q.topic;
    metaWrap.appendChild(topicBadge);

    if (isAnswered && !hideFeedback) {
      const statusBadge = document.createElement("span");
      statusBadge.className = "status-badge";
      if (entry.isCorrect === true) {
        statusBadge.classList.add("correct");
        statusBadge.textContent = "BENAR";
      } else if (entry.isCorrect === false) {
        statusBadge.classList.add("incorrect");
        statusBadge.textContent = "SALAH";
      } else {
        statusBadge.classList.add("note");
        statusBadge.textContent = "CATATAN";
      }
      metaWrap.appendChild(statusBadge);
    }

    header.appendChild(metaWrap);

    const flagBtn = document.createElement("button");
    flagBtn.type = "button";
    flagBtn.className = "btn-flag" + (state.flagged[q.id] ? " flagged" : "");
    flagBtn.textContent = state.flagged[q.id] ? "⚑ Ragu-ragu" : "⚐ Tandai";
    flagBtn.addEventListener("click", () => toggleFlag(q.id));
    header.appendChild(flagBtn);

    card.appendChild(header);

    // Stem
    const stem = document.createElement("p");
    stem.className = "question-stem";
    stem.textContent = cleanQuestion;
    card.appendChild(stem);

    // Media
    const mediaEl = renderMedia(q.media);
    if (mediaEl) card.appendChild(mediaEl);

    // Options
    if (!q.options || q.options.length === 0) {
      const notice = document.createElement("div");
      notice.className = "source-notice";
      notice.textContent = "Opsi pilihan tidak tercetak pada naskah sumber.";
      card.appendChild(notice);
    } else {
      const optsList = document.createElement("div");
      optsList.className = "options-list";

      const optOrder =
        Array.isArray(state.optionOrders[q.id]) &&
        state.optionOrders[q.id].length === q.options.length
          ? state.optionOrders[q.id]
          : q.options.map((_, i) => i);

      const isNumericOpts = q.options.every((o) => /^\d+\./.test(o));

      optOrder.forEach((origIdx, dispPos) => {
        const optText = q.options[origIdx];
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "option-btn";
        btn.disabled = isAnswered && !hideFeedback;

        const mainWrap = document.createElement("span");
        mainWrap.className = "option-main";

        const match = optText.match(/^([A-Za-z0-9]+)\.\s*(.*)$/);
        if (match) {
          const keyBadge = document.createElement("span");
          keyBadge.className = "option-key";
          keyBadge.textContent = isNumericOpts
            ? String(dispPos + 1)
            : String.fromCharCode(65 + dispPos);
          mainWrap.appendChild(keyBadge);

          const textSpan = document.createElement("span");
          textSpan.className = "option-text";
          textSpan.textContent = match[2];
          mainWrap.appendChild(textSpan);
        } else {
          const textSpan = document.createElement("span");
          textSpan.className = "option-text";
          textSpan.textContent = optText;
          mainWrap.appendChild(textSpan);
        }
        btn.appendChild(mainWrap);

        const showAnswer = isAnswered || state.revealAll;
        if (showAnswer) {
          const isSelected = entry ? entry.selectedAnswer === origIdx : false;
          if (hideFeedback) {
            if (isSelected) {
              btn.style.borderColor = "var(--accent)";
              btn.style.background = "var(--accent-soft)";
            }
            btn.addEventListener("click", () => handleAnswer(q.id, origIdx));
          } else {
            const isTrueKey = isOptionCorrect(q, origIdx);
            if (isTrueKey) {
              btn.classList.add("opt-correct");
              const tag = document.createElement("span");
              tag.className = "option-tag tag-correct";
              tag.textContent = isSelected ? "Jawaban Anda (Benar)" : "Kunci Jawaban";
              btn.appendChild(tag);
            } else if (isSelected) {
              btn.classList.add("opt-incorrect");
              const tag = document.createElement("span");
              tag.className = "option-tag tag-incorrect";
              tag.textContent = "Jawaban Anda";
              btn.appendChild(tag);
            } else {
              btn.classList.add("opt-dimmed");
            }
          }
        } else {
          btn.addEventListener("click", () => handleAnswer(q.id, origIdx));
        }

        optsList.appendChild(btn);
      });

      card.appendChild(optsList);
    }

    if ((isAnswered || state.revealAll) && !hideFeedback) {
      card.appendChild(renderDiscussion(q, entry || { isCorrect: null }));
    }

    return card;
  }

  function renderFeed() {
    const filtered = getFilteredQuestions();
    updateStatsUI(filtered);
    renderQuestionGrid(filtered);

    els.feed.innerHTML = "";
    if (filtered.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "Tidak ada soal yang sesuai dengan filter atau pencarian Anda.";
      els.feed.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    filtered.forEach((q, idx) => {
      frag.appendChild(createQuestionCard(q, idx + 1));
    });
    els.feed.appendChild(frag);
  }

  // Theme
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    els.btnTheme.textContent = theme === "dark" ? "Terang" : "Gelap";
    try {
      localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch (_) {}
  }

  function initTheme() {
    let saved = "light";
    try {
      const t = localStorage.getItem(STORAGE_THEME_KEY);
      if (t === "dark" || t === "light") saved = t;
    } catch (_) {}
    applyTheme(saved);
  }

  function closeMobileSidebar() {
    els.sidebar.classList.remove("open");
    els.sidebarBackdrop.classList.add("hidden");
    els.btnToggleSidebar.setAttribute("aria-expanded", "false");
  }

  function bindEvents() {
    document.addEventListener("click", () => closeAllDropdowns());

    els.btnToggleSidebar.addEventListener("click", () => {
      if (window.innerWidth >= 1024) {
        const appShell = document.querySelector(".app-shell");
        if (appShell) {
          const isCollapsed = appShell.classList.toggle("sidebar-collapsed");
          els.btnToggleSidebar.setAttribute("aria-expanded", String(!isCollapsed));
        }
      } else {
        const isOpen = els.sidebar.classList.toggle("open");
        els.sidebarBackdrop.classList.toggle("hidden", !isOpen);
        els.btnToggleSidebar.setAttribute("aria-expanded", String(isOpen));
      }
    });

    els.sidebarBackdrop.addEventListener("click", closeMobileSidebar);

    els.btnToggleFilters.addEventListener("click", () => {
      const collapsed = els.controlsPanel.classList.toggle("collapsed");
      els.btnToggleFilters.setAttribute("aria-expanded", String(!collapsed));
      els.filterChevron.textContent = collapsed ? "▸" : "▾";
    });

    els.btnToggleNav.addEventListener("click", () => {
      const collapsed = els.navPanel.classList.toggle("collapsed");
      els.btnToggleNav.setAttribute("aria-expanded", String(!collapsed));
      els.navChevron.textContent = collapsed ? "▸" : "▾";
    });

    els.btnStatsScope.addEventListener("click", () => {
      state.statsScope = state.statsScope === "filtered" ? "all" : "filtered";
      updateStatsUI(getFilteredQuestions());
    });

    els.chkShuffleQuestions.checked = state.shuffleQuestions;
    els.chkShuffleOptions.checked = state.shuffleOptions;

    els.chkShuffleQuestions.addEventListener("change", () => {
      state.shuffleQuestions = els.chkShuffleQuestions.checked;
      saveJSON(STORAGE_SHUFFLE_Q_KEY, state.shuffleQuestions);
      initQuestionOrder(true);
      renderFeed();
    });

    els.chkShuffleOptions.addEventListener("change", () => {
      state.shuffleOptions = els.chkShuffleOptions.checked;
      saveJSON(STORAGE_SHUFFLE_OPT_KEY, state.shuffleOptions);
      initOptionOrders(true);
      renderFeed();
    });

    if (els.btnRevealAll) {
      els.btnRevealAll.addEventListener("click", () => {
        state.revealAll = !state.revealAll;
        els.btnRevealAll.classList.toggle("active", state.revealAll);
        els.btnRevealAll.setAttribute("aria-pressed", String(state.revealAll));
        renderFeed();
      });
    }

    els.btnTheme.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme") || "light";
      applyTheme(current === "dark" ? "light" : "dark");
    });

    let searchTimer = null;
    els.searchInput.addEventListener("input", () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.search = els.searchInput.value;
        renderFeed();
      }, 150);
    });

    // Two-step Reset Modal (Poin 3c + Filtered/All Scope)
    els.btnReset.addEventListener("click", () => {
      state.resetStep = 1;
      const filteredCount = getFilteredQuestions().length;
      const totalCount = state.orderedQuestions.length;
      els.resetFilteredCount.textContent = `${filteredCount} soal`;
      els.resetAllCount.textContent = `${totalCount} soal`;

      const filteredRadio = els.resetStep1.querySelector('input[value="filtered"]');
      const allRadio = els.resetStep1.querySelector('input[value="all"]');
      if (filteredCount < totalCount && filteredCount > 0) {
        filteredRadio.disabled = false;
        filteredRadio.checked = true;
      } else {
        filteredRadio.disabled = filteredCount === 0;
        allRadio.checked = true;
      }

      els.resetStep1.classList.remove("hidden");
      els.resetStep2.classList.add("hidden");
      els.resetConfirmInput.value = "";
      els.btnResetConfirm.textContent = "Lanjutkan Reset";
      els.resetModal.classList.remove("hidden");
    });

    els.btnResetCancel.addEventListener("click", () => {
      els.resetModal.classList.add("hidden");
    });

    els.btnResetConfirm.addEventListener("click", () => {
      const selectedScope =
        (els.resetStep1.querySelector('input[name="reset-scope"]:checked') || {}).value || "all";

      if (state.resetStep === 1) {
        state.resetStep = 2;
        const filtered = getFilteredQuestions();
        els.resetStep2Summary.textContent =
          selectedScope === "filtered"
            ? `Anda akan menghapus progres untuk ${filtered.length} soal sesuai filter aktif.`
            : `Anda akan menghapus seluruh progres untuk semua ${state.orderedQuestions.length} soal.`;
        els.resetStep1.classList.add("hidden");
        els.resetStep2.classList.remove("hidden");
        els.btnResetConfirm.textContent =
          selectedScope === "filtered" ? "Konfirmasi: Hapus Filter Aktif" : "Konfirmasi: Hapus Semua";
        els.resetConfirmInput.focus();
        return;
      }

      if (els.resetConfirmInput.value.trim().toUpperCase() !== "RESET") {
        els.resetConfirmInput.focus();
        return;
      }

      if (selectedScope === "filtered") {
        const filtered = getFilteredQuestions();
        filtered.forEach((q) => {
          delete state.progress[q.id];
          delete state.flagged[q.id];
        });
      } else {
        state.progress = {};
        state.flagged = {};
      }

      saveJSON(STORAGE_PROGRESS_KEY, state.progress);
      saveJSON(STORAGE_FLAGGED_KEY, state.flagged);
      els.resetModal.classList.add("hidden");
      renderFeed();
    });

    window.addEventListener("scroll", () => {
      if (window.scrollY > 360) els.btnScrollTop.classList.remove("hidden");
      else els.btnScrollTop.classList.add("hidden");
    });

    els.btnScrollTop.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    if (els.btnSync && els.syncModal) {
      els.btnSync.addEventListener("click", () => {
        const currentId = getSyncId();
        if (els.syncIdInput) els.syncIdInput.value = currentId;
        updateSyncButtonUI(currentId ? `Terhubung (${currentId})` : "Belum terhubung ke cloud.");
        els.syncModal.classList.remove("hidden");
        if (els.syncIdInput) els.syncIdInput.focus();
      });

      if (els.btnSyncClose) {
        els.btnSyncClose.addEventListener("click", () => {
          els.syncModal.classList.add("hidden");
        });
      }

      els.syncModal.addEventListener("click", (e) => {
        if (e.target === els.syncModal) {
          els.syncModal.classList.add("hidden");
        }
      });

      if (els.btnSyncDisconnect) {
        els.btnSyncDisconnect.addEventListener("click", () => {
          try { localStorage.removeItem(STORAGE_SYNC_ID_KEY); } catch (_) {}
          if (els.syncIdInput) els.syncIdInput.value = "";
          updateSyncButtonUI("Koneksi cloud diputuskan.");
        });
      }

      if (els.btnSyncSave) {
        els.btnSyncSave.addEventListener("click", async () => {
          const rawId = els.syncIdInput ? els.syncIdInput.value.trim() : "";
          const cleanId = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
          if (!cleanId) {
            updateSyncButtonUI("Masukkan Kode / ID Pengguna yang valid (huruf, angka, - atau _).");
            if (els.syncIdInput) els.syncIdInput.focus();
            return;
          }
          try { localStorage.setItem(STORAGE_SYNC_ID_KEY, cleanId); } catch (_) {}
          if (els.syncIdInput) els.syncIdInput.value = cleanId;
          await syncFromCloud(cleanId);
        });
      }
    }

    // Keyboard Navigation
    function setActiveQuestionIndex(idx, shouldScroll = true) {
      const cards = els.feed.querySelectorAll(".question-card");
      if (cards.length === 0) return;
      const clamped = Math.max(0, Math.min(idx, cards.length - 1));
      state.activeIndex = clamped;
      cards.forEach((c, i) => c.classList.toggle("keyboard-active", i === clamped));
      if (shouldScroll && cards[clamped]) {
        cards[clamped].scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }

    els.feed.addEventListener("click", (e) => {
      const card = e.target.closest(".question-card");
      if (!card) return;
      const cards = Array.from(els.feed.querySelectorAll(".question-card"));
      const idx = cards.indexOf(card);
      if (idx !== -1) setActiveQuestionIndex(idx, false);
    });

    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : "";
      const isTyping = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable);

      if (e.key === "Escape") {
        closeAllDropdowns();
        if (els.resetModal && !els.resetModal.classList.contains("hidden")) {
          els.resetModal.classList.add("hidden");
        }
        if (els.syncModal && !els.syncModal.classList.contains("hidden")) {
          els.syncModal.classList.add("hidden");
        }
        if (isTyping && e.target.blur) e.target.blur();
        return;
      }

      if (isTyping) return;

      const modalOpen =
        (els.resetModal && !els.resetModal.classList.contains("hidden")) ||
        (els.syncModal && !els.syncModal.classList.contains("hidden"));
      if (modalOpen) return;

      if (e.key === "/") {
        e.preventDefault();
        if (els.controlsPanel && els.controlsPanel.classList.contains("collapsed")) {
          els.controlsPanel.classList.remove("collapsed");
          if (els.btnToggleFilters) els.btnToggleFilters.setAttribute("aria-expanded", "true");
          if (els.filterChevron) els.filterChevron.textContent = "▾";
        }
        if (els.searchInput) els.searchInput.focus();
        return;
      }

      const cards = els.feed.querySelectorAll(".question-card");
      if (cards.length === 0) return;

      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        setActiveQuestionIndex(state.activeIndex + 1, true);
        return;
      }

      if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        setActiveQuestionIndex(state.activeIndex - 1, true);
        return;
      }

      const activeCard = cards[Math.max(0, Math.min(state.activeIndex, cards.length - 1))];
      if (!activeCard) return;

      const keyUpper = e.key.toUpperCase();
      const optMap = { A: 0, B: 1, C: 2, D: 3, E: 4, "1": 0, "2": 1, "3": 2, "4": 3, "5": 4 };
      if (keyUpper in optMap) {
        const optBtns = activeCard.querySelectorAll(".option-btn");
        const targetBtn = optBtns[optMap[keyUpper]];
        if (targetBtn && !targetBtn.disabled) {
          e.preventDefault();
          targetBtn.click();
        }
        return;
      }

      if (keyUpper === "F") {
        const flagBtn = activeCard.querySelector(".btn-flag");
        if (flagBtn) {
          e.preventDefault();
          flagBtn.click();
        }
      }
    });
  }

  function init() {
    initTheme();
    initQuestionOrder();
    initOptionOrders();
    populateCourseFilter();
    populateSetFilter();
    populateTopicFilter();
    populateStatusFilter();
    bindEvents();
    renderFeed();
    initCloudSync();
  }

  init();
})();
