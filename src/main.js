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
const DATATABLE_SCRIPT_PATH = "/src/datatables.lib.js";
const DATATABLE_SCRIPT_ID = "metadata-editor-datatables-script";

const state = {
  rows: loadRows(),
  activeEdit: null,
};

let dataTableApi = null;
let dataTableReadyPromise = null;
let tableRoot = null;
let tableHead = null;
let tableBody = null;
let globalSearchInput = null;
let toastNode = null;

const LOCAL_DEV_HOSTS = new Set(["", "localhost", "127.0.0.1", "::1"]);
const isLocalDevHost =
  LOCAL_DEV_HOSTS.has(window.location.hostname) ||
  window.location.hostname.endsWith(".local");

startApp();

function startApp() {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrap, { once: true });
    return;
  }

  bootstrap();
}

function bootstrap() {
  refreshDomReferences();

  if (isLocalDevHost) {
    initLocalTable().catch((error) => {
      console.warn(
        "[metadata-editor] Unable to initialize local DataTables.",
        error,
      );
    });
    return;
  }

  initLiveTableEditor().catch((error) => {
    console.warn(
      "[metadata-editor] Unable to initialize live DataTables.",
      error,
    );
  });
}

function refreshDomReferences() {
  tableRoot = document.querySelector("#metadata-table, #metadataTable");
  tableHead = tableRoot?.querySelector("thead") ?? null;
  tableBody = tableRoot?.querySelector("tbody") ?? null;
  globalSearchInput = document.querySelector("#global-search");
  toastNode = document.querySelector("#toast");
}

async function initLocalTable() {
  if (!tableHead || !tableBody) {
    console.warn(
      "[metadata-editor] Skipping main.js bootstrap: table markup not found.",
    );
    return;
  }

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

  await renderTable();
  initGlobalSearchProxy();
}

async function initLiveTableEditor() {
  const editAreas = document.querySelectorAll(".edit_area");
  const optionDisplays = document.querySelectorAll(".metadata_option_display");
  if (!editAreas.length && !optionDisplays.length) {
    console.warn(
      "[metadata-editor] Skipping live editor bootstrap: no editable fields found.",
    );
    return;
  }

  const jsApi = createLiveJsApi();
  if (!jsApi) {
    console.warn(
      "[metadata-editor] Squiz_Matrix_API unavailable. Saves will only update the current page view.",
    );
  }

  document.querySelectorAll("select.metadata_options").forEach((selectNode) => {
    selectNode.hidden = true;
  });

  [...editAreas, ...optionDisplays].forEach((node) => {
    if (!node.hasAttribute("tabindex")) {
      node.tabIndex = 0;
    }
    node.setAttribute("role", "button");
  });

  document.addEventListener("click", (event) => {
    const saveBtn = event.target.closest("[data-live-action='save']");
    if (saveBtn) {
      event.preventDefault();
      event.stopPropagation();
      const mode = saveBtn.dataset.liveMode;
      if (mode === "text") {
        handleLiveTextSave(saveBtn, jsApi);
      } else if (mode === "select") {
        handleLiveSelectSave(saveBtn, jsApi);
      }
      return;
    }

    const cancelBtn = event.target.closest("[data-live-action='cancel']");
    if (cancelBtn) {
      event.preventDefault();
      event.stopPropagation();
      const mode = cancelBtn.dataset.liveMode;
      if (mode === "text") {
        restoreLiveTextEditor(cancelBtn.closest(".edit_area"));
      } else if (mode === "select") {
        cancelLiveSelectEditor(cancelBtn);
      }
      return;
    }

    const editArea = event.target.closest(".edit_area");
    if (editArea) {
      activateLiveTextEditor(editArea);
      return;
    }

    const display = event.target.closest(".metadata_option_display");
    if (display) {
      activateLiveSelectEditor(display);
      return;
    }
  });

  document.addEventListener("keydown", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }

    if (
      event.key === "Enter" &&
      target.matches(".edit_area, .metadata_option_display")
    ) {
      event.preventDefault();
      if (target.matches(".edit_area")) {
        activateLiveTextEditor(target);
      } else {
        activateLiveSelectEditor(target);
      }
      return;
    }

    if (event.key === "Escape") {
      if (target.closest(".edit_area[data-live-editing='true']")) {
        restoreLiveTextEditor(target.closest(".edit_area"));
      }
      if (target.closest(".live-select-editor")) {
        cancelLiveSelectEditor(target);
      }
    }
  });

  await ensureDataTable();
}

function createLiveJsApi() {
  if (typeof window.Squiz_Matrix_API !== "function") {
    return null;
  }

  const apiKey = window.METADATA_EDITOR_API_KEY || "9772315187";
  try {
    return new window.Squiz_Matrix_API({ key: apiKey });
  } catch {
    return null;
  }
}

function activateLiveTextEditor(editArea) {
  if (!editArea || editArea.dataset.liveEditing === "true") {
    return;
  }

  const originalText = editArea.textContent?.trim() ?? "";
  editArea.dataset.liveEditing = "true";
  editArea.dataset.originalValue = originalText;

  const textarea = document.createElement("textarea");
  textarea.className = "inline-textarea form-control";
  textarea.value = originalText;

  const actions = document.createElement("div");
  actions.className = "editor-actions";
  actions.innerHTML = `
    <button type="button" class="ntgc-btn btn-sm ntgc-btn--secondary" data-live-action="save" data-live-mode="text">Save</button>
    <button type="button" class="ntgc-btn btn-sm ntgc-btn--tertiary" data-live-action="cancel" data-live-mode="text">Cancel</button>
  `;

  editArea.replaceChildren(textarea, actions);
  textarea.focus();
  const end = textarea.value.length;
  textarea.setSelectionRange(end, end);
}

function restoreLiveTextEditor(editArea, nextValue) {
  if (!editArea) {
    return;
  }

  const value =
    typeof nextValue === "string"
      ? nextValue
      : (editArea.dataset.originalValue ?? "");
  editArea.dataset.liveEditing = "false";
  delete editArea.dataset.originalValue;
  editArea.textContent = value;
}

function handleLiveTextSave(button, jsApi) {
  const editArea = button.closest(".edit_area");
  const row = editArea?.closest("tr[id]");
  const textarea = editArea?.querySelector("textarea");
  if (!editArea || !row || !textarea) {
    return;
  }

  const assetId = row.id;
  const attrName = editArea.dataset.attributename;
  const fieldId = editArea.dataset.metadatafieldid;
  const nextValue = textarea.value.trim();

  persistLiveFieldUpdate(jsApi, {
    assetId,
    attrName,
    fieldId,
    value: nextValue,
  })
    .then(() => {
      restoreLiveTextEditor(editArea, nextValue);
      showToast("Saved.");
    })
    .catch((error) => {
      showToast(
        error instanceof Error ? error.message : "Unable to save field.",
      );
    });
}

function activateLiveSelectEditor(displayNode) {
  if (!displayNode) {
    return;
  }

  const row = displayNode.closest("tr[id]");
  const sourceSelect = displayNode.parentElement?.querySelector(
    "select.metadata_options",
  );
  if (!row || !sourceSelect || sourceSelect.multiple) {
    return;
  }

  const existing = displayNode.parentElement.querySelector(
    ".live-select-editor",
  );
  if (existing) {
    return;
  }

  const displayId = `${row.id}-${Date.now()}`;
  displayNode.dataset.liveDisplayId = displayId;

  const editor = document.createElement("div");
  editor.className = "live-select-editor single-dropdown";
  editor.dataset.liveDisplayId = displayId;

  const select = sourceSelect.cloneNode(true);
  select.classList.add("inline-select", "single-dropdown-select");
  select.hidden = false;
  select.value = sourceSelect.value;

  const actions = document.createElement("div");
  actions.className = "editor-actions single-dropdown-actions";
  actions.innerHTML = `
    <button type="button" class="ntgc-btn btn-sm ntgc-btn--secondary" data-live-action="save" data-live-mode="select">Save</button>
    <button type="button" class="ntgc-btn btn-sm ntgc-btn--tertiary" data-live-action="cancel" data-live-mode="select">Cancel</button>
  `;

  editor.append(select, actions);
  displayNode.insertAdjacentElement("afterend", editor);
  select.focus();
}

function cancelLiveSelectEditor(target) {
  const editor = target.closest(".live-select-editor");
  if (editor) {
    editor.remove();
  }
}

function handleLiveSelectSave(button, jsApi) {
  const editor = button.closest(".live-select-editor");
  const select = editor?.querySelector("select");
  if (!editor || !select) {
    return;
  }

  const displayId = editor.dataset.liveDisplayId;
  const display = document.querySelector(
    `.metadata_option_display[data-live-display-id='${displayId}']`,
  );
  const row = display?.closest("tr[id]");
  const sourceSelect = display?.parentElement?.querySelector(
    "select.metadata_options",
  );
  if (!display || !row || !sourceSelect) {
    editor.remove();
    return;
  }

  const value = select.value;
  const attrName = sourceSelect.dataset.attributename;
  const fieldId = sourceSelect.dataset.metadatafieldid;

  persistLiveFieldUpdate(jsApi, {
    assetId: row.id,
    attrName,
    fieldId,
    value,
  })
    .then(() => {
      sourceSelect.value = value;
      const selectedLabel =
        select.options[select.selectedIndex]?.textContent?.trim() ?? value;
      display.textContent = selectedLabel;
      if (attrName === "status") {
        display.dataset.status = selectedLabel
          .toLowerCase()
          .replaceAll(" ", "-");
      }
      editor.remove();
      showToast("Saved.");
    })
    .catch((error) => {
      showToast(
        error instanceof Error ? error.message : "Unable to save field.",
      );
    });
}

function persistLiveFieldUpdate(jsApi, payload) {
  const { assetId, attrName, fieldId, value } = payload;
  if (!assetId) {
    return Promise.reject(new Error("Missing asset ID."));
  }

  if (!jsApi) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const onError = (response) => {
      const message =
        (response &&
          typeof response === "object" &&
          (response.error || response.message)) ||
        "Unable to save field.";
      reject(new Error(String(message)));
    };

    if (attrName === "status") {
      jsApi.setAssetStatus({
        asset_id: assetId,
        status: value,
        dataCallback: resolve,
        errorCallback: onError,
      });
      return;
    }

    if (attrName) {
      jsApi.setAttribute({
        asset_id: assetId,
        attr_name: attrName,
        attr_val: value,
        dataCallback: resolve,
        errorCallback: onError,
      });
      return;
    }

    if (fieldId) {
      jsApi.setMetadata({
        asset_id: assetId,
        field_id: fieldId,
        field_val: value,
        dataCallback: resolve,
        errorCallback: onError,
      });
      return;
    }

    reject(new Error("No field mapping found for this cell."));
  });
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

async function renderTable() {
  if (!tableHead || !tableBody) {
    return;
  }

  const headersHtml = FIELD_CONFIG.map((field) => {
    return `<th>${escapeHtml(field.label)}</th>`;
  }).join("");
  tableHead.innerHTML = `<tr>${headersHtml}</tr>`;

  const rowsHtml = state.rows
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
    `<tr><td colspan="${FIELD_CONFIG.length}">No rows available.</td></tr>`;

  await ensureDataTable();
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
    await renderTable();
    showToast(`Updated ${field.label}.`);
  } catch (error) {
    showToast(error instanceof Error ? error.message : "Unable to save field.");
  }
}

function initGlobalSearchProxy() {
  if (!globalSearchInput) {
    return;
  }

  globalSearchInput.addEventListener("input", () => {
    if (!dataTableApi) {
      return;
    }

    dataTableApi.search(globalSearchInput.value).draw();
  });

  if (dataTableApi) {
    globalSearchInput.value = dataTableApi.search();
  }
}

async function ensureDataTable() {
  if (!tableRoot) {
    return null;
  }

  await ensureDataTableAssets();

  const jQueryRef = window.jQuery;
  if (!jQueryRef?.fn?.DataTable) {
    console.warn("[metadata-editor] DataTables plugin unavailable.");
    return null;
  }

  if (dataTableApi) {
    dataTableApi.destroy();
    dataTableApi = null;
  }

  dataTableApi = jQueryRef(tableRoot).DataTable({
    order: [[0, "asc"]],
    paging: true,
    info: true,
    autoWidth: false,
    dom: "ftip",
    columnDefs: [
      { targets: 0, type: "num" },
      {
        targets: [1, 2, 3, 4, 5],
        render(data, type, row, meta) {
          if (type !== "sort" && type !== "type") {
            return data;
          }

          const cell = row?.[meta.col];
          return extractSortableText(cell ?? data);
        },
      },
    ],
  });

  if (globalSearchInput) {
    dataTableApi.search(globalSearchInput.value).draw();
  }

  return dataTableApi;
}

function ensureDataTableAssets() {
  if (window.jQuery?.fn?.DataTable) {
    return Promise.resolve();
  }

  if (!dataTableReadyPromise) {
    dataTableReadyPromise = loadDataTableScript();
  }

  return dataTableReadyPromise;
}

function loadDataTableScript() {
  return new Promise((resolve, reject) => {
    const existingScript = document.getElementById(DATATABLE_SCRIPT_ID);
    if (existingScript) {
      if (window.jQuery?.fn?.DataTable) {
        resolve();
        return;
      }
      existingScript.addEventListener("load", () => resolve(), { once: true });
      existingScript.addEventListener(
        "error",
        () => reject(new Error("Failed to load DataTables script.")),
        { once: true },
      );
      return;
    }

    const script = document.createElement("script");
    script.id = DATATABLE_SCRIPT_ID;
    script.src = DATATABLE_SCRIPT_PATH;
    script.addEventListener("load", () => resolve(), { once: true });
    script.addEventListener(
      "error",
      () => reject(new Error("Failed to load DataTables script.")),
      { once: true },
    );
    document.head.append(script);
  });
}

function extractSortableText(value) {
  const parser = document.createElement("template");
  parser.innerHTML = String(value ?? "");
  return (
    parser.content.textContent?.replace(/\s+/g, " ").trim().toLowerCase() ?? ""
  );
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
