/**
 * Main Telegram Mini App controller:
 * - Admin-only test creation (Testlar + Kod bilan Blanka for all users)
 * - Blanka Answer Sheet UI for is_blanka=1 tests (e.g. code 1042)
 * - Interactive Exam UI, PDF Certificate download, Personal Analytics & Mistake Practice
 * - Leaderboard with A+..C grades & Admin Panel
 */
const tg = window.Telegram && window.Telegram.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
}

const mainView = document.getElementById("mainView");
const bottomBar = document.getElementById("bottomBar");
const userSubtitle = document.getElementById("userSubtitle");
const modalBackdrop = document.getElementById("modalBackdrop");
const modalTitle = document.getElementById("modalTitle");
const modalBody = document.getElementById("modalBody");
const btnAdminPanel = document.getElementById("btnAdminPanel");
const btnMyTests = document.getElementById("btnMyTests");

let currentUser = null;
let homeModeFilter = "";
let homeSearchQuery = "";
let activeTimer = null;

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.add("hidden"), 3200);
}

function openModal(title, html) {
  modalTitle.textContent = title;
  modalBody.innerHTML = html;
  modalBackdrop.classList.remove("hidden");
}

function closeModal() {
  modalBackdrop.classList.add("hidden");
}

document.getElementById("modalClose").onclick = closeModal;
modalBackdrop.onclick = e => {
  if (e.target === modalBackdrop) closeModal();
};

function stopExamTimer() {
  if (activeTimer) {
    clearInterval(activeTimer);
    activeTimer = null;
  }
}

function setBottomBarVisible(visible) {
  const isAdmin = Boolean(currentUser && currentUser.is_admin);
  bottomBar.classList.toggle("hidden", !(visible && isAdmin));
}

function formatSeconds(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

async function downloadCertificatePdf(attemptId) {
  try {
    const headers = new Headers();
    const initData = getInitDataHeader();
    if (initData) headers.set("X-Telegram-Init-Data", initData);
    const res = await fetch(`${API_BASE}/api/attempts/${attemptId}/certificate.pdf`, { headers });
    if (!res.ok) throw new Error("Sertifikatni yuklab bo'lmadi");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Sertifikat_${attemptId}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    showToast("📄 PDF sertifikat yuklandi!");
  } catch (err) {
    showToast("❌ " + err.message);
  }
}

async function loadProfile() {
  try {
    currentUser = await apiRequest("/api/me");
    userSubtitle.textContent = currentUser.full_name || "Ishtirokchi";
    if (currentUser.is_admin) {
      btnAdminPanel?.classList.remove("hidden");
      btnMyTests?.classList.remove("hidden");
    }
  } catch (err) {
    userSubtitle.textContent = "Ulanish xatosi";
    mainView.innerHTML = `
      <div class="card">
        <h3 style="margin-top:0;">⚠️ Ilovaga ulanib bo'lmadi</h3>
        <p style="font-size:14px;color:var(--hint);">${esc(err.message)}</p>
        <p style="font-size:12px;color:var(--hint);">Iltimos, ilovani Telegram bot ichidagi <b>Ilovani ochish</b> tugmasi orqali oching.</p>
      </div>
    `;
    throw err;
  }
}

async function renderHome() {
  stopExamTimer();
  setBottomBarVisible(true);

  mainView.innerHTML = `
    <div class="hero-banner">
      <h1>🎯 Milliy Sertifikat Testlari</h1>
      <p>Sinov (Mock 45), Tayyorgarlik (10–30) yoki kanalda berilgan test kodi (blanka) orqali ishlang.</p>
    </div>

    <div class="search-row">
      <input id="homeSearch" class="input" placeholder="🔍 Test nomi, fan yoki kod..." value="${esc(homeSearchQuery)}" />
      <button class="btn btn-primary btn-sm" id="btnOpenByCode" style="white-space:nowrap;">🔑 Kod bilan</button>
    </div>

    <div class="tabs">
      <button class="tab-btn ${homeModeFilter === "" ? "active" : ""}" data-filter="">Barchasi</button>
      <button class="tab-btn ${homeModeFilter === "mock" ? "active" : ""}" data-filter="mock">🎯 Sinov (Mock 45)</button>
      <button class="tab-btn ${homeModeFilter === "practice" ? "active" : ""}" data-filter="practice">📚 Tayyorgarlik</button>
      <button class="tab-btn ${homeModeFilter === "blanka" ? "active" : ""}" data-filter="blanka">📄 Blankalar</button>
    </div>

    <div id="testsContainer"><div class="empty-state">Yuklanmoqda...</div></div>
  `;

  mainView.querySelectorAll("[data-filter]").forEach(btn => {
    btn.onclick = () => {
      homeModeFilter = btn.dataset.filter;
      renderHome();
    };
  });

  const searchInp = mainView.querySelector("#homeSearch");
  searchInp.oninput = () => {
    homeSearchQuery = searchInp.value;
    fetchAndRenderTests();
  };

  mainView.querySelector("#btnOpenByCode").onclick = () => {
    openModal(
      "🔑 Test kodi orqali kirish",
      `
        <p style="font-size:13px;color:var(--hint);margin-top:0;">Kanalda berilgan test yoki PDF blanka kodini kiriting (masalan: <code>MOCK45</code> yoki <code>1042</code>):</p>
        <input class="input" id="mCodeInput" placeholder="Test kodi..." />
        <button class="btn btn-primary" id="mCodeGo" style="width:100%;margin-top:10px;">Ochish ➡️</button>
      `
    );
    document.getElementById("mCodeGo").onclick = async () => {
      const code = document.getElementById("mCodeInput").value.trim();
      if (!code) return;
      try {
        const res = await apiRequest(`/api/tests/by-code/${encodeURIComponent(code)}`);
        closeModal();
        if (res.test.is_blanka) startBlankaExam(res.test, res.questions);
        else startExam(res.test.id);
      } catch (err) {
        showToast("❌ " + err.message);
      }
    };
  };

  await fetchAndRenderTests();
}

async function fetchAndRenderTests() {
  const box = document.getElementById("testsContainer");
  if (!box) return;
  try {
    const params = new URLSearchParams();
    if (homeModeFilter === "blanka") {
      params.set("include_blanka", "true");
    } else {
      if (homeModeFilter) params.set("mode", homeModeFilter);
      params.set("include_blanka", "true");
    }
    if (homeSearchQuery.trim()) params.set("q", homeSearchQuery.trim());

    const data = await apiRequest(`/api/tests?${params.toString()}`);
    let tests = data.tests || [];
    if (homeModeFilter === "blanka") {
      tests = tests.filter(t => t.is_blanka);
    }

    if (!tests.length) {
      box.innerHTML = `
        <div class="card empty-state">
          <div style="font-size:32px;margin-bottom:8px;">📭</div>
          <div>Hozircha tasdiqlangan testlar topilmadi.</div>
        </div>
      `;
      return;
    }

    box.innerHTML = tests.map(t => `
      <div class="card">
        <div class="test-card-head">
          <div>
            <h3 class="test-title">${esc(t.title)}</h3>
            <div style="font-size:12px;color:var(--hint);">
              Kod: <b>${esc(t.test_code || "")}</b> • ${esc(t.creator_name || "Admin")}
            </div>
          </div>
          <span class="badge ${t.is_blanka ? "amber" : (t.mode === "mock" ? "" : "green")}">
            ${t.is_blanka ? `📄 Blanka (${t.question_count})` : (t.mode === "mock" ? "🎯 Mock 45" : `📚 ${t.question_count} savol`)}
          </span>
        </div>

        ${t.description ? `<p style="margin:6px 0 0;font-size:13px;color:var(--hint);">${esc(t.description)}</p>` : ""}

        <div class="badge-row">
          <span class="badge neutral">📖 ${esc(t.subject)}</span>
          <span class="badge neutral">⏱ ${t.duration_minutes} daqiqa</span>
          <span class="badge ${t.schedule_type === "timed" ? "amber" : "neutral"}">
            ${t.schedule_type === "timed" ? "⏳ Muddatli (Rasch)" : "♾ Doimiy"}
          </span>
          <span class="badge neutral">👥 ${t.attempt_count || 0} urinish</span>
        </div>

        <div class="btn-row">
          <button class="btn btn-primary" data-start="${t.id}" data-blanka="${t.is_blanka ? 1 : 0}" style="flex:1;">
            ${t.is_blanka ? "📝 Blankani to'ldirish" : "▶️ Testni boshlash"}
          </button>
          <button class="btn btn-secondary" data-board="${t.id}" data-title="${esc(t.title)}">🏆 Reyting</button>
        </div>
      </div>
    `).join("");

    box.querySelectorAll("[data-start]").forEach(b => {
      b.onclick = () => startExam(Number(b.dataset.start));
    });

    box.querySelectorAll("[data-board]").forEach(b => {
      b.onclick = () => showTestLeaderboard(Number(b.dataset.board), b.dataset.title);
    });
  } catch (err) {
    box.innerHTML = `<div class="card">Xatolik: ${esc(err.message)}</div>`;
  }
}

async function showTestLeaderboard(testId, title) {
  try {
    const res = await apiRequest(`/api/tests/${testId}/leaderboard`);
    const rows = res.leaderboard || [];
    if (!rows.length) {
      openModal(`🏆 ${title}`, "<p style='color:var(--hint);'>Hali hech kim bu testni ishlamagan.</p>");
      return;
    }
    const html = rows.map((r, i) => `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);gap:8px;">
        <div><b>${i + 1}.</b> ${esc(r.full_name)}</div>
        <div style="display:flex;align-items:center;gap:6px;">
          <span class="badge green">${r.best_display_score ?? r.best_score} ball</span>
          ${gradeBadgeHtml(r.grade_level)}
        </div>
      </div>
    `).join("");
    openModal(`🏆 ${title}`, html);
  } catch (err) {
    showToast("❌ " + err.message);
  }
}

async function renderGlobalLeaderboard() {
  stopExamTimer();
  setBottomBarVisible(true);
  mainView.innerHTML = `<div class="empty-state">Reyting yuklanmoqda...</div>`;

  try {
    const res = await apiRequest("/api/leaderboard");
    const rows = res.leaderboard || [];

    mainView.innerHTML = `
      <div class="test-card-head" style="margin-bottom:12px;">
        <h2 style="margin:0;font-size:18px;">🏆 Foydalanuvchilar reytingi</h2>
        <button class="btn btn-secondary btn-sm" id="lbHome">Orqaga</button>
      </div>

      <div class="card">
        <div style="font-weight:700;font-size:13px;margin-bottom:8px;">Milliy Sertifikat daraja shkalasi:</div>
        <div class="badge-row" style="margin:0;">
          <span class="badge green">🔹 70+ ball — A+</span>
          <span class="badge green">🔹 65–69,9 — A</span>
          <span class="badge">🔹 60–64,9 — B+</span>
          <span class="badge">🔹 55–59,9 — B</span>
          <span class="badge amber">🔹 50–54,9 — C+</span>
          <span class="badge amber">🔹 46–49,9 — C</span>
        </div>
      </div>

      <div class="card">
        ${!rows.length ? `<div class="empty-state">Hali natijalar yo'q.</div>` : rows.map((r, idx) => {
          const medal = idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `${idx + 1}.`;
          return `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border);gap:10px;">
              <div>
                <div style="font-weight:700;font-size:14px;">${medal} ${esc(r.full_name)}</div>
                <div style="font-size:12px;color:var(--hint);">${r.tests_solved} ta test • O'rtacha: ${r.avg_score} ball</div>
              </div>
              <div style="display:flex;align-items:center;gap:6px;">
                <span class="badge green">${r.top_score} ball</span>
                ${gradeBadgeHtml(r.grade_level)}
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `;
    document.getElementById("lbHome").onclick = renderHome;
  } catch (err) {
    mainView.innerHTML = `<div class="card">Xatolik: ${esc(err.message)}</div>`;
  }
}

// Blanka Answer Sheet Runner inside WebApp
function startBlankaExam(test, questions) {
  stopExamTimer();
  setBottomBarVisible(false);

  const totalSec = Number(test.duration_minutes) * 60;
  let remainingSec = totalSec;
  const answers = {};
  let submitted = false;

  async function submitBlanka(auto = false) {
    if (submitted) return;
    submitted = true;
    stopExamTimer();
    mainView.innerHTML = `<div class="empty-state">${auto ? "⏱ Vaqt tugadi! " : ""}Blanka tekshirilmoqda...</div>`;
    try {
      const result = await apiRequest(`/api/tests/${test.id}/submit`, {
        method: "POST",
        body: JSON.stringify({
          answers,
          duration_seconds: Math.max(1, totalSec - remainingSec)
        })
      });
      renderResultScreen(test, questions, result);
    } catch (err) {
      submitted = false;
      showToast("❌ " + err.message);
      renderHome();
    }
  }

  mainView.innerHTML = `
    <div class="exam-bar">
      <div>
        <div style="font-size:14px;font-weight:700;">📝 ${esc(test.title)}</div>
        <div style="font-size:11px;color:var(--hint);">Kod: <b>${esc(test.test_code || "")}</b> • ${questions.length} ta javob</div>
      </div>
      <div id="examTimer" class="timer-pill ${remainingSec <= 120 ? "urgent" : ""}">
        ⏱ ${formatSeconds(remainingSec)}
      </div>
    </div>

    <div class="card">
      ${questions.map(q => {
        const qid = String(q.id);
        if (q.q_type === "open_ab") {
          return `
            <div class="blanka-row" style="flex-direction:column;align-items:stretch;">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span class="blanka-num">${q.order_num}-savol (Yozma)</span>
                <span class="badge green">${q.points} ball</span>
              </div>
              <input class="input" data-bopen="${qid}:a" placeholder="a) javobingizni yozing..." />
              <input class="input" data-bopen="${qid}:b" placeholder="b) javobingizni yozing..." />
            </div>
          `;
        }
        const keys = Object.keys(q.payload.options || {});
        return `
          <div class="blanka-row">
            <span class="blanka-num">${q.order_num}.</span>
            <div class="blanka-chips">
              ${keys.map(k => `<button type="button" class="blanka-chip" data-bpick="${qid}:${k}">${k}</button>`).join("")}
            </div>
            <span class="badge neutral">${q.points} ball</span>
          </div>
        `;
      }).join("")}
    </div>

    <div class="btn-row">
      <button class="btn btn-success" id="blkSubmitBtn" style="flex:1;">✅ Blankani topshirish</button>
      <button class="btn btn-danger" id="blkExitBtn">Chiqish</button>
    </div>
  `;

  mainView.querySelectorAll("[data-bpick]").forEach(btn => {
    btn.onclick = () => {
      const [qid, k] = btn.dataset.bpick.split(":");
      answers[qid] = k;
      btn.parentElement.querySelectorAll(".blanka-chip").forEach(c => c.classList.remove("active"));
      btn.classList.add("active");
    };
  });

  mainView.querySelectorAll("[data-bopen]").forEach(inp => {
    inp.oninput = () => {
      const [qid, part] = inp.dataset.bopen.split(":");
      answers[qid] = answers[qid] || { a: "", b: "" };
      answers[qid][part] = inp.value;
    };
  });

  mainView.querySelector("#blkSubmitBtn").onclick = () => submitBlanka(false);
  mainView.querySelector("#blkExitBtn").onclick = () => {
    stopExamTimer();
    renderHome();
  };

  activeTimer = setInterval(() => {
    remainingSec--;
    const timerEl = document.getElementById("examTimer");
    if (timerEl) {
      timerEl.textContent = `⏱ ${formatSeconds(Math.max(0, remainingSec))}`;
      if (remainingSec <= 120) timerEl.classList.add("urgent");
    }
    if (remainingSec <= 0) submitBlanka(true);
  }, 1000);
}

async function startExam(testId) {
  stopExamTimer();
  setBottomBarVisible(false);
  mainView.innerHTML = `<div class="empty-state">Test yuklanmoqda...</div>`;

  try {
    const data = await apiRequest(`/api/tests/${testId}`);
    const test = data.test;
    const questions = data.questions || [];
    if (!questions.length) {
      showToast("Bu testda savollar topilmadi.");
      renderHome();
      return;
    }

    if (test.is_blanka) {
      startBlankaExam(test, questions);
      return;
    }

    runQuestionSession(test, questions, false);
  } catch (err) {
    showToast("❌ " + err.message);
    renderHome();
  }
}

function runQuestionSession(test, questions, isMistakePractice = false) {
  const totalSec = Number(test.duration_minutes) * 60;
  let remainingSec = totalSec;
  let currentIndex = 0;
  const answers = {};
  let submitted = false;

  function isAnswered(q) {
    const val = answers[String(q.id)];
    if (q.q_type === "open_ab") {
      return val && (String(val.a || "").trim() || String(val.b || "").trim());
    }
    return Boolean(val);
  }

  async function finishExam(auto = false) {
    if (submitted) return;
    submitted = true;
    stopExamTimer();

    mainView.innerHTML = `<div class="empty-state">${auto ? "⏱ Vaqt tugadi! " : ""}Natijalar hisoblanmoqda...</div>`;
    try {
      const endpoint = isMistakePractice ? "/api/practice-mistakes/submit" : `/api/tests/${test.id}/submit`;
      const result = await apiRequest(endpoint, {
        method: "POST",
        body: JSON.stringify({
          answers,
          duration_seconds: Math.max(1, totalSec - remainingSec)
        })
      });
      renderResultScreen(test, questions, result, isMistakePractice);
    } catch (err) {
      submitted = false;
      showToast("❌ " + err.message);
      renderHome();
    }
  }

  function renderExamQuestion() {
    const q = questions[currentIndex];
    const answeredCount = questions.filter(isAnswered).length;

    mainView.innerHTML = `
      <div class="exam-bar">
        <div>
          <div style="font-size:13px;font-weight:700;">${esc(test.title)}</div>
          <div style="font-size:11px;color:var(--hint);">Javob: ${answeredCount}/${questions.length}</div>
        </div>
        <div id="examTimer" class="timer-pill ${remainingSec <= 120 ? "urgent" : ""}">
          ⏱ ${formatSeconds(remainingSec)}
        </div>
      </div>

      <div class="palette" id="examPalette">
        ${questions.map((item, idx) => `
          <button class="pal-dot ${idx === currentIndex ? "current" : (isAnswered(item) ? "answered" : "")}" data-idx="${idx}">
            ${item.order_num}
          </button>
        `).join("")}
      </div>

      <div class="card" id="questionHost"></div>

      <div class="btn-row" style="justify-content:space-between;">
        <button class="btn btn-secondary" id="exPrev" ${currentIndex === 0 ? "disabled" : ""}>⬅️ Oldingi</button>
        ${currentIndex < questions.length - 1
          ? `<button class="btn btn-primary" id="exNext">Keyingi ➡️</button>`
          : `<button class="btn btn-success" id="exFinish">✅ Yakunlash</button>`}
      </div>

      <div style="margin-top:10px;display:flex;gap:8px;">
        <button class="btn btn-secondary btn-sm" id="exEarlyFinish" style="flex:1;">🏁 Testni tugatish</button>
        <button class="btn btn-danger btn-sm" id="exAbort">Chiqish</button>
      </div>
    `;

    const host = mainView.querySelector("#questionHost");
    const rendered = renderQuestionContent(q, answers[String(q.id)], val => {
      answers[String(q.id)] = val;
      const palBtn = mainView.querySelector(`[data-idx="${currentIndex}"]`);
      if (palBtn && isAnswered(q) && !palBtn.classList.contains("current")) {
        palBtn.classList.add("answered");
      }
    });
    host.appendChild(rendered);

    mainView.querySelectorAll("[data-idx]").forEach(b => {
      b.onclick = () => {
        currentIndex = Number(b.dataset.idx);
        renderExamQuestion();
      };
    });

    mainView.querySelector("#exPrev").onclick = () => {
      if (currentIndex > 0) {
        currentIndex--;
        renderExamQuestion();
      }
    };

    const nextBtn = mainView.querySelector("#exNext");
    if (nextBtn) nextBtn.onclick = () => { currentIndex++; renderExamQuestion(); };

    const finBtn = mainView.querySelector("#exFinish");
    if (finBtn) finBtn.onclick = () => confirmFinish();

    mainView.querySelector("#exEarlyFinish").onclick = () => confirmFinish();
    mainView.querySelector("#exAbort").onclick = () => {
      stopExamTimer();
      renderHome();
    };
  }

  function confirmFinish() {
    const unanswered = questions.filter(q => !isAnswered(q)).length;
    openModal(
      "Testni yakunlash",
      `
        <p style="font-size:14px;">${unanswered > 0 ? `Sizda hali <b>${unanswered} ta</b> belgilanmagan savol bor.` : "Barcha savollarga javob berildi!"}</p>
        <div class="btn-row">
          <button class="btn btn-success" id="mConfirmSub" style="flex:1;">✅ Ha, yakunlash</button>
          <button class="btn btn-secondary" id="mCancelSub">Davom etish</button>
        </div>
      `
    );
    document.getElementById("mConfirmSub").onclick = () => {
      closeModal();
      finishExam(false);
    };
    document.getElementById("mCancelSub").onclick = closeModal;
  }

  activeTimer = setInterval(() => {
    remainingSec--;
    const timerEl = document.getElementById("examTimer");
    if (timerEl) {
      timerEl.textContent = `⏱ ${formatSeconds(Math.max(0, remainingSec))}`;
      if (remainingSec <= 120) timerEl.classList.add("urgent");
    }
    if (remainingSec <= 0) finishExam(true);
  }, 1000);

  renderExamQuestion();
}

function renderResultScreen(test, questions, result, isMistakePractice = false) {
  setBottomBarVisible(false);
  const qMap = Object.fromEntries(questions.map(q => [q.id, q]));
  let breakdownFilter = "all";

  function drawResult() {
    const details = (result.details || []).filter(d => {
      if (breakdownFilter === "wrong") return !d.is_correct;
      if (breakdownFilter === "correct") return d.is_correct;
      return true;
    });

    mainView.innerHTML = `
      <div class="card" style="text-align:center;">
        <div class="score-circle" style="--pct:${result.percent}%;" data-label="${result.percent}%"></div>
        <h2 style="margin:0 0 6px;">Natija: ${result.score} / ${result.max_score} ball</h2>
        ${!isMistakePractice ? `
          <div style="margin-bottom:8px;">
            ${result.is_timed_pending_rasch
              ? `<span class="badge amber">⏳ Muddatli (Rasch): yakuniy Rasch balli muddat tugagach hisoblanadi</span>`
              : `Standart ball: <b>${result.standard_score}</b> ${gradeBadgeHtml(result.grade_level)}`}
          </div>
        ` : ""}
        <p style="margin:0 0 14px;font-size:13px;color:var(--hint);">
          ${esc(test.title)} • ${result.correct_count}/${result.total_count} ta to'liq to'g'ri
        </p>
        <div class="btn-row" style="justify-content:center;">
          <button class="btn btn-primary" id="rHome">🏠 Asosiy menyu</button>
          ${!isMistakePractice ? `<button class="btn btn-secondary" id="rRetry">🔁 Qayta ishlash</button>` : ""}
          ${result.attempt_id && !result.is_timed_pending_rasch ? `<button class="btn btn-success" id="rCert">📄 PDF Sertifikat</button>` : ""}
        </div>
      </div>

      <div class="card">
        <div class="test-card-head" style="margin-bottom:10px;">
          <h3 style="margin:0;font-size:16px;">📋 Savollar tahlili</h3>
        </div>
        <div class="tabs" style="margin-bottom:10px;">
          <button class="tab-btn ${breakdownFilter === "all" ? "active" : ""}" data-rf="all">Barchasi (${(result.details || []).length})</button>
          <button class="tab-btn ${breakdownFilter === "wrong" ? "active" : ""}" data-rf="wrong">❌ Xatolar (${(result.details || []).filter(d => !d.is_correct).length})</button>
          <button class="tab-btn ${breakdownFilter === "correct" ? "active" : ""}" data-rf="correct">✅ To'g'rilar (${(result.details || []).filter(d => d.is_correct).length})</button>
        </div>

        ${!details.length ? `<div class="empty-state" style="padding:18px 0;">Bu bo'limda savollar yo'q.</div>` : details.map(d => {
          const q = qMap[d.question_id] || {};
          const badgeCls = d.is_correct ? "green" : (d.is_partial ? "amber" : "red");
          const icon = d.is_correct ? "✅" : (d.is_partial ? "🟡" : "❌");
          const userAns = typeof d.user_answer === "object"
            ? `a) ${d.user_answer.a || "—"} | b) ${d.user_answer.b || "—"}`
            : (d.user_answer || "Belgilangan emas");
          const corrAns = typeof d.correct_answer === "object"
            ? `a) ${d.correct_answer.a || ""} | b) ${d.correct_answer.b || ""}`
            : d.correct_answer;

          return `
            <div style="padding:12px 0;border-bottom:1px solid var(--border);">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                <b>${icon} ${d.order_num}-savol</b>
                <span class="badge ${badgeCls}">${d.earned_points} / ${d.max_points} ball</span>
              </div>
              <div style="font-size:13px;color:var(--hint);margin-bottom:6px;white-space:pre-line;">${esc(q.payload?.prompt || "")}</div>
              <div style="font-size:12px;">Sizning javob: <b>${esc(userAns)}</b></div>
              <div style="font-size:12px;color:var(--success);">To'g'ri javob: <b>${esc(corrAns)}</b></div>
              ${d.explanation ? `<div class="explanation-box"><b>💡 Izoh / Tahlil:</b>\n${esc(d.explanation)}</div>` : ""}
            </div>
          `;
        }).join("")}
      </div>
    `;

    document.getElementById("rHome").onclick = renderHome;
    const retryBtn = document.getElementById("rRetry");
    if (retryBtn) retryBtn.onclick = () => startExam(test.id);
    const certBtn = document.getElementById("rCert");
    if (certBtn) certBtn.onclick = () => downloadCertificatePdf(result.attempt_id);
    mainView.querySelectorAll("[data-rf]").forEach(btn => {
      btn.onclick = () => {
        breakdownFilter = btn.dataset.rf;
        drawResult();
      };
    });
  }

  drawResult();
}

async function renderMyTests() {
  stopExamTimer();
  setBottomBarVisible(true);
  mainView.innerHTML = `<div class="empty-state">Yuklanmoqda...</div>`;

  try {
    const res = await apiRequest("/api/my-tests");
    const tests = res.tests || [];
    const statusMap = {
      approved: { label: "✅ Tasdiqlangan", cls: "green" },
      pending: { label: "⏳ Kutilmoqda", cls: "amber" },
      draft: { label: "📝 Qoralama", cls: "red" }
    };

    mainView.innerHTML = `
      <div class="test-card-head" style="margin-bottom:12px;">
        <h2 style="margin:0;font-size:18px;">📁 Yaratgan testlarim</h2>
        <button class="btn btn-secondary btn-sm" id="mtHome">Orqaga</button>
      </div>
      ${!tests.length ? `<div class="card empty-state">Hali test yaratilmagan.</div>` : tests.map(t => {
        const st = statusMap[t.status] || { label: t.status, cls: "neutral" };
        return `
          <div class="card">
            <div class="test-card-head">
              <div>
                <h3 class="test-title">${esc(t.title)}</h3>
                <div style="font-size:12px;color:var(--hint);">${esc(t.subject)} • ${t.question_count} savol • ${t.duration_minutes} daq • Kod: <b>${esc(t.test_code || "")}</b></div>
              </div>
              <span class="badge ${st.cls}">${st.label}</span>
            </div>
            <div class="btn-row" style="margin-top:10px;">
              <button class="btn btn-secondary btn-sm" data-open="${t.id}">👁 Ko'rish</button>
              <button class="btn btn-danger btn-sm" data-del="${t.id}">🗑 O'chirish</button>
            </div>
          </div>
        `;
      }).join("")}
    `;

    document.getElementById("mtHome").onclick = renderHome;
    mainView.querySelectorAll("[data-open]").forEach(b => {
      b.onclick = () => startExam(Number(b.dataset.open));
    });
    mainView.querySelectorAll("[data-del]").forEach(b => {
      b.onclick = async () => {
        await apiRequest(`/api/tests/${b.dataset.del}`, { method: "DELETE" });
        showToast("🗑 Test o'chirildi");
        renderMyTests();
      };
    });
  } catch (err) {
    mainView.innerHTML = `<div class="card">Xatolik: ${esc(err.message)}</div>`;
  }
}

async function renderHistory() {
  stopExamTimer();
  setBottomBarVisible(true);
  mainView.innerHTML = `<div class="empty-state">Statistika yuklanmoqda...</div>`;

  try {
    const [attRes, anaRes] = await Promise.all([
      apiRequest("/api/attempts"),
      apiRequest("/api/my-analytics")
    ]);
    const list = attRes.attempts || [];
    const typeStats = anaRes.type_stats || [];
    const wrongCount = (anaRes.wrong_question_ids || []).length;

    mainView.innerHTML = `
      <div class="test-card-head" style="margin-bottom:12px;">
        <h2 style="margin:0;font-size:18px;">📊 Natijalar va Statistika</h2>
        <button class="btn btn-secondary btn-sm" id="hHome">Orqaga</button>
      </div>

      <div class="card">
        <div class="test-card-head">
          <div>
            <div style="font-weight:700;font-size:15px;">📈 Shaxsiy ko'rsatkichlar</div>
            <div style="font-size:12px;color:var(--hint);">Jami urinishlar: <b>${anaRes.attempt_count || 0}</b> • O'rtacha: <b>${anaRes.avg_percent || 0}%</b></div>
          </div>
          ${wrongCount > 0 ? `<button class="btn btn-primary btn-sm" id="btnPracticeMistakes">🔁 Xatolardan mashq (${wrongCount})</button>` : ""}
        </div>

        ${typeStats.length ? `
          <div style="margin-top:12px;">
            <div style="font-size:12px;font-weight:700;color:var(--hint);margin-bottom:8px;">SAVOL TURLARI BO'YICHA ANIQLIK:</div>
            ${typeStats.map(ts => {
              const label = QUESTION_TYPE_MAP[ts.q_type]?.label || ts.q_type;
              return `
                <div style="margin-bottom:8px;">
                  <div style="display:flex;justify-content:space-between;font-size:12px;">
                    <span>${esc(label)}</span>
                    <b>${ts.accuracy}% (${ts.correct}/${ts.total})</b>
                  </div>
                  <div class="stat-bar-bg"><div class="stat-bar-fill" style="width:${ts.accuracy}%;"></div></div>
                </div>
              `;
            }).join("")}
          </div>
        ` : ""}
      </div>

      ${!list.length ? `<div class="card empty-state">Hali birorta test yechilmagan.</div>` : list.map(a => `
        <div class="card">
          <div class="test-card-head">
            <div>
              <div style="font-weight:700;font-size:15px;">${esc(a.test_title)}</div>
              <div style="font-size:12px;color:var(--hint);">
                ${esc(a.test_subject)} • ${a.correct_count}/${a.total_count} to'g'ri • ${formatSeconds(a.duration_seconds)}
                ${a.is_timed_valid && !a.rasch_calculated ? " • ⏳ Rasch kutilmoqda" : ""}
                ${a.rasch_score ? ` • Rasch: <b>${a.rasch_score}</b>` : ""}
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:6px;">
              <span class="badge green">${a.rasch_score ?? a.display_score ?? a.score} ball</span>
              ${a.grade_level ? gradeBadgeHtml(a.grade_level) : ""}
            </div>
          </div>
          ${!(a.is_timed_valid && !a.rasch_calculated) ? `
            <div class="btn-row" style="margin-top:8px;">
              <button class="btn btn-secondary btn-sm" data-cert="${a.id}">📄 PDF Sertifikat</button>
            </div>
          ` : ""}
        </div>
      `).join("")}
    `;

    document.getElementById("hHome").onclick = renderHome;
    mainView.querySelectorAll("[data-cert]").forEach(btn => {
      btn.onclick = () => downloadCertificatePdf(Number(btn.dataset.cert));
    });
    const pmBtn = document.getElementById("btnPracticeMistakes");
    if (pmBtn) {
      pmBtn.onclick = async () => {
        const res = await apiRequest("/api/practice-mistakes");
        const qs = res.questions || [];
        if (!qs.length) {
          showToast("Hozircha xato qilingan savollar topilmadi.");
          return;
        }
        setBottomBarVisible(false);
        runQuestionSession(
          { id: 0, title: "Xatolar ustida ishlash", duration_minutes: Math.max(10, qs.length * 2) },
          qs,
          true
        );
      };
    }
  } catch (err) {
    mainView.innerHTML = `<div class="card">Xatolik: ${esc(err.message)}</div>`;
  }
}

async function renderAdminPanel() {
  stopExamTimer();
  setBottomBarVisible(false);
  mainView.innerHTML = `<div class="empty-state">Admin panel yuklanmoqda...</div>`;

  try {
    const data = await apiRequest("/api/admin/tests");
    const tests = data.tests || [];
    const stats = data.stats || {};
    const statusMap = {
      approved: { label: "✅ Tasdiqlangan", cls: "green" },
      pending: { label: "⏳ Kutilmoqda", cls: "amber" },
      draft: { label: "📝 Qoralama", cls: "red" }
    };

    mainView.innerHTML = `
      <div class="test-card-head" style="margin-bottom:12px;">
        <h2 style="margin:0;font-size:18px;">⚙️ Admin Boshqaruvi</h2>
        <div class="btn-row">
          <button class="btn btn-primary btn-sm" id="admNewTest">➕ Yangi test</button>
          <button class="btn btn-secondary btn-sm" id="admHome">Orqaga</button>
        </div>
      </div>

      <div class="card">
        <div class="badge-row" style="margin:0;">
          <span class="badge">👥 ${stats.users || 0} foydalanuvchi</span>
          <span class="badge green">✅ ${stats.tests_approved || 0} faol</span>
          <span class="badge amber">⏳ ${stats.tests_pending || 0} kutilmoqda</span>
          <span class="badge red">📝 ${stats.tests_draft || 0} qoralama</span>
          <span class="badge neutral">📊 ${stats.attempts || 0} urinish</span>
        </div>
      </div>

      ${tests.map(t => {
        const st = statusMap[t.status] || { label: t.status, cls: "neutral" };
        return `
          <div class="card">
            <div class="test-card-head">
              <div>
                <h3 class="test-title">#${t.id} ${esc(t.title)}</h3>
                <div style="font-size:12px;color:var(--hint);">
                  Kod: <b>${esc(t.test_code || "—")}</b> • ${t.is_blanka ? "📄 Blanka" : `${t.question_count} savol`} • ⏱ ${t.duration_minutes} daq
                </div>
                <div style="font-size:12px;color:var(--hint);">
                  ${t.schedule_type === "timed"
                    ? `⏱ Muddatli (Rasch): ${esc(t.starts_at || "—")} → ${esc(t.ends_at || "—")} ${t.rasch_calculated ? "✅" : "⏳"}`
                    : "♾ Doimiy (oddiy ball)"}
                </div>
              </div>
              <span class="badge ${st.cls}">${st.label}</span>
            </div>

            <div class="btn-row" style="margin-top:10px;">
              ${t.status !== "approved" ? `<button class="btn btn-success btn-sm" data-adm-status="${t.id}:approved">✅ Tasdiqlash</button>` : ""}
              ${t.status !== "draft" ? `<button class="btn btn-secondary btn-sm" data-adm-status="${t.id}:draft">📝 Qoralama</button>` : ""}
              <button class="btn btn-primary btn-sm" data-adm-edit="${t.id}">✏️ Tahrirlash</button>
              ${t.schedule_type === "timed" ? `<button class="btn btn-secondary btn-sm" data-adm-rasch="${t.id}">📊 Rasch hisoblash</button>` : ""}
              <button class="btn btn-danger btn-sm" data-adm-del="${t.id}">🗑 O'chirish</button>
            </div>
          </div>
        `;
      }).join("")}
    `;

    document.getElementById("admHome").onclick = renderHome;
    document.getElementById("admNewTest").onclick = openBuilderFlow;

    mainView.querySelectorAll("[data-adm-status]").forEach(b => {
      b.onclick = async () => {
        const [tid, st] = b.dataset.admStatus.split(":");
        await apiRequest(`/api/admin/tests/${tid}`, {
          method: "PUT",
          body: JSON.stringify({ status: st })
        });
        showToast("✅ Holat yangilandi");
        renderAdminPanel();
      };
    });

    mainView.querySelectorAll("[data-adm-edit]").forEach(b => {
      b.onclick = async () => {
        const full = await apiRequest(`/api/admin/tests/${b.dataset.admEdit}`);
        setBottomBarVisible(false);
        renderTestBuilder(mainView, () => renderAdminPanel(), full);
      };
    });

    mainView.querySelectorAll("[data-adm-rasch]").forEach(b => {
      b.onclick = async () => {
        try {
          const r = await apiRequest(`/api/admin/tests/${b.dataset.admRasch}/calculate-rasch`, { method: "POST" });
          showToast("✅ " + r.message);
          renderAdminPanel();
        } catch (err) {
          showToast("❌ " + err.message);
        }
      };
    });

    mainView.querySelectorAll("[data-adm-del]").forEach(b => {
      b.onclick = async () => {
        await apiRequest(`/api/tests/${b.dataset.admDel}`, { method: "DELETE" });
        showToast("🗑 Test o'chirildi");
        renderAdminPanel();
      };
    });
  } catch (err) {
    mainView.innerHTML = `<div class="card">Xatolik: ${esc(err.message)}</div>`;
  }
}

function openBuilderFlow() {
  if (!currentUser || !currentUser.is_admin) {
    showToast("⛔ Test qo'shish faqat admin uchun.");
    return;
  }
  stopExamTimer();
  setBottomBarVisible(false);
  renderTestBuilder(mainView, created => {
    if (created) renderAdminPanel();
    else renderHome();
  });
}

document.getElementById("goHomeBtn").onclick = renderHome;
document.getElementById("btnLeaderboard").onclick = renderGlobalLeaderboard;
document.getElementById("btnMyTests").onclick = renderMyTests;
document.getElementById("btnHistory").onclick = renderHistory;
document.getElementById("btnAdminPanel").onclick = renderAdminPanel;
document.getElementById("btnAddTestMain").onclick = openBuilderFlow;

(async function boot() {
  await loadProfile();
  await renderHome();
})();
