const STATUS_OPTIONS = [
  { value: "16", label: "Live" },
  { value: "64", label: "Safe Editing" },
  { value: "2", label: "Under Construction" },
  { value: "1", label: "Archive" },
];

const CONTENT_OWNER_OPTIONS = [
  "Corporate Communications",
  "Digital Team",
  "Web Operations",
  "Campaigns",
];

const FIELD_CONFIG = [
  { key: "id", label: "ID", editable: false, type: "text" },
  {
    key: "status",
    label: "Status",
    editable: true,
    type: "select",
    options: STATUS_OPTIONS,
    saveMode: "status",
  },
  {
    key: "pageName",
    label: "Page name",
    editable: true,
    type: "text",
    required: true,
  },
  {
    key: "searchDescription",
    label: "Search result page description",
    editable: true,
    type: "textarea",
    maxLength: 300,
    saveMode: "metadata",
    metadataKey: "seo.description",
    metadataFieldId: 266108,
  },
  {
    key: "contentOwner",
    label: "Content owner",
    editable: true,
    type: "select",
    options: CONTENT_OWNER_OPTIONS.map((value) => ({ value, label: value })),
    required: true,
  },
  {
    key: "url",
    label: "URL",
    editable: true,
    type: "text",
    saveMode: "webPath",
    required: true,
  },
];

const defaultRows = [
  {
    id: 102345,
    status: "16",
    pageName: "Our services",
    searchDescription: "Overview of services and how to request support.",
    contentOwner: "Digital Team",
    url: "/services",
  },
  {
    id: 102346,
    status: "64",
    pageName: "Student support",
    searchDescription: "Find student support contacts and service channels.",
    contentOwner: "Web Operations",
    url: "/student-support",
  },
  {
    id: 102347,
    status: "2",
    pageName: "Policy library",
    searchDescription: "Browse governance and operating policies.",
    contentOwner: "Corporate Communications",
    url: "/policies",
  },
];

const STORAGE_KEY = "page-metadata-editor.rows.v1";

const state = {
  rows: loadRows(),
  searchTerm: "",
  sort: { key: "id", direction: "asc" },
  activeEdit: null,
};

const tableRoot = document.querySelector("#metadata-table, #metadataTable");
const tableHead = tableRoot?.querySelector("thead") ?? null;
const tableBody = tableRoot?.querySelector("tbody") ?? null;
const globalSearchInput = document.querySelector("#global-search");
const toastNode = document.querySelector("#toast");

const LOCAL_DEV_HOSTS = new Set(["", "localhost", "127.0.0.1", "::1"]);
const isLocalDevHost =
  LOCAL_DEV_HOSTS.has(window.location.hostname) ||
  window.location.hostname.endsWith(".local");

if (isLocalDevHost && globalSearchInput) {
  globalSearchInput.addEventListener("input", () => {
    state.searchTerm = globalSearchInput.value.trim().toLowerCase();
    renderTable();
  });
}

if (!isLocalDevHost) {
  console.warn(
    "[metadata-editor] Skipping main.js bootstrap on non-local host to preserve live data.",
  );
} else if (tableHead && tableBody) {
  tableHead.addEventListener("click", (event) => {
    const header = event.target.closest("th[data-key]");
    if (!header) {
      return;
    }

    const key = header.dataset.key;
    if (state.sort.key === key) {
      state.sort.direction = state.sort.direction === "asc" ? "desc" : "asc";
    } else {
      state.sort.key = key;
      state.sort.direction = "asc";
    }

    renderTable();
  });

  tableBody.addEventListener("click", (event) => {
    const action = event.target.closest("[data-action]");
    if (!action) {
      const cell = event.target.closest("td[data-row-id][data-key]");
      if (!cell || cell.dataset.editable !== "true") {
        return;
      }
      const rowId = Number(cell.dataset.rowId);
      const key = cell.dataset.key;
      state.activeEdit = { rowId, key };
      renderTable();
      focusFirstEditorControl(rowId, key);
      return;
    }

    const rowId = Number(action.dataset.rowId);
    const key = action.dataset.key;

    if (action.dataset.action === "cancel") {
      state.activeEdit = null;
      renderTable();
      return;
    }

    if (action.dataset.action === "save") {
      handleSave(rowId, key);
    }
  });

  tableBody.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && state.activeEdit) {
      state.activeEdit = null;
      renderTable();
      return;
    }

    if (event.key === "Enter") {
      const target = event.target;
      const editor = target.closest(".inline-editor");
      if (!editor) {
        return;
      }

      if (target.matches("textarea")) {
        return;
      }

      event.preventDefault();
      const rowId = Number(editor.dataset.rowId);
      const key = editor.dataset.key;
      handleSave(rowId, key);
    }
  });

  renderTable();
} else {
  console.warn(
    "[metadata-editor] Skipping main.js bootstrap: table markup not found.",
  );
}

function loadRows() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return structuredClone(defaultRows);
  }

  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return structuredClone(defaultRows);
    }
    return parsed;
  } catch {
    return structuredClone(defaultRows);
  }
}

function saveRows(rows) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
}

function renderTable() {
  if (!tableHead || !tableBody) {
    return;
  }

  const headersHtml = FIELD_CONFIG.map((field) => {
    const isCurrent = state.sort.key === field.key;
    const sortState = isCurrent ? state.sort.direction : "none";
    return `<th data-key="${field.key}" data-sort="${sortState}">${escapeHtml(field.label)}</th>`;
  }).join("");
  tableHead.innerHTML = `<tr>${headersHtml}</tr>`;

  const visibleRows = getVisibleRows();
  const rowsHtml = visibleRows
    .map((row) => {
      const cellsHtml = FIELD_CONFIG.map((field) => {
        const isEditing =
          state.activeEdit &&
          state.activeEdit.rowId === row.id &&
          state.activeEdit.key === field.key;
        const value = row[field.key];

        if (isEditing) {
          return renderEditorCell(row, field, value);
        }

        const display = formatDisplayValue(field, value);
        const editableClass = field.editable ? "editable" : "";

        return `<td class="${editableClass}" data-row-id="${row.id}" data-key="${field.key}" data-editable="${field.editable}">${display}</td>`;
      }).join("");

      return `<tr>${cellsHtml}</tr>`;
    })
    .join("");

  tableBody.innerHTML =
    rowsHtml ||
    `<tr><td colspan="${FIELD_CONFIG.length}">No rows match your search.</td></tr>`;
}

function getVisibleRows() {
  const filtered = state.rows.filter((row) => {
    if (!state.searchTerm) {
      return true;
    }

    const haystack = FIELD_CONFIG.map((field) =>
      String(row[field.key] ?? "").toLowerCase(),
    ).join(" ");
    return haystack.includes(state.searchTerm);
  });

  const sorted = [...filtered].sort((a, b) => {
    const key = state.sort.key;
    const left = normalizeSortValue(a[key]);
    const right = normalizeSortValue(b[key]);

    if (left < right) {
      return state.sort.direction === "asc" ? -1 : 1;
    }

    if (left > right) {
      return state.sort.direction === "asc" ? 1 : -1;
    }

    return 0;
  });

  return sorted;
}

function normalizeSortValue(value) {
  if (typeof value === "number") {
    return value;
  }
  return String(value ?? "").toLowerCase();
}

function formatDisplayValue(field, value) {
  if (field.key === "status") {
    const label = findStatusLabel(value);
    const cls = `status-${label.toLowerCase().replaceAll(" ", "-")}`;
    return `<span class="status-pill ${cls}">${escapeHtml(label)}</span>`;
  }

  if (field.key === "searchDescription") {
    const safeText = escapeHtml(String(value ?? ""));
    return `${safeText}<div class="meta-hint">seo.description #266108</div>`;
  }

  return escapeHtml(String(value ?? ""));
}

function renderEditorCell(row, field, value) {
  const base = `<td data-row-id="${row.id}" data-key="${field.key}" data-editable="true">`;

  if (field.type === "select") {
    const options = field.options
      .map((opt) => {
        const selected = String(opt.value) === String(value) ? "selected" : "";
        return `<option value="${escapeHtml(String(opt.value))}" ${selected}>${escapeHtml(opt.label)}</option>`;
      })
      .join("");

    return `${base}
      <div class="inline-editor" data-row-id="${row.id}" data-key="${field.key}">
        <select class="inline-select" data-input="value">${options}</select>
        <div class="editor-actions">
          <button type="button" class="ntgc-btn btn-sm ntgc-btn--secondary save" data-action="save" data-row-id="${row.id}" data-key="${field.key}">Save</button>
          <button type="button" class="ntgc-btn btn-sm ntgc-btn--tertiary cancel" data-action="cancel" data-row-id="${row.id}" data-key="${field.key}">Cancel</button>
        </div>
      </div>
    </td>`;
  }

  const inputHtml =
    field.type === "textarea"
      ? `<textarea class="inline-textarea" data-input="value" maxlength="${field.maxLength ?? 1000}">${escapeHtml(String(value ?? ""))}</textarea>`
      : `<input class="inline-input" data-input="value" type="text" value="${escapeHtml(String(value ?? ""))}" />`;

  return `${base}
    <div class="inline-editor" data-row-id="${row.id}" data-key="${field.key}">
      ${inputHtml}
      <div class="editor-actions">
        <button type="button" class="ntgc-btn btn-sm ntgc-btn--secondary save" data-action="save" data-row-id="${row.id}" data-key="${field.key}">Save</button>
        <button type="button" class="ntgc-btn btn-sm ntgc-btn--tertiary cancel" data-action="cancel" data-row-id="${row.id}" data-key="${field.key}">Cancel</button>
      </div>
      <p class="error-text" data-error-for="${field.key}" hidden></p>
    </div>
  </td>`;
}

async function handleSave(rowId, key) {
  const field = FIELD_CONFIG.find((item) => item.key === key);
  if (!field) {
    return;
  }

  const row = state.rows.find((item) => item.id === rowId);
  if (!row) {
    return;
  }

  const editor = tableBody.querySelector(
    `.inline-editor[data-row-id="${rowId}"][data-key="${key}"]`,
  );
  if (!editor) {
    return;
  }

  const input = editor.querySelector("[data-input='value']");
  let nextValue = input?.value ?? "";

  if (typeof nextValue === "string") {
    nextValue = nextValue.trim();
  }

  const validationError = validateField(field, nextValue);
  const errorNode = editor.querySelector(".error-text");

  if (validationError) {
    if (errorNode) {
      errorNode.textContent = validationError;
      errorNode.hidden = false;
    }
    return;
  }

  if (errorNode) {
    errorNode.hidden = true;
  }

  try {
    await persistFieldUpdate(row.id, field, nextValue);

    row[key] = nextValue;
    saveRows(state.rows);
    state.activeEdit = null;
    renderTable();
    showToast(`Updated ${field.label}.`);
  } catch (error) {
    showToast(error instanceof Error ? error.message : "Unable to save field.");
  }
}

function validateField(field, value) {
  if (field.required && !String(value ?? "").trim()) {
    return `${field.label} is required.`;
  }

  if (field.key === "status") {
    const allowed = new Set(
      STATUS_OPTIONS.map((option) => String(option.value)),
    );
    if (!allowed.has(String(value))) {
      return "Status is invalid.";
    }
  }

  if (field.key === "url") {
    if (!isValidUrlOrPath(String(value ?? ""))) {
      return "URL must be site-relative (starts with /) or absolute (https://...).";
    }
  }

  if (field.maxLength && String(value).length > field.maxLength) {
    return `${field.label} exceeds ${field.maxLength} characters.`;
  }

  return null;
}

function isValidUrlOrPath(value) {
  if (!value) {
    return false;
  }

  if (value.startsWith("/")) {
    return true;
  }

  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

async function persistFieldUpdate(assetId, field, value) {
  const adapter = createMockAdapter();

  if (field.saveMode === "status") {
    return adapter.updateStatus(assetId, value);
  }

  if (field.saveMode === "webPath") {
    return adapter.updateWebPath(assetId, value);
  }

  return adapter.updateField(assetId, field.key, value, {
    metadataKey: field.metadataKey,
    metadataFieldId: field.metadataFieldId,
  });
}

function createMockAdapter() {
  return {
    async updateStatus(assetId, status) {
      await delay(100);
      return { assetId, status };
    },
    async updateWebPath(assetId, webPath) {
      await delay(120);
      return { assetId, webPath };
    },
    async updateField(assetId, fieldKey, value, metadataInfo) {
      await delay(110);
      return { assetId, fieldKey, value, metadataInfo };
    },
  };
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function findStatusLabel(value) {
  const match = STATUS_OPTIONS.find(
    (option) => String(option.value) === String(value),
  );
  return match ? match.label : `Unknown (${value})`;
}

function focusFirstEditorControl(rowId, key) {
  if (!tableBody) {
    return;
  }

  const selector = `.inline-editor[data-row-id="${rowId}"][data-key="${key}"] [data-input='value']`;
  const control = tableBody.querySelector(selector);
  if (!control) {
    return;
  }

  control.focus();
  if (
    control instanceof HTMLInputElement ||
    control instanceof HTMLTextAreaElement
  ) {
    const len = control.value.length;
    control.setSelectionRange(len, len);
  }
}

function showToast(message) {
  if (!toastNode) {
    console.warn(`[metadata-editor] ${message}`);
    return;
  }

  toastNode.textContent = message;
  toastNode.hidden = false;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    toastNode.hidden = true;
  }, 2200);
}

showToast.timer = null;

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
