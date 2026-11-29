/**
 * Admin Test Builder & Blanka Key Editor:
 * - Separate per-item inputs (+ Add / Delete) instead of multi-line textareas
 * - Interactive table editor
 * - Dedicated Blanka mode: Q1-32 A-D, Q33-35 A-F, Q36-45 open a/b with alternatives
 * - Mock (45) / Practice (10-30) / .txt import / Schedule (Doimiy vs Muddatli Rasch)
 */
const BUILDER_DRAFT_KEY = "milliy_builder_draft_v2";

function renderTestBuilder(rootEl, onDone, existingData = null) {
  const isEditing = Boolean(existingData && existingData.test);

  const state = {
    step: isEditing ? (existingData.test.is_blanka ? "blanka" : "questions") : "setup",
    editTestId: isEditing ? existingData.test.id : null,
    title: isEditing ? existingData.test.title : "",
    subject: isEditing ? existingData.test.subject : "Tarix",
    description: isEditing ? (existingData.test.description || "") : "",
    mode: isEditing ? existingData.test.mode : "practice",
    isBlanka: isEditing ? Boolean(existingData.test.is_blanka) : false,
    blankaCount: isEditing ? (existingData.questions?.length || 45) : 45,
    targetCount: isEditing ? (existingData.questions?.length || 10) : 10,
    durationMinutes: isEditing ? existingData.test.duration_minutes : 30,
    testCode: isEditing ? (existingData.test.test_code || "") : "",
    scheduleType: isEditing ? (existingData.test.schedule_type || "permanent") : "permanent",
    startsAt: isEditing ? (existingData.test.starts_at || "") : "",
    endsAt: isEditing ? (existingData.test.ends_at || "") : "",
    price: isEditing ? Number(existingData.test.price || 0) : 0,
    status: isEditing ? (existingData.test.status || "approved") : "approved",
    creationMethod: "manual",
    questions: isEditing ? JSON.parse(JSON.stringify(existingData.questions || [])) : [],
    currentIndex: 0
  };

  function saveDraftLocal() {
    if (isEditing) return;
    try { localStorage.setItem(BUILDER_DRAFT_KEY, JSON.stringify(state)); } catch (_) {}
  }

  function clearDraftLocal() {
    if (isEditing) return;
    try { localStorage.removeItem(BUILDER_DRAFT_KEY); } catch (_) {}
  }

  function tryLoadDraftLocal() {
    if (isEditing) return null;
    try {
      const raw = localStorage.getItem(BUILDER_DRAFT_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) { return null; }
  }

  function initQuestionsForMode() {
    if (state.isBlanka) {
      const n = Math.min(60, Math.max(1, Number(state.blankaCount) || 45));
      state.mode = n >= 36 ? "mock" : "practice";
      state.questions = Array.from({ length: n }, (_, idx) => {
        const num = idx + 1;
        if (num >= 36) {
          const ptsA = [37, 38, 39].includes(num) ? 1.5 : 1.1;
          const ptsB = [37, 38, 39].includes(num) ? 1.7 : 1.1;
          return {
            order_num: num,
            q_type: "open_ab",
            points: Number((ptsA + ptsB).toFixed(2)),
            payload: {
              prompt: `${num}-savol (PDF blanka)`,
              sub_a: { prompt: "a) Javobingiz:", points: ptsA },
              sub_b: { prompt: "b) Javobingiz:", points: ptsB }
            },
            answer: { accepted_a: [], accepted_b: [], explanation: "" }
          };
        }
        const keys = [33, 34, 35].includes(num) ? ["A", "B", "C", "D", "E", "F"] : ["A", "B", "C", "D"];
        return {
          order_num: num,
          q_type: [33, 34, 35].includes(num) ? "bank_group" : "single",
          points: [33, 34, 35].includes(num) ? 2.2 : 1.3,
          payload: {
            prompt: `${num}-savol (PDF blanka)`,
            options: Object.fromEntries(keys.map(k => [k, k]))
          },
          answer: { correct: "A", explanation: "" }
        };
      });
      if (state.durationMinutes < 60 && n >= 36) state.durationMinutes = 120;
      return;
    }

    if (state.mode === "mock") {
      state.targetCount = 45;
      state.questions = MOCK_BLUEPRINT.map(slot =>
        createEmptyQuestion(slot.order_num, slot.q_type, slot.points, {
          points_a: slot.points_a,
          points_b: slot.points_b
        })
      );
      if (state.durationMinutes < 60) state.durationMinutes = 120;
    } else {
      const n = Math.min(30, Math.max(10, Number(state.targetCount) || 10));
      state.targetCount = n;
      state.questions = Array.from({ length: n }, (_, i) => createEmptyQuestion(i + 1, "single", 1.3));
    }
    state.currentIndex = 0;
  }

  function isQuestionFilled(q) {
    if (!state.isBlanka && (!q.payload || !q.payload.prompt || !q.payload.prompt.trim())) return false;
    if (q.q_type === "open_ab") {
      return (q.answer?.accepted_a || []).length > 0 && (q.answer?.accepted_b || []).length > 0;
    }
    const opts = q.payload.options || {};
    const validOpts = Object.values(opts).filter(v => String(v || "").trim().length > 0);
    return validOpts.length >= 2 && Boolean(q.answer?.correct) && Boolean(opts[q.answer.correct]);
  }

  // Reusable per-row list editor builder (no multi-line textareas!)
  function renderRowListHtml(listId, label, items, prefixFn, addBtnId, placeholder) {
    const arr = Array.isArray(items) && items.length ? items : [""];
    return `
      <div class="field-group" data-list-root="${listId}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
          <label class="field-label" style="margin:0;">${esc(label)}</label>
          <button type="button" class="btn btn-secondary btn-sm" id="${addBtnId}">➕ Band qo'shish</button>
        </div>
        <div>
          ${arr.map((val, idx) => {
            const prefix = prefixFn(idx, val);
            const rawVal = typeof val === "object" ? (val.text ?? "") : String(val ?? "").replace(/^(?:\d+|[A-Za-zIVXivx]+)[)\.]\s*/, "");
            return `
              <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;" data-list-row="${listId}">
                <span class="opt-key">${esc(prefix)}</span>
                <input class="input" data-list-input="${listId}" data-list-key="${esc(prefix)}" value="${esc(rawVal)}" placeholder="${esc(placeholder)}" />
                ${arr.length > 1 ? `<button type="button" class="tbl-del-btn" data-list-del="${listId}:${idx}">✕</button>` : ""}
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;
  }

  function render() {
    if (state.step === "setup") renderSetup();
    else if (state.step === "blanka") renderBlankaEditor();
    else renderQuestionsEditor();
  }

  function renderSetup() {
    const durations = [15, 30, 45, 60, 90, 120];
    const savedDraft = !isEditing ? tryLoadDraftLocal() : null;

    rootEl.innerHTML = `
      <div class="card">
        <div class="test-card-head">
          <h2 style="margin:0;font-size:18px;">${isEditing ? `✏️ Test #${state.editTestId} sozlamalari` : "➕ Yangi test yaratish"}</h2>
          <button class="btn btn-secondary btn-sm" id="bCancel">Orqaga</button>
        </div>

        ${savedDraft && savedDraft.questions && savedDraft.questions.length ? `
          <div class="explanation-box" style="margin:10px 0;">
            <b>💾 Saqlangan qoralama topildi</b> (${esc(savedDraft.title || "Nomsiz")}, ${savedDraft.questions.length} savol).
            <div class="btn-row" style="margin-top:8px;">
              <button type="button" class="btn btn-primary btn-sm" id="bRestoreDraft">Tiklash</button>
              <button type="button" class="btn btn-secondary btn-sm" id="bDiscardDraft">O'chirish</button>
            </div>
          </div>
        ` : ""}

        <div class="field-group" style="margin-top:10px;">
          <label class="field-label">Test nomi *</label>
          <input class="input" id="bTitle" placeholder="Masalan: Tarix Milliy Sertifikat #2" value="${esc(state.title)}" />
        </div>

        <div class="match-grid">
          <div class="field-group">
            <label class="field-label">Fan</label>
            <input class="input" id="bSubject" placeholder="Tarix" value="${esc(state.subject)}" />
          </div>
          <div class="field-group">
            <label class="field-label">Test kodi (ixtiyoriy)</label>
            <input class="input" id="bCode" placeholder="Masalan: 1055" value="${esc(state.testCode)}" />
          </div>
        </div>

        <div class="field-group">
          <label class="field-label">Qisqacha izoh (ixtiyoriy)</label>
          <input class="input" id="bDesc" placeholder="Mavzu yoki yo'nalish..." value="${esc(state.description)}" />
        </div>

        ${!isEditing ? `
          <div class="field-group">
            <label class="field-label">Test turi</label>
            <div class="btn-row">
              <button type="button" class="chip ${!state.isBlanka && state.mode === "mock" ? "active" : ""}" data-kind="mock">
                🎯 Sinov (Mock — 45 savol)
              </button>
              <button type="button" class="chip ${!state.isBlanka && state.mode === "practice" ? "active" : ""}" data-kind="practice">
                📚 Tayyorgarlik (10–30)
              </button>
              <button type="button" class="chip ${state.isBlanka ? "active" : ""}" data-kind="blanka">
                📄 Blanka (PDF kalitlar)
              </button>
            </div>
          </div>

          <div class="field-group ${!state.isBlanka && state.mode === "practice" ? "" : "hidden"}">
            <label class="field-label">Savollar soni (10–30): <b id="countLbl">${state.targetCount}</b> ta</label>
            <input type="range" min="10" max="30" value="${state.targetCount}" id="bCountRange" style="width:100%;" />
          </div>

          <div class="field-group ${state.isBlanka ? "" : "hidden"}">
            <label class="field-label">Blanka savollari soni (masalan 45): <b id="blankaCountLbl">${state.blankaCount}</b> ta</label>
            <input type="range" min="10" max="45" value="${state.blankaCount}" id="bBlankaRange" style="width:100%;" />
          </div>
        ` : ""}

        <div class="field-group">
          <label class="field-label">Test ishlash vaqti (daqiqa)</label>
          <div class="duration-chips">
            ${durations.map(d => `<button type="button" class="chip ${state.durationMinutes === d ? "active" : ""}" data-dur="${d}">${d} daq</button>`).join("")}
            <input type="number" min="5" max="240" id="bDurCustom" class="input" style="width:96px;padding:6px 10px;" value="${state.durationMinutes}" />
          </div>
        </div>

        <div class="field-group">
          <label class="field-label">Test narxi (so'm — 0 bo'lsa bepul; obunachilar uchun doim bepul)</label>
          <div class="duration-chips">
            ${[0, 5000, 10000, 15000].map(p => `<button type="button" class="chip ${Number(state.price) === p ? "active" : ""}" data-price="${p}">${p === 0 ? "🆓 Bepul" : `${p.toLocaleString("uz-UZ")} so'm`}</button>`).join("")}
            <input type="number" min="0" step="500" id="bPrice" class="input" style="width:120px;padding:6px 10px;" value="${state.price}" />
          </div>
        </div>

        <div class="card" style="background:color-mix(in srgb,var(--bg) 50%,var(--bg-sec));margin-top:8px;">
          <div class="field-group">
            <label class="field-label">Rejim (Doimiy yoki Muddatli — Xalqaro Rasch)</label>
            <div class="btn-row">
              <button type="button" class="chip ${state.scheduleType === "permanent" ? "active" : ""}" data-sched="permanent">♾ Doimiy (oddiy ball)</button>
              <button type="button" class="chip ${state.scheduleType === "timed" ? "active" : ""}" data-sched="timed">⏱ Muddatli (Rasch)</button>
            </div>
          </div>
          <div class="match-grid ${state.scheduleType === "timed" ? "" : "hidden"}">
            <div class="field-group">
              <label class="field-label">Boshlanish vaqti (Toshkent)</label>
              <input type="datetime-local" class="input" id="bStartsAt" value="${esc(state.startsAt)}" />
            </div>
            <div class="field-group">
              <label class="field-label">Tugash vaqti (Toshkent)</label>
              <input type="datetime-local" class="input" id="bEndsAt" value="${esc(state.endsAt)}" />
            </div>
          </div>
          ${isEditing ? `
            <div class="field-group">
              <label class="field-label">Holati</label>
              <select class="select" id="bStatusSelect">
                <option value="approved" ${state.status === "approved" ? "selected" : ""}>✅ Tasdiqlangan</option>
                <option value="pending" ${state.status === "pending" ? "selected" : ""}>⏳ Kutilmoqda</option>
                <option value="draft" ${state.status === "draft" ? "selected" : ""}>📝 Qoralama</option>
              </select>
            </div>
          ` : ""}
        </div>

        ${!isEditing && !state.isBlanka ? `
          <div class="field-group" style="margin-top:10px;">
            <label class="field-label">Savollarni kiritish usuli</label>
            <div class="btn-row">
              <button type="button" class="chip ${state.creationMethod === "manual" ? "active" : ""}" data-method="manual">
                ✍️ Ketma-ket qolip bilan tuzish
              </button>
              <button type="button" class="chip ${state.creationMethod === "txt" ? "active" : ""}" data-method="txt">
                📄 .txt fayldan yuklash
              </button>
            </div>
          </div>

          <div id="txtUploadBox" class="card ${state.creationMethod === "txt" ? "" : "hidden"}" style="background:color-mix(in srgb,var(--bg) 50%,var(--bg-sec));margin-top:8px;">
            <div style="font-size:13px;font-weight:600;margin-bottom:8px;">📄 .txt fayl tanlang</div>
            <div class="btn-row" style="margin-bottom:10px;">
              <a class="btn btn-secondary btn-sm" href="${API_BASE}/api/templates/sample-txt" download="namuna_test.txt">⬇️ Namuna .txt yuklab olish</a>
            </div>
            <input type="file" id="bTxtFile" accept=".txt" class="input" />
          </div>
        ` : ""}

        <div class="btn-row" style="margin-top:16px;">
          <button class="btn btn-primary" id="bNextStep" style="width:100%;">
            ${state.isBlanka ? "Blanka kalitlarini belgilash ➡️" : (isEditing ? "Savollarni tahrirlash ➡️" : "Davom etish ➡️")}
          </button>
        </div>
      </div>
    `;

    rootEl.querySelector("#bCancel").onclick = () => onDone(false);

    const restoreBtn = rootEl.querySelector("#bRestoreDraft");
    if (restoreBtn && savedDraft) {
      restoreBtn.onclick = () => {
        Object.assign(state, savedDraft);
        state.step = state.isBlanka ? "blanka" : "questions";
        render();
      };
    }
    const discardBtn = rootEl.querySelector("#bDiscardDraft");
    if (discardBtn) {
      discardBtn.onclick = () => { clearDraftLocal(); renderSetup(); };
    }

    function syncSetupFields() {
      state.title = rootEl.querySelector("#bTitle").value;
      state.subject = rootEl.querySelector("#bSubject").value;
      state.description = rootEl.querySelector("#bDesc").value;
      state.testCode = rootEl.querySelector("#bCode")?.value || "";
      state.startsAt = rootEl.querySelector("#bStartsAt")?.value || "";
      state.endsAt = rootEl.querySelector("#bEndsAt")?.value || "";
      state.price = Math.max(0, Number(rootEl.querySelector("#bPrice")?.value || 0) || 0);
      const statusEl = rootEl.querySelector("#bStatusSelect");
      if (statusEl) state.status = statusEl.value;
    }

    rootEl.querySelectorAll("[data-kind]").forEach(btn => {
      btn.onclick = () => {
        syncSetupFields();
        const k = btn.dataset.kind;
        if (k === "blanka") {
          state.isBlanka = true;
          state.creationMethod = "manual";
          if (state.durationMinutes < 60) state.durationMinutes = 120;
        } else {
          state.isBlanka = false;
          state.mode = k;
          if (k === "mock" && state.durationMinutes < 60) state.durationMinutes = 120;
        }
        renderSetup();
      };
    });

    rootEl.querySelectorAll("[data-sched]").forEach(btn => {
      btn.onclick = () => {
        syncSetupFields();
        state.scheduleType = btn.dataset.sched;
        renderSetup();
      };
    });

    const rangeEl = rootEl.querySelector("#bCountRange");
    if (rangeEl) rangeEl.oninput = () => {
      state.targetCount = Number(rangeEl.value);
      rootEl.querySelector("#countLbl").textContent = state.targetCount;
    };

    const bRangeEl = rootEl.querySelector("#bBlankaRange");
    if (bRangeEl) bRangeEl.oninput = () => {
      state.blankaCount = Number(bRangeEl.value);
      rootEl.querySelector("#blankaCountLbl").textContent = state.blankaCount;
    };

    rootEl.querySelectorAll("[data-dur]").forEach(btn => {
      btn.onclick = () => {
        state.durationMinutes = Number(btn.dataset.dur);
        rootEl.querySelector("#bDurCustom").value = state.durationMinutes;
        rootEl.querySelectorAll("[data-dur]").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
      };
    });

    rootEl.querySelector("#bDurCustom").oninput = e => {
      state.durationMinutes = Number(e.target.value) || 30;
    };

    rootEl.querySelectorAll("[data-price]").forEach(btn => {
      btn.onclick = () => {
        state.price = Number(btn.dataset.price) || 0;
        rootEl.querySelector("#bPrice").value = state.price;
        rootEl.querySelectorAll("[data-price]").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
      };
    });

    rootEl.querySelector("#bPrice").oninput = e => {
      state.price = Math.max(0, Number(e.target.value) || 0);
    };

    rootEl.querySelectorAll("[data-method]").forEach(btn => {
      btn.onclick = () => {
        syncSetupFields();
        state.creationMethod = btn.dataset.method;
        renderSetup();
      };
    });

    rootEl.querySelector("#bNextStep").onclick = async () => {
      syncSetupFields();
      state.title = state.title.trim();
      state.subject = state.subject.trim() || "Tarix";
      state.description = state.description.trim();
      state.durationMinutes = Math.min(240, Math.max(5, Number(rootEl.querySelector("#bDurCustom").value) || 30));

      if (state.title.length < 2) {
        showToast("Iltimos, test nomini kiriting.");
        return;
      }
      if (state.scheduleType === "timed" && !state.endsAt) {
        showToast("Muddatli test uchun tugash vaqtini belgilang.");
        return;
      }

      if (isEditing) {
        state.step = state.isBlanka ? "blanka" : "questions";
        render();
        return;
      }

      if (!state.isBlanka && state.creationMethod === "txt") {
        const fileInput = rootEl.querySelector("#bTxtFile");
        if (!fileInput.files || !fileInput.files[0]) {
          showToast("Avval .txt fayl tanlang.");
          return;
        }
        const fd = new FormData();
        fd.append("file", fileInput.files[0]);
        try {
          const res = await apiRequest("/api/parse-txt", { method: "POST", body: fd });
          const parsed = res.questions || [];
          if (state.mode === "mock" && parsed.length !== 45) {
            showToast(`Mock test uchun faylda aynan 45 ta savol bo'lishi kerak (hozir ${parsed.length} ta).`);
            return;
          }
          if (state.mode === "practice" && (parsed.length < 10 || parsed.length > 30)) {
            showToast(`Tayyorgarlik testi uchun faylda 10–30 ta savol bo'lishi kerak (hozir ${parsed.length} ta).`);
            return;
          }
          state.questions = parsed;
          state.targetCount = parsed.length;
          state.currentIndex = 0;
          state.step = "questions";
          saveDraftLocal();
          showToast(`✅ ${parsed.length} ta savol fayldan yuklandi!`);
          render();
        } catch (err) {
          showToast("❌ " + err.message);
        }
      } else {
        if (!state.questions.length || state.questions.length !== (state.isBlanka ? state.blankaCount : (state.mode === "mock" ? 45 : state.targetCount))) {
          initQuestionsForMode();
        }
        state.step = state.isBlanka ? "blanka" : "questions";
        saveDraftLocal();
        render();
      }
    };
  }

  // Dedicated Blanka Key Editor (1-32 A-D, 33-35 A-F, 36-45 open_ab with alternatives)
  function renderBlankaEditor() {
    rootEl.innerHTML = `
      <div class="card">
        <div class="test-card-head">
          <div>
            <h2 style="margin:0;font-size:17px;">📄 Blanka kalitlari: ${esc(state.title)}</h2>
            <div style="font-size:12px;color:var(--hint);">
              1–32: A–D • 33–35: A–F • 36–${state.questions.length}: yozma a) va b) muqobil variantlar (| bilan)
            </div>
          </div>
          <button class="btn btn-secondary btn-sm" id="blkBackSetup">⚙️ Sozlash</button>
        </div>
      </div>

      <div class="card">
        ${state.questions.map((q, idx) => {
          const num = q.order_num;
          if (q.q_type === "open_ab") {
            const ansA = (q.answer?.accepted_a || []).join(" | ");
            const ansB = (q.answer?.accepted_b || []).join(" | ");
            return `
              <div class="blanka-row" style="flex-direction:column;align-items:stretch;">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span class="blanka-num">${num}-savol (Yozma a/b)</span>
                  <span class="badge green">${q.points} ball</span>
                </div>
                <input class="input" data-blk-open="${idx}:a" placeholder="a) to'g'ri so'z | muqobil variant..." value="${esc(ansA)}" />
                <input class="input" data-blk-open="${idx}:b" placeholder="b) to'g'ri so'z | muqobil variant..." value="${esc(ansB)}" />
              </div>
            `;
          }
          const opts = Object.keys(q.payload.options || {});
          const curr = q.answer?.correct || "A";
          return `
            <div class="blanka-row">
              <span class="blanka-num">${num}.</span>
              <div class="blanka-chips">
                ${opts.map(k => `
                  <button type="button" class="blanka-chip ${curr === k ? "active" : ""}" data-blk-pick="${idx}:${k}">${k}</button>
                `).join("")}
              </div>
              <span class="badge neutral">${q.points} ball</span>
            </div>
          `;
        }).join("")}
      </div>

      <div class="card">
        <button class="btn btn-success" id="blkSave" style="width:100%;">
          ${isEditing ? "💾 Blanka o'zgarishlarini saqlash" : "🚀 Blanka testini yaratish"}
        </button>
      </div>
    `;

    rootEl.querySelector("#blkBackSetup").onclick = () => {
      state.step = "setup";
      render();
    };

    rootEl.querySelectorAll("[data-blk-pick]").forEach(btn => {
      btn.onclick = () => {
        const [idxStr, k] = btn.dataset.blkPick.split(":");
        const q = state.questions[Number(idxStr)];
        q.answer.correct = k;
        btn.parentElement.querySelectorAll(".blanka-chip").forEach(c => c.classList.remove("active"));
        btn.classList.add("active");
        saveDraftLocal();
      };
    });

    rootEl.querySelectorAll("[data-blk-open]").forEach(inp => {
      inp.oninput = () => {
        const [idxStr, part] = inp.dataset.blkOpen.split(":");
        const q = state.questions[Number(idxStr)];
        const vals = inp.value.split("|").map(s => s.trim()).filter(Boolean);
        q.answer[part === "a" ? "accepted_a" : "accepted_b"] = vals;
        saveDraftLocal();
      };
    });

    rootEl.querySelector("#blkSave").onclick = async () => {
      const missingOpen = state.questions.filter(
        q => q.q_type === "open_ab" && (!(q.answer.accepted_a || []).length || !(q.answer.accepted_b || []).length)
      );
      if (missingOpen.length) {
        showToast(`⚠️ Yozma javoblarni kiriting: ${missingOpen.map(q => q.order_num).join(", ")}-savol`);
        return;
      }

      const btn = rootEl.querySelector("#blkSave");
      btn.disabled = true;
      btn.textContent = "Saqlanmoqda...";

      try {
        if (isEditing) {
          await apiRequest(`/api/admin/tests/${state.editTestId}`, {
            method: "PUT",
            body: JSON.stringify({
              title: state.title,
              subject: state.subject,
              description: state.description,
              duration_minutes: state.durationMinutes,
              status: state.status,
              test_code: state.testCode || null,
              schedule_type: state.scheduleType,
              starts_at: state.startsAt || null,
              ends_at: state.endsAt || null,
              price: Number(state.price || 0),
              questions: state.questions
            })
          });
          showToast("✅ Blanka yangilandi!");
        } else {
          const res = await apiRequest("/api/tests", {
            method: "POST",
            body: JSON.stringify({
              title: state.title,
              subject: state.subject,
              description: state.description,
              mode: state.mode,
              duration_minutes: state.durationMinutes,
              test_code: state.testCode || null,
              is_blanka: 1,
              schedule_type: state.scheduleType,
              starts_at: state.startsAt || null,
              ends_at: state.endsAt || null,
              price: Number(state.price || 0),
              questions: state.questions
            })
          });
          clearDraftLocal();
          showToast(`✅ ${res.message}`);
        }
        onDone(true);
      } catch (err) {
        showToast("❌ " + err.message);
        btn.disabled = false;
        btn.textContent = "🚀 Blanka testini yaratish";
      }
    };
  }

  function collectListValues(listId, formatWithPrefix = false) {
    const out = [];
    rootEl.querySelectorAll(`[data-list-input="${listId}"]`).forEach(inp => {
      const text = inp.value.trim();
      const key = inp.dataset.listKey || "";
      if (!text) return;
      if (formatWithPrefix === "kv") {
        out.push({ key: key.replace(/[)\.]$/, ""), text });
      } else if (formatWithPrefix) {
        out.push(`${key} ${text}`);
      } else {
        out.push(text);
      }
    });
    return out;
  }

  function saveCurrentFormToState() {
    const q = state.questions[state.currentIndex];
    if (!q) return;

    const promptEl = rootEl.querySelector("#qPromptInput");
    if (promptEl) q.payload.prompt = promptEl.value;

    const ptsEl = rootEl.querySelector("#qPointsInput");
    if (ptsEl && q.q_type !== "open_ab") {
      q.points = Number(ptsEl.value) || 1.3;
    }

    if (q.q_type === "chronology" || q.q_type === "multi_select" || q.q_type === "map_image") {
      q.payload.items = collectListValues("qItemsList", true);
    }

    if (q.q_type === "matching") {
      q.payload.left_items = collectListValues("qLeftList", "kv");
      q.payload.right_items = collectListValues("qRightList", "kv");
    }

    if (q.q_type === "table_match" || q.q_type === "matrix_fill") {
      const headers = [];
      rootEl.querySelectorAll("[data-tbl-col]").forEach(inp => {
        headers[Number(inp.dataset.tblCol)] = inp.value.trim();
      });
      q.payload.headers = headers;

      const rows = [];
      rootEl.querySelectorAll("[data-tbl-row]").forEach(tr => {
        const rowVals = [];
        tr.querySelectorAll("[data-tbl-cell]").forEach(inp => rowVals.push(inp.value.trim()));
        rows.push(rowVals);
      });
      q.payload.rows = rows;

      if (q.q_type === "matrix_fill") {
        q.payload.clues = collectListValues("qCluesList", true);
      }
    }

    if (q.q_type === "venn") {
      q.payload.left_label = rootEl.querySelector("#qVennLeft")?.value.trim() || "I";
      q.payload.right_label = rootEl.querySelector("#qVennRight")?.value.trim() || "II";
      q.payload.items = collectListValues("qVennList", "kv");
    }

    if (q.q_type === "triple_match") {
      q.payload.group1 = collectListValues("qTri1List", true);
      q.payload.group2 = collectListValues("qTri2List", true);
      q.payload.group3 = collectListValues("qTri3List", true);
    }

    const expText = rootEl.querySelector("#qExplanationInput")?.value.trim() || "";

    if (q.q_type === "open_ab") {
      const subAPrompt = rootEl.querySelector("#qSubAPrompt")?.value || "a)";
      const subBPrompt = rootEl.querySelector("#qSubBPrompt")?.value || "b)";
      const ptsA = Number(rootEl.querySelector("#qPtsA")?.value) || 1.1;
      const ptsB = Number(rootEl.querySelector("#qPtsB")?.value) || 1.1;
      const ansA = (rootEl.querySelector("#qAnsA")?.value || "").split("|").map(s => s.trim()).filter(Boolean);
      const ansB = (rootEl.querySelector("#qAnsB")?.value || "").split("|").map(s => s.trim()).filter(Boolean);
      q.payload.sub_a = { prompt: subAPrompt, points: ptsA };
      q.payload.sub_b = { prompt: subBPrompt, points: ptsB };
      q.points = Number((ptsA + ptsB).toFixed(2));
      q.answer = { accepted_a: ansA, accepted_b: ansB, explanation: expText };
    } else {
      const opts = {};
      rootEl.querySelectorAll("[data-opt-key]").forEach(inp => {
        const k = inp.dataset.optKey;
        const v = inp.value.trim();
        if (v) opts[k] = v;
      });
      q.payload.options = opts;
      const corrEl = rootEl.querySelector("#qCorrectSelect");
      if (corrEl) q.answer = { correct: corrEl.value, explanation: expText };
    }

    saveDraftLocal();
  }

  function renderTypeSpecificFields(q) {
    const p = q.payload || {};
    let html = "";

    if (q.q_type === "map_image") {
      html += `
        <div class="field-group">
          <label class="field-label">Xarita yoki rasm yuklash</label>
          <input type="file" id="qMapFile" accept="image/*" class="input" />
          ${p.image_url ? `<img src="${esc(resolveMediaUrl(p.image_url))}" class="q-img" style="margin-top:8px;" />` : ""}
        </div>
      `;
    }

    if (q.q_type === "chronology" || q.q_type === "multi_select" || q.q_type === "map_image") {
      html += renderRowListHtml(
        "qItemsList",
        "Raqamlangan bandlar",
        p.items,
        idx => `${idx + 1})`,
        "addItemRowBtn",
        "Band matnini kiriting..."
      );
    }

    if (q.q_type === "matching") {
      const romans = ["I", "II", "III", "IV", "V", "VI"];
      html += renderRowListHtml(
        "qLeftList",
        "Chap ustun (I..IV)",
        p.left_items,
        (idx, val) => `${(typeof val === "object" && val.key) ? val.key : (romans[idx] || idx + 1)})`,
        "addLeftRowBtn",
        "Atama yoki shaxs..."
      );
      html += renderRowListHtml(
        "qRightList",
        "O'ng ustun (a..f)",
        p.right_items,
        (idx, val) => `${(typeof val === "object" && val.key) ? val.key : String.fromCharCode(97 + idx)})`,
        "addRightRowBtn",
        "Izoh yoki asar..."
      );
    }

    if (q.q_type === "table_match" || q.q_type === "matrix_fill") {
      const headers = Array.isArray(p.headers) && p.headers.length ? p.headers : ["№", "Voqea", "Natija"];
      const rows = Array.isArray(p.rows) && p.rows.length ? p.rows : [headers.map(() => "")];
      html += `
        <div class="field-group">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
            <label class="field-label" style="margin:0;">Jadval tuzish (kataklarga yozing)</label>
            <div class="btn-row">
              <button type="button" class="btn btn-secondary btn-sm" id="tblAddRow">➕ Qator</button>
              <button type="button" class="btn btn-secondary btn-sm" id="tblAddCol">➕ Ustun</button>
            </div>
          </div>
          ${q.q_type === "matrix_fill" ? `<div style="font-size:12px;color:var(--hint);margin-bottom:6px;">💡 Katakka bitta kichik harf (masalan: <b>a</b>, <b>b</b>, <b>c</b>) yozsangiz, testda tugma orqali tanlanadigan bo'sh katak bo'lib chiqadi.</div>` : ""}
          <div class="builder-table-wrap">
            <table class="builder-table">
              <thead>
                <tr>
                  ${headers.map((h, ci) => `
                    <th>
                      <div style="display:flex;align-items:center;gap:4px;">
                        <input class="tbl-hdr-input" data-tbl-col="${ci}" value="${esc(h)}" placeholder="Ustun ${ci + 1}" />
                        ${headers.length > 1 ? `<button type="button" class="tbl-del-btn" data-del-col="${ci}">✕</button>` : ""}
                      </div>
                    </th>
                  `).join("")}
                  <th style="width:36px;"></th>
                </tr>
              </thead>
              <tbody>
                ${rows.map((r, ri) => `
                  <tr data-tbl-row="${ri}">
                    ${headers.map((_, ci) => `
                      <td><input class="tbl-input" data-tbl-cell="${ri}:${ci}" value="${esc(r[ci] ?? "")}" placeholder="..." /></td>
                    `).join("")}
                    <td style="text-align:center;">
                      ${rows.length > 1 ? `<button type="button" class="tbl-del-btn" data-del-row="${ri}">✕</button>` : ""}
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>
      `;
      if (q.q_type === "matrix_fill") {
        html += renderRowListHtml(
          "qCluesList",
          "Ma'lumotlar ro'yxati (1..N — katak bosilganda tugma bo'lib chiqadi)",
          p.clues,
          idx => `${idx + 1})`,
          "addClueRowBtn",
          "Ma'lumot matnini kiriting..."
        );
      }
    }

    if (q.q_type === "venn") {
      html += `
        <div class="match-grid">
          <div class="field-group">
            <label class="field-label">Chap doira nomi (I)</label>
            <input class="input" id="qVennLeft" value="${esc(p.left_label || "")}" />
          </div>
          <div class="field-group">
            <label class="field-label">O'ng doira nomi (II)</label>
            <input class="input" id="qVennRight" value="${esc(p.right_label || "")}" />
          </div>
        </div>
      `;
      html += renderRowListHtml(
        "qVennList",
        "Harfli ma'lumotlar (a..j)",
        p.items,
        (idx, val) => `${(typeof val === "object" && val.key) ? val.key : String.fromCharCode(97 + idx)})`,
        "addVennRowBtn",
        "Xususiyat matnini kiriting..."
      );
    }

    if (q.q_type === "triple_match") {
      const romans = ["I.", "II.", "III.", "IV.", "V."];
      html += renderRowListHtml("qTri1List", "1-guruh (I..IV)", p.group1, idx => romans[idx] || `${idx + 1}.`, "addTri1Btn", "1-guruh elementi...");
      html += renderRowListHtml("qTri2List", "2-guruh (a..d)", p.group2, idx => `${String.fromCharCode(97 + idx)})`, "addTri2Btn", "2-guruh elementi...");
      html += renderRowListHtml("qTri3List", "3-guruh (1..4)", p.group3, idx => `${idx + 1})`, "addTri3Btn", "3-guruh elementi...");
    }

    if (q.q_type === "open_ab") {
      const subA = p.sub_a || { prompt: "a) ", points: 1.1 };
      const subB = p.sub_b || { prompt: "b) ", points: 1.1 };
      const ansA = (q.answer?.accepted_a || []).join(" | ");
      const ansB = (q.answer?.accepted_b || []).join(" | ");
      html += `
        <div class="card" style="background:color-mix(in srgb,var(--bg) 50%,var(--bg-sec));margin-top:8px;">
          <div class="field-group">
            <label class="field-label">a) sub-savol matni</label>
            <input class="input" id="qSubAPrompt" value="${esc(subA.prompt)}" />
          </div>
          <div class="match-grid">
            <div class="field-group">
              <label class="field-label">a) to'g'ri javoblar (| bilan)</label>
              <input class="input" id="qAnsA" placeholder="Masalan: Usmon I | Usmon" value="${esc(ansA)}" />
            </div>
            <div class="field-group">
              <label class="field-label">a) ball</label>
              <input type="number" step="0.1" class="input" id="qPtsA" value="${subA.points}" />
            </div>
          </div>

          <div class="field-group">
            <label class="field-label">b) sub-savol matni</label>
            <input class="input" id="qSubBPrompt" value="${esc(subB.prompt)}" />
          </div>
          <div class="match-grid">
            <div class="field-group">
              <label class="field-label">b) to'g'ri javoblar (| bilan)</label>
              <input class="input" id="qAnsB" placeholder="Masalan: XVI asr | 16-asr" value="${esc(ansB)}" />
            </div>
            <div class="field-group">
              <label class="field-label">b) ball</label>
              <input type="number" step="0.1" class="input" id="qPtsB" value="${subB.points}" />
            </div>
          </div>
        </div>
      `;
    } else {
      const keys = q.q_type === "bank_group" ? ["A", "B", "C", "D", "E", "F"] : ["A", "B", "C", "D"];
      const opts = p.options || {};
      const curr = q.answer?.correct || "A";
      html += `
        <div class="field-group">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;flex-wrap:wrap;">
            <label class="field-label" style="margin:0;">Javob variantlari</label>
            ${q.q_type === "bank_group" && state.mode === "mock" ? `<button type="button" class="btn btn-secondary btn-sm" id="copyBankBtn">📋 33–35 ga nusxalash</button>` : ""}
          </div>
          ${keys.map(k => `
            <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;">
              <span class="opt-key">${k}</span>
              <input class="input" data-opt-key="${k}" placeholder="${k} varianti..." value="${esc(opts[k] || "")}" />
            </div>
          `).join("")}
        </div>
        <div class="match-grid">
          <div class="field-group">
            <label class="field-label">To'g'ri javob</label>
            <select class="select" id="qCorrectSelect">
              ${keys.map(k => `<option value="${k}" ${curr === k ? "selected" : ""}>${k}</option>`).join("")}
            </select>
          </div>
          <div class="field-group">
            <label class="field-label">Ball</label>
            <input type="number" step="0.1" class="input" id="qPointsInput" value="${q.points}" />
          </div>
        </div>
      `;
    }

    html += `
      <div class="field-group" style="margin-top:10px;">
        <label class="field-label">💡 Savol izohi / tahlili (ixtiyoriy — yakunda ko'rinadi)</label>
        <textarea class="textarea" id="qExplanationInput" placeholder="Nega bu javob to'g'ri ekanini qisqacha tushuntiring...">${esc(q.answer?.explanation || "")}</textarea>
      </div>
    `;
    return html;
  }

  function bindListActions(q) {
    const map = [
      ["addItemRowBtn", () => { q.payload.items = q.payload.items || []; q.payload.items.push(""); }],
      ["addLeftRowBtn", () => {
        const romans = ["I", "II", "III", "IV", "V", "VI"];
        q.payload.left_items = q.payload.left_items || [];
        q.payload.left_items.push({ key: romans[q.payload.left_items.length] || String(q.payload.left_items.length + 1), text: "" });
      }],
      ["addRightRowBtn", () => {
        q.payload.right_items = q.payload.right_items || [];
        q.payload.right_items.push({ key: String.fromCharCode(97 + q.payload.right_items.length), text: "" });
      }],
      ["addClueRowBtn", () => { q.payload.clues = q.payload.clues || []; q.payload.clues.push(""); }],
      ["addVennRowBtn", () => {
        q.payload.items = q.payload.items || [];
        q.payload.items.push({ key: String.fromCharCode(97 + q.payload.items.length), text: "" });
      }],
      ["addTri1Btn", () => { q.payload.group1 = q.payload.group1 || []; q.payload.group1.push(""); }],
      ["addTri2Btn", () => { q.payload.group2 = q.payload.group2 || []; q.payload.group2.push(""); }],
      ["addTri3Btn", () => { q.payload.group3 = q.payload.group3 || []; q.payload.group3.push(""); }],
    ];
    map.forEach(([id, fn]) => {
      const btn = rootEl.querySelector(`#${id}`);
      if (btn) {
        btn.onclick = () => {
          saveCurrentFormToState();
          fn();
          render();
        };
      }
    });

    rootEl.querySelectorAll("[data-list-del]").forEach(btn => {
      btn.onclick = () => {
        saveCurrentFormToState();
        const [listId, idxStr] = btn.dataset.listDel.split(":");
        const idx = Number(idxStr);
        const targetMap = {
          qItemsList: ["items"],
          qLeftList: ["left_items"],
          qRightList: ["right_items"],
          qCluesList: ["clues"],
          qVennList: ["items"],
          qTri1List: ["group1"],
          qTri2List: ["group2"],
          qTri3List: ["group3"],
        };
        const field = targetMap[listId]?.[0];
        if (field && Array.isArray(q.payload[field]) && q.payload[field].length > 1) {
          q.payload[field].splice(idx, 1);
          render();
        }
      };
    });
  }

  function renderQuestionsEditor() {
    const q = state.questions[state.currentIndex];
    const slotInfo = state.mode === "mock" ? MOCK_BLUEPRINT[state.currentIndex] : null;
    const filledCount = state.questions.filter(isQuestionFilled).length;

    rootEl.innerHTML = `
      <div class="card">
        <div class="test-card-head">
          <div>
            <div style="font-size:15px;font-weight:800;">${esc(state.title)}</div>
            <div style="font-size:12px;color:var(--hint);">
              ${state.mode === "mock" ? "Sinov (Mock)" : "Tayyorgarlik"} • ${filledCount}/${state.questions.length} to'ldirildi • ⏱ ${state.durationMinutes} daq
            </div>
          </div>
          <button class="btn btn-secondary btn-sm" id="qBackSetup">⚙️ Sozlash</button>
        </div>

        <div class="palette" style="margin-top:12px;max-height:118px;overflow-y:auto;">
          ${state.questions.map((item, idx) => `
            <button type="button" class="pal-dot ${idx === state.currentIndex ? "current" : (isQuestionFilled(item) ? "answered" : "")}" data-qidx="${idx}">
              ${idx + 1}
            </button>
          `).join("")}
        </div>
      </div>

      <div class="card">
        <div class="test-card-head" style="margin-bottom:10px;">
          <div>
            <span class="badge">${state.currentIndex + 1}-savol</span>
            ${slotInfo ? `<span class="badge neutral">${esc(slotInfo.hint)}</span>` : ""}
          </div>
          <span class="badge green">${q.points} ball</span>
        </div>

        <div class="field-group">
          <label class="field-label">Savol tuzilishi (qolip)</label>
          <select class="select" id="qTypeSelect">
            ${QUESTION_TYPES.map(t => `<option value="${t.key}" ${q.q_type === t.key ? "selected" : ""}>${esc(t.label)}</option>`).join("")}
          </select>
        </div>

        <div class="field-group">
          <label class="field-label">Savol matni *</label>
          <textarea class="textarea" id="qPromptInput" placeholder="Savol matnini kiriting...">${esc(q.payload.prompt || "")}</textarea>
        </div>

        ${renderTypeSpecificFields(q)}

        <div class="btn-row" style="justify-content:space-between;margin-top:14px;">
          <button class="btn btn-secondary" id="qPrev" ${state.currentIndex === 0 ? "disabled" : ""}>⬅️ Oldingi</button>
          <button class="btn btn-secondary" id="qNext" ${state.currentIndex === state.questions.length - 1 ? "disabled" : ""}>Keyingi ➡️</button>
        </div>
      </div>

      <div class="card">
        <button class="btn btn-success" id="qSubmitTest" style="width:100%;">
          ${isEditing
            ? `💾 O'zgarishlarni saqlash (${filledCount}/${state.questions.length})`
            : `🚀 Testni yaratish va joylash (${filledCount}/${state.questions.length})`}
        </button>
      </div>
    `;

    bindListActions(q);

    rootEl.querySelector("#qBackSetup").onclick = () => {
      saveCurrentFormToState();
      state.step = "setup";
      render();
    };

    rootEl.querySelectorAll("[data-qidx]").forEach(btn => {
      btn.onclick = () => {
        saveCurrentFormToState();
        state.currentIndex = Number(btn.dataset.qidx);
        render();
      };
    });

    rootEl.querySelector("#qTypeSelect").onchange = e => {
      const prevPrompt = rootEl.querySelector("#qPromptInput").value;
      const newType = e.target.value;
      const replacement = createEmptyQuestion(state.currentIndex + 1, newType);
      replacement.payload.prompt = prevPrompt;
      state.questions[state.currentIndex] = replacement;
      saveDraftLocal();
      render();
    };

    const copyBankBtn = rootEl.querySelector("#copyBankBtn");
    if (copyBankBtn) {
      copyBankBtn.onclick = () => {
        saveCurrentFormToState();
        const sourceOpts = { ...(q.payload.options || {}) };
        state.questions.forEach(item => {
          if (item.q_type === "bank_group") item.payload.options = { ...sourceOpts };
        });
        saveDraftLocal();
        showToast("✅ A–F variantlar barcha bank savollariga nusxalandi!");
      };
    }

    const addRowBtn = rootEl.querySelector("#tblAddRow");
    if (addRowBtn) {
      addRowBtn.onclick = () => {
        saveCurrentFormToState();
        const cols = (q.payload.headers || []).length || 3;
        q.payload.rows = q.payload.rows || [];
        q.payload.rows.push(Array.from({ length: cols }, (_, idx) => (idx === 0 && q.q_type === "table_match" ? String(q.payload.rows.length + 1) : "")));
        render();
      };
    }

    const addColBtn = rootEl.querySelector("#tblAddCol");
    if (addColBtn) {
      addColBtn.onclick = () => {
        saveCurrentFormToState();
        q.payload.headers = q.payload.headers || [];
        q.payload.headers.push(`Ustun ${q.payload.headers.length + 1}`);
        q.payload.rows = (q.payload.rows || []).map(r => [...r, ""]);
        render();
      };
    }

    rootEl.querySelectorAll("[data-del-row]").forEach(btn => {
      btn.onclick = () => {
        saveCurrentFormToState();
        const ri = Number(btn.dataset.delRow);
        if ((q.payload.rows || []).length > 1) {
          q.payload.rows.splice(ri, 1);
          render();
        }
      };
    });

    rootEl.querySelectorAll("[data-del-col]").forEach(btn => {
      btn.onclick = () => {
        saveCurrentFormToState();
        const ci = Number(btn.dataset.delCol);
        if ((q.payload.headers || []).length > 1) {
          q.payload.headers.splice(ci, 1);
          q.payload.rows = (q.payload.rows || []).map(r => r.filter((_, idx) => idx !== ci));
          render();
        }
      };
    });

    const mapInput = rootEl.querySelector("#qMapFile");
    if (mapInput) {
      mapInput.onchange = async () => {
        if (!mapInput.files || !mapInput.files[0]) return;
        const fd = new FormData();
        fd.append("file", mapInput.files[0]);
        try {
          const res = await apiRequest("/api/upload-image", { method: "POST", body: fd });
          q.payload.image_url = res.url;
          saveDraftLocal();
          showToast("✅ Rasm yuklandi");
          render();
        } catch (err) {
          showToast("❌ " + err.message);
        }
      };
    }

    rootEl.querySelector("#qPrev").onclick = () => {
      saveCurrentFormToState();
      if (state.currentIndex > 0) state.currentIndex--;
      render();
    };

    rootEl.querySelector("#qNext").onclick = () => {
      saveCurrentFormToState();
      if (state.currentIndex < state.questions.length - 1) state.currentIndex++;
      render();
    };

    rootEl.querySelector("#qSubmitTest").onclick = async () => {
      saveCurrentFormToState();
      const missing = state.questions
        .map((it, idx) => (!isQuestionFilled(it) ? idx + 1 : null))
        .filter(Boolean);

      if (missing.length > 0) {
        showToast(`⚠️ To'ldirilmagan savollar: ${missing.slice(0, 6).join(", ")}${missing.length > 6 ? "..." : ""}`);
        state.currentIndex = missing[0] - 1;
        render();
        return;
      }

      const btn = rootEl.querySelector("#qSubmitTest");
      btn.disabled = true;
      btn.textContent = "Saqlanmoqda...";

      try {
        if (isEditing) {
          await apiRequest(`/api/admin/tests/${state.editTestId}`, {
            method: "PUT",
            body: JSON.stringify({
              title: state.title,
              subject: state.subject,
              description: state.description,
              duration_minutes: state.durationMinutes,
              status: state.status,
              test_code: state.testCode || null,
              schedule_type: state.scheduleType,
              starts_at: state.startsAt || null,
              ends_at: state.endsAt || null,
              price: Number(state.price || 0),
              questions: state.questions
            })
          });
          showToast("✅ Test yangilandi!");
        } else {
          const res = await apiRequest("/api/tests", {
            method: "POST",
            body: JSON.stringify({
              title: state.title,
              subject: state.subject,
              description: state.description,
              mode: state.mode,
              duration_minutes: state.durationMinutes,
              test_code: state.testCode || null,
              is_blanka: 0,
              schedule_type: state.scheduleType,
              starts_at: state.startsAt || null,
              ends_at: state.endsAt || null,
              price: Number(state.price || 0),
              questions: state.questions
            })
          });
          clearDraftLocal();
          showToast("✅ " + res.message);
        }
        onDone(true);
      } catch (err) {
        showToast("❌ " + err.message);
        btn.disabled = false;
        btn.textContent = isEditing ? "💾 O'zgarishlarni saqlash" : "🚀 Testni yaratish va joylash";
      }
    };
  }

  render();
}
