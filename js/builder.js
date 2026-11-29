/**
 * Test Builder & Admin Editor module:
 * - Create new Mock (45) or Practice (10-30) tests or edit existing tests (Admin)
 * - Interactive table editor, shared A-F bank copier, local draft recovery, .txt import
 * - Admin schedule settings: Doimiy (permanent) vs Muddatli (timed Rasch) + test_code
 */
const BUILDER_DRAFT_KEY = "milliy_builder_draft_v1";

function renderTestBuilder(rootEl, onDone, existingData = null) {
  const isEditing = Boolean(existingData && existingData.test);
  const isAdmin = Boolean(typeof currentUser !== "undefined" && currentUser && currentUser.is_admin);

  const state = {
    step: isEditing ? "questions" : "setup",
    editTestId: isEditing ? existingData.test.id : null,
    title: isEditing ? existingData.test.title : "",
    subject: isEditing ? existingData.test.subject : "Tarix",
    description: isEditing ? (existingData.test.description || "") : "",
    mode: isEditing ? existingData.test.mode : "practice",
    targetCount: isEditing ? (existingData.questions?.length || 10) : 10,
    durationMinutes: isEditing ? existingData.test.duration_minutes : 30,
    testCode: isEditing ? (existingData.test.test_code || "") : "",
    scheduleType: isEditing ? (existingData.test.schedule_type || "permanent") : "permanent",
    startsAt: isEditing ? (existingData.test.starts_at || "") : "",
    endsAt: isEditing ? (existingData.test.ends_at || "") : "",
    status: isEditing ? (existingData.test.status || "approved") : "pending",
    creationMethod: "manual",
    questions: isEditing ? JSON.parse(JSON.stringify(existingData.questions || [])) : [],
    currentIndex: 0
  };

  function saveDraftLocal() {
    if (isEditing) return;
    try {
      localStorage.setItem(BUILDER_DRAFT_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function clearDraftLocal() {
    if (isEditing) return;
    try {
      localStorage.removeItem(BUILDER_DRAFT_KEY);
    } catch (_) {}
  }

  function tryLoadDraftLocal() {
    if (isEditing) return null;
    try {
      const raw = localStorage.getItem(BUILDER_DRAFT_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function initQuestionsForMode() {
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
    if (!q.payload || !q.payload.prompt || !q.payload.prompt.trim()) return false;
    if (q.q_type === "open_ab") {
      return (q.answer?.accepted_a || []).length > 0 && (q.answer?.accepted_b || []).length > 0;
    }
    const opts = q.payload.options || {};
    const validOpts = Object.values(opts).filter(v => String(v || "").trim().length > 0);
    return validOpts.length >= 2 && Boolean(q.answer?.correct) && Boolean(opts[q.answer.correct]);
  }

  function render() {
    if (state.step === "setup") {
      renderSetup();
    } else {
      renderQuestionsEditor();
    }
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

        <p style="margin:6px 0 14px;font-size:13px;color:var(--hint);">
          ${isEditing
            ? "Admin sifatida test ma'lumotlari, muddati va savollarini tahrirlashingiz mumkin."
            : "Yaratilgan test adminga yuboriladi. Admin tasdiqlaganidan so'ng barcha foydalanuvchilarga ko'rinadi."}
        </p>

        <div class="field-group">
          <label class="field-label">Test nomi *</label>
          <input class="input" id="bTitle" placeholder="Masalan: Tarix Milliy Sertifikat #1" value="${esc(state.title)}" />
        </div>

        <div class="match-grid">
          <div class="field-group">
            <label class="field-label">Fan</label>
            <input class="input" id="bSubject" placeholder="Tarix" value="${esc(state.subject)}" />
          </div>
          ${isAdmin ? `
            <div class="field-group">
              <label class="field-label">Test kodi (ixtiyoriy)</label>
              <input class="input" id="bCode" placeholder="Masalan: TARIX01" value="${esc(state.testCode)}" />
            </div>
          ` : ""}
        </div>

        <div class="field-group">
          <label class="field-label">Qisqacha izoh (ixtiyoriy)</label>
          <input class="input" id="bDesc" placeholder="Mavzu yoki yo'nalish..." value="${esc(state.description)}" />
        </div>

        ${!isEditing ? `
          <div class="field-group">
            <label class="field-label">Test turi</label>
            <div class="btn-row">
              <button type="button" class="chip ${state.mode === "mock" ? "active" : ""}" data-mode="mock">
                🎯 Sinov testi (Mock — 45 savol)
              </button>
              <button type="button" class="chip ${state.mode === "practice" ? "active" : ""}" data-mode="practice">
                📚 Tayyorgarlik testi (10–30 savol)
              </button>
            </div>
          </div>

          <div class="field-group ${state.mode === "mock" ? "hidden" : ""}" id="practiceCountWrap">
            <label class="field-label">Savollar soni (10–30): <b id="countLbl">${state.targetCount}</b> ta</label>
            <input type="range" min="10" max="30" value="${state.targetCount}" id="bCountRange" style="width:100%;" />
          </div>
        ` : ""}

        <div class="field-group">
          <label class="field-label">Test ishlash vaqti (daqiqa)</label>
          <div class="duration-chips">
            ${durations.map(d => `<button type="button" class="chip ${state.durationMinutes === d ? "active" : ""}" data-dur="${d}">${d} daq</button>`).join("")}
            <input type="number" min="5" max="240" id="bDurCustom" class="input" style="width:96px;padding:6px 10px;" value="${state.durationMinutes}" />
          </div>
        </div>

        ${isAdmin ? `
          <div class="card" style="background:color-mix(in srgb,var(--bg) 50%,var(--bg-sec));margin-top:8px;">
            <div class="field-group">
              <label class="field-label">Rejim (Doimiy yoki Muddatli — Rasch)</label>
              <div class="btn-row">
                <button type="button" class="chip ${state.scheduleType === "permanent" ? "active" : ""}" data-sched="permanent">♾ Doimiy (oddiy ball)</button>
                <button type="button" class="chip ${state.scheduleType === "timed" ? "active" : ""}" data-sched="timed">⏱ Muddatli (Xalqaro Rasch)</button>
              </div>
            </div>
            <div class="match-grid ${state.scheduleType === "timed" ? "" : "hidden"}" id="timedInputsWrap">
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
        ` : ""}

        ${!isEditing ? `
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
            <p style="font-size:12px;color:var(--hint);margin-top:0;">
              Faylda savollar Milliy Sertifikat qoliplari yoki oddiy ABCD / ++++ formatida bo'lishi mumkin.
            </p>
            <div class="btn-row" style="margin-bottom:10px;">
              <a class="btn btn-secondary btn-sm" href="${API_BASE}/api/templates/sample-txt" download="namuna_test.txt">⬇️ Namuna .txt yuklab olish</a>
            </div>
            <input type="file" id="bTxtFile" accept=".txt" class="input" />
          </div>
        ` : ""}

        <div class="btn-row" style="margin-top:16px;">
          <button class="btn btn-primary" id="bNextStep" style="width:100%;">
            ${isEditing ? "Savollarni tahrirlash ➡️" : "Davom etish ➡️"}
          </button>
        </div>
      </div>
    `;

    rootEl.querySelector("#bCancel").onclick = () => onDone(false);

    const restoreBtn = rootEl.querySelector("#bRestoreDraft");
    if (restoreBtn && savedDraft) {
      restoreBtn.onclick = () => {
        Object.assign(state, savedDraft);
        state.step = "questions";
        render();
      };
    }
    const discardBtn = rootEl.querySelector("#bDiscardDraft");
    if (discardBtn) {
      discardBtn.onclick = () => {
        clearDraftLocal();
        renderSetup();
      };
    }

    function syncSetupFields() {
      state.title = rootEl.querySelector("#bTitle").value;
      state.subject = rootEl.querySelector("#bSubject").value;
      state.description = rootEl.querySelector("#bDesc").value;
      if (isAdmin) {
        const codeEl = rootEl.querySelector("#bCode");
        if (codeEl) state.testCode = codeEl.value;
        const stEl = rootEl.querySelector("#bStartsAt");
        const enEl = rootEl.querySelector("#bEndsAt");
        if (stEl) state.startsAt = stEl.value;
        if (enEl) state.endsAt = enEl.value;
        const statusEl = rootEl.querySelector("#bStatusSelect");
        if (statusEl) state.status = statusEl.value;
      }
    }

    rootEl.querySelectorAll("[data-mode]").forEach(btn => {
      btn.onclick = () => {
        syncSetupFields();
        state.mode = btn.dataset.mode;
        if (state.mode === "mock" && state.durationMinutes < 60) state.durationMinutes = 120;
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
    if (rangeEl) {
      rangeEl.oninput = () => {
        state.targetCount = Number(rangeEl.value);
        rootEl.querySelector("#countLbl").textContent = state.targetCount;
      };
    }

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
        state.step = "questions";
        render();
        return;
      }

      if (state.creationMethod === "txt") {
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
        if (!state.questions.length) initQuestionsForMode();
        state.step = "questions";
        saveDraftLocal();
        render();
      }
    };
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
      const itemsEl = rootEl.querySelector("#qItemsArea");
      if (itemsEl) {
        q.payload.items = itemsEl.value.split("\n").map(s => s.trim()).filter(Boolean);
      }
    }

    if (q.q_type === "matching") {
      const leftEl = rootEl.querySelector("#qLeftArea");
      const rightEl = rootEl.querySelector("#qRightArea");
      if (leftEl) {
        q.payload.left_items = leftEl.value.split("\n").filter(Boolean).map((ln, idx) => {
          const m = ln.match(/^([A-Za-z0-9IVXivx]+)[)\.]\s*(.+)$/);
          return m ? { key: m[1], text: m[2] } : { key: String(idx + 1), text: ln.trim() };
        });
      }
      if (rightEl) {
        q.payload.right_items = rightEl.value.split("\n").filter(Boolean).map((ln, idx) => {
          const m = ln.match(/^([A-Za-z0-9]+)[)\.]\s*(.+)$/);
          return m ? { key: m[1], text: m[2] } : { key: String.fromCharCode(97 + idx), text: ln.trim() };
        });
      }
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
        tr.querySelectorAll("[data-tbl-cell]").forEach(inp => {
          rowVals.push(inp.value.trim());
        });
        rows.push(rowVals);
      });
      q.payload.rows = rows;

      if (q.q_type === "matrix_fill") {
        const cluesEl = rootEl.querySelector("#qCluesArea");
        if (cluesEl) q.payload.clues = cluesEl.value.split("\n").map(s => s.trim()).filter(Boolean);
      }
    }

    if (q.q_type === "venn") {
      q.payload.left_label = rootEl.querySelector("#qVennLeft")?.value.trim() || "I";
      q.payload.right_label = rootEl.querySelector("#qVennRight")?.value.trim() || "II";
      const vItems = rootEl.querySelector("#qVennItems")?.value || "";
      q.payload.items = vItems.split("\n").filter(Boolean).map((ln, idx) => {
        const m = ln.match(/^([a-zA-Z0-9]+)[)\.]\s*(.+)$/);
        return m ? { key: m[1], text: m[2] } : { key: String.fromCharCode(97 + idx), text: ln.trim() };
      });
    }

    if (q.q_type === "triple_match") {
      q.payload.group1 = (rootEl.querySelector("#qTri1")?.value || "").split("\n").filter(Boolean);
      q.payload.group2 = (rootEl.querySelector("#qTri2")?.value || "").split("\n").filter(Boolean);
      q.payload.group3 = (rootEl.querySelector("#qTri3")?.value || "").split("\n").filter(Boolean);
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
      html += `
        <div class="field-group">
          <label class="field-label">Raqamlangan bandlar (har qatorda bittadan)</label>
          <textarea class="textarea" id="qItemsArea">${esc((p.items || []).join("\n"))}</textarea>
        </div>
      `;
    }

    if (q.q_type === "matching") {
      const leftStr = (p.left_items || []).map(x => `${x.key}) ${x.text}`).join("\n");
      const rightStr = (p.right_items || []).map(x => `${x.key}) ${x.text}`).join("\n");
      html += `
        <div class="match-grid">
          <div class="field-group">
            <label class="field-label">Chap ustun (I..IV)</label>
            <textarea class="textarea" id="qLeftArea">${esc(leftStr)}</textarea>
          </div>
          <div class="field-group">
            <label class="field-label">O'ng ustun (a..f)</label>
            <textarea class="textarea" id="qRightArea">${esc(rightStr)}</textarea>
          </div>
        </div>
      `;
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
                        ${headers.length > 1 ? `<button type="button" class="tbl-del-btn" data-del-col="${ci}" title="Ustunni o'chirish">✕</button>` : ""}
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
                      ${rows.length > 1 ? `<button type="button" class="tbl-del-btn" data-del-row="${ri}" title="Qatorni o'chirish">✕</button>` : ""}
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>
      `;
      if (q.q_type === "matrix_fill") {
        html += `
          <div class="field-group">
            <label class="field-label">Ma'lumotlar ro'yxati (1..N — har qatorda bittadan)</label>
            <textarea class="textarea" id="qCluesArea" placeholder="1) ...\n2) ...">${esc((p.clues || []).join("\n"))}</textarea>
          </div>
        `;
      }
    }

    if (q.q_type === "venn") {
      const vStr = (p.items || []).map(x => `${x.key}) ${x.text}`).join("\n");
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
        <div class="field-group">
          <label class="field-label">Harfli ma'lumotlar (a..j)</label>
          <textarea class="textarea" id="qVennItems">${esc(vStr)}</textarea>
        </div>
      `;
    }

    if (q.q_type === "triple_match") {
      html += `
        <div class="field-group">
          <label class="field-label">1-guruh (I..IV)</label>
          <textarea class="textarea" id="qTri1">${esc((p.group1 || []).join("\n"))}</textarea>
        </div>
        <div class="field-group">
          <label class="field-label">2-guruh (a..d)</label>
          <textarea class="textarea" id="qTri2">${esc((p.group2 || []).join("\n"))}</textarea>
        </div>
        <div class="field-group">
          <label class="field-label">3-guruh (1..4)</label>
          <textarea class="textarea" id="qTri3">${esc((p.group3 || []).join("\n"))}</textarea>
        </div>
      `;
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
            : `🚀 Testni yaratish va Adminga yuborish (${filledCount}/${state.questions.length})`}
        </button>
      </div>
    `;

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
          if (item.q_type === "bank_group") {
            item.payload.options = { ...sourceOpts };
          }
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
              questions: state.questions
            })
          });
          showToast("✅ Test yangilandi!");
          onDone(true);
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
              schedule_type: state.scheduleType,
              starts_at: state.startsAt || null,
              ends_at: state.endsAt || null,
              questions: state.questions
            })
          });
          clearDraftLocal();
          showToast("✅ " + res.message);
          onDone(true);
        }
      } catch (err) {
        showToast("❌ " + err.message);
        btn.disabled = false;
        btn.textContent = isEditing ? "💾 O'zgarishlarni saqlash" : "🚀 Testni yaratish va Adminga yuborish";
      }
    };
  }

  render();
}
