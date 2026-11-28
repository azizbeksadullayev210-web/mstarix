/**
 * Interactive question renderers for all Milliy Sertifikat question types.
 */
function esc(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderVennSvg(leftLabel, rightLabel) {
  return `
    <div class="venn-box">
      <svg viewBox="0 0 360 190" width="100%" style="max-width:340px;">
        <circle cx="132" cy="102" r="72" fill="rgba(59,130,246,0.14)" stroke="#3b82f6" stroke-width="2.2"/>
        <circle cx="228" cy="102" r="72" fill="rgba(99,102,241,0.14)" stroke="#6366f1" stroke-width="2.2"/>
        <text x="112" y="20" text-anchor="middle" fill="currentColor" font-size="13" font-weight="700">${esc(leftLabel)}</text>
        <text x="248" y="20" text-anchor="middle" fill="currentColor" font-size="13" font-weight="700">${esc(rightLabel)}</text>
        <text x="100" y="108" text-anchor="middle" fill="currentColor" font-size="18" font-weight="800">I</text>
        <text x="180" y="108" text-anchor="middle" fill="currentColor" font-size="18" font-weight="800">III</text>
        <text x="260" y="108" text-anchor="middle" fill="currentColor" font-size="18" font-weight="800">II</text>
      </svg>
    </div>
  `;
}

function renderQuestionContent(question, currentAnswer, onAnswerChange) {
  const p = question.payload || {};
  const qType = question.q_type;
  const typeMeta = QUESTION_TYPE_MAP[qType] || { label: qType };

  const container = document.createElement("div");

  // Header badge row
  container.innerHTML = `
    <div class="badge-row" style="margin-top:0;">
      <span class="badge">${question.order_num}-savol</span>
      <span class="badge neutral">${esc(typeMeta.label)}</span>
      <span class="badge green">${question.points} ball</span>
    </div>
    <div class="q-prompt">${esc(p.prompt || "")}</div>
  `;

  // Image if map_image
  if (qType === "map_image" && p.image_url) {
    const img = document.createElement("img");
    img.src = resolveMediaUrl(p.image_url);
    img.alt = "Xarita / rasm";
    img.className = "q-img";
    container.appendChild(img);
  }

  // Numbered items for chronology / multi_select / map_image
  if ((qType === "chronology" || qType === "multi_select" || qType === "map_image") && Array.isArray(p.items) && p.items.length) {
    const box = document.createElement("div");
    box.className = "q-items-box";
    box.innerHTML = p.items.map(it => `<div>${esc(it)}</div>`).join("");
    container.appendChild(box);
  }

  // Matching (two columns)
  if (qType === "matching") {
    const grid = document.createElement("div");
    grid.className = "match-grid";
    const leftHtml = (p.left_items || []).map(it => `<div class="match-item"><b>${esc(it.key)})</b> ${esc(it.text)}</div>`).join("");
    const rightHtml = (p.right_items || []).map(it => `<div class="match-item"><b>${esc(it.key)})</b> ${esc(it.text)}</div>`).join("");
    grid.innerHTML = `<div class="match-col">${leftHtml}</div><div class="match-col">${rightHtml}</div>`;
    container.appendChild(grid);
  }

  // Table match or Matrix fill
  if ((qType === "table_match" || qType === "matrix_fill") && Array.isArray(p.rows)) {
    const wrap = document.createElement("div");
    wrap.className = "table-wrap";
    const headers = (p.headers || []).map(h => `<th>${esc(h)}</th>`).join("");
    const rowsHtml = p.rows.map(row => {
      const cells = row.map(cell => {
        const val = String(cell ?? "");
        const isBlankLetter = qType === "matrix_fill" && /^[a-z]$/.test(val.trim());
        return `<td>${isBlankLetter ? `<span class="cell-blank">${esc(val)}</span>` : esc(val)}</td>`;
      }).join("");
      return `<tr>${cells}</tr>`;
    }).join("");
    wrap.innerHTML = `<table class="data-table"><thead><tr>${headers}</tr></thead><tbody>${rowsHtml}</tbody></table>`;
    container.appendChild(wrap);

    if (qType === "matrix_fill" && Array.isArray(p.clues) && p.clues.length) {
      const cluesBox = document.createElement("div");
      cluesBox.className = "q-items-box";
      cluesBox.innerHTML = `<div style="font-weight:700;margin-bottom:6px;">Ma'lumotlar:</div>` +
        p.clues.map(c => `<div>${esc(c)}</div>`).join("");
      container.appendChild(cluesBox);
    }
  }

  // Euler-Venn
  if (qType === "venn") {
    const vennEl = document.createElement("div");
    vennEl.innerHTML = renderVennSvg(p.left_label || "I", p.right_label || "II");
    container.appendChild(vennEl);

    if (Array.isArray(p.items) && p.items.length) {
      const box = document.createElement("div");
      box.className = "q-items-box";
      box.innerHTML = p.items.map(it => `<div><b>${esc(it.key)})</b> ${esc(it.text)}</div>`).join("");
      container.appendChild(box);
    }
  }

  // Triple match
  if (qType === "triple_match") {
    const box = document.createElement("div");
    box.className = "q-items-box";
    box.innerHTML = `
      <div><b>1-guruh:</b> ${esc((p.group1 || []).join("; "))}</div>
      <div><b>2-guruh:</b> ${esc((p.group2 || []).join("; "))}</div>
      <div><b>3-guruh:</b> ${esc((p.group3 || []).join("; "))}</div>
    `;
    container.appendChild(box);
  }

  // Answer input area
  if (qType === "open_ab") {
    const curObj = (currentAnswer && typeof currentAnswer === "object") ? currentAnswer : { a: "", b: "" };
    const wrap = document.createElement("div");
    const subA = p.sub_a || { prompt: "a) Javobingiz:", points: 1.1 };
    const subB = p.sub_b || { prompt: "b) Javobingiz:", points: 1.1 };

    wrap.innerHTML = `
      <div class="open-field">
        <label>${esc(subA.prompt)} <span class="badge green">${subA.points} ball</span></label>
        <input type="text" class="input" data-part="a" placeholder="a) javobini yozing..." value="${esc(curObj.a || "")}" />
      </div>
      <div class="open-field">
        <label>${esc(subB.prompt)} <span class="badge green">${subB.points} ball</span></label>
        <input type="text" class="input" data-part="b" placeholder="b) javobini yozing..." value="${esc(curObj.b || "")}" />
      </div>
    `;
    wrap.querySelectorAll("input").forEach(inp => {
      inp.addEventListener("input", () => {
        const aVal = wrap.querySelector('[data-part="a"]').value;
        const bVal = wrap.querySelector('[data-part="b"]').value;
        onAnswerChange({ a: aVal, b: bVal });
      });
    });
    container.appendChild(wrap);
  } else {
    const optList = document.createElement("div");
    optList.className = "option-list";
    const options = p.options || {};
    Object.entries(options).forEach(([key, text]) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `option-btn ${currentAnswer === key ? "selected" : ""}`;
      btn.innerHTML = `<span class="opt-key">${esc(key)}</span><span>${esc(text)}</span>`;
      btn.addEventListener("click", () => {
        optList.querySelectorAll(".option-btn").forEach(b => b.classList.remove("selected"));
        btn.classList.add("selected");
        onAnswerChange(key);
      });
      optList.appendChild(btn);
    });
    container.appendChild(optList);
  }

  return container;
}
