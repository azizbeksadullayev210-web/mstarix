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

function formatSum(val) {
  return `${Number(val || 0).toLocaleString("uz-UZ")} so'm`;
}

function openExternalUrl(url) {
  if (!url) return;
  if (tg && url.startsWith("https://t.me/") && typeof tg.openTelegramLink === "function") {
    tg.openTelegramLink(url);
  } else if (tg && typeof tg.openLink === "function") {
    tg.openLink(url);
  } else {
    window.open(url, "_blank", "noopener");
  }
}

async function loadProfile() {
  try {
    currentUser = await apiRequest("/api/me");
    const balStr = formatSum(currentUser.balance || 0);
    userSubtitle.textContent = `${currentUser.full_name || "Ishtirokchi"} • ${balStr}`;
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

async function renderAdBannerSlot() {
  const slot = document.getElementById("adBannerSlot");
  if (!slot) return;
  try {
    const res = await apiRequest("/api/ads/active");
    const ads = res.ads || [];
    if (!ads.length) {
      slot.innerHTML = "";
      return;
    }
    slot.innerHTML = ads.map(ad => `
      <div class="ad-banner-card">
        ${ad.image_url ? `<img class="ad-banner-img" src="${esc(resolveMediaUrl(ad.image_url))}" alt="${esc(ad.title)}" />` : ""}
        <div class="ad-banner-body">
          <h3 class="ad-banner-title">${esc(ad.title)}</h3>
          ${ad.body ? `<p class="ad-banner-text">${esc(ad.body)}</p>` : ""}
          ${ad.button_text && ad.button_url
            ? `<button type="button" class="btn btn-primary btn-sm" data-ad-url="${esc(ad.button_url)}">${esc(ad.button_text)} ↗️</button>`
            : ""}
        </div>
      </div>
    `).join("");

    slot.querySelectorAll("[data-ad-url]").forEach(btn => {
      btn.onclick = () => openExternalUrl(btn.dataset.adUrl);
    });
  } catch (_) {
    slot.innerHTML = "";
  }
}

function promptPurchaseTest(test, onUnlocked) {
  const price = Number(test.price || 0);
  const bal = Number(currentUser?.balance || 0);
  const canAfford = bal >= price;
  openModal(
    "🔒 Pullik testni ochish",
    `
      <div style="font-size:14px;margin-bottom:10px;"><b>${esc(test.title)}</b></div>
      <div class="badge-row" style="margin:0 0 12px;">
        <span class="badge amber">💎 Narxi: ${formatSum(price)}</span>
        <span class="badge ${canAfford ? "green" : "red"}">💰 Balansingiz: ${formatSum(bal)}</span>
      </div>
      <p style="font-size:12px;color:var(--hint);margin-top:0;">
        Yoki oylik obuna olsangiz, platformadagi barcha pullik testlarni bepul ishlaysiz!
      </p>
      <div class="btn-row">
        ${canAfford
          ? `<button class="btn btn-success" id="mBuyTestGo" style="flex:1;">🔓 Sotib olish (${formatSum(price)})</button>`
          : `<button class="btn btn-primary" id="mGoWallet" style="flex:1;">💳 Balansni to'ldirish</button>`}
        <button class="btn btn-secondary" id="mGoWalletSub">💎 Obuna</button>
      </div>
    `
  );
  const buyBtn = document.getElementById("mBuyTestGo");
  if (buyBtn) {
    buyBtn.onclick = async () => {
      buyBtn.disabled = true;
      try {
        const res = await apiRequest(`/api/wallet/buy-test/${test.id}`, { method: "POST" });
        closeModal();
        showToast("✅ " + res.message);
        await loadProfile();
        if (onUnlocked) onUnlocked();
      } catch (err) {
        showToast("❌ " + err.message);
        buyBtn.disabled = false;
      }
    };
  }
  const gw = document.getElementById("mGoWallet");
  if (gw) gw.onclick = () => { closeModal(); renderWallet(); };
  const gs = document.getElementById("mGoWalletSub");
  if (gs) gs.onclick = () => { closeModal(); renderWallet(); };
}

async function renderHome() {
  stopExamTimer();
  setBottomBarVisible(true);

  mainView.innerHTML = `
    <div id="adBannerSlot"></div>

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
        if (res.locked) {
          promptPurchaseTest(res.test, () => startExam(res.test.id));
          return;
        }
        if (res.test.is_blanka) startBlankaExam(res.test, res.questions);
        else startExam(res.test.id);
      } catch (err) {
        showToast("❌ " + err.message);
      }
    };
  };

  await Promise.all([renderAdBannerSlot(), fetchAndRenderTests()]);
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

    box.innerHTML = tests.map(t => {
      const price = Number(t.price || 0);
      const locked = price > 0 && !t.has_access;
      const priceBadge = price > 0
        ? `<span class="badge ${t.has_access ? "green" : "amber"}">${t.has_access ? "✅ Ochiq" : `💎 ${formatSum(price)}`}</span>`
        : `<span class="badge green">🆓 Bepul</span>`;
      return `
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
          ${priceBadge}
          <span class="badge neutral">📖 ${esc(t.subject)}</span>
          <span class="badge neutral">⏱ ${t.duration_minutes} daq</span>
          <span class="badge ${t.schedule_type === "timed" ? "amber" : "neutral"}">
            ${t.schedule_type === "timed" ? "⏳ Rasch" : "♾ Doimiy"}
          </span>
          <span class="badge neutral">👥 ${t.attempt_count || 0}</span>
        </div>

        <div class="btn-row">
          ${locked
            ? `<button class="btn btn-primary" data-unlock="${t.id}" style="flex:1;">🔓 Sotib olish (${formatSum(price)})</button>`
            : `<button class="btn btn-primary" data-start="${t.id}" style="flex:1;">${t.is_blanka ? "📝 Blankani to'ldirish" : "▶️ Testni boshlash"}</button>`}
          <button class="btn btn-secondary" data-board="${t.id}" data-title="${esc(t.title)}">🏆 Reyting</button>
        </div>
      </div>`;
    }).join("");

    const testMap = Object.fromEntries(tests.map(t => [t.id, t]));
    box.querySelectorAll("[data-start]").forEach(b => {
      b.onclick = () => startExam(Number(b.dataset.start));
    });
    box.querySelectorAll("[data-unlock]").forEach(b => {
      b.onclick = () => {
        const t = testMap[Number(b.dataset.unlock)];
        if (t) promptPurchaseTest(t, () => fetchAndRenderTests());
      };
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
        </div>
      `).join("")}
    `;

    document.getElementById("hHome").onclick = renderHome;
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

async function renderWallet() {
  stopExamTimer();
  setBottomBarVisible(false);
  mainView.innerHTML = `<div class="empty-state">Balans ma'lumotlari yuklanmoqda...</div>`;

  try {
    const w = await apiRequest("/api/wallet");
    let chosenMethod = "Click";
    const reqs = w.topup_requests || [];
    const reqBadge = {
      pending: { label: "⏳ Kutilmoqda", cls: "amber" },
      approved: { label: "✅ Tasdiqlandi", cls: "green" },
      rejected: { label: "❌ Rad etildi", cls: "red" }
    };

    mainView.innerHTML = `
      <div class="test-card-head" style="margin-bottom:12px;">
        <h2 style="margin:0;font-size:18px;">💰 Balans va Obuna</h2>
        <button class="btn btn-secondary btn-sm" id="wHome">Orqaga</button>
      </div>

      <div class="card">
        <div style="font-size:12px;color:var(--hint);">Shaxsiy hisobingiz (ID: <code>${currentUser?.user_id || ""}</code>)</div>
        <div style="font-size:26px;font-weight:800;margin:4px 0 8px;">${formatSum(w.balance)}</div>
        <div class="badge-row" style="margin:0 0 12px;">
          <span class="badge ${w.has_active_subscription ? "green" : "neutral"}">
            ${w.has_active_subscription
              ? `💎 Faol obuna: ${esc((w.subscription_until || "").slice(0, 16).replace("T", " "))} gacha`
              : "🆓 Obuna faol emas"}
          </span>
        </div>
        <div style="font-size:12px;color:var(--hint);margin-bottom:10px;">
          Obuna narxi: <b>${formatSum(w.sub_price)}</b> yoki <b>${w.sub_stars || 100} ⭐️ Stars</b> / <b>${w.sub_days} kun</b> — obunachilar barcha pullik testlarni bepul yechadi.
        </div>
        <div class="btn-row">
          <button class="btn btn-success" id="wBuySub" style="flex:1;">
            💎 Balansdan (${formatSum(w.sub_price)})
          </button>
          <button class="btn btn-primary" id="wStarsSub" style="flex:1;">
            ⭐️ Stars bilan (${w.sub_stars || 100} ⭐️)
          </button>
        </div>
      </div>

      <div class="card">
        <h3 style="margin:0 0 6px;font-size:15px;">⭐️ Telegram Stars (Avtomatik)</h3>
        <div style="font-size:12px;color:var(--hint);margin-bottom:10px;">
          Kurs: <b>1 ⭐️ = ${formatSum(w.stars_rate || 200)}</b> • To'lovdan so'ng darhol hisobga tushadi.
        </div>
        <div class="duration-chips" style="margin-bottom:10px;">
          ${[25, 50, 100, 250].map(s => `
            <button type="button" class="chip" data-wstars="${s}">${s} ⭐️ (${((s * (w.stars_rate || 200)) / 1000)}k)</button>
          `).join("")}
        </div>
        <div class="search-row" style="margin-bottom:0;">
          <input type="number" min="1" max="25000" id="wStarsInput" class="input" value="100" />
          <button class="btn btn-primary btn-sm" id="wStarsTopupBtn" style="white-space:nowrap;">⭐️ To'lash</button>
        </div>
      </div>

      <div class="card">
        <h3 style="margin:0 0 8px;font-size:15px;">💳 Click / Uzum Pay / Karta orqali</h3>
        <div class="field-group">
          <label class="field-label">To'lov usuli</label>
          <div class="btn-row" id="wMethodRow">
            ${["Click", "Uzum Pay", "Karta orqali"].map(m => `
              <button type="button" class="chip ${m === chosenMethod ? "active" : ""}" data-wm="${esc(m)}">${esc(m)}</button>
            `).join("")}
          </div>
        </div>
        <div class="field-group">
          <label class="field-label">Summa (so'm)</label>
          <div class="duration-chips" style="margin-bottom:8px;">
            ${[20000, 30000, 50000, 100000].map(v => `
              <button type="button" class="chip" data-wa="${v}">${v.toLocaleString("uz-UZ")}</button>
            `).join("")}
          </div>
          <input type="number" min="1000" step="1000" id="wAmount" class="input" value="20000" />
        </div>
        <div class="field-group">
          <label class="field-label">Izoh / chek raqami (ixtiyoriy)</label>
          <input id="wNote" class="input" placeholder="Masalan: Karta oxiri 4455..." />
        </div>
        <button class="btn btn-primary" id="wSendTopup" style="width:100%;">📤 To'ldirish so'rovini yuborish</button>
      </div>

      ${reqs.length ? `
        <div class="card">
          <h3 style="margin:0 0 8px;font-size:15px;">🧾 So'nggi so'rovlar</h3>
          ${reqs.map(r => {
            const b = reqBadge[r.status] || { label: r.status, cls: "neutral" };
            return `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);gap:8px;">
                <div>
                  <div style="font-weight:700;font-size:14px;">${formatSum(r.amount)}</div>
                  <div style="font-size:11px;color:var(--hint);">${esc(r.method)} • ${esc(String(r.created_at || "").slice(0, 16))}</div>
                </div>
                <span class="badge ${b.cls}">${b.label}</span>
              </div>
            `;
          }).join("")}
        </div>
      ` : ""}
    `;

    document.getElementById("wHome").onclick = renderHome;

    mainView.querySelectorAll("[data-wm]").forEach(b => {
      b.onclick = () => {
        chosenMethod = b.dataset.wm;
        mainView.querySelectorAll("[data-wm]").forEach(x => x.classList.remove("active"));
        b.classList.add("active");
      };
    });

    mainView.querySelectorAll("[data-wa]").forEach(b => {
      b.onclick = () => {
        document.getElementById("wAmount").value = b.dataset.wa;
      };
    });

    async function openStarsInvoice(purpose, starsAmount) {
      try {
        const res = await apiRequest("/api/wallet/stars-invoice", {
          method: "POST",
          body: JSON.stringify({ purpose, stars_amount: starsAmount })
        });
        if (tg && typeof tg.openInvoice === "function") {
          tg.openInvoice(res.invoice_link, async status => {
            if (status === "paid") {
              showToast("✅ Stars to'lovi muvaffaqiyatli qabul qilindi!");
              setTimeout(async () => { await loadProfile(); renderWallet(); }, 800);
            } else if (status === "cancelled") {
              showToast("To'lov bekor qilindi");
            }
          });
        } else {
          openExternalUrl(res.invoice_link);
        }
      } catch (err) {
        showToast("❌ " + err.message);
      }
    }

    mainView.querySelectorAll("[data-wstars]").forEach(b => {
      b.onclick = () => {
        document.getElementById("wStarsInput").value = b.dataset.wstars;
      };
    });

    document.getElementById("wStarsSub").onclick = () => openStarsInvoice("subscription", w.sub_stars || 100);
    document.getElementById("wStarsTopupBtn").onclick = () => {
      const s = Number(document.getElementById("wStarsInput").value || 0);
      if (s < 1) {
        showToast("⚠️ Kamida 1 ⭐️ kiriting");
        return;
      }
      openStarsInvoice("topup", s);
    };

    document.getElementById("wBuySub").onclick = async () => {
      try {
        const res = await apiRequest("/api/wallet/buy-subscription", { method: "POST" });
        showToast("✅ " + res.message);
        await loadProfile();
        renderWallet();
      } catch (err) {
        showToast("❌ " + err.message);
      }
    };

    document.getElementById("wSendTopup").onclick = async () => {
      const amount = Number(document.getElementById("wAmount").value || 0);
      const note = document.getElementById("wNote").value.trim();
      if (amount < 1000) {
        showToast("⚠️ Kamida 1 000 so'm kiriting.");
        return;
      }
      const btn = document.getElementById("wSendTopup");
      btn.disabled = true;
      try {
        const res = await apiRequest("/api/wallet/topup", {
          method: "POST",
          body: JSON.stringify({ amount, method: chosenMethod, note })
        });
        showToast("✅ " + res.message);
        renderWallet();
      } catch (err) {
        showToast("❌ " + err.message);
        btn.disabled = false;
      }
    };
  } catch (err) {
    mainView.innerHTML = `<div class="card">Xatolik: ${esc(err.message)}</div>`;
  }
}

let adminActiveTab = "tests";

async function renderAdminPanel() {
  stopExamTimer();
  setBottomBarVisible(false);
  mainView.innerHTML = `<div class="empty-state">Admin panel yuklanmoqda...</div>`;

  try {
    const isSuper = Boolean(currentUser && currentUser.is_super_admin);
    const tabsHtml = `
      <div class="test-card-head" style="margin-bottom:10px;">
        <h2 style="margin:0;font-size:18px;">⚙️ Admin Boshqaruvi</h2>
        <div class="btn-row">
          <button class="btn btn-primary btn-sm" id="admNewTest">➕ Yangi test</button>
          <button class="btn btn-secondary btn-sm" id="admHome">Orqaga</button>
        </div>
      </div>

      <div class="tabs">
        <button class="tab-btn ${adminActiveTab === "tests" ? "active" : ""}" data-atab="tests">📝 Testlar</button>
        <button class="tab-btn ${adminActiveTab === "ads" ? "active" : ""}" data-atab="ads">📢 Reklama</button>
        <button class="tab-btn ${adminActiveTab === "finance" ? "active" : ""}" data-atab="finance">💳 Balans & Obuna</button>
        <button class="tab-btn ${adminActiveTab === "broadcast" ? "active" : ""}" data-atab="broadcast">📨 Xabar</button>
        ${isSuper ? `<button class="tab-btn ${adminActiveTab === "admins" ? "active" : ""}" data-atab="admins">🛡 Adminlar</button>` : ""}
      </div>
    `;

    if (adminActiveTab === "tests") {
      const data = await apiRequest("/api/admin/tests");
      const tests = data.tests || [];
      const stats = data.stats || {};
      const statusMap = {
        approved: { label: "✅ Tasdiqlangan", cls: "green" },
        pending: { label: "⏳ Kutilmoqda", cls: "amber" },
        draft: { label: "📝 Qoralama", cls: "red" }
      };
      mainView.innerHTML = tabsHtml + `
        <div class="card">
          <div class="badge-row" style="margin:0;">
            <span class="badge">👥 ${stats.users || 0} foydalanuvchi</span>
            <span class="badge green">✅ ${stats.tests_approved || 0} faol</span>
            <span class="badge amber">⏳ ${stats.tests_pending || 0} kutilmoqda</span>
            <span class="badge neutral">📊 ${stats.attempts || 0} urinish</span>
          </div>
        </div>
        ${tests.map(t => {
          const st = statusMap[t.status] || { label: t.status, cls: "neutral" };
          const price = Number(t.price || 0);
          return `
            <div class="card">
              <div class="test-card-head">
                <div>
                  <h3 class="test-title">#${t.id} ${esc(t.title)}</h3>
                  <div style="font-size:12px;color:var(--hint);">
                    Kod: <b>${esc(t.test_code || "—")}</b> • ${t.is_blanka ? "📄 Blanka" : `${t.question_count} savol`} • ⏱ ${t.duration_minutes} daq • ${price > 0 ? `💎 ${formatSum(price)}` : "🆓 Bepul"}
                  </div>
                  <div style="font-size:12px;color:var(--hint);">
                    ${t.schedule_type === "timed"
                      ? `⏱ Muddatli: ${esc(t.starts_at || "—")} → ${esc(t.ends_at || "—")} ${t.rasch_calculated ? "✅" : "⏳"}`
                      : "♾ Doimiy"}
                  </div>
                </div>
                <span class="badge ${st.cls}">${st.label}</span>
              </div>
              <div class="btn-row" style="margin-top:10px;">
                ${t.status !== "approved" ? `<button class="btn btn-success btn-sm" data-adm-status="${t.id}:approved">✅ Tasdiqlash</button>` : ""}
                ${t.status !== "draft" ? `<button class="btn btn-secondary btn-sm" data-adm-status="${t.id}:draft">📝 Qoralama</button>` : ""}
                <button class="btn btn-primary btn-sm" data-adm-edit="${t.id}">✏️ Tahrirlash</button>
                ${t.schedule_type === "timed" ? `<button class="btn btn-secondary btn-sm" data-adm-rasch="${t.id}">📊 Rasch</button>` : ""}
                <button class="btn btn-danger btn-sm" data-adm-del="${t.id}">🗑 O'chirish</button>
              </div>
            </div>
          `;
        }).join("")}
      `;

      mainView.querySelectorAll("[data-adm-status]").forEach(b => {
        b.onclick = async () => {
          const [tid, st] = b.dataset.admStatus.split(":");
          await apiRequest(`/api/admin/tests/${tid}`, { method: "PUT", body: JSON.stringify({ status: st }) });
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
    } else if (adminActiveTab === "ads") {
      const res = await apiRequest("/api/admin/ads");
      const ads = res.ads || [];
      mainView.innerHTML = tabsHtml + `
        <div class="card">
          <h3 style="margin:0 0 10px;font-size:15px;">➕ Yangi reklama banneri (WebApp tepasiga)</h3>
          <div class="field-group">
            <label class="field-label">Sarlavha *</label>
            <input id="adTitle" class="input" placeholder="Masalan: Yangi Tarix Mock marafoni!" />
          </div>
          <div class="field-group">
            <label class="field-label">Matn</label>
            <textarea id="adBody" class="textarea" placeholder="Qisqa e'lon matni..."></textarea>
          </div>
          <div class="field-group">
            <label class="field-label">Rasm URL yoki fayldan yuklash</label>
            <input id="adImageUrl" class="input" placeholder="https://... yoki pastdan yuklang" style="margin-bottom:6px;" />
            <input type="file" id="adImageFile" accept="image/*" class="input" />
          </div>
          <div class="match-grid">
            <div class="field-group">
              <label class="field-label">Tugma matni</label>
              <input id="adBtnText" class="input" placeholder="Ro'yxatdan o'tish" />
            </div>
            <div class="field-group">
              <label class="field-label">Tugma havolasi</label>
              <input id="adBtnUrl" class="input" placeholder="https://t.me/..." />
            </div>
          </div>
          <div class="match-grid">
            <div class="field-group">
              <label class="field-label">Boshlanish vaqti (Toshkent)</label>
              <input type="datetime-local" id="adStart" class="input" />
            </div>
            <div class="field-group">
              <label class="field-label">Tugash vaqti (Toshkent)</label>
              <input type="datetime-local" id="adEnd" class="input" />
            </div>
          </div>
          <button class="btn btn-primary" id="adCreateBtn" style="width:100%;">📢 Reklamani joylash</button>
        </div>

        ${ads.map(a => `
          <div class="card">
            <div class="test-card-head">
              <div>
                <h3 class="test-title">${esc(a.title)}</h3>
                <div style="font-size:12px;color:var(--hint);">
                  ${esc(a.starts_at || "Darhol")} → ${esc(a.ends_at || "Cheksiz")}
                </div>
              </div>
              <span class="badge ${a.currently_visible ? "green" : "neutral"}">
                ${a.currently_visible ? "🟢 Hozir ko'rinmoqda" : "⏸ Ko'rinmayapti"}
              </span>
            </div>
            ${a.body ? `<p style="font-size:13px;color:var(--hint);margin:6px 0;">${esc(a.body)}</p>` : ""}
            <div class="btn-row" style="margin-top:8px;">
              <button class="btn btn-secondary btn-sm" data-ad-toggle="${a.id}:${a.is_active ? 0 : 1}">
                ${a.is_active ? "⏸ O'chirib turish" : "▶️ Yoqish"}
              </button>
              <button class="btn btn-danger btn-sm" data-ad-del="${a.id}">🗑 O'chirish</button>
            </div>
          </div>
        `).join("")}
      `;

      document.getElementById("adImageFile").onchange = async e => {
        const f = e.target.files?.[0];
        if (!f) return;
        const fd = new FormData();
        fd.append("file", f);
        try {
          const up = await apiRequest("/api/upload-image", { method: "POST", body: fd });
          document.getElementById("adImageUrl").value = up.url;
          showToast("✅ Rasm yuklandi");
        } catch (err) {
          showToast("❌ " + err.message);
        }
      };

      document.getElementById("adCreateBtn").onclick = async () => {
        const title = document.getElementById("adTitle").value.trim();
        if (title.length < 2) {
          showToast("⚠️ Sarlavha kiriting");
          return;
        }
        try {
          await apiRequest("/api/admin/ads", {
            method: "POST",
            body: JSON.stringify({
              title,
              body: document.getElementById("adBody").value.trim(),
              image_url: document.getElementById("adImageUrl").value.trim(),
              button_text: document.getElementById("adBtnText").value.trim(),
              button_url: document.getElementById("adBtnUrl").value.trim(),
              starts_at: document.getElementById("adStart").value,
              ends_at: document.getElementById("adEnd").value,
              is_active: 1
            })
          });
          showToast("✅ Reklama saqlandi!");
          renderAdminPanel();
        } catch (err) {
          showToast("❌ " + err.message);
        }
      };

      const adMap = Object.fromEntries(ads.map(x => [x.id, x]));
      mainView.querySelectorAll("[data-ad-toggle]").forEach(b => {
        b.onclick = async () => {
          const [id, nextActive] = b.dataset.adToggle.split(":").map(Number);
          const a = adMap[id];
          await apiRequest(`/api/admin/ads/${id}`, {
            method: "PUT",
            body: JSON.stringify({
              title: a.title,
              body: a.body,
              image_url: a.image_url,
              button_text: a.button_text,
              button_url: a.button_url,
              starts_at: a.starts_at,
              ends_at: a.ends_at,
              is_active: nextActive
            })
          });
          renderAdminPanel();
        };
      });
      mainView.querySelectorAll("[data-ad-del]").forEach(b => {
        b.onclick = async () => {
          await apiRequest(`/api/admin/ads/${b.dataset.adDel}`, { method: "DELETE" });
          showToast("🗑 Reklama o'chirildi");
          renderAdminPanel();
        };
      });
    } else if (adminActiveTab === "finance") {
      const res = await apiRequest("/api/admin/topups?status=pending");
      const topups = res.topups || [];
      const st = res.settings || { sub_price: 20000, sub_days: 30, stars_rate: 200 };
      mainView.innerHTML = tabsHtml + `
        <div class="card">
          <h3 style="margin:0 0 10px;font-size:15px;">💎 Obuna va Stars sozlamalari</h3>
          <div class="match-grid">
            <div class="field-group">
              <label class="field-label">Obuna narxi (so'm)</label>
              <input type="number" id="setSubPrice" class="input" value="${st.sub_price}" />
            </div>
            <div class="field-group">
              <label class="field-label">Muddat (kun)</label>
              <input type="number" id="setSubDays" class="input" value="${st.sub_days}" />
            </div>
          </div>
          <div class="field-group">
            <label class="field-label">1 ⭐️ Stars kursi (so'm)</label>
            <input type="number" id="setStarsRate" class="input" value="${st.stars_rate || 200}" />
          </div>
          <button class="btn btn-primary btn-sm" id="saveSetBtn">💾 Saqlash</button>
        </div>

        <div class="card">
          <h3 style="margin:0 0 10px;font-size:15px;">💰 Qo'lda balans o'zgartirish</h3>
          <div class="match-grid">
            <div class="field-group">
              <label class="field-label">Foydalanuvchi Telegram ID</label>
              <input type="number" id="balUid" class="input" placeholder="2122907163" />
            </div>
            <div class="field-group">
              <label class="field-label">Summa (+ yoki - so'm)</label>
              <input type="number" id="balDelta" class="input" placeholder="30000" />
            </div>
          </div>
          <div class="field-group">
            <label class="field-label">Sabab / izoh</label>
            <input id="balReason" class="input" placeholder="Karta orqali to'lov..." />
          </div>
          <button class="btn btn-success btn-sm" id="balApplyBtn">✅ Balansni yangilash</button>
        </div>

        <div class="card">
          <h3 style="margin:0 0 10px;font-size:15px;">💳 Kutilayotgan to'lov so'rovlari (${topups.length})</h3>
          ${!topups.length ? `<div class="empty-state" style="padding:14px 0;">Yangi so'rovlar yo'q.</div>` : topups.map(r => `
            <div style="padding:10px 0;border-bottom:1px solid var(--border);">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <div>
                  <b>#${r.id} ${esc(r.full_name)}</b> (<code>${r.user_id}</code>)
                  <div style="font-size:12px;color:var(--hint);">${esc(r.method)} ${r.note ? "• " + esc(r.note) : ""}</div>
                </div>
                <span class="badge amber">${formatSum(r.amount)}</span>
              </div>
              <div class="btn-row" style="margin-top:8px;">
                <button class="btn btn-success btn-sm" data-topup-ok="${r.id}">✅ Tasdiqlash</button>
                <button class="btn btn-danger btn-sm" data-topup-no="${r.id}">❌ Rad etish</button>
              </div>
            </div>
          `).join("")}
        </div>
      `;

      document.getElementById("saveSetBtn").onclick = async () => {
        await apiRequest("/api/admin/settings", {
          method: "PUT",
          body: JSON.stringify({
            sub_price: Number(document.getElementById("setSubPrice").value || 0),
            sub_days: Number(document.getElementById("setSubDays").value || 30),
            stars_rate: Number(document.getElementById("setStarsRate").value || 200)
          })
        });
        showToast("✅ Obuna va Stars sozlamalari saqlandi");
        loadProfile();
      };

      document.getElementById("balApplyBtn").onclick = async () => {
        const uid = Number(document.getElementById("balUid").value || 0);
        const delta = Number(document.getElementById("balDelta").value || 0);
        const reason = document.getElementById("balReason").value.trim();
        if (!uid || !delta) {
          showToast("⚠️ ID va summani kiriting");
          return;
        }
        try {
          const r = await apiRequest("/api/admin/balance", {
            method: "POST",
            body: JSON.stringify({ user_id: uid, delta, reason })
          });
          showToast("✅ " + r.message);
          renderAdminPanel();
        } catch (err) {
          showToast("❌ " + err.message);
        }
      };

      mainView.querySelectorAll("[data-topup-ok]").forEach(b => {
        b.onclick = async () => {
          await apiRequest(`/api/admin/topups/${b.dataset.topupOk}/resolve`, {
            method: "POST",
            body: JSON.stringify({ approve: true })
          });
          showToast("✅ Tasdiqlandi!");
          renderAdminPanel();
        };
      });
      mainView.querySelectorAll("[data-topup-no]").forEach(b => {
        b.onclick = async () => {
          await apiRequest(`/api/admin/topups/${b.dataset.topupNo}/resolve`, {
            method: "POST",
            body: JSON.stringify({ approve: false })
          });
          showToast("❌ Rad etildi");
          renderAdminPanel();
        };
      });
    } else if (adminActiveTab === "broadcast") {
      mainView.innerHTML = tabsHtml + `
        <div class="card">
          <h3 style="margin:0 0 10px;font-size:15px;">📨 Barcha bot foydalanuvchilariga xabar yuborish</h3>
          <div class="field-group">
            <label class="field-label">Xabar matni *</label>
            <textarea id="bcText" class="textarea" style="min-height:110px;" placeholder="Assalomu alaykum! Yangi Mock testimiz boshlandi..."></textarea>
          </div>
          <div class="field-group">
            <label class="field-label">Rasm (ixtiyoriy — yuklash yoki URL)</label>
            <input id="bcImageUrl" class="input" placeholder="https://... yoki pastdan yuklang" style="margin-bottom:6px;" />
            <input type="file" id="bcImageFile" accept="image/*" class="input" />
          </div>
          <div class="match-grid">
            <div class="field-group">
              <label class="field-label">Tugma matni (ixtiyoriy)</label>
              <input id="bcBtnText" class="input" placeholder="Testga o'tish" />
            </div>
            <div class="field-group">
              <label class="field-label">Tugma havolasi (ixtiyoriy)</label>
              <input id="bcBtnUrl" class="input" placeholder="https://t.me/..." />
            </div>
          </div>
          <button class="btn btn-primary" id="bcSendBtn" style="width:100%;">📤 Barchaga yuborish</button>
        </div>
      `;

      document.getElementById("bcImageFile").onchange = async e => {
        const f = e.target.files?.[0];
        if (!f) return;
        const fd = new FormData();
        fd.append("file", f);
        try {
          const up = await apiRequest("/api/upload-image", { method: "POST", body: fd });
          document.getElementById("bcImageUrl").value = up.url;
          showToast("✅ Rasm yuklandi");
        } catch (err) {
          showToast("❌ " + err.message);
        }
      };

      document.getElementById("bcSendBtn").onclick = async () => {
        const text = document.getElementById("bcText").value.trim();
        if (!text) {
          showToast("⚠️ Xabar matnini yozing");
          return;
        }
        const btn = document.getElementById("bcSendBtn");
        btn.disabled = true;
        btn.textContent = "Yuborilmoqda...";
        try {
          const r = await apiRequest("/api/admin/broadcast", {
            method: "POST",
            body: JSON.stringify({
              text,
              image_url: document.getElementById("bcImageUrl").value.trim(),
              button_text: document.getElementById("bcBtnText").value.trim(),
              button_url: document.getElementById("bcBtnUrl").value.trim()
            })
          });
          showToast(`✅ ${r.message} (Xato: ${r.failed})`);
          document.getElementById("bcText").value = "";
        } catch (err) {
          showToast("❌ " + err.message);
        } finally {
          btn.disabled = false;
          btn.textContent = "📤 Barchaga yuborish";
        }
      };
    } else if (adminActiveTab === "admins") {
      const res = await apiRequest("/api/admin/admins");
      const admins = res.admins || [];
      mainView.innerHTML = tabsHtml + `
        <div class="card">
          <h3 style="margin:0 0 10px;font-size:15px;">➕ Yangi admin qo'shish</h3>
          <div class="match-grid">
            <div class="field-group">
              <label class="field-label">Telegram ID *</label>
              <input type="number" id="newAdmId" class="input" placeholder="Masalan: 123456789" />
            </div>
            <div class="field-group">
              <label class="field-label">Izoh / ismi</label>
              <input id="newAdmLabel" class="input" placeholder="Ustoz / Moderator" />
            </div>
          </div>
          <button class="btn btn-primary btn-sm" id="addAdmBtn">🛡 Admin qo'shish</button>
        </div>

        <div class="card">
          <h3 style="margin:0 0 10px;font-size:15px;">👥 Adminlar ro'yxati</h3>
          ${admins.map(a => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);gap:8px;">
              <div>
                <div style="font-weight:700;font-size:14px;">${a.is_super_admin ? "👑" : "🛡"} ${esc(a.full_name || String(a.user_id))}</div>
                <div style="font-size:11px;color:var(--hint);">ID: <code>${a.user_id}</code> ${a.label ? "• " + esc(a.label) : ""}</div>
              </div>
              ${a.is_super_admin
                ? `<span class="badge green">Asosiy admin</span>`
                : `<button class="btn btn-danger btn-sm" data-adm-remove="${a.user_id}">🗑 Olib tashlash</button>`}
            </div>
          `).join("")}
        </div>
      `;

      document.getElementById("addAdmBtn").onclick = async () => {
        const uid = Number(document.getElementById("newAdmId").value || 0);
        const label = document.getElementById("newAdmLabel").value.trim();
        if (!uid) {
          showToast("⚠️ Telegram ID kiriting");
          return;
        }
        try {
          await apiRequest("/api/admin/admins", {
            method: "POST",
            body: JSON.stringify({ user_id: uid, label })
          });
          showToast("✅ Admin qo'shildi");
          renderAdminPanel();
        } catch (err) {
          showToast("❌ " + err.message);
        }
      };

      mainView.querySelectorAll("[data-adm-remove]").forEach(b => {
        b.onclick = async () => {
          await apiRequest(`/api/admin/admins/${b.dataset.admRemove}`, { method: "DELETE" });
          showToast("🗑 Admin huquqi olindi");
          renderAdminPanel();
        };
      });
    }

    document.getElementById("admHome").onclick = renderHome;
    document.getElementById("admNewTest").onclick = openBuilderFlow;
    mainView.querySelectorAll("[data-atab]").forEach(btn => {
      btn.onclick = () => {
        adminActiveTab = btn.dataset.atab;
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
document.getElementById("btnWallet").onclick = renderWallet;
document.getElementById("btnLeaderboard").onclick = renderGlobalLeaderboard;
document.getElementById("btnMyTests").onclick = renderMyTests;
document.getElementById("btnHistory").onclick = renderHistory;
document.getElementById("btnAdminPanel").onclick = renderAdminPanel;
document.getElementById("btnAddTestMain").onclick = openBuilderFlow;

(async function boot() {
  await loadProfile();
  await renderHome();
})();
