/* ==========================================================================
   NAI Studio — Frontend Application Logic (app.js)
   Full Model Capability Sync + Bespoke Glass Select + Live NAI API Integration
   ========================================================================== */

const state = {
  config: {},
  models: {},
  resolutions: [],
  account: {},
  storage: {},
  gallery: [],
  artists: [],
  mixPresets: [],
  snippets: [],
  emotions: [],
  ocCards: [],
  wildcards: [],

  // Current Workbench Recipe State
  currentModel: "nai-diffusion-5-full",
  width: 832,
  height: 1216,
  steps: 28,
  scale: 5.0,
  cfg_rescale: 0.0,
  sampler: "k_euler_ancestral",
  scheduler: "karras",
  seed: 0,
  seedLocked: false,
  ucPreset: "heavy",
  autoQuality: true,
  alphaTransparency: false,
  varietyPlus: false,
  sm: false,
  smDyn: false,
  decrisper: false,
  weightMode: "brackets", // 'brackets' | 'numeric'

  // Action Mode: 'generate' | 'img2img' | 'infill' | 'outpaint'
  action: "generate",
  stageImageB64: "",
  stageImageUrl: "",
  stageItemId: null,
  outpaintDir: "right",

  // Multi-Character State
  useCoords: true,
  characters: [],

  // Vibe & Reference State
  vibes: [],

  // Active Artist Mix applied to Workbench
  activeArtistMix: [],
  // Artist Mixer Tab State
  mixerItems: [
    { tag: "artist:rella", name: "Rella", weight: 0.9 },
    { tag: "artist:ciloranko", name: "Ciloranko", weight: 0.7 },
  ],
  artistCatFilter: "all",
  artistTagFilter: "all",
  artistEditingId: null,
  artistDetailId: null,
  // Gallery pagination & view state (decoupled from Tab 1 workbench history)
  galleryFavOnly: false,
  galleryTotal: 0,
  galleryHasMore: false,
  galleryOffset: 0,
  galleryView: [],
  galleryViewTotal: 0,
  galleryViewOffset: 0,
  galleryViewHasMore: false,
  galleryViewDirty: false,
  galleryDensity: "comfortable",
  selectedGalleryIds: new Set(),
  lastSelectedGalleryId: null,
  galleryDetailId: null,
  // Toolbar Glass Select states + Dual Prompt Mode + LLM Agent
  artistSort: "fav_first",
  artistModalCategory: "私人收藏",
  galleryModelFilter: "",
  gallerySort: "newest",
  promptWorkspaceMode: "classic",
  llmModels: ["qwen4-max", "qwen3.8-max", "deepseek-v4-pro", "kimi-k3.1-pro", "glm-5.3-prime"],
  llmAgentBusy: false,

  // Linter & V2.1/V2.2/V2.3 Interactive State
  promptSide: "pos",
  lastLintResult: null,
  lastUcLintResult: null,
  promptUndoStack: [],
  ucUndoStack: [],
  mutedTags: new Set(),
  mutedUcTags: new Set(),
  canvasTexture: "dots",
  glassBlur: 18,
  activeGenController: null,
  batchCount: 1,
  queuePollTimer: null,
  stageZoom: 1,
  stagePanX: 0,
  stagePanY: 0,
  checkerboard: false,
  inpaintMode: "brush",
  focusInpaint: true,
  inpaintUndoStack: [],
  lightboxIdx: 0,
  inlineMatches: [],
  inlineSelIdx: 0,
  inlineTarget: null,
  preciseRefs: [],
  immersionMode: false,
  pendingOcAvatarB64: "",
  pendingInspectMeta: null,
  pendingInspectB64: "",
  currentWildcardName: "",
  isGenerating: false,
  directorInFlight: false,
  artistPreviewInFlight: new Set(),
  favArtistLocks: new Set(),
  favGalleryLocks: new Set(),
  busyOps: new Set(),
};

async function runLockedOp(key, fn, busyMsg = "") {
  if (state.busyOps.has(key)) {
    if (busyMsg) showToast(busyMsg);
    return null;
  }
  state.busyOps.add(key);
  try {
    return await fn();
  } finally {
    state.busyOps.delete(key);
  }
}

// ================= Toast & Helpers =================
function showToast(msg, duration = 2800) {
  const t = document.getElementById("toast");
  if (!t) return;
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.add("hidden"), duration);
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function uiIcon(name, cls = "") {
  return `<svg class="ui-ic ${cls}" aria-hidden="true"><use href="#ic-${name}"/></svg>`;
}

// ================= Custom Glass Dropdown System (No Native <select>) =================
function toggleGlassSelect(id, force) {
  const trigger = document.getElementById(`${id}-trigger`);
  const menu = document.getElementById(`${id}-menu`);
  if (!trigger || !menu) return;

  const isOpen = !menu.classList.contains("hidden");
  const nextOpen = typeof force === "boolean" ? force : !isOpen;

  // Close all other glass selects first
  document.querySelectorAll(".glass-select-menu").forEach(m => m.classList.add("hidden"));
  document.querySelectorAll(".glass-select-trigger").forEach(b => b.classList.remove("open"));

  if (nextOpen) {
    menu.classList.remove("hidden", "drop-up", "glass-select-menu-end");
    const rect = trigger.getBoundingClientRect();
    if (rect.bottom + 270 > window.innerHeight && rect.top > 240) {
      menu.classList.add("drop-up");
    }
    if (menu.classList.contains("glass-select-menu-auto")) {
      const mRect = menu.getBoundingClientRect();
      if (mRect.right > window.innerWidth - 12) {
        menu.classList.add("glass-select-menu-end");
      }
    }
    trigger.classList.add("open");
  }
}

function renderSimpleGlassSelect(id, options, selectedVal, handlerName) {
  const labelEl = document.getElementById(`${id}-label`);
  const menuEl = document.getElementById(`${id}-menu`);
  const current = options.find(o => String(o.value) === String(selectedVal)) || options[0];
  if (labelEl && current) labelEl.textContent = current.label;
  if (!menuEl) return;
  menuEl.innerHTML = options
    .map(opt => {
      const act = String(opt.value) === String(current?.value) ? "active" : "";
      const safeVal = escapeHtml(String(opt.value));
      return `
        <button type="button" onclick="${handlerName}('${safeVal}')" class="glass-select-option ${act}">
          <span class="truncate">${escapeHtml(opt.label)}</span>
          ${act ? '<span class="text-[11px] font-mono opacity-85 shrink-0">✓</span>' : ""}
        </button>
      `;
    })
    .join("");
}

// Portal Floating Glass Menu (zero overflow clipping, rich subtitle options, replaces all native <select>)
let _floatingGlassTrigger = null;

function closeFloatingGlassMenu() {
  const menu = document.getElementById("floating-glass-select-menu");
  if (menu) menu.classList.add("hidden");
  if (_floatingGlassTrigger) {
    _floatingGlassTrigger.classList.remove("open");
    _floatingGlassTrigger = null;
  }
}

function openFloatingGlassMenu(triggerEl, options, selectedVal, onSelect) {
  if (!triggerEl || !Array.isArray(options) || !options.length) return;
  let menu = document.getElementById("floating-glass-select-menu");
  if (!menu) {
    menu = document.createElement("div");
    menu.id = "floating-glass-select-menu";
    menu.className = "liquid-popover custom-scroll hidden";
    document.body.appendChild(menu);
  }
  const sameTrigger = _floatingGlassTrigger === triggerEl && !menu.classList.contains("hidden");
  document.querySelectorAll(".glass-select-menu").forEach(m => m.classList.add("hidden"));
  document.querySelectorAll(".glass-select-trigger").forEach(b => b.classList.remove("open"));
  closeFloatingGlassMenu();
  if (sameTrigger) return;

  _floatingGlassTrigger = triggerEl;
  triggerEl.classList.add("open");

  menu.innerHTML = options
    .map((opt, idx) => {
      const active = String(opt.value) === String(selectedVal);
      return `<button type="button" data-fgs-idx="${idx}" class="glass-select-option ${active ? "active" : ""}">
        <span class="min-w-0 flex-1">
          <span class="block truncate">${escapeHtml(opt.label)}</span>
          ${opt.sub ? `<span class="fgs-sub truncate">${escapeHtml(opt.sub)}</span>` : ""}
        </span>
        ${active ? '<span class="text-[11px] font-mono opacity-85 shrink-0">✓</span>' : ""}
      </button>`;
    })
    .join("");

  menu.querySelectorAll("[data-fgs-idx]").forEach(btn => {
    btn.addEventListener("click", ev => {
      ev.stopPropagation();
      const chosen = options[Number(btn.getAttribute("data-fgs-idx"))];
      closeFloatingGlassMenu();
      if (chosen && typeof onSelect === "function") onSelect(chosen.value, chosen);
    });
  });

  menu.classList.remove("hidden");
  const rect = triggerEl.getBoundingClientRect();
  const minW = Math.max(rect.width, 176);
  menu.style.minWidth = `${Math.min(minW, 300)}px`;
  menu.style.left = "0px";
  menu.style.top = "0px";
  const mRect = menu.getBoundingClientRect();

  let left = rect.left;
  if (left + mRect.width > window.innerWidth - 12) {
    left = Math.max(12, rect.right - mRect.width);
  }
  let top = rect.bottom + 5;
  if (top + mRect.height > window.innerHeight - 12 && rect.top - mRect.height - 5 > 12) {
    top = rect.top - mRect.height - 5;
  }
  menu.style.left = `${Math.round(left)}px`;
  menu.style.top = `${Math.round(top)}px`;
}

document.addEventListener("click", ev => {
  const menu = document.getElementById("floating-glass-select-menu");
  if (!menu || menu.classList.contains("hidden")) return;
  if (!menu.contains(ev.target) && (!_floatingGlassTrigger || !_floatingGlassTrigger.contains(ev.target))) {
    closeFloatingGlassMenu();
  }
});
document.addEventListener("keydown", ev => {
  if (ev.key === "Escape") closeFloatingGlassMenu();
});
window.addEventListener("resize", closeFloatingGlassMenu);
window.addEventListener("scroll", closeFloatingGlassMenu, true);

document.addEventListener("click", e => {
  if (!e.target.closest("[id$='-select-wrap']")) {
    document.querySelectorAll(".glass-select-menu").forEach(m => m.classList.add("hidden"));
    document.querySelectorAll(".glass-select-trigger").forEach(b => b.classList.remove("open"));
  }
  const bgMenu = document.getElementById("bg-menu");
  if (bgMenu && !bgMenu.classList.contains("hidden")) {
    if (!e.target.closest("#bg-menu") && !e.target.closest("#bg-toggle-btn")) {
      bgMenu.classList.add("hidden");
    }
  }
  const dirMenu = document.getElementById("director-menu");
  if (dirMenu && !dirMenu.classList.contains("hidden")) {
    if (!e.target.closest("#director-menu") && !e.target.closest("[onclick*='toggleDirectorMenu']")) {
      dirMenu.classList.add("hidden");
    }
  }
  [
    ["tag-suggestions-menu", "tag-search-input"],
    ["uc-tag-suggestions-menu", "uc-tag-search-input"],
  ].forEach(([menuId, inputId]) => {
    const tagMenu = document.getElementById(menuId);
    if (tagMenu && !tagMenu.classList.contains("hidden")) {
      if (!e.target.closest(`#${menuId}`) && !e.target.closest(`#${inputId}`)) {
        tagMenu.classList.add("hidden");
      }
    }
  });
});

// ================= Bootstrap & Initialization =================
async function bootstrapApp() {
  try {
    const res = await fetch("/api/bootstrap?fast=1");
    const data = await res.json();
    state.config = data.config || {};
    state.models = data.models || {};
    state.resolutions = data.resolutions || [];
    state.account = data.account || {};
    state.storage = data.storage || {};
    state.gallery = data.gallery || [];
    state.galleryOffset = state.gallery.length;
    state.galleryTotal = Number(data.gallery_total ?? state.gallery.length);
    state.galleryHasMore = state.galleryOffset < state.galleryTotal;
    state.galleryView = [...state.gallery];
    state.galleryViewOffset = state.galleryView.length;
    state.galleryViewTotal = state.galleryTotal;
    state.galleryViewHasMore = state.galleryOffset < state.galleryTotal;
    state.galleryViewDirty = false;
    state.artists = data.artists || [];
    state.mixPresets = data.mix_presets || [];
    state.snippets = data.snippets || [];
    state.emotions = data.emotions || [];
    state.ocCards = data.oc_cards || [];
    state.wildcards = data.wildcards || [];

    state.currentModel = state.config.default_model || "nai-diffusion-5-full";
    state.autoQuality = state.config.auto_quality_tags !== false;

    // Apply saved appearance (theme, presets, texture, glass clarity & blur)
    initAppearanceSettings(state.config);

    renderAccountHeader();
    renderStorageBadges();
    renderResolutionButtons();
    renderSnippetsBar();
    populateDirectorEmotions();
    selectModel(state.currentModel, false);

    renderWorkbenchHistory();
    initToolbarGlassSelects();
    renderArtistCatPills();
    renderArtistsGrid();
    renderMixer();
    renderMixPresets();
    renderFullGallery(false);
    populateSettingsForm();
    renderOcCardsList();
    setPromptWorkspaceMode(state.config.prompt_workspace_mode || "classic", false);

    // Load latest gallery image onto stage if available
    if (state.gallery.length > 0) {
      setStageFromGalleryItem(state.gallery[0], false);
    } else {
      updateStageActionButtons();
    }

    setupPromptListeners();
    setupInpaintCanvas();
    setupStageInteraction();
    setupInlineAutocomplete();
    setupGlobalHotkeys();
    setupFastTooltips();
    setupModalBackdropClose();
    initWorkspacePanels();
    switchInspectorTab("prompts");
    updateLeftRefsBadge();
    renderTagPillsBar("pos");
    renderTagPillsBar("uc");
    window.initStudioAgentWindow?.(data);
    if (data.queue?.running) {
      startQueuePolling();
    }
    switchTab("workbench");
    document.fonts?.ready?.then(() => updateActiveTabIndicator());
    refreshAccountStatus(false);
  } catch (err) {
    console.error("Bootstrap error:", err);
    showToast("初始化加载失败，请检查后端服务是否正常运行");
  }
}

// ================= Workspace Sidebars: Collapse & Drag Resize =================
const WORKSPACE_LAYOUT_KEY = "nai_studio_workspace_layout_v1";

function loadWorkspaceLayout() {
  try {
    return JSON.parse(localStorage.getItem(WORKSPACE_LAYOUT_KEY) || "{}");
  } catch (e) {
    return {};
  }
}

function saveWorkspaceLayout(patch) {
  const cur = loadWorkspaceLayout();
  try {
    localStorage.setItem(WORKSPACE_LAYOUT_KEY, JSON.stringify({ ...cur, ...patch }));
  } catch (e) {}
}

function setElementTooltip(el, text) {
  if (!el) return;
  if (el.hasAttribute("data-tip") || !el.hasAttribute("title")) {
    el.dataset.tip = text || "";
    el.removeAttribute("title");
  } else {
    el.title = text || "";
  }
}

function updatePanelToggleBtn(btn, collapsed, label) {
  if (!btn) return;
  btn.classList.toggle("is-panel-collapsed", collapsed);
  btn.setAttribute("aria-pressed", String(!collapsed));
  const shortcut = btn.id === "toggle-left-panel-btn" ? "[" : "]";
  setElementTooltip(btn, `${collapsed ? "展开" : "收起"}${label} (快捷键 ${shortcut})`);
}

function syncCollapsedGenerateVisibility() {
  const leftCollapsed = document.getElementById("left-panel")?.classList.contains("is-collapsed");
  const showQuickGen = Boolean(leftCollapsed || state.immersionMode);
  document.getElementById("collapsed-generate-btn")?.classList.toggle("hidden", !showQuickGen);
}

function toggleLeftPanel(force) {
  const panel = document.getElementById("left-panel");
  const resizer = document.getElementById("left-resizer");
  const btn = document.getElementById("toggle-left-panel-btn");
  if (!panel) return;
  if (state.immersionMode && force !== false) {
    toggleImmersionMode(false);
    panel.classList.remove("is-collapsed");
    resizer?.classList.remove("is-resizer-hidden");
    updatePanelToggleBtn(btn, false, "左侧参数栏");
    saveWorkspaceLayout({ leftCollapsed: false });
    syncCollapsedGenerateVisibility();
    return;
  }
  const nextCollapsed = typeof force === "boolean" ? !force : !panel.classList.contains("is-collapsed");
  panel.classList.toggle("is-collapsed", nextCollapsed);
  resizer?.classList.toggle("is-resizer-hidden", nextCollapsed);
  updatePanelToggleBtn(btn, nextCollapsed, "左侧参数栏");
  saveWorkspaceLayout({ leftCollapsed: nextCollapsed });
  syncCollapsedGenerateVisibility();
}

function toggleRightPanel(force) {
  const panel = document.getElementById("right-panel");
  const resizer = document.getElementById("right-resizer");
  const btn = document.getElementById("toggle-right-panel-btn");
  if (!panel) return;
  if (state.immersionMode && force !== false) {
    toggleImmersionMode(false);
    panel.classList.remove("is-collapsed");
    resizer?.classList.remove("is-resizer-hidden");
    updatePanelToggleBtn(btn, false, "右侧历史栏");
    saveWorkspaceLayout({ rightCollapsed: false });
    return;
  }
  const nextCollapsed = typeof force === "boolean" ? !force : !panel.classList.contains("is-collapsed");
  panel.classList.toggle("is-collapsed", nextCollapsed);
  resizer?.classList.toggle("is-resizer-hidden", nextCollapsed);
  updatePanelToggleBtn(btn, nextCollapsed, "右侧历史栏");
  saveWorkspaceLayout({ rightCollapsed: nextCollapsed });
}

function initWorkspacePanels() {
  const saved = loadWorkspaceLayout();
  const rootStyle = document.documentElement.style;
  if (saved.leftWidth) rootStyle.setProperty("--left-panel-w", `${Math.max(320, Math.min(520, Number(saved.leftWidth)))}px`);
  if (saved.rightWidth) rootStyle.setProperty("--right-panel-w", `${Math.max(210, Math.min(360, Number(saved.rightWidth)))}px`);
  if (saved.leftCollapsed) toggleLeftPanel(false);
  if (saved.rightCollapsed) toggleRightPanel(false);

  const bindResizer = (resizerId, side) => {
    const resizer = document.getElementById(resizerId);
    const panel = document.getElementById(side === "left" ? "left-panel" : "right-panel");
    if (!resizer || !panel) return;
    resizer.addEventListener("pointerdown", e => {
      e.preventDefault();
      const startX = e.clientX;
      const startW = panel.getBoundingClientRect().width;
      resizer.classList.add("is-dragging");
      panel.style.transition = "none";

      const onMove = mv => {
        const dx = mv.clientX - startX;
        const raw = side === "left" ? startW + dx : startW - dx;
        const minW = side === "left" ? 320 : 210;
        const maxW = side === "left" ? 520 : 360;
        const nextW = Math.round(Math.max(minW, Math.min(maxW, raw)));
        rootStyle.setProperty(side === "left" ? "--left-panel-w" : "--right-panel-w", `${nextW}px`);
      };
      const onUp = () => {
        resizer.classList.remove("is-dragging");
        panel.style.transition = "";
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        const finalW = Math.round(panel.getBoundingClientRect().width);
        saveWorkspaceLayout(side === "left" ? { leftWidth: finalW } : { rightWidth: finalW });
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    });
  };

  bindResizer("left-resizer", "left");
  bindResizer("right-resizer", "right");
}

// ================= Left Inspector Tabs & Reference Counter =================
function switchInspectorTab(tab) {
  ["prompts", "sampling", "refs"].forEach(id => {
    document.getElementById(`inspector-pane-${id}`)?.classList.toggle("hidden", id !== tab);
  });
  document.querySelectorAll(".inspector-tab-btn").forEach(btn => {
    const act = btn.dataset.inspector === tab;
    btn.className = act
      ? "inspector-tab-btn py-1 rounded-[6px] font-medium seg-pill-active transition-all"
      : "inspector-tab-btn py-1 rounded-[6px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-all";
  });
}

function switchPromptSide(side) {
  state.promptSide = side === "uc" ? "uc" : "pos";
  ["pos", "uc"].forEach(id => {
    document.getElementById(`prompt-side-${id}`)?.classList.toggle("hidden", id !== state.promptSide);
  });
  document.querySelectorAll(".prompt-side-btn").forEach(btn => {
    const act = btn.dataset.promptSide === state.promptSide;
    btn.className = act
      ? "prompt-side-btn px-2.5 py-1 rounded-[5px] font-medium seg-pill-active transition-all inline-flex items-center gap-1 whitespace-nowrap"
      : "prompt-side-btn px-2.5 py-1 rounded-[5px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-all inline-flex items-center gap-1 whitespace-nowrap";
  });
  document.getElementById("inline-autocomplete-menu")?.classList.add("hidden");
  document.getElementById("lint-drawer")?.classList.add("hidden");
  updateLintDrawerForSide(state.promptSide);
  if (state.promptSide === "pos") {
    document.getElementById("prompt-input")?.focus();
  } else {
    document.getElementById("uc-input")?.focus();
  }
}

function updateLeftRefsBadge() {
  const badge = document.getElementById("left-refs-badge");
  if (!badge) return;
  const spec = state.models[state.currentModel];
  const charCount = spec?.supports_multi_char ? state.characters.length : 0;
  const vibeCount = spec?.supports_vibe ? state.vibes.length : 0;
  const prefCount = spec?.supports_precise_ref ? state.preciseRefs.length : 0;
  const total = charCount + vibeCount + prefCount;
  badge.textContent = total > 0 ? `(${total})` : "";
  badge.classList.toggle("hidden", total === 0);
}

// ================= Tab Navigation =================
function updateActiveTabIndicator(tabOverride = null) {
  const tab =
    tabOverride ||
    ["workbench", "artists", "gallery", "settings"].find(
      id => !document.getElementById(`view-${id}`)?.classList.contains("hidden")
    ) ||
    "workbench";
  const indicator = document.getElementById("tab-indicator");
  const activeBtn = document.querySelector(`.tab-btn[data-tab="${tab}"]`);
  document.querySelectorAll(".tab-btn").forEach(btn => {
    const isAct = btn.dataset.tab === tab;
    btn.style.color = isAct ? "var(--text-primary)" : "var(--text-muted)";
    btn.style.fontWeight = isAct ? "600" : "500";
  });
  if (activeBtn && indicator) {
    indicator.style.width = `${activeBtn.offsetWidth}px`;
    indicator.style.transform = `translateX(${activeBtn.offsetLeft}px)`;
  }
}

function switchTab(tab) {
  ["workbench", "artists", "gallery", "settings"].forEach(id => {
    const el = document.getElementById(`view-${id}`);
    if (el) el.classList.toggle("hidden", id !== tab);
  });
  const isWorkbench = tab === "workbench";
  document.getElementById("topbar-left-toggle-wrap")?.classList.toggle("hidden", !isWorkbench);
  document.getElementById("topbar-right-toggle-wrap")?.classList.toggle("hidden", !isWorkbench);

  updateActiveTabIndicator(tab);
  if (tab === "gallery") renderFullGallery(state.galleryViewDirty || state.galleryView.length === 0);
  if (tab === "artists") {
    renderArtistCatPills();
    renderArtistsGrid();
    renderMixer();
  }
}

window.addEventListener("resize", () => {
  const activeTab = ["workbench", "artists", "gallery", "settings"].find(
    id => !document.getElementById(`view-${id}`).classList.contains("hidden")
  );
  if (activeTab) updateActiveTabIndicator(activeTab);
});

// ================= Account, Storage & Opus Guard =================
function renderAccountHeader() {
  const acc = state.account || {};
  const tierEl = document.getElementById("account-tier-badge");
  const v5El = document.getElementById("v5-quota-badge");
  const anlasEl = document.getElementById("anlas-display");
  const connPill = document.getElementById("settings-conn-pill");

  const topbarAccBtn = document.getElementById("topbar-account-btn");
  if (acc.connected) {
    const anlasTotal = Number(acc.anlas ?? 0);
    const fixedA = Number(acc.fixed_anlas ?? 0);
    const paidA = Number(acc.purchased_anlas ?? 0);
    const rem = acc.v5_remaining_percent ?? 100;
    if (tierEl) tierEl.textContent = acc.is_opus ? "Opus" : acc.tier_name;
    if (v5El) v5El.textContent = `V5 ${rem}%`;
    if (anlasEl) anlasEl.textContent = anlasTotal.toLocaleString();
    if (topbarAccBtn) {
      topbarAccBtn.title = `${acc.is_opus ? "Opus" : acc.tier_name} · 剩余 ${anlasTotal.toLocaleString()} Anlas（月度 ${fixedA.toLocaleString()} + 付费 ${paidA.toLocaleString()}）· V5 周配额 ${rem}%（点击同步）`;
    }
    if (connPill) {
      connPill.textContent = `已连接 ${acc.is_opus ? "Opus" : acc.tier_name} · ${anlasTotal.toLocaleString()} Anlas`;
      connPill.className = "px-2.5 py-0.5 rounded-[6px] ui-badge text-[var(--status-success)] text-[12px] font-mono";
    }
  } else {
    if (tierEl) tierEl.textContent = "未连接";
    if (v5El) v5El.textContent = "V5 —";
    if (anlasEl) anlasEl.textContent = "—";
    if (topbarAccBtn) topbarAccBtn.title = "未连接到 NovelAI（点击重试或在设置中检查 API Token）";
    if (connPill) {
      connPill.textContent = "连接异常";
      connPill.className = "px-2.5 py-0.5 rounded-[6px] ui-badge text-[var(--status-danger)] text-[12px] font-mono";
    }
  }

  // Opus Guard Pill
  const guardOn = state.config.opus_free_guard !== false;
  const pill = document.getElementById("opus-guard-pill");
  const label = document.getElementById("opus-guard-label");
  const sw = document.getElementById("settings-opus-switch");
  if (pill && label) {
    pill.querySelector("svg")?.setAttribute("class", `ui-ic ${guardOn ? "text-[var(--status-success)]" : "text-[var(--status-warning)]"}`);
    pill.querySelector("use")?.setAttribute("href", guardOn ? "#ic-shield" : "#ic-alert");
    label.textContent = guardOn ? "Opus 保护: 开" : "Opus 保护: 关";
  }
  if (sw) sw.classList.toggle("on", guardOn);
}

async function refreshAccountStatus(toast = false) {
  try {
    const res = await fetch("/api/account");
    state.account = await res.json();
    renderAccountHeader();
    if (toast) showToast("已同步 NovelAI 官方订阅与 V5 算力状态");
  } catch (e) {
    if (toast) showToast("刷新账号状态失败");
  }
}

async function toggleOpusGuard() {
  const next = state.config.opus_free_guard === false;
  state.config.opus_free_guard = next;
  if (next && state.steps > 28) {
    state.steps = 28;
    document.getElementById("steps-val").textContent = "28";
  }
  if (next && state.width * state.height > 1048576) {
    state.width = 832;
    state.height = 1216;
    renderResolutionButtons();
  }
  renderAccountHeader();
  updateCostEstimate();
  await fetch("/api/config", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ opus_free_guard: next }),
  });
  showToast(next ? "已开启 Opus 0点数免费保护锁（自动拦截付费参数）" : "已关闭 Opus 免费保护锁");
}

function renderStorageBadges() {
  const st = state.storage || {};
  const navCnt = document.getElementById("nav-gallery-count");
  if (navCnt) navCnt.textContent = String(state.galleryTotal || state.gallery.length);
  updateActiveTabIndicator();
  const badge = document.getElementById("gallery-storage-badge");
  if (badge) {
    badge.textContent = `存储于 ${st.output_dir || "D:\\NAI-Studio\\outputs"} (${st.total_size_mb || 0} MB) · C盘占用 0 Bytes`;
  }
  const det = document.getElementById("settings-storage-detail");
  if (det) {
    det.textContent = `当前位于 ${st.drive || "D:"} 盘 · 图库共 ${st.gallery_png_count || 0} 张原图 + ${st.artist_card_count || 0} 张画师卡 · C盘占用 0 Bytes`;
  }
}

// ================= Model Selection & Strict Capability Synchronization =================
function renderModelSelectMenu() {
  const menu = document.getElementById("model-select-menu");
  if (!menu) return;
  menu.innerHTML = Object.values(state.models)
    .map(m => {
      const active = m.id === state.currentModel ? "active" : "";
      return `
        <button type="button" onclick="selectModel('${m.id}')" class="glass-select-option !flex-col !items-stretch !gap-1.5 ${active}">
          <div class="flex items-center justify-between gap-2 w-full">
            <div class="flex items-center gap-2 min-w-0">
              <span class="px-1.5 py-0.5 rounded-[5px] bg-[var(--accent-primary-tint)] text-[var(--accent-primary)] text-[11px] font-mono font-semibold shrink-0">${m.short_name}</span>
              <span class="font-semibold text-[13px] truncate">${escapeHtml(m.name)}</span>
            </div>
            <span class="text-[10.5px] px-1.5 py-0.5 rounded-[4px] ui-badge shrink-0 font-mono text-[var(--status-success)]">${escapeHtml(m.badge)}</span>
          </div>
          <div class="text-[11.5px] text-[var(--text-muted)] leading-snug line-clamp-2 w-full">${escapeHtml(m.description)}</div>
        </button>
      `;
    })
    .join("");
}

function selectModel(modelId, notify = true) {
  const spec = state.models[modelId] || Object.values(state.models)[0];
  if (!spec) return;
  state.currentModel = spec.id;

  // Update Model Select Trigger UI
  document.getElementById("model-select-family-pill").textContent = spec.short_name;
  document.getElementById("model-select-label").textContent = spec.name;
  document.getElementById("model-select-badge").textContent = spec.badge;
  document.getElementById("model-opus-tag").textContent = spec.opus_note;
  toggleGlassSelect("model-select", false);
  renderModelSelectMenu();

  // 1. Render Model Capability Sync Badges
  const capEl = document.getElementById("model-cap-badges");
  const badges = [];
  if (spec.supports_multi_char) {
    badges.push(`<span class="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] ui-badge text-[var(--text-secondary)]">${uiIcon("check", "ui-ic-sm text-[var(--status-success)]")}多角色站位 (${spec.max_characters}人)</span>`);
  } else {
    badges.push(`<span class="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] ui-badge text-[var(--text-muted)]">无多角色分区</span>`);
  }
  if (spec.supports_alpha_transparency) {
    badges.push(`<span class="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] ui-badge text-[var(--text-secondary)]">${uiIcon("check", "ui-ic-sm text-[var(--status-success)]")}原生透明底</span>`);
  }
  if (spec.supports_vibe) {
    badges.push(
      `<span class="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] ui-badge text-[var(--text-secondary)]">${uiIcon("check", "ui-ic-sm text-[var(--status-success)]")}Vibe 参考${spec.vibe_raw_image_free ? " (原图免费)" : ""}</span>`
    );
  } else if (!spec.supports_precise_ref) {
    badges.push(`<span class="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] ui-badge text-[var(--text-muted)]">${escapeHtml(spec.short_name)} 暂不支持 Vibe/Precise</span>`);
  } else {
    badges.push(`<span class="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] ui-badge text-[var(--text-muted)]">暂不支持 Vibe</span>`);
  }
  if (spec.supports_precise_ref) {
    const pLabel = spec.precise_ref_supports_outfit ? "Precise 精准参考 (含服装)" : "Precise 精准参考";
    badges.push(`<span class="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] ui-badge text-[var(--text-secondary)]">${uiIcon("check", "ui-ic-sm text-[var(--status-success)]")}${pLabel}</span>`);
  }
  if (spec.supports_smea) {
    badges.push(`<span class="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] ui-badge text-[var(--text-secondary)]">${uiIcon("check", "ui-ic-sm text-[var(--status-success)]")}SMEA/DYN</span>`);
  }
  capEl.innerHTML = badges.join("");

  // 1b. Sync V5 Effort Toggle (High vs Medium 14-step) & Locked Steps
  const effortBar = document.getElementById("v5-effort-bar");
  if (effortBar) {
    effortBar.classList.toggle("hidden", !spec.supports_effort_toggle);
    const hiBtn = document.getElementById("effort-btn-high");
    const mdBtn = document.getElementById("effort-btn-medium");
    const isMed = spec.effort_level === "medium";
    if (hiBtn) hiBtn.className = `spring-btn px-2 py-0.5 rounded-[4px] transition-colors ${!isMed ? "ui-btn-accent font-semibold" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"}`;
    if (mdBtn) mdBtn.className = `spring-btn px-2 py-0.5 rounded-[4px] transition-colors ${isMed ? "ui-btn-accent font-semibold" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"}`;
  }
  const stepsSlider = document.getElementById("steps-slider");
  const stepsValEl = document.getElementById("steps-val");
  if (spec.locked_steps) {
    state.steps = Number(spec.locked_steps);
    if (stepsSlider) { stepsSlider.value = String(state.steps); stepsSlider.disabled = true; }
    if (stepsValEl) stepsValEl.textContent = `${state.steps} (锁定)`;
  } else {
    if (stepsSlider) stepsSlider.disabled = false;
    if (state.steps === 14 && spec.default_steps && spec.default_steps !== 14) {
      state.steps = Number(spec.default_steps);
      if (stepsSlider) stepsSlider.value = String(state.steps);
    }
    if (stepsValEl) stepsValEl.textContent = String(state.steps);
  }

  // 2. Sync V5 Exclusive Alpha Transparency Bar
  const alphaBar = document.getElementById("v5-alpha-bar");
  if (alphaBar) {
    alphaBar.classList.toggle("hidden", !spec.supports_alpha_transparency);
    if (!spec.supports_alpha_transparency) {
      state.alphaTransparency = false;
      document.getElementById("alpha-switch")?.classList.remove("on");
    }
  }

  // 3. Sync Weight Mode ({} vs ::)
  const wmBtn = document.getElementById("weight-mode-btn");
  if (!spec.supports_numeric_weight) {
    state.weightMode = "brackets";
    if (wmBtn) {
      wmBtn.textContent = "语法: {} (V3锁定)";
      wmBtn.classList.add("opacity-75");
    }
  } else if (wmBtn) {
    wmBtn.textContent = state.weightMode === "numeric" ? "语法: 1.1::" : "语法: {}";
    wmBtn.classList.remove("opacity-75");
  }

  // 4. Sync Multi-Character Section (V4/V4.5/V5 vs V3)
  const v3CharNotice = document.getElementById("multi-char-v3-notice");
  const charSlotsList = document.getElementById("char-slots-list");
  const charActions = document.getElementById("multi-char-actions");
  if (spec.supports_multi_char) {
    v3CharNotice?.classList.add("hidden");
    charSlotsList?.classList.remove("hidden");
    charActions?.classList.remove("hidden");
    renderCharacterSlots();
  } else {
    v3CharNotice?.classList.remove("hidden");
    charSlotsList?.classList.add("hidden");
    charActions?.classList.add("hidden");
  }

  // 5. Sync Vibe Transfer & Precise Reference Section
  const refCapPill = document.getElementById("ref-cap-pill");
  const v5UnsupBox = document.getElementById("ref-v5-unsupported-box");
  const vibeSupBox = document.getElementById("ref-vibe-supported-box");
  const vibeInnerBox = document.getElementById("ref-vibe-inner-box");
  const precSupBox = document.getElementById("ref-precise-supported-box");
  const precBadge = document.getElementById("precise-ref-badge");
  const vibeCostHint = document.getElementById("vibe-cost-hint");
  const vibeUploadLabel = document.getElementById("vibe-upload-label");

  if (!spec.supports_vibe && !spec.supports_precise_ref) {
    if (refCapPill) {
      refCapPill.textContent = `${spec.short_name} 暂不支持参考图`;
      refCapPill.className = "text-[12px] px-2 py-1 rounded-[6px] ui-badge text-[var(--status-warning)]";
    }
    v5UnsupBox?.classList.remove("hidden");
    vibeSupBox?.classList.add("hidden");
  } else {
    v5UnsupBox?.classList.add("hidden");
    vibeSupBox?.classList.remove("hidden");
    vibeInnerBox?.classList.toggle("hidden", !spec.supports_vibe);
    precSupBox?.classList.toggle("hidden", !spec.supports_precise_ref);
    if (precBadge) {
      precBadge.textContent = spec.precise_ref_supports_outfit ? "V5 · 5 Anlas · 含服装参考" : "V4.5 · 5 Anlas";
    }
    if (!spec.supports_vibe && spec.supports_precise_ref) {
      if (refCapPill) {
        refCapPill.textContent = "支持 V5 Precise 精准参考 (含服装)";
        refCapPill.className = "text-[12px] px-2 py-1 rounded-[6px] ui-badge text-[var(--text-primary)]";
      }
    } else if (spec.vibe_raw_image_free) {
      if (refCapPill) {
        refCapPill.textContent = "V3 原图 Vibe 0点数免费";
        refCapPill.className = "text-[12px] px-2 py-1 rounded-[6px] ui-badge text-[var(--status-success)]";
      }
      if (vibeCostHint) vibeCostHint.textContent = "上传任意 PNG/JPG 均 0 Anlas 免费";
      if (vibeUploadLabel) vibeUploadLabel.textContent = "上传参考图 PNG/JPG (V3 0点数免费)";
    } else {
      if (refCapPill) {
        refCapPill.textContent = spec.supports_precise_ref ? "支持 Vibe + Precise 参考" : "支持 Vibe 风格参考";
        refCapPill.className = "text-[12px] px-2 py-1 rounded-[6px] ui-badge text-[var(--text-primary)]";
      }
      if (vibeCostHint) vibeCostHint.textContent = "导入 .naiv4vibe 0点数免费 (原图编码需 2 Anlas)";
      if (vibeUploadLabel) vibeUploadLabel.textContent = "导入 .naiv4vibe (0点数) 或参考图";
    }
    renderPreciseRefList();
  }

  // 6. Sync UC Presets Dropdown, Sampler Dropdown, Scheduler Dropdown
  renderUcSelectMenu(spec);
  renderSamplerSelectMenu(spec);
  renderSchedulerSelectMenu(spec);

  // 7. Sync Variety+ vs SMEA/DYN/Decrisper Toggles
  document.getElementById("v45-extra-toggles")?.classList.toggle("hidden", !spec.supports_variety_plus);
  document.getElementById("v3-smea-toggles")?.classList.toggle("hidden", !spec.supports_smea);

  // 8. Re-lint Prompt & UC for the selected model & update stage info + cost estimate
  runPromptLinter("pos");
  runPromptLinter("uc");
  renderActiveArtistMixBar();
  updateStageInfoPill();
  updateCostEstimate();
  updateLeftRefsBadge();

  if (notify) {
    showToast(`已切换模型：${spec.name}（界面功能已按模型能力自动同步）`);
  }
}

// ================= UC Preset, Sampler & Scheduler Custom Glass Selects =================
function renderUcSelectMenu(spec) {
  const presets = spec.uc_presets || {};
  if (!presets[state.ucPreset]) state.ucPreset = "heavy";
  const currentObj = presets[state.ucPreset] || Object.values(presets)[0];
  document.getElementById("uc-select-label").textContent = currentObj ? currentObj.label : "强力预设";

  const menu = document.getElementById("uc-select-menu");
  if (!menu) return;
  menu.innerHTML = Object.entries(presets)
    .map(([key, obj]) => {
      const act = key === state.ucPreset ? "active" : "";
      return `
        <button type="button" onclick="selectUcPreset('${key}')" class="glass-select-option ${act}">
          <span>${escapeHtml(obj.label)}</span>
        </button>
      `;
    })
    .join("");
}

function selectUcPreset(key) {
  const spec = state.models[state.currentModel];
  if (!spec || !spec.uc_presets[key]) return;
  state.ucPreset = key;
  document.getElementById("uc-select-label").textContent = spec.uc_presets[key].label;
  document.getElementById("uc-input").value = spec.uc_presets[key].tags;
  toggleGlassSelect("uc-select", false);
  renderUcSelectMenu(spec);
  syncPromptImmediateVisuals("uc");
  runPromptLinter("uc");
  if (state.promptWorkspaceMode === "structured") syncClassicToStructured();
}

function clearUcPrompt() {
  const ta = document.getElementById("uc-input");
  if (!ta) return;
  state.ucUndoStack.push(ta.value);
  ta.value = "";
  syncPromptImmediateVisuals("uc");
  runPromptLinter("uc");
  if (state.promptWorkspaceMode === "structured") syncClassicToStructured();
}

function renderSamplerSelectMenu(spec) {
  const samplers = spec.samplers || [];
  if (!samplers.some(s => s.id === state.sampler)) {
    state.sampler = spec.default_sampler || "k_euler_ancestral";
  }
  const cur = samplers.find(s => s.id === state.sampler) || samplers[0];
  if (cur) document.getElementById("sampler-select-label").textContent = cur.label.split(" ")[0];

  const menu = document.getElementById("sampler-select-menu");
  if (!menu) return;
  menu.innerHTML = samplers
    .map(s => {
      const act = s.id === state.sampler ? "active" : "";
      return `
        <button type="button" onclick="selectSampler('${s.id}')" class="glass-select-option ${act}">
          <span>${escapeHtml(s.label)}</span>
        </button>
      `;
    })
    .join("");
}

function selectSampler(samplerId) {
  state.sampler = samplerId;
  const spec = state.models[state.currentModel];
  toggleGlassSelect("sampler-select", false);
  if (spec) renderSamplerSelectMenu(spec);
}

function renderSchedulerSelectMenu(spec) {
  const scheds = spec.schedulers || [];
  if (!scheds.some(s => s.id === state.scheduler)) {
    state.scheduler = spec.default_scheduler || "karras";
  }
  const cur = scheds.find(s => s.id === state.scheduler) || scheds[0];
  if (cur) document.getElementById("scheduler-select-label").textContent = cur.label;

  const menu = document.getElementById("scheduler-select-menu");
  if (!menu) return;
  menu.innerHTML = scheds
    .map(s => {
      const act = s.id === state.scheduler ? "active" : "";
      return `
        <button type="button" onclick="selectScheduler('${s.id}')" class="glass-select-option ${act}">
          <span>${escapeHtml(s.label)}</span>
        </button>
      `;
    })
    .join("");
}

function selectScheduler(schedId) {
  state.scheduler = schedId;
  const spec = state.models[state.currentModel];
  toggleGlassSelect("scheduler-select", false);
  if (spec) renderSchedulerSelectMenu(spec);
}

// ================= Resolution Buttons & Steppers =================
function renderResolutionButtons() {
  const wrap = document.getElementById("resolution-buttons");
  if (!wrap) return;
  wrap.innerHTML = state.resolutions
    .slice(0, 5)
    .map(r => {
      const isAct = r.width === state.width && r.height === state.height;
      const cls = isAct
        ? "is-active"
        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]";
      return `
        <button type="button" onclick="selectResolution(${r.width}, ${r.height})" class="spring-btn py-1.5 px-1 rounded-[6px] ui-btn text-center ${cls}">
          <div class="text-[12px] leading-tight">${escapeHtml(r.label)}</div>
          <div class="text-[11px] font-mono opacity-75">${r.sub}</div>
        </button>
      `;
    })
    .join("");
}

function selectResolution(w, h) {
  state.width = w;
  state.height = h;
  renderResolutionButtons();
  updateStageInfoPill();
  updateCostEstimate();
}

function stepParam(key, delta) {
  if (key === "steps") {
    let next = state.steps + delta;
    if (state.config.opus_free_guard !== false && next > 28) {
      next = 28;
      showToast("Opus 0点数免费保护已锁定最高 28 步");
    }
    state.steps = Math.max(1, Math.min(50, next));
    document.getElementById("steps-val").textContent = String(state.steps);
  } else if (key === "scale") {
    state.scale = Math.max(1.0, Math.min(10.0, Math.round((state.scale + delta) * 10) / 10));
    document.getElementById("scale-val").textContent = state.scale.toFixed(1);
  } else if (key === "cfg_rescale") {
    state.cfg_rescale = Math.max(0.0, Math.min(1.0, Math.round((state.cfg_rescale + delta) * 100) / 100));
    document.getElementById("rescale-val").textContent = state.cfg_rescale.toFixed(2);
  }
  updateStageInfoPill();
  updateCostEstimate();
}

function applyQuickSamplingPreset(presetKey) {
  const presets = {
    standard: { sampler: "k_euler_ancestral", scheduler: "karras", steps: 28, scale: 5.0, cfg_rescale: 0.0, label: "标准平衡 (Euler A · 28步 · CFG 5.0)" },
    detail: { sampler: "k_dpmpp_2s_ancestral", scheduler: "karras", steps: 28, scale: 5.5, cfg_rescale: 0.15, label: "细腻笔触 (DPM++ 2S · CFG 5.5 · Rescale 0.15)" },
    soft: { sampler: "k_euler_ancestral", scheduler: "karras", steps: 28, scale: 4.5, cfg_rescale: 0.2, label: "清透水彩 (Euler A · CFG 4.5 · Rescale 0.20)" },
  };
  const p = presets[presetKey] || presets.standard;
  state.steps = p.steps;
  state.scale = p.scale;
  state.cfg_rescale = p.cfg_rescale;
  document.getElementById("steps-val").textContent = String(state.steps);
  document.getElementById("scale-val").textContent = state.scale.toFixed(1);
  document.getElementById("rescale-val").textContent = state.cfg_rescale.toFixed(2);
  selectSampler(p.sampler);
  selectScheduler(p.scheduler);
  updateStageInfoPill();
  updateCostEstimate();
  showToast(`已应用采样预设：${p.label}`);
}

function updateSeedLockBtn() {
  const btn = document.getElementById("lock-seed-btn");
  if (!btn) return;
  btn.innerHTML = `${uiIcon(state.seedLocked ? "lock" : "unlock")}<span>${state.seedLocked ? "锁定" : "未锁"}</span>`;
  btn.classList.toggle("is-active", state.seedLocked);
}

function randomizeSeed() {
  state.seed = 0;
  state.seedLocked = false;
  document.getElementById("seed-input").value = "0";
  updateSeedLockBtn();
}

function toggleSeedLock() {
  state.seedLocked = !state.seedLocked;
  updateSeedLockBtn();
}

function toggleAlphaTransparency() {
  state.alphaTransparency = !state.alphaTransparency;
  document.getElementById("alpha-switch")?.classList.toggle("on", state.alphaTransparency);
  showToast(state.alphaTransparency ? "已开启 V5 原生透明底 (Alpha Transparency)" : "已关闭 V5 原生透明底");
}

function toggleAutoQuality() {
  state.autoQuality = !state.autoQuality;
  document.getElementById("quality-switch")?.classList.toggle("on", state.autoQuality);
}

function toggleVarietyPlus() {
  state.varietyPlus = !state.varietyPlus;
  document.getElementById("variety-switch")?.classList.toggle("on", state.varietyPlus);
}

function toggleSmea() {
  state.sm = !state.sm;
  if (!state.sm) state.smDyn = false;
  document.getElementById("smea-switch")?.classList.toggle("on", state.sm);
  document.getElementById("smea-dyn-switch")?.classList.toggle("on", state.smDyn);
}

function toggleSmeaDyn() {
  state.smDyn = !state.smDyn;
  if (state.smDyn) state.sm = true;
  document.getElementById("smea-switch")?.classList.toggle("on", state.sm);
  document.getElementById("smea-dyn-switch")?.classList.toggle("on", state.smDyn);
}

function toggleDecrisper() {
  state.decrisper = !state.decrisper;
  document.getElementById("decrisper-switch")?.classList.toggle("on", state.decrisper);
}

function updateStageInfoPill() {
  const spec = state.models[state.currentModel];
  const shortName = spec ? spec.short_name : "V5 Full";
  const el = document.getElementById("stage-info-pill");
  if (el) el.textContent = `${shortName} · ${state.width}×${state.height} · ${state.steps}步`;
}

let _costTimer = null;
let _costController = null;

function computeInstantCostBadge() {
  const spec = state.models[state.currentModel] || {};
  const pixels = Number(state.width || 832) * Number(state.height || 1216);
  const steps = Number(state.steps || 28);
  const hasRawVibe = state.vibes.some(v => Boolean(v.raw_image) && !v.encoding);
  const hasPreciseRef = Boolean(spec.supports_precise_ref && state.preciseRefs.length > 0);
  const isOpus = true;
  const baseOpusFree = isOpus && pixels <= 1048576 && steps <= 28;

  let extraAnlas = 0;
  if (hasPreciseRef) extraAnlas += 5;
  if (hasRawVibe && spec.supports_vibe && !spec.vibe_raw_image_free) extraAnlas += 2;
  if ((spec.family === "v4" || spec.family === "v4_5") && state.vibes.length > 4) {
    extraAnlas += (state.vibes.length - 4) * 2;
  }

  if (baseOpusFree && extraAnlas === 0) {
    return {
      is_opus_free: true,
      badge: spec.uses_v5_quota ? "0 Anlas · V5免费" : "0 Anlas · 无限免费",
    };
  }
  const baseCost = baseOpusFree ? 0 : Math.max(5, Math.round((pixels / 1048576) * (steps / 28) * 16));
  return {
    is_opus_free: false,
    badge: `预计消耗 ${baseCost + extraAnlas} Anlas`,
  };
}

function renderCostBadge(est) {
  const badge = document.getElementById("cost-estimate-badge");
  if (!badge || !est) return;
  badge.textContent = est.badge;
  badge.className = est.is_opus_free
    ? "hidden sm:inline-block text-[12px] px-2 py-1 rounded-[6px] ui-badge text-[var(--status-success)] font-mono whitespace-nowrap"
    : "hidden sm:inline-block text-[12px] px-2 py-1 rounded-[6px] ui-badge text-[var(--status-warning)] font-mono whitespace-nowrap";
}

function updateCostEstimate() {
  renderCostBadge(computeInstantCostBadge());
  const hasRawVibe = state.vibes.some(v => Boolean(v.raw_image) && !v.encoding);
  const spec = state.models[state.currentModel];
  const hasPreciseRef = Boolean(spec?.supports_precise_ref && state.preciseRefs.length > 0);

  clearTimeout(_costTimer);
  _costTimer = setTimeout(async () => {
    if (_costController) _costController.abort();
    _costController = new AbortController();
    try {
      const res = await fetch("/api/estimate-cost", {
        method: "POST",
        signal: _costController.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: state.currentModel,
          width: state.width,
          height: state.height,
          steps: state.steps,
          n_samples: 1,
          has_vibe_raw_encode: hasRawVibe,
          vibe_count: state.vibes.length,
          has_precise_ref: hasPreciseRef,
        }),
      });
      const est = await res.json();
      renderCostBadge(est);
    } catch (e) {}
  }, 120);
}

// ================= Prompt Linter, Weight Adjuster & Hybrid Tag Search (Pos + UC Unified) =================
let _lintTimer = null;
let _ucLintTimer = null;
let _lintController = null;
let _ucLintController = null;
let _tagTimer = null;
let _tagController = null;

function getSideElements(side = state.promptSide) {
  const s = side === "uc" ? "uc" : "pos";
  return {
    side: s,
    ta: document.getElementById(s === "uc" ? "uc-input" : "prompt-input"),
    bd: document.getElementById(s === "uc" ? "uc-backdrop" : "prompt-backdrop"),
    pillsBar: document.getElementById(s === "uc" ? "uc-tag-pills-bar" : "tag-pills-bar"),
    countEl: document.getElementById(s === "uc" ? "uc-token-count" : "prompt-token-count"),
    mutedSet: s === "uc" ? state.mutedUcTags : state.mutedTags,
    searchInput: document.getElementById(s === "uc" ? "uc-tag-search-input" : "tag-search-input"),
    searchMenu: document.getElementById(s === "uc" ? "uc-tag-suggestions-menu" : "tag-suggestions-menu"),
    undoStack: s === "uc" ? state.ucUndoStack : state.promptUndoStack,
  };
}

function getSideLintResult(side = state.promptSide) {
  return side === "uc" ? state.lastUcLintResult : state.lastLintResult;
}

function parsePromptSegmentSpans(text) {
  const spans = [];
  const str = String(text || "");
  let segStart = 0;
  let depthCurly = 0;
  let depthSq = 0;
  const pushSpan = (rawStart, rawEnd) => {
    const rawSlice = str.slice(rawStart, rawEnd);
    const trimmed = rawSlice.trim();
    if (!trimmed) return;
    const leadWs = rawSlice.length - rawSlice.trimStart().length;
    const trailWs = rawSlice.length - rawSlice.trimEnd().length;
    spans.push({ start: rawStart + leadWs, end: rawEnd - trailWs, text: trimmed });
  };
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "{") depthCurly++;
    else if (ch === "}" && depthCurly > 0) depthCurly--;
    else if (ch === "[") depthSq++;
    else if (ch === "]" && depthSq > 0) depthSq--;
    else if (ch === "," && depthCurly === 0 && depthSq === 0) {
      pushSpan(segStart, i);
      segStart = i + 1;
    }
  }
  pushSpan(segStart, str.length);
  return spans;
}

function buildDecoratedMirrorHtml(rawText, lintData, mutedSet) {
  const str = String(rawText || "");
  const spans = [];
  if (lintData && lintData._raw === str && Array.isArray(lintData.issues)) {
    lintData.issues.forEach(iss => {
      if (typeof iss.start === "number" && typeof iss.end === "number" && iss.end > iss.start) {
        spans.push({
          start: Math.max(0, iss.start),
          end: Math.min(str.length, iss.end),
          cls: iss.severity === "error" ? "lint-mark-error" : "lint-mark-warn",
        });
      }
    });
  }
  if (mutedSet && mutedSet.size > 0) {
    parsePromptSegmentSpans(str).forEach(seg => {
      if (mutedSet.has(seg.text.toLowerCase())) {
        spans.push({ start: seg.start, end: seg.end, cls: "prompt-muted-mark" });
      }
    });
  }
  if (!spans.length) {
    const esc = escapeHtml(str);
    return str.endsWith("\n") ? `${esc}\u200b` : esc;
  }
  const cuts = new Set([0, str.length]);
  spans.forEach(sp => {
    cuts.add(sp.start);
    cuts.add(sp.end);
  });
  const pts = Array.from(cuts).sort((a, b) => a - b);
  let out = "";
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (b <= a) continue;
    const classes = [];
    for (const sp of spans) {
      if (sp.start <= a && sp.end >= b && !classes.includes(sp.cls)) {
        classes.push(sp.cls);
      }
    }
    const frag = escapeHtml(str.slice(a, b));
    out += classes.length ? `<span class="${classes.join(" ")}">${frag}</span>` : frag;
  }
  return str.endsWith("\n") ? `${out}\u200b` : out;
}

function syncPromptImmediateVisuals(side = "pos") {
  const { ta, bd, mutedSet } = getSideElements(side);
  const lastLint = getSideLintResult(side);
  if (ta && bd) {
    bd.innerHTML = buildDecoratedMirrorHtml(ta.value, lastLint, mutedSet);
    bd.scrollTop = ta.scrollTop;
    bd.scrollLeft = ta.scrollLeft;
  }
  renderTagPillsBar(side);
  if (side === "pos") updateDynamicPromptIndicator();
}

function bindSwitchA11y() {
  document.querySelectorAll(".glass-switch").forEach(sw => {
    if (sw.dataset.a11yBound) return;
    sw.dataset.a11yBound = "1";
    sw.setAttribute("role", "switch");
    if (!sw.hasAttribute("tabindex")) sw.setAttribute("tabindex", "0");
    sw.setAttribute("aria-checked", sw.classList.contains("on") ? "true" : "false");
    sw.addEventListener("keydown", e => {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        sw.click();
      }
    });
    const obs = new MutationObserver(() => {
      sw.setAttribute("aria-checked", sw.classList.contains("on") ? "true" : "false");
    });
    obs.observe(sw, { attributes: true, attributeFilter: ["class"] });
  });
}

function setupPromptListeners() {
  bindSwitchA11y();
  ["pos", "uc"].forEach(side => {
    const { ta, bd, searchInput } = getSideElements(side);
    if (ta && bd) {
      ta.addEventListener("input", () => {
        syncPromptImmediateVisuals(side);
        if (side === "uc") {
          clearTimeout(_ucLintTimer);
          _ucLintTimer = setTimeout(() => runPromptLinter("uc"), 80);
        } else {
          clearTimeout(_lintTimer);
          _lintTimer = setTimeout(() => runPromptLinter("pos"), 80);
        }
      });
      ta.addEventListener("scroll", () => {
        bd.scrollTop = ta.scrollTop;
        bd.scrollLeft = ta.scrollLeft;
      });
    }
    if (searchInput) {
      searchInput.addEventListener("input", () => {
        clearTimeout(_tagTimer);
        _tagTimer = setTimeout(() => queryTagSuggestions(searchInput.value, side), 60);
      });
      searchInput.addEventListener("focus", () => {
        if (searchInput.value.trim()) queryTagSuggestions(searchInput.value, side);
      });
    }
  });
}

function updateLintDrawerForSide(side = state.promptSide) {
  const btn = document.getElementById("lint-status-btn");
  const listEl = document.getElementById("lint-issues-list");
  const undoBtn = document.getElementById("undo-lint-btn");
  const data = getSideLintResult(side);
  const { undoStack } = getSideElements(side);
  if (undoBtn) undoBtn.classList.toggle("hidden", undoStack.length === 0);
  if (!btn || !listEl || !data) return;

  if (data.issue_count > 0) {
    btn.innerHTML = `${uiIcon("alert", "ui-ic-sm")}<span>发现 ${data.issue_count} 处可规范</span>`;
    btn.className = "spring-btn inline-flex items-center gap-1 text-[11.5px] px-2 py-0.5 rounded-[6px] ui-btn text-[var(--status-warning)] border-[var(--status-warning)] shrink-0";
    listEl.innerHTML = data.issues
      .map(
        (iss, idx) => `
        <div class="flex items-center justify-between gap-2 py-1 px-2 rounded-[6px] ui-subgroup">
          <span class="truncate text-[var(--text-secondary)]">${escapeHtml(iss.message)}</span>
          <button onclick="applySingleLintFix(${idx})" class="shrink-0 text-[12px] px-2 py-1 rounded-[6px] ui-btn">修复</button>
        </div>
      `
      )
      .join("");
  } else {
    btn.innerHTML = `${uiIcon("check", "ui-ic-sm")}<span>格式规范</span>`;
    btn.className = "spring-btn inline-flex items-center gap-1 text-[11.5px] px-2 py-0.5 rounded-[6px] ui-btn text-[var(--status-success)] shrink-0";
    document.getElementById("lint-drawer")?.classList.add("hidden");
  }
  const structPill = document.getElementById("structured-lint-pill");
  const structLbl = document.getElementById("structured-lint-label");
  const posLint = state.lastLintResult;
  if (structPill && structLbl && posLint) {
    if (posLint.issue_count > 0) {
      structPill.className = "spring-btn inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-[5px] ui-btn text-[var(--status-warning)] border-[var(--status-warning)]";
      structLbl.textContent = `${posLint.issue_count} 处提醒`;
    } else {
      structPill.className = "spring-btn inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-[5px] ui-btn text-[var(--status-success)]";
      structLbl.textContent = "规范";
    }
  }
  window.refreshAgentLiveStrip?.();
}

async function runPromptLinter(side = "pos") {
  const { ta, bd } = getSideElements(side);
  if (!ta || !bd) return;

  const promptSnapshot = ta.value;
  if (side === "uc") {
    if (_ucLintController) _ucLintController.abort();
    _ucLintController = new AbortController();
  } else {
    if (_lintController) _lintController.abort();
    _lintController = new AbortController();
  }
  const signal = side === "uc" ? _ucLintController.signal : _lintController.signal;

  try {
    const res = await fetch("/api/prompt/lint", {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: promptSnapshot, model: state.currentModel }),
    });
    const data = await res.json();
    if (ta.value !== promptSnapshot) return;
    data._raw = promptSnapshot;
    if (side === "uc") state.lastUcLintResult = data;
    else state.lastLintResult = data;

    const { mutedSet } = getSideElements(side);
    bd.innerHTML = buildDecoratedMirrorHtml(ta.value, data, mutedSet);
    bd.scrollTop = ta.scrollTop;
    bd.scrollLeft = ta.scrollLeft;
    renderTagPillsBar(side);
    if (side === "pos") updateDynamicPromptIndicator();
    if (side === state.promptSide) updateLintDrawerForSide(side);
  } catch (e) {}
}

function toggleLintDrawer() {
  const dr = document.getElementById("lint-drawer");
  if (!dr) return;
  const data = getSideLintResult(state.promptSide);
  if (data && data.issue_count > 0) {
    dr.classList.toggle("hidden");
  } else {
    showToast("当前提示词完全符合 NovelAI 官方语法规范");
  }
}

function applyAllPromptFixes() {
  const side = state.promptSide;
  const data = getSideLintResult(side);
  if (!data) return;
  const { ta, undoStack } = getSideElements(side);
  if (!ta) return;
  undoStack.push(ta.value);
  ta.value = data.fixed_prompt;
  document.getElementById("undo-lint-btn")?.classList.remove("hidden");
  runPromptLinter(side);
  showToast("已一键规范所有提示词语法");
}

function applySingleLintFix(idx) {
  const side = state.promptSide;
  const issues = getSideLintResult(side)?.issues || [];
  const iss = issues[idx];
  if (!iss) return;
  const { ta, undoStack } = getSideElements(side);
  if (!ta) return;
  undoStack.push(ta.value);
  ta.value = ta.value.slice(0, iss.start) + iss.replacement + ta.value.slice(iss.end);
  document.getElementById("undo-lint-btn")?.classList.remove("hidden");
  runPromptLinter(side);
}

function undoPromptFix() {
  const side = state.promptSide;
  const { ta, undoStack } = getSideElements(side);
  if (!ta || !undoStack.length) return;
  ta.value = undoStack.pop();
  if (!undoStack.length) {
    document.getElementById("undo-lint-btn")?.classList.add("hidden");
  }
  runPromptLinter(side);
}

function toggleWeightMode() {
  const spec = state.models[state.currentModel];
  if (spec && !spec.supports_numeric_weight) {
    showToast("当前 V3 模型仅支持 {} 与 [] 括号权重语法");
    return;
  }
  state.weightMode = state.weightMode === "brackets" ? "numeric" : "brackets";
  const label = state.weightMode === "numeric" ? "语法: 1.1::" : "语法: {}";
  document.querySelectorAll(".weight-mode-label").forEach(btn => {
    btn.textContent = label;
  });
}

async function adjustSelectedWeight(delta, side = state.promptSide) {
  const { ta } = getSideElements(side);
  if (!ta) return;
  let start = ta.selectionStart;
  let end = ta.selectionEnd;
  const val = ta.value;

  // If no text is highlighted, automatically expand to the comma-separated tag at cursor
  if (start === end) {
    const leftComma = val.lastIndexOf(",", Math.max(0, start - 1));
    const rightComma = val.indexOf(",", start);
    start = leftComma === -1 ? 0 : leftComma + 1;
    end = rightComma === -1 ? val.length : rightComma;
  }
  const selected = val.slice(start, end).trim();
  if (!selected) {
    showToast("请先将光标放在某个标签上或选中标签");
    return;
  }

  try {
    const res = await fetch("/api/prompt/weight", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: selected,
        delta,
        mode: state.weightMode,
        model: state.currentModel,
      }),
    });
    const data = await res.json();
    const prefixSpace = val.slice(start, end).startsWith(" ") ? " " : "";
    const replacement = prefixSpace + data.adjusted;
    ta.value = val.slice(0, start) + replacement + val.slice(end);
    ta.focus();
    ta.setSelectionRange(start + prefixSpace.length, start + replacement.length);
    runPromptLinter(side);
  } catch (e) {}
}

async function queryTagSuggestions(query, side = "pos") {
  const { searchMenu } = getSideElements(side);
  if (!searchMenu) return;
  const q = (query || "").trim();
  if (!q) {
    if (_tagController) _tagController.abort();
    searchMenu.classList.add("hidden");
    return;
  }
  if (_tagController) _tagController.abort();
  _tagController = new AbortController();
  try {
    const res = await fetch(`/api/tags/suggest?q=${encodeURIComponent(q)}&model=${encodeURIComponent(state.currentModel)}`, {
      signal: _tagController.signal,
    });
    const data = await res.json();
    const tags = data.tags || [];
    if (!tags.length) {
      searchMenu.classList.add("hidden");
      return;
    }
    searchMenu.innerHTML = tags
      .map(
        t => `
        <button type="button" onclick="insertTagFromSearch('${escapeHtml(t.tag)}', '${side}')" class="ui-menu-item w-full flex items-center justify-between px-3 py-2 text-left text-[12.5px]">
          <div>
            <span class="font-mono font-semibold text-[var(--text-primary)]">${escapeHtml(t.tag)}</span>
            <span class="ml-2 text-[12px] text-[var(--text-muted)]">${escapeHtml(t.cn || "")}</span>
          </div>
          <span class="text-[12px] font-mono text-[var(--text-muted)]">${t.count ? (t.count / 1000).toFixed(0) + "k" : t.cat || ""}</span>
        </button>
      `
      )
      .join("");
    searchMenu.classList.remove("hidden");
  } catch (e) {}
}

function insertTagFromSearch(tag, side = "pos") {
  const { ta, searchMenu, searchInput } = getSideElements(side);
  if (!ta) return;
  const cur = ta.value.trim();
  ta.value = cur ? (cur.endsWith(",") ? `${cur} ${tag}` : `${cur}, ${tag}`) : tag;
  searchMenu?.classList.add("hidden");
  if (searchInput) searchInput.value = "";
  syncPromptImmediateVisuals(side);
  runPromptLinter(side);
}

function renderSnippetsBar() {
  const bar = document.getElementById("snippets-bar");
  if (!bar) return;
  bar.innerHTML = state.snippets
    .map(s => {
      const cleanLabel = String(s.label || "").replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\u200D\s]+/gu, "").trim() || s.label;
      const delBtn =
        s.cat === "custom"
          ? `<span onclick="event.stopPropagation();deleteSnippetRecord(${s.id})" class="ml-1 text-[var(--status-danger)] hover:opacity-80" title="删除自定义预设词条">×</span>`
          : "";
      return `
      <button type="button" onclick="toggleSnippetTag('${escapeHtml(s.tags)}')" class="spring-btn inline-flex items-center px-2 py-1 rounded-[6px] ui-btn text-[12px]" title="${escapeHtml(s.tags)}">
        <span>${escapeHtml(cleanLabel)}</span>${delBtn}
      </button>
    `;
    })
    .join("");
}

function toggleSnippetTag(tags) {
  const ta = document.getElementById("prompt-input");
  if (!ta) return;
  if (ta.value.includes(tags)) {
    ta.value = ta.value
      .replace(tags, "")
      .replace(/,\s*,+/g, ", ")
      .replace(/^\s*,\s*|\s*,\s*$/g, "");
  } else {
    const cur = ta.value.trim();
    ta.value = cur ? `${cur}, ${tags}` : tags;
  }
  syncPromptImmediateVisuals();
  runPromptLinter();
}

// ================= Multi-Character Positioning (V4 / V4.5 / V5) =================
const GRID_COORDS = [0.1, 0.3, 0.5, 0.7, 0.9];

function toggleUseCoords() {
  state.useCoords = !state.useCoords;
  const btn = document.getElementById("use-coords-btn");
  if (btn) {
    btn.innerHTML = `${uiIcon(state.useCoords ? "pin" : "compass", "ui-ic-sm")}<span>${state.useCoords ? "站位: 开" : "自动站位"}</span>`;
    btn.classList.toggle("is-active", state.useCoords);
  }
  renderCharacterSlots();
}

function addCharacterSlot() {
  if (state.characters.length >= 6) {
    showToast("最多支持添加 6 个快捷角色分控槽位");
    return;
  }
  const defaultX = state.characters.length % 2 === 0 ? 0.3 : 0.7;
  state.characters.push({
    prompt: state.characters.length === 0 ? "girl, silver hair, blue eyes, serafuku, smile" : "girl, black hair, red eyes, white dress",
    uc: "lowres, bad anatomy",
    x: defaultX,
    y: 0.5,
  });
  renderCharacterSlots();
}

function removeCharacterSlot(idx) {
  state.characters.splice(idx, 1);
  renderCharacterSlots();
}

function setCharCoord(idx, x, y) {
  if (!state.characters[idx]) return;
  state.characters[idx].x = x;
  state.characters[idx].y = y;
  renderCharacterSlots();
}

function appendCharInteraction(idx, tag) {
  if (!state.characters[idx]) return;
  const cur = state.characters[idx].prompt.trim();
  state.characters[idx].prompt = cur ? `${cur}, ${tag}` : tag;
  renderCharacterSlots();
}

const CHAR_SLOT_COLORS = ["#6366f1", "#ec4899", "#10b981", "#f59e0b", "#06b6d4", "#a855f7"];

function applyOcToCharacterSlot(idx, ocId) {
  const ch = state.characters[idx];
  const oc = (state.ocCards || []).find(c => Number(c.id) === Number(ocId));
  if (!ch || !oc) return;
  ch.oc_name = oc.name || "";
  ch.prompt = oc.prompt || "";
  ch.uc = oc.uc || "";
  ch.avatar_url = oc.avatar_url || "";
  if (oc.default_x !== undefined && oc.default_x !== null) ch.x = Number(oc.default_x);
  if (oc.default_y !== undefined && oc.default_y !== null) ch.y = Number(oc.default_y);
  renderCharacterSlots();
  showToast(`已将 OC「${oc.name}」载入角色 #${idx + 1}`);
}

function clearAllCharacterSlots() {
  state.characters = [];
  renderCharacterSlots();
  showToast("已清空多角色槽位");
}

function renderCharacterSlots() {
  const wrap = document.getElementById("char-slots-list");
  if (!wrap) return;
  if (!state.characters.length) {
    wrap.innerHTML = `<div class="text-[12.5px] text-[var(--text-muted)]">尚未添加角色分控。添加后可在画布上直接拖拽站位圆点或一键载入 OC。</div>`;
    renderCharStageOverlay();
    updateLeftRefsBadge();
    return;
  }
  const ocOptions = (state.ocCards || [])
    .map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`)
    .join("");

  wrap.innerHTML = state.characters
    .map((ch, idx) => {
      const slotColor = CHAR_SLOT_COLORS[idx % CHAR_SLOT_COLORS.length];
      let gridHtml = "";
      if (state.useCoords) {
        gridHtml = `<div class="grid grid-cols-5 gap-1 p-2 rounded-[10px] ui-subgroup shrink-0" title="点击格子指定角色 #${idx + 1} 的 5×5 站位坐标">`;
        for (const gy of GRID_COORDS) {
          for (const gx of GRID_COORDS) {
            const act = Math.abs(ch.x - gx) < 0.08 && Math.abs(ch.y - gy) < 0.08;
            const style = act ? `style="background:${slotColor};border-color:${slotColor};"` : "";
            const cls = act ? "border" : "bg-[var(--border-control)] hover:bg-[var(--border-hover)]";
            gridHtml += `<button type="button" onclick="setCharCoord(${idx}, ${gx}, ${gy})" ${style} class="w-3 h-3 rounded-[3px] ${cls}"></button>`;
          }
        }
        gridHtml += `</div>`;
      }
      return `
        <div class="rounded-[10px] ui-card p-3 space-y-2">
          <div class="flex items-center justify-between gap-1.5 flex-wrap text-[12px]">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="w-4 h-4 rounded-full text-[10px] font-bold text-white inline-flex items-center justify-center shrink-0" style="background:${slotColor}">${idx + 1}</span>
              ${ch.avatar_url ? `<img src="${escapeHtml(ch.avatar_url)}" alt="" class="w-5 h-5 rounded-[6px] object-cover border border-[var(--border-control)] shrink-0" />` : ""}
              <span class="font-semibold text-[var(--text-primary)] truncate">${ch.oc_name ? escapeHtml(ch.oc_name) : `角色 #${idx + 1}`}</span>
              <span class="font-mono text-[10.5px] text-[var(--text-muted)] shrink-0">${state.useCoords ? `${Number(ch.x).toFixed(2)},${Number(ch.y).toFixed(2)}` : "自动"}</span>
            </div>
            <div class="flex items-center gap-1 text-[11.5px]">
              ${
                state.ocCards.length
                  ? `<button type="button" onclick="openCharOcSelectMenu(${idx}, this)" class="glass-select-trigger compact-xs" title="从已保存 OC 角色卡快捷载入"><span>载入 OC</span><span class="glass-select-chevron">▾</span></button>`
                  : ""
              }
              <button type="button" onclick="removeCharacterSlot(${idx})" class="px-1.5 py-0.5 rounded-[5px] text-[var(--status-danger)] hover:bg-[var(--status-danger-tint)] transition-colors">删除</button>
            </div>
          </div>
          <div class="flex items-center gap-1 text-[11px]">
            <button type="button" onclick="appendCharInteraction(${idx}, 'source#hugging')" class="px-2 py-0.5 rounded-[5px] ui-btn" title="主动动作">source#</button>
            <button type="button" onclick="appendCharInteraction(${idx}, 'target#hugging')" class="px-2 py-0.5 rounded-[5px] ui-btn" title="被动动作">target#</button>
            <button type="button" onclick="appendCharInteraction(${idx}, 'mutual#holding hands')" class="px-2 py-0.5 rounded-[5px] ui-btn" title="双方互动">mutual#</button>
          </div>
          <div class="flex items-start gap-2">
            ${gridHtml}
            <div class="flex-1 space-y-2">
              <textarea rows="2" oninput="state.characters[${idx}].prompt=this.value" placeholder="角色 #${idx + 1} 外貌、服饰与动作提示词..." class="char-prompt-ta w-full ui-well rounded-[6px] p-2 text-[12px] font-mono">${escapeHtml(ch.prompt)}</textarea>
              <input type="text" value="${escapeHtml(ch.uc)}" oninput="state.characters[${idx}].uc=this.value" placeholder="该角色专属排除词" class="w-full ui-well rounded-[6px] px-2 py-1 text-[12px] font-mono" />
            </div>
          </div>
        </div>
      `;
    })
    .join("");
  renderCharStageOverlay();
  updateLeftRefsBadge();
}

// ================= Vibe Transfer Handling =================
async function handleVibeUpload(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const fd = new FormData();
  fd.append("file", file);
  try {
    const res = await fetch(`/api/vibe/parse?model=${encodeURIComponent(state.currentModel)}`, {
      method: "POST",
      body: fd,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "解析失败");
    const added = (data.vibes || []).map(v => ({
      ...v,
      name: file.name,
      anlas_cost: data.anlas_cost || 0,
    }));
    state.vibes.push(...added);
    renderVibeList();
    updateCostEstimate();
    showToast(`已载入 ${added.length} 组 Vibe 参考（预计附加 ${data.anlas_cost || 0} Anlas）`);
  } catch (err) {
    showToast(err.message || "载入 Vibe 失败");
  }
  event.target.value = "";
}

function clearVibes() {
  state.vibes = [];
  renderVibeList();
  updateCostEstimate();
}

// Precise Reference (V4.5) Handling
function handlePreciseRefUpload(event) {
  const files = Array.from(event.target.files || []);
  if (!files.length) return;
  files.forEach(file => {
    const reader = new FileReader();
    reader.onload = ev => {
      state.preciseRefs.push({
        name: file.name,
        image: ev.target.result,
        mode: "character&style",
        prefer_same_outfit: false,
        strength: 1.0,
        fidelity: 1.0,
      });
      renderPreciseRefList();
      updateCostEstimate();
    };
    reader.readAsDataURL(file);
  });
  event.target.value = "";
}

function removePreciseRef(idx) {
  state.preciseRefs.splice(idx, 1);
  renderPreciseRefList();
  updateCostEstimate();
}

function openCharOcSelectMenu(slotIdx, triggerEl) {
  const opts = (state.ocCards || []).map(o => ({
    value: String(o.id),
    label: o.name || `OC #${o.id}`,
    sub: (o.prompt || "").slice(0, 42),
  }));
  openFloatingGlassMenu(triggerEl, opts, "", val => {
    if (val) applyOcToCharacterSlot(slotIdx, val);
  });
}

function getPreciseRefModeOptions(supportsOutfit) {
  const base = [
    { value: "character&style", label: "角色 + 画风", sub: "同时锁定角色外貌与整体画风" },
    { value: "character", label: "仅角色", sub: "提取五官/发型特征，画风自由" },
    { value: "style", label: "仅画风", sub: "提取笔触、上色与光影质感" },
  ];
  if (supportsOutfit) {
    base.push(
      { value: "outfit", label: "仅服装 (V5)", sub: "单独提取参考图穿搭与服饰细节" },
      { value: "character&outfit", label: "角色 + 服装", sub: "同时锁定人物外貌与原版穿搭" },
      { value: "character&style&outfit", label: "全参考 (V5)", sub: "角色、画风与服装三维同步锁定" }
    );
  }
  return base;
}

function openPreciseRefModeMenu(idx, triggerEl) {
  const r = state.preciseRefs[idx];
  if (!r) return;
  const spec = state.models?.[state.currentModel] || {};
  const opts = getPreciseRefModeOptions(Boolean(spec.precise_ref_supports_outfit));
  openFloatingGlassMenu(triggerEl, opts, r.mode, val => {
    state.preciseRefs[idx].mode = val;
    renderPreciseRefList();
  });
}

function setPreciseRefStrength(idx, val, rerender = false) {
  const r = state.preciseRefs[idx];
  if (!r) return;
  const num = Number(val);
  r.strength = Number.isFinite(num) ? num : 1.0;
  const lbl = document.getElementById(`prec-str-val-${idx}`);
  if (lbl) lbl.textContent = r.strength.toFixed(2);
  if (rerender) renderPreciseRefList();
}

function setPreciseRefFidelity(idx, val) {
  const r = state.preciseRefs[idx];
  if (!r) return;
  const num = Number(val);
  r.fidelity = Number.isFinite(num) ? num : 1.0;
  const lbl = document.getElementById(`prec-fid-val-${idx}`);
  if (lbl) lbl.textContent = r.fidelity.toFixed(2);
}

function renderPreciseRefList() {
  const wrap = document.getElementById("precise-refs-list");
  if (!wrap) return;
  updateLeftRefsBadge();
  const spec = state.models?.[state.currentModel] || {};
  const supportsOutfit = Boolean(spec.precise_ref_supports_outfit);
  const hasFidelity = spec.precise_ref_has_fidelity !== false;
  const maxStr = supportsOutfit ? 5.0 : 1.0;
  const minStr = supportsOutfit ? 0.0 : 0.1;
  const modeOpts = getPreciseRefModeOptions(supportsOutfit);

  if (!state.preciseRefs.length) {
    wrap.innerHTML = `<div class="text-[12px] text-[var(--text-muted)]">${supportsOutfit ? "未添加精准参考图（V5 支持角色、画风与全新 Outfit 服装参考，强度 0~5.0）" : "未添加精准参考图（适合锁定特定角色脸型与画风细节）"}</div>`;
    return;
  }
  wrap.innerHTML = state.preciseRefs
    .map((r, i) => {
      const curStr = Math.min(maxStr, Math.max(minStr, Number(r.strength ?? 1.0)));
      const curModeObj = modeOpts.find(o => o.value === r.mode) || modeOpts[0];
      const canPreferOutfit = supportsOutfit && (r.mode === "character" || r.mode === "character&style");
      return `
      <div class="p-2.5 rounded-[10px] ui-card space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <img src="${r.image}" alt="" class="w-8 h-8 rounded-[6px] object-cover shrink-0 border border-[var(--border-control)]" />
            <span class="truncate font-mono text-[11.5px]">${escapeHtml(r.name || `Ref #${i + 1}`)}</span>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" onclick="openPreciseRefModeMenu(${i}, this)" class="glass-select-trigger compact" title="点击选择精准参考模式">
              <span class="truncate">${escapeHtml(curModeObj.label)}</span>
              <span class="glass-select-chevron">▾</span>
            </button>
            <button type="button" onclick="removePreciseRef(${i})" class="px-1.5 py-0.5 rounded-[5px] text-[var(--status-danger)] hover:bg-[var(--status-danger-tint)] text-[11.5px] shrink-0">移除</button>
          </div>
        </div>
        <div class="space-y-1.5 text-[11.5px]">
          <div class="flex items-center gap-2">
            <span class="text-[var(--text-secondary)] shrink-0">强度</span>
            <input type="range" min="${minStr}" max="${maxStr}" step="0.05" value="${curStr}" oninput="setPreciseRefStrength(${i}, this.value)" class="flex-1" />
            <button type="button" id="prec-str-val-${i}" onclick="setPreciseRefStrength(${i}, 1.0, true)" class="font-mono text-[11px] px-1.5 py-0.5 rounded-[4px] ui-badge text-[var(--text-primary)] tabular-nums shrink-0" title="点击重置为标准值 1.00">${curStr.toFixed(2)}</button>
          </div>
          ${
            supportsOutfit
              ? `<div class="flex items-center justify-between gap-1 text-[10.5px] text-[var(--text-muted)]">
                  <span>V5 支持 0 ~ 5.0（1.0 为基准）</span>
                  <div class="inline-flex items-center gap-1 font-mono">
                    <button type="button" onclick="setPreciseRefStrength(${i}, 0.5, true)" class="px-1.5 py-0.5 rounded-[4px] ui-btn">0.5</button>
                    <button type="button" onclick="setPreciseRefStrength(${i}, 1.0, true)" class="px-1.5 py-0.5 rounded-[4px] ui-btn">1.0</button>
                    <button type="button" onclick="setPreciseRefStrength(${i}, 2.0, true)" class="px-1.5 py-0.5 rounded-[4px] ui-btn">2.0</button>
                  </div>
                </div>`
              : ""
          }
          ${
            hasFidelity
              ? `<div class="flex items-center gap-2">
                  <span class="text-[var(--text-secondary)] shrink-0">保真</span>
                  <input type="range" min="0.1" max="1.0" step="0.05" value="${r.fidelity}" oninput="setPreciseRefFidelity(${i}, this.value)" class="flex-1" />
                  <span id="prec-fid-val-${i}" class="font-mono text-[11px] px-1.5 py-0.5 rounded-[4px] ui-badge text-[var(--text-primary)] tabular-nums shrink-0">${Number(r.fidelity ?? 1.0).toFixed(2)}</span>
                </div>`
              : ""
          }
        </div>
        ${canPreferOutfit ? `<label class="flex items-center gap-1.5 text-[11.5px] text-[var(--text-secondary)] cursor-pointer"><input type="checkbox" ${r.prefer_same_outfit ? "checked" : ""} onchange="state.preciseRefs[${i}].prefer_same_outfit=this.checked" />保持同款穿搭 (Prefer same outfit)</label>` : ""}
      </div>
    `;
    })
    .join("");
}

function renderVibeList() {
  const wrap = document.getElementById("vibe-items-list");
  const clearBtn = document.getElementById("vibe-clear-btn");
  if (!wrap) return;
  updateLeftRefsBadge();
  clearBtn?.classList.toggle("hidden", state.vibes.length === 0);
  if (!state.vibes.length) {
    wrap.innerHTML = "";
    return;
  }
  wrap.innerHTML = state.vibes
    .map(
      (v, i) => `
      <div class="p-2 rounded-[10px] ui-card space-y-1">
        <div class="flex justify-between text-[12px]">
          <span class="truncate font-mono">${escapeHtml(v.name || `Vibe #${i + 1}`)}</span>
          <span class="text-[var(--status-success)] font-mono">${v.encoding ? "已编码 0点数" : v.anlas_cost + " Anlas"}</span>
        </div>
        <div class="flex items-center gap-2 text-[12px]">
          <span>强度</span>
          <input type="range" min="0.1" max="1.0" step="0.05" value="${v.strength || 0.6}" oninput="state.vibes[${i}].strength=parseFloat(this.value)" class="flex-1" />
        </div>
      </div>
    `
    )
    .join("");
}

// ================= Workbench Action Modes (T2I, I2I, Inpaint, Outpaint, Director) =================
function setWorkbenchAction(act) {
  state.action = act;
  ["generate", "img2img", "infill", "outpaint"].forEach(k => {
    const btn = document.getElementById(`act-btn-${k}`);
    if (btn) {
      btn.className =
        k === act
          ? "spring-btn px-2 py-1 rounded-[6px] ui-btn-ghost is-active whitespace-nowrap"
          : "spring-btn px-2 py-1 rounded-[6px] ui-btn-ghost whitespace-nowrap";
    }
  });

  const modeLabels = {
    generate: "模式：文生图",
    img2img: "模式：图生图重绘",
    infill: "模式：局部涂抹重绘 (Inpaint)",
    outpaint: "模式：智能扩图 (Outpaint)",
  };
  document.getElementById("stage-mode-pill").textContent = modeLabels[act] || "模式：文生图";
  const genActionLabels = {
    generate: "生成图片",
    img2img: "执行图生图",
    infill: "生成局部重绘",
    outpaint: "执行智能扩图",
  };
  const genLbl = document.getElementById("generate-btn-label");
  if (genLbl) genLbl.textContent = genActionLabels[act] || "生成图片";

  document.getElementById("i2i-toolbar")?.classList.toggle("hidden", act !== "img2img");
  document.getElementById("inpaint-toolbar")?.classList.toggle("hidden", act !== "infill");
  document.getElementById("outpaint-toolbar")?.classList.toggle("hidden", act !== "outpaint");
  const canvas = document.getElementById("inpaint-canvas");
  canvas?.classList.toggle("hidden", act !== "infill");
  document.getElementById("inpaint-cursor-ring")?.classList.add("hidden");
  if (act === "infill" && canvas) {
    const img = document.getElementById("stage-img");
    const targetW = (img && !img.classList.contains("hidden") && img.naturalWidth) ? img.naturalWidth : state.width;
    const targetH = (img && !img.classList.contains("hidden") && img.naturalHeight) ? img.naturalHeight : state.height;
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      state.inpaintUndoStack = [];
    }
  }
}

function toggleFocusInpaint() {
  state.focusInpaint = !state.focusInpaint;
  const btn = document.getElementById("focus-inpaint-btn");
  if (btn) {
    btn.textContent = state.focusInpaint ? "局部高清: 开" : "局部高清: 关";
    btn.className = state.focusInpaint
      ? "spring-btn px-2 py-1 rounded-[6px] ui-btn text-[var(--status-success)] text-[12px]"
      : "spring-btn px-2 py-1 rounded-[6px] ui-btn text-[var(--text-muted)] text-[12px]";
  }
}

function setOutpaintDir(dir) {
  state.outpaintDir = dir;
  document.querySelectorAll(".outpaint-dir-btn").forEach(b => {
    b.classList.toggle("is-active", b.dataset.dir === dir);
  });
}

async function urlToBase64(url) {
  const r = await fetch(url);
  const blob = await r.blob();
  return new Promise(resolve => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.readAsDataURL(blob);
  });
}

function handleI2IFileUpload(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    setStageLocalImage(e.target.result);
  };
  reader.readAsDataURL(file);
}

// Inpaint Canvas Setup (Continuous Brush + Eraser + Ctrl+Z Undo Stack)
function setInpaintMode(mode) {
  state.inpaintMode = mode === "eraser" ? "eraser" : "brush";
  document.getElementById("inpaint-brush-btn")?.classList.toggle("is-active", state.inpaintMode === "brush");
  document.getElementById("inpaint-eraser-btn")?.classList.toggle("is-active", state.inpaintMode === "eraser");
}

function pushInpaintUndo() {
  const canvas = document.getElementById("inpaint-canvas");
  if (!canvas) return;
  const snap = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
  state.inpaintUndoStack.push(snap);
  if (state.inpaintUndoStack.length > 16) state.inpaintUndoStack.shift();
}

function undoInpaintStroke() {
  const canvas = document.getElementById("inpaint-canvas");
  if (!canvas || !state.inpaintUndoStack.length) {
    showToast("暂无可撤销的涂抹笔迹");
    return;
  }
  const snap = state.inpaintUndoStack.pop();
  canvas.getContext("2d").putImageData(snap, 0, 0);
}

function setupInpaintCanvas() {
  const canvas = document.getElementById("inpaint-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  let drawing = false;
  let lastPt = null;

  const getPos = e => {
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const paintStroke = e => {
    if (!drawing) return;
    const pt = getPos(e);
    const radius = parseInt(document.getElementById("brush-size")?.value || "40", 10);
    ctx.save();
    ctx.globalCompositeOperation = state.inpaintMode === "eraser" ? "destination-out" : "source-over";
    ctx.strokeStyle = state.inpaintMode === "eraser" ? "rgba(0,0,0,1)" : "rgba(56, 189, 248, 0.58)";
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = radius * 2;
    if (lastPt) {
      ctx.beginPath();
      ctx.moveTo(lastPt.x, lastPt.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    lastPt = pt;
  };

  const updateCursorRing = e => {
    const ring = document.getElementById("inpaint-cursor-ring");
    if (!ring || state.action !== "infill") return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return;
    const radius = parseInt(document.getElementById("brush-size")?.value || "40", 10);
    const pxDiameter = Math.max(8, (radius / canvas.width) * rect.width * 2);
    ring.style.width = `${pxDiameter}px`;
    ring.style.height = `${pxDiameter}px`;
    ring.style.left = `${e.clientX - rect.left + canvas.offsetLeft}px`;
    ring.style.top = `${e.clientY - rect.top + canvas.offsetTop}px`;
    ring.classList.toggle("eraser", state.inpaintMode === "eraser");
    ring.classList.remove("hidden");
  };

  canvas.addEventListener("pointerenter", updateCursorRing);
  canvas.addEventListener("pointerleave", () => {
    document.getElementById("inpaint-cursor-ring")?.classList.add("hidden");
  });
  canvas.addEventListener("pointerdown", e => {
    e.preventDefault();
    pushInpaintUndo();
    drawing = true;
    lastPt = null;
    updateCursorRing(e);
    paintStroke(e);
  });
  window.addEventListener("pointermove", e => {
    if (e.target === canvas) updateCursorRing(e);
    paintStroke(e);
  });
  window.addEventListener("pointerup", () => {
    drawing = false;
    lastPt = null;
  });
}

function clearInpaintMask() {
  const canvas = document.getElementById("inpaint-canvas");
  if (!canvas) return;
  pushInpaintUndo();
  canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
}

function exportBinaryInpaintMask() {
  const srcCanvas = document.getElementById("inpaint-canvas");
  const binCanvas = document.createElement("canvas");
  binCanvas.width = srcCanvas.width;
  binCanvas.height = srcCanvas.height;
  const bctx = binCanvas.getContext("2d");
  const sdata = srcCanvas.getContext("2d").getImageData(0, 0, srcCanvas.width, srcCanvas.height);
  const bdata = bctx.createImageData(srcCanvas.width, srcCanvas.height);
  for (let i = 0; i < sdata.data.length; i += 4) {
    const val = sdata.data[i + 3] > 20 ? 255 : 0;
    bdata.data[i] = val;
    bdata.data[i + 1] = val;
    bdata.data[i + 2] = val;
    bdata.data[i + 3] = 255;
  }
  bctx.putImageData(bdata, 0, 0);
  return binCanvas.toDataURL("image/png");
}

// ================= Real NovelAI Generation, Auto-Roll Queue & Director Tools =================
function buildGeneratePayload() {
  const promptVal = getActiveEffectivePrompt();
  const ucVal = getActiveEffectiveUc();
  const seedVal = parseInt(document.getElementById("seed-input").value || "0", 10);
  const spec = state.models[state.currentModel];
  return {
    model: state.currentModel,
    action: state.action,
    prompt: promptVal,
    uc: ucVal,
    uc_preset: state.ucPreset,
    auto_quality_tags: state.autoQuality,
    alpha_transparency: state.alphaTransparency,
    width: state.width,
    height: state.height,
    steps: state.steps,
    scale: state.scale,
    cfg_rescale: state.cfg_rescale,
    sampler: state.sampler,
    scheduler: state.scheduler,
    seed: state.seedLocked ? seedVal : 0,
    lock_seed: state.seedLocked,
    variety_plus: state.varietyPlus,
    sm: state.sm,
    sm_dyn: state.smDyn,
    decrisper: state.decrisper,
    use_coords: state.useCoords,
    characters: state.characters,
    artist_mix: state.activeArtistMix,
    vibes: state.vibes,
    precise_refs: spec?.supports_precise_ref
      ? state.preciseRefs.map(({ image, mode, prefer_same_outfit, strength, fidelity }) => ({
          image,
          mode,
          prefer_same_outfit: Boolean(prefer_same_outfit),
          strength,
          fidelity,
        }))
      : [],
    image: state.stageImageB64,
    strength: parseFloat(document.getElementById("i2i-strength")?.value || "0.65"),
    outpaint_direction: state.outpaintDir,
    focus_inpaint: state.focusInpaint,
  };
}

function setBatchCount(n) {
  state.batchCount = Number(n);
  document.querySelectorAll(".batch-btn").forEach(b => {
    const active = Number(b.dataset.batch) === state.batchCount;
    b.className = active
      ? "batch-btn px-2 py-1 rounded-[6px] font-mono seg-pill-active"
      : "batch-btn px-2 py-1 rounded-[6px] font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)]";
  });
}

let _genElapsedTimer = null;
let _genStartMs = 0;

function startGeneratingOverlay(statusLabel, metaLabel, subLabel) {
  const overlay = document.getElementById("generating-overlay");
  const statusEl = document.getElementById("generating-status-text");
  const metaEl = document.getElementById("generating-meta-text");
  const subEl = document.getElementById("generating-sub-text");
  const elapsedEl = document.getElementById("generating-elapsed");
  const cancelBtn = document.getElementById("cancel-generate-btn");

  if (statusEl) statusEl.textContent = statusLabel || "正在渲染画面…";
  if (metaEl) metaEl.textContent = metaLabel || `${state.models[state.currentModel]?.short_name || state.currentModel} · ${state.width}×${state.height} · ${state.steps} 步`;
  if (subEl) subEl.textContent = subLabel || `${computeInstantCostBadge().badge} · 自动落盘至 D:\\NAI-Studio\\outputs`;
  if (elapsedEl) elapsedEl.textContent = "0.0s";
  if (cancelBtn) cancelBtn.disabled = false;

  _genStartMs = performance.now();
  clearInterval(_genElapsedTimer);
  _genElapsedTimer = setInterval(() => {
    const el = document.getElementById("generating-elapsed");
    if (el) el.textContent = `${((performance.now() - _genStartMs) / 1000).toFixed(1)}s`;
  }, 100);

  overlay?.classList.remove("hidden");
}

function stopGeneratingOverlay() {
  clearInterval(_genElapsedTimer);
  _genElapsedTimer = null;
  state.activeGenController = null;
  document.getElementById("generating-overlay")?.classList.add("hidden");
}

function cancelActiveGeneration() {
  if (state.activeGenController) {
    state.activeGenController.abort();
    const cancelBtn = document.getElementById("cancel-generate-btn");
    if (cancelBtn) cancelBtn.disabled = true;
    showToast("已取消当前生成请求");
  }
}

async function triggerGenerate() {
  if (state.isGenerating) return;
  state.isGenerating = true;
  const btn = document.getElementById("generate-btn");
  const quickBtn = document.getElementById("collapsed-generate-btn");
  if (btn) btn.disabled = true;
  if (quickBtn) quickBtn.disabled = true;

  let myGenController = null;
  try {
    if (state.action !== "generate" && !state.stageImageB64 && state.stageImageUrl) {
      state.stageImageB64 = await urlToBase64(state.stageImageUrl);
    }
    const payload = buildGeneratePayload();
    if (state.action === "infill") {
      payload.mask = exportBinaryInpaintMask();
    }

    // Batch / Infinite Auto-Roll Queue Path (when batchCount !== 1)
    if (state.batchCount !== 1 && state.action === "generate") {
      try {
        const res = await fetch("/api/queue/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, count: state.batchCount }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "启动批量生成失败");
        startQueuePolling();
        showToast(state.batchCount === 0 ? "已开启持续自动生成" : `已开启 ${state.batchCount} 张连续自动生成`);
      } catch (err) {
        showToast(err.message || "队列启动失败");
      }
      return;
    }

    if (state.activeGenController) state.activeGenController.abort();
    myGenController = new AbortController();
    state.activeGenController = myGenController;

    const spec = state.models[state.currentModel];
    const cost = computeInstantCostBadge();
    startGeneratingOverlay(
      `正在渲染画面…`,
      `${spec?.name || state.currentModel} · ${state.width}×${state.height} · Steps ${state.steps}`,
      `${cost.badge} · 自动落盘至 D:\\NAI-Studio\\outputs`
    );

    const res = await fetch("/api/generate", {
      method: "POST",
      signal: myGenController.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || `生成失败 (${res.status})`);

    if (data.account) state.account = data.account;
    if (data.storage) state.storage = data.storage;
    if (data.item) {
      const newItems = Array.isArray(data.item.batch_items) ? data.item.batch_items : [data.item];
      state.gallery.unshift(...newItems);
      state.galleryTotal += newItems.length;
      state.galleryOffset += newItems.length;
      state.galleryView.unshift(...newItems);
      state.galleryViewTotal += newItems.length;
      state.galleryViewDirty = true;
      setStageFromGalleryItem(newItems[0], false);
      if (state.seedLocked) {
        document.getElementById("seed-input").value = String(newItems[0].seed);
      }
      savePromptSnapshot("自动保存");
    }

    renderAccountHeader();
    renderStorageBadges();
    renderWorkbenchHistory();
    renderFullGallery(false);
    showToast(`出图完成 (${data.item.generation_time}s) · 已保存至 D:\\NAI-Studio\\outputs`);
  } catch (err) {
    if (err?.name !== "AbortError") {
      showToast(err.message || "生成失败", 6000);
    }
  } finally {
    state.isGenerating = false;
    if (!myGenController || state.activeGenController === myGenController || state.activeGenController === null) {
      if (btn) btn.disabled = false;
      if (quickBtn) quickBtn.disabled = false;
      if (myGenController) stopGeneratingOverlay();
    }
  }
}

function startQueuePolling() {
  clearInterval(state.queuePollTimer);
  const stopBtn = document.getElementById("stop-queue-btn");
  const genBtn = document.getElementById("generate-btn");
  const artistStopBtn = document.getElementById("artist-backfill-stop-btn");
  const artistGenBtn = document.getElementById("artist-backfill-btn");
  stopBtn?.classList.remove("hidden");
  if (genBtn) genBtn.classList.add("hidden");

  const pollOnce = async () => {
    try {
      const res = await fetch("/api/queue/status");
      const data = await res.json();
      const q = data.queue || {};
      const isArtistQueue = q.queue_kind === "artist_backfill";
      const prog = document.getElementById("queue-progress-text");
      if (prog) {
        prog.textContent = q.total === 0 ? `${q.completed}/∞` : `${q.completed}/${q.total}`;
      }
      if (isArtistQueue) {
        artistStopBtn?.classList.toggle("hidden", !q.running);
        artistGenBtn?.classList.toggle("hidden", q.running);
        const aprog = document.getElementById("artist-backfill-progress");
        if (aprog) aprog.textContent = `${q.completed}/${q.total}`;
      }
      if (Array.isArray(data.artists)) {
        state.artists = data.artists;
        renderArtistCatPills();
        renderArtistsGrid();
      }
      if (Array.isArray(data.gallery) && data.gallery.length) {
        const prevTop = state.gallery[0]?.id;
        state.gallery = data.gallery;
        state.galleryTotal = Number(data.gallery_total ?? state.gallery.length);
        state.galleryOffset = state.gallery.length;
        state.galleryHasMore = state.galleryOffset < state.galleryTotal;
        state.galleryViewDirty = true;
        if (state.storage && data.storage) state.storage = data.storage;
        renderStorageBadges();
        renderWorkbenchHistory();
        if (q.last_item && q.last_item.id !== prevTop && !isArtistQueue) {
          setStageFromGalleryItem(q.last_item, false);
        }
      }
      if (!q.running) {
        clearInterval(state.queuePollTimer);
        state.queuePollTimer = null;
        stopBtn?.classList.add("hidden");
        genBtn?.classList.remove("hidden");
        artistStopBtn?.classList.add("hidden");
        artistGenBtn?.classList.remove("hidden");
        if (q.last_item && q.queue_kind === "xyz_matrix") {
          setStageFromGalleryItem(q.last_item, false);
        }
        renderFullGallery();
        refreshAccountStatus(false);
        if (q.last_error) {
          showToast(`队列中止：${q.last_error}`, 4500);
        } else if (isArtistQueue) {
          showToast(`画师预览卡补齐完成，共更新 ${q.completed} 位画师`);
        } else if (q.queue_kind === "xyz_matrix") {
          showToast("X/Y 参数矩阵已完成并拼接大图");
        } else {
          showToast(`队列完成，共生成 ${q.completed} 张作品`);
        }
      }
    } catch (e) {}
  };
  pollOnce();
  state.queuePollTimer = setInterval(pollOnce, 1200);
}

async function stopAutoRollQueue() {
  return runLockedOp("stop_queue", async () => {
    await fetch("/api/queue/stop", { method: "POST" });
    showToast("正在等待当前这张出图完成后优雅停止...");
  });
}

function toggleDirectorMenu() {
  document.getElementById("director-menu")?.classList.toggle("hidden");
}

async function runDirectorTool(reqType, extra = {}) {
  document.getElementById("director-menu")?.classList.add("hidden");
  if (state.directorInFlight) {
    showToast("Director 工具正在处理中，请稍候...");
    return;
  }
  state.directorInFlight = true;
  let myGenController = null;
  try {
    if (!state.stageImageB64 && state.stageImageUrl) {
      state.stageImageB64 = await urlToBase64(state.stageImageUrl);
    }
    if (!state.stageImageB64) {
      showToast("请先生成或上传一张画布图像再执行 Director 工具");
      return;
    }

    if (state.activeGenController) state.activeGenController.abort();
    myGenController = new AbortController();
    state.activeGenController = myGenController;
    startGeneratingOverlay(
      `正在执行 Director 处理…`,
      `工具类型: ${reqType} · 保持原画布分辨率`,
      `0 Anlas · Opus 免费处理通道`
    );

    const res = await fetch("/api/augment", {
      method: "POST",
      signal: myGenController.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        req_type: reqType,
        image: state.stageImageB64,
        prompt: document.getElementById("prompt-input").value,
        emotion: extra.emotion || "happy",
        defry: extra.defry ?? 0,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Director 处理失败");
    if (data.item) {
      state.gallery.unshift(data.item);
      state.galleryTotal += 1;
      state.galleryOffset += 1;
      state.galleryView.unshift(data.item);
      state.galleryViewTotal += 1;
      state.galleryViewDirty = true;
      setStageFromGalleryItem(data.item, false);
    }
    if (data.account) state.account = data.account;
    if (data.storage) state.storage = data.storage;
    renderAccountHeader();
    renderStorageBadges();
    renderWorkbenchHistory();
    showToast(`Director (${reqType}) 处理完成 (0 Anlas)`);
  } catch (err) {
    if (err?.name !== "AbortError") {
      showToast(err.message || "Director 工具执行失败", 4000);
    }
  } finally {
    state.directorInFlight = false;
    if (myGenController && (state.activeGenController === myGenController || state.activeGenController === null)) {
      stopGeneratingOverlay();
    }
  }
}

// ================= Stage, History, Drag-Drop PNG Recipe Restore & Diff =================
function hasStageImage() {
  const img = document.getElementById("stage-img");
  const rawSrc = img?.getAttribute("src") || "";
  return Boolean(img && !img.classList.contains("hidden") && rawSrc && (state.stageImageUrl || state.stageImageB64));
}

function getActiveStageImageSource() {
  if (!hasStageImage()) return "";
  return state.stageImageB64 || state.stageImageUrl || "";
}

function updateStageActionButtons() {
  const active = hasStageImage();
  const zoomOutBtn = document.getElementById("stage-zoom-out-btn");
  const zoomResetBtn = document.getElementById("stage-zoom-label");
  const zoomInBtn = document.getElementById("stage-zoom-in-btn");
  const copyBtn = document.getElementById("stage-copy-btn");
  const downloadBtn = document.getElementById("stage-download-btn");
  const lightboxBtn = document.getElementById("stage-lightbox-btn");
  const panWrap = document.getElementById("stage-pan-wrap");

  if (zoomOutBtn) zoomOutBtn.disabled = !active || state.stageZoom <= 0.5;
  if (zoomInBtn) zoomInBtn.disabled = !active || state.stageZoom >= 3.5;
  if (zoomResetBtn) {
    zoomResetBtn.disabled = !active;
    const zoomed = active && Math.abs(state.stageZoom - 1) > 0.01;
    zoomResetBtn.classList.toggle("text-[var(--text-primary)]", zoomed);
    zoomResetBtn.classList.toggle("font-semibold", zoomed);
  }
  if (copyBtn) copyBtn.disabled = !active;
  if (downloadBtn) downloadBtn.disabled = !active;
  if (lightboxBtn) lightboxBtn.disabled = !active && state.gallery.length === 0;
  if (panWrap) panWrap.classList.toggle("can-pan", active && state.stageZoom > 1.0);
}

function handleStageImageError() {
  const img = document.getElementById("stage-img");
  if (img) {
    img.removeAttribute("src");
    img.classList.add("hidden");
  }
  state.stageImageUrl = "";
  state.stageImageB64 = "";
  state.stageItemId = null;
  document.getElementById("stage-empty")?.classList.remove("hidden");
  updateStageActionButtons();
}

function setStageLocalImage(dataUrl) {
  if (!dataUrl) return;
  state.stageItemId = null;
  state.stageImageUrl = "";
  state.stageImageB64 = dataUrl;
  const img = document.getElementById("stage-img");
  if (img) {
    img.src = dataUrl;
    img.classList.remove("hidden");
  }
  document.getElementById("stage-empty")?.classList.add("hidden");
  document.querySelectorAll(".history-film-item.is-active-stage").forEach(el => {
    el.classList.remove("is-active-stage");
  });
  resetStageZoom();
  updateStageActionButtons();
}

function setStageFromGalleryItem(item, restoreRecipe = false) {
  if (!item) return;
  state.stageItemId = item.id ?? null;
  state.stageImageUrl = item.image_url;
  state.stageImageB64 = "";
  const img = document.getElementById("stage-img");
  const empty = document.getElementById("stage-empty");
  if (img) {
    img.src = item.image_url;
    img.classList.remove("hidden");
  }
  empty?.classList.add("hidden");

  const inpaintCanvas = document.getElementById("inpaint-canvas");
  if (inpaintCanvas) {
    inpaintCanvas.width = item.width || 832;
    inpaintCanvas.height = item.height || 1216;
  }

  document.querySelectorAll(".history-film-item").forEach(el => {
    el.classList.toggle("is-active-stage", Number(el.dataset.id) === Number(state.stageItemId));
  });
  updateStageActionButtons();

  if (restoreRecipe) {
    restoreRecipeToWorkbench(item);
  }
}

function extractArtistTagsFromPrompt(promptStr) {
  const knownArtists = new Set((state.artists || []).map(a => String(a.tag || "").trim().toLowerCase()));
  const artistSegs = [];
  const otherSegs = [];
  parsePromptSegments(promptStr || "").forEach(seg => {
    const clean = seg.replace(/^\{+|\[+|\}+|\]+$/g, "").replace(/^-?\d+(?:\.\d+)?::|::$/g, "").trim().toLowerCase();
    if (clean.startsWith("artist:") || knownArtists.has(clean)) {
      artistSegs.push(seg);
    } else {
      otherSegs.push(seg);
    }
  });
  return { artistSegs, otherSegs };
}

function applyArtistTagsOnlyToWorkbench(sourcePrompt, sourceMix = null) {
  const { artistSegs } = extractArtistTagsFromPrompt(sourcePrompt || "");
  if (!artistSegs.length && (!Array.isArray(sourceMix) || !sourceMix.length)) {
    showToast("该作品提示词中未检测到画师标签");
    return false;
  }
  const ta = document.getElementById("prompt-input");
  const curVal = ta?.value || "";
  const { otherSegs } = extractArtistTagsFromPrompt(curVal);
  const combined = [...artistSegs, ...otherSegs].filter(Boolean).join(", ");
  if (ta) ta.value = combined;
  if (Array.isArray(sourceMix) && sourceMix.length) {
    state.activeArtistMix = JSON.parse(JSON.stringify(sourceMix));
    renderActiveArtistMixBar();
  }
  if (state.promptWorkspaceMode === "structured") syncClassicToStructured();
  syncPromptImmediateVisuals("pos");
  runPromptLinter("pos");
  switchTab("workbench");
  switchInspectorTab("prompts");
  showToast(`已套用画师串（${artistSegs.length} 个标签），保留当前人物与场景`);
  return true;
}

function restoreRecipeToWorkbench(item, opts = {}) {
  const partial = Boolean(opts.partial);
  if (item.model && state.models[item.model]) {
    selectModel(item.model, false);
  }
  if (!partial || item.prompt !== undefined) {
    const ta = document.getElementById("prompt-input");
    if (ta) ta.value = item.prompt || "";
  }
  if (!partial || item.uc !== undefined) {
    const uc = document.getElementById("uc-input");
    if (uc) uc.value = item.uc || "";
  }
  if (!partial || (item.width && item.height)) {
    state.width = item.width || state.width || 832;
    state.height = item.height || state.height || 1216;
  }
  if (!partial || item.steps !== undefined) {
    state.steps = Math.min(28, item.steps || 28);
  }
  if (!partial || item.scale !== undefined) {
    state.scale = item.scale ?? 5.0;
  }
  if (!partial || item.sampler !== undefined) {
    state.sampler = item.sampler || "k_euler_ancestral";
  }
  if (!partial || item.scheduler !== undefined) {
    state.scheduler = item.scheduler || "karras";
  }
  if (!partial || item.characters !== undefined) {
    state.characters = Array.isArray(item.characters) ? JSON.parse(JSON.stringify(item.characters)) : [];
  }
  if (!partial || item.artist_mix !== undefined) {
    state.activeArtistMix = Array.isArray(item.artist_mix) ? JSON.parse(JSON.stringify(item.artist_mix)) : [];
  }

  const stepsEl = document.getElementById("steps-val");
  const scaleEl = document.getElementById("scale-val");
  const seedEl = document.getElementById("seed-input");
  if (stepsEl) stepsEl.textContent = String(state.steps);
  if (scaleEl) scaleEl.textContent = Number(state.scale).toFixed(1);
  if (!partial || item.seed !== undefined) {
    if (seedEl) seedEl.value = String(item.seed || 0);
  }
  if (state.promptWorkspaceMode === "structured") syncClassicToStructured();

  const spec = state.models[state.currentModel];
  if (spec) {
    renderSamplerSelectMenu(spec);
    renderSchedulerSelectMenu(spec);
  }
  renderResolutionButtons();
  renderCharacterSlots();
  renderActiveArtistMixBar();
  syncPromptImmediateVisuals("pos");
  syncPromptImmediateVisuals("uc");
  runPromptLinter("pos");
  runPromptLinter("uc");
  updateStageInfoPill();
  updateCostEstimate();
  switchTab("workbench");
  if (!opts.silent) {
    showToast(`已载入生成参数 (Seed: ${item.seed || "随机"})`);
  }
}

function renderWorkbenchHistory() {
  const wrap = document.getElementById("workbench-history-list");
  if (!wrap) return;
  if (!state.gallery.length) {
    wrap.innerHTML = `<div class="text-[12px] text-[var(--text-muted)] text-center py-8">暂无生成记录，点击「生成图片」开始创作</div>`;
    return;
  }
  wrap.innerHTML = state.gallery
    .slice(0, 24)
    .map(item => {
      const isActive = Number(state.stageItemId) === Number(item.id);
      return `
      <div data-id="${item.id}" class="history-film-item group rounded-[9px] p-2 transition-all ${isActive ? "is-active-stage" : ""}">
        <div class="flex gap-2.5 cursor-pointer" onclick="setStageFromGalleryItem(state.gallery.find(x=>x.id===${item.id}), false)">
          <div class="relative w-12 h-16 rounded-[6px] overflow-hidden shrink-0 artwork-inner-frame bg-[var(--bg-canvas-well)]">
            <img src="${item.image_url}" alt="" onerror="this.onerror=null;this.style.opacity='0.28';" class="w-12 h-16 object-cover object-top" />
          </div>
          <div class="min-w-0 flex-1 flex flex-col justify-between py-0.5">
            <div class="flex items-center justify-between gap-1">
              <span class="text-[10.5px] px-1.5 py-[1px] rounded-[4px] ui-badge text-[var(--text-secondary)] font-mono truncate">${escapeHtml(item.model_short)}</span>
              <span class="text-[10.5px] font-mono text-[var(--text-muted)]">#${item.seed}</span>
            </div>
            <p class="text-[11.5px] text-[var(--text-secondary)] line-clamp-1 font-mono leading-snug">${escapeHtml(item.prompt)}</p>
            <div class="flex items-center justify-between gap-1 pt-0.5 ${isActive ? "opacity-100" : "opacity-65 group-hover:opacity-100"} transition-opacity">
              <button type="button" onclick="event.stopPropagation();setStageFromGalleryItem(state.gallery.find(x=>x.id===${item.id}), true)" class="spring-btn px-2 py-0.5 rounded-[5px] ui-btn-ghost text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-well-hover)]" title="载入此图的提示词与采样参数">载入配方</button>
              <div class="flex items-center gap-0.5">
                <button type="button" onclick="event.stopPropagation();openDiffModalWithStage(${item.id})" class="spring-btn w-6 h-6 rounded-[5px] ui-btn-ghost flex items-center justify-center" title="与当前画布图进行 A/B 对比">
                  ${uiIcon("compare", "ui-ic-sm")}
                </button>
                <button type="button" onclick="event.stopPropagation();sendGalleryItemToI2I(${item.id})" class="spring-btn w-6 h-6 rounded-[5px] ui-btn-ghost flex items-center justify-center" title="设为图生图底图">
                  ${uiIcon("image", "ui-ic-sm")}
                </button>
                <button type="button" onclick="event.stopPropagation();rerollGalleryItem(${item.id})" class="spring-btn w-6 h-6 rounded-[5px] ui-btn-ghost flex items-center justify-center" title="保留参数并用新随机种子重新生成">
                  ${uiIcon("refresh", "ui-ic-sm")}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    })
    .join("");
}

function findGalleryItemById(id) {
  return state.gallery.find(x => x.id === id) || state.galleryView.find(x => x.id === id) || null;
}

function sendGalleryItemToI2I(id) {
  const item = findGalleryItemById(id);
  if (!item) return;
  setStageFromGalleryItem(item, true);
  setWorkbenchAction("img2img");
  showToast("已将图片载入图生图画布");
}

function rerollGalleryItem(id) {
  const item = findGalleryItemById(id);
  if (!item) return;
  restoreRecipeToWorkbench(item);
  randomizeSeed();
  triggerGenerate();
}

async function handleInspectPngUpload(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  await inspectPngFile(file);
  event.target.value = "";
}

async function handleStageDrop(event) {
  event.preventDefault();
  const file = event.dataTransfer?.files?.[0];
  if (file) await inspectPngFile(file);
}

async function inspectPngFile(file) {
  const fd = new FormData();
  fd.append("file", file);
  try {
    const res = await fetch("/api/png/inspect", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "读取 PNG 失败");
    const meta = data.metadata;
    const dataUrl = await new Promise(resolve => {
      const reader = new FileReader();
      reader.onload = e => resolve(e.target.result);
      reader.readAsDataURL(file);
    });

    if (meta.has_nai_metadata) {
      state.pendingInspectMeta = meta;
      state.pendingInspectB64 = dataUrl;
      openInspectPngModal(meta);
    } else {
      setStageLocalImage(dataUrl);
      showToast("已载入图片至画布（未检测到 NovelAI 内嵌参数，可直接用于图生图或 Director）");
    }
  } catch (err) {
    showToast(err.message || "解析图片失败");
  }
}

function openInspectPngModal(meta) {
  const sum = document.getElementById("inspect-png-summary");
  if (sum) {
    sum.innerHTML = `
      <div><span class="text-[var(--text-primary)] font-semibold">来源:</span> ${meta.metadata_source === "stealth_lsb" ? "Stealth Alpha 隐写层" : "PNG 原生元数据"} · 尺寸: ${meta.width || "?"}×${meta.height || "?"}</div>
      <div><span class="text-[var(--text-primary)] font-semibold">模型:</span> ${escapeHtml(meta.model || "未知")} · <span class="text-[var(--text-primary)] font-semibold">Seed:</span> #${meta.seed || 0} · Steps ${meta.steps || 28} · CFG ${meta.scale || 5.0}</div>
      <div class="pt-1 border-t border-[var(--border-hairline)]"><span class="text-[var(--status-success)] font-semibold">Prompt:</span> ${escapeHtml(meta.prompt || "(空)")}</div>
      ${meta.uc ? `<div><span class="text-[var(--status-danger)] font-semibold">UC:</span> ${escapeHtml(meta.uc)}</div>` : ""}
    `;
  }
  document.getElementById("inspect-png-modal")?.classList.remove("hidden");
}

function closeInspectPngModal() {
  document.getElementById("inspect-png-modal")?.classList.add("hidden");
  state.pendingInspectMeta = null;
  state.pendingInspectB64 = "";
}

function confirmInspectPngRestore() {
  const meta = state.pendingInspectMeta;
  const imgB64 = state.pendingInspectB64;
  if (!meta) return closeInspectPngModal();

  const usePrompt = document.getElementById("restore-chk-prompt")?.checked;
  const useArtistOnly = document.getElementById("restore-chk-artist-only")?.checked;
  const useUc = document.getElementById("restore-chk-uc")?.checked;
  const useParams = document.getElementById("restore-chk-params")?.checked;
  const useSeed = document.getElementById("restore-chk-seed")?.checked;
  const useI2I = document.getElementById("restore-chk-i2i")?.checked;

  const filtered = {};
  if (useArtistOnly) {
    applyArtistTagsOnlyToWorkbench(meta.prompt || "");
  } else if (usePrompt) {
    filtered.prompt = meta.prompt || "";
    filtered.characters = meta.characters || [];
  }
  if (useUc) filtered.uc = meta.uc || "";
  if (useParams) {
    if (meta.model) filtered.model = meta.model;
    if (meta.width && meta.height) {
      filtered.width = meta.width;
      filtered.height = meta.height;
    }
    if (meta.steps) filtered.steps = meta.steps;
    if (meta.scale !== undefined) filtered.scale = meta.scale;
    if (meta.sampler) filtered.sampler = meta.sampler;
    if (meta.scheduler) filtered.scheduler = meta.scheduler;
  }
  if (useSeed && meta.seed) {
    filtered.seed = meta.seed;
  }

  if (Object.keys(filtered).length > 0) {
    restoreRecipeToWorkbench(filtered, { partial: true, silent: true });
  }
  if (useSeed && meta.seed) {
    state.seedLocked = true;
    updateSeedLockBtn();
  }

  if (imgB64) {
    setStageLocalImage(imgB64);
    if (useI2I) setWorkbenchAction("img2img");
  }

  closeInspectPngModal();
  showToast("已按勾选项精准应用生成参数");
}

function downloadCurrentStageImage() {
  const url = getActiveStageImageSource();
  if (!url) {
    showToast("当前画布暂无可保存图片");
    return;
  }
  const a = document.createElement("a");
  a.href = url;
  a.download = `nai_studio_${Date.now()}.png`;
  a.click();
}

function openDiffModalWithStage(otherId = null) {
  const list = state.gallery || [];
  if (list.length < 2) {
    showToast("至少需要 2 条生成记录才能进行 A/B 对比");
    return;
  }
  state._diffSourceList = list;
  state._diffFilterQuery = "";
  state._diffFavOnly = false;
  let idxA = list.findIndex(x => Number(x.id) === Number(state.stageItemId));
  if (idxA < 0) idxA = 0;
  let idxB = otherId != null ? list.findIndex(x => Number(x.id) === Number(otherId)) : -1;
  if (idxB < 0 || idxB === idxA) {
    idxB = idxA === 0 ? 1 : 0;
  }
  openDiffModal(idxA, idxB, list);
}

function setDiffViewMode(mode) {
  state._diffViewMode = mode === "side" ? "side" : "swipe";
  openDiffModal(state._diffIdxA ?? 0, state._diffIdxB ?? 1, state._diffSourceList);
}

function swapDiffItems() {
  openDiffModal(state._diffIdxB ?? 1, state._diffIdxA ?? 0, state._diffSourceList);
}

function applyDiffSideRecipe(side) {
  const source = state._diffSourceList || state.gallery || [];
  const idx = side === "B" ? (state._diffIdxB ?? 1) : (state._diffIdxA ?? 0);
  const item = source[idx];
  if (!item) return;
  document.getElementById("diff-modal")?.classList.add("hidden");
  setStageFromGalleryItem(item, true);
}

function sendDiffToAgent() {
  const source = state._diffSourceList || state.gallery || [];
  const a = source[state._diffIdxA ?? 0];
  const b = source[state._diffIdxB ?? 1];
  if (!a || !b) return;
  document.getElementById("diff-modal")?.classList.add("hidden");
  window.toggleAgentWindow?.(true);
  const msg = `请帮我对比分析本地图库中的两张作品（ID #${a.id} 与 ID #${b.id}）：\n- 作品 A (#${a.id}, ${a.model_short}, Seed ${a.seed}, Steps ${a.steps}, CFG ${a.scale}, ${a.sampler})\n- 作品 B (#${b.id}, ${b.model_short}, Seed ${b.seed}, Steps ${b.steps}, CFG ${b.scale}, ${b.sampler})\n请先用视觉工具查看两张图并结合它们的提示词差异，告诉我哪张表现更好、差异原因是什么，以及如何取长补短优化当前工作台配方。`;
  window.quickSendAgent?.(msg);
}

function setDiffTargetSlot(slot) {
  state._diffActiveSlot = slot === "A" ? "A" : "B";
  renderDiffFilmstrip();
  document.getElementById("diff-slot-card-A")?.classList.toggle("border-[var(--status-warning)]", state._diffActiveSlot === "A");
  document.getElementById("diff-slot-card-B")?.classList.toggle("border-[var(--status-success)]", state._diffActiveSlot === "B");
  const hint = document.getElementById("diff-strip-target-hint");
  if (hint) {
    hint.textContent = state._diffActiveSlot === "A" ? "点击缩略图设置 左侧图 A" : "点击缩略图设置 右侧图 B";
    hint.className = state._diffActiveSlot === "A"
      ? "text-[11px] font-medium text-[var(--status-warning)]"
      : "text-[11px] font-medium text-[var(--status-success)]";
  }
}

function stepDiffSlot(slot, delta) {
  const source = state._diffSourceList || state.gallery || [];
  if (source.length < 2) return;
  const curA = state._diffIdxA ?? 0;
  const curB = state._diffIdxB ?? 1;
  if (slot === "A") {
    const nextA = (curA + delta + source.length) % source.length;
    openDiffModal(nextA, curB, source);
  } else {
    const nextB = (curB + delta + source.length) % source.length;
    openDiffModal(curA, nextB, source);
  }
}

function assignDiffThumb(sourceIdx, explicitSlot = null) {
  const source = state._diffSourceList || state.gallery || [];
  if (sourceIdx < 0 || sourceIdx >= source.length) return;
  const target = explicitSlot || (state._diffActiveSlot === "A" ? "A" : "B");
  if (target === "A") {
    openDiffModal(sourceIdx, state._diffIdxB ?? 1, source);
  } else {
    openDiffModal(state._diffIdxA ?? 0, sourceIdx, source);
  }
}

function toggleDiffFavFilter() {
  state._diffFavOnly = !state._diffFavOnly;
  renderDiffFilmstrip();
}

function renderDiffFilmstrip() {
  const strip = document.getElementById("diff-thumb-strip");
  if (!strip) return;
  const source = state._diffSourceList || state.gallery || [];
  const q = (state._diffFilterQuery || "").trim().toLowerCase();
  const favOnly = Boolean(state._diffFavOnly);
  const idxA = state._diffIdxA ?? 0;
  const idxB = state._diffIdxB ?? 1;
  const favBtn = document.getElementById("diff-fav-filter-btn");
  if (favBtn) {
    favBtn.className = favOnly
      ? "spring-btn px-2 py-0.5 rounded-[5px] text-[11px] font-medium bg-[var(--status-warning-tint)] text-[var(--status-warning)] border border-[var(--status-warning)]"
      : "spring-btn px-2 py-0.5 rounded-[5px] ui-btn text-[11px]";
  }

  const filtered = source
    .map((it, origIdx) => ({ it, origIdx }))
    .filter(({ it }) => {
      if (favOnly && !it.favorite) return false;
      if (!q) return true;
      const hay = `${it.seed || ""} ${it.model_short || ""} ${it.notes || ""} ${it.prompt || ""} ${it.filename || ""}`.toLowerCase();
      return hay.includes(q);
    });

  if (!filtered.length) {
    strip.innerHTML = `<div class="text-[11.5px] text-[var(--text-muted)] py-4 px-2">没有匹配的候选作品</div>`;
    return;
  }

  strip.innerHTML = filtered
    .slice(0, 60)
    .map(({ it, origIdx }) => {
      const isA = origIdx === idxA;
      const isB = origIdx === idxB;
      const ringCls = isA && isB
        ? "ring-2 ring-[var(--accent-primary)] border-transparent"
        : isA
          ? "ring-2 ring-[var(--status-warning)] border-transparent"
          : isB
            ? "ring-2 ring-[var(--status-success)] border-transparent"
            : "border-[var(--border-control)] hover:border-[var(--border-hover)]";
      return `
        <div class="group relative shrink-0 w-[62px] rounded-[7px] overflow-hidden border bg-[var(--bg-canvas-well)] cursor-pointer transition-all ${ringCls}" onclick="assignDiffThumb(${origIdx})" title="#${it.seed} · ${escapeHtml(it.model_short)}${it.notes ? ` · ${escapeHtml(it.notes)}` : ""}">
          <img src="${it.image_url}" alt="" loading="lazy" class="w-[62px] h-[76px] object-cover object-top block" />
          ${isA ? `<span class="absolute top-1 left-1 px-1 py-0 rounded-[3px] text-[9.5px] font-bold bg-[var(--status-warning)] text-black leading-tight">A</span>` : ""}
          ${isB ? `<span class="absolute top-1 right-1 px-1 py-0 rounded-[3px] text-[9.5px] font-bold bg-[var(--status-success)] text-black leading-tight">B</span>` : ""}
          <div class="absolute inset-x-0 bottom-0 bg-black/75 px-1 py-0.5 flex items-center justify-between gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
            <button type="button" onclick="event.stopPropagation();assignDiffThumb(${origIdx}, 'A')" class="flex-1 rounded-[3px] bg-amber-400/90 text-black text-[9.5px] font-bold leading-tight py-0.5 hover:bg-amber-300" title="设为左侧图 A">A</button>
            <button type="button" onclick="event.stopPropagation();assignDiffThumb(${origIdx}, 'B')" class="flex-1 rounded-[3px] bg-emerald-400/90 text-black text-[9.5px] font-bold leading-tight py-0.5 hover:bg-emerald-300" title="设为右侧图 B">B</button>
          </div>
        </div>
      `;
    })
    .join("");
}

function openDiffModal(idxA = 0, idxB = 1, customList = null) {
  if (arguments.length === 0) {
    state._diffSourceList = state.gallery;
  } else if (Array.isArray(customList) && customList.length >= 2) {
    state._diffSourceList = customList;
  }
  const source = Array.isArray(state._diffSourceList) && state._diffSourceList.length >= 2
    ? state._diffSourceList
    : state.gallery;
  if (source.length < 2) {
    showToast("至少需要 2 条生成记录才能进行参数差异与卷帘对比");
    return;
  }
  state._diffSourceList = source;
  const safeA = Math.min(Math.max(0, idxA), source.length - 1);
  const safeB = Math.min(Math.max(0, idxB), source.length - 1);
  state._diffIdxA = safeA;
  state._diffIdxB = safeB;
  if (!state._diffActiveSlot) state._diffActiveSlot = "B";
  const viewMode = state._diffViewMode === "side" ? "side" : "swipe";
  const pct = typeof state._diffSwipePct === "number" ? state._diffSwipePct : 50;

  const swipeBtn = document.getElementById("diff-mode-swipe");
  const sideBtn = document.getElementById("diff-mode-side");
  if (swipeBtn) {
    swipeBtn.className = viewMode === "swipe"
      ? "px-2.5 py-0.5 rounded-[5px] seg-pill-active"
      : "px-2.5 py-0.5 rounded-[5px] text-[var(--text-muted)] hover:text-[var(--text-primary)]";
  }
  if (sideBtn) {
    sideBtn.className = viewMode === "side"
      ? "px-2.5 py-0.5 rounded-[5px] seg-pill-active"
      : "px-2.5 py-0.5 rounded-[5px] text-[var(--text-muted)] hover:text-[var(--text-primary)]";
  }

  const a = source[safeA];
  const b = source[safeB];
  const tagsA = parsePromptSegments(a.prompt || "");
  const tagsB = parsePromptSegments(b.prompt || "");
  const setA = new Set(tagsA.map(t => t.toLowerCase()));
  const setB = new Set(tagsB.map(t => t.toLowerCase()));
  const onlyA = tagsA.filter(t => !setB.has(t.toLowerCase()));
  const onlyB = tagsB.filter(t => !setA.has(t.toLowerCase()));
  const sharedCount = tagsA.length - onlyA.length;
  const ucA = parsePromptSegments(a.uc || "");
  const ucB = parsePromptSegments(b.uc || "");
  const ucSetA = new Set(ucA.map(t => t.toLowerCase()));
  const ucSetB = new Set(ucB.map(t => t.toLowerCase()));
  const ucOnlyA = ucA.filter(t => !ucSetB.has(t.toLowerCase()));
  const ucOnlyB = ucB.filter(t => !ucSetA.has(t.toLowerCase()));
  const hasUcDiff = ucOnlyA.length > 0 || ucOnlyB.length > 0;

  const paramRows = [
    ["模型", a.model_short || a.model, b.model_short || b.model],
    ["分辨率", `${a.width}×${a.height}`, `${b.width}×${b.height}`],
    ["步数", String(a.steps), String(b.steps)],
    ["CFG", String(a.scale), String(b.scale)],
    ["采样器", a.sampler || "-", b.sampler || "-"],
    ["Seed", `#${a.seed}`, `#${b.seed}`],
  ];

  const viewportHtml =
    viewMode === "side"
      ? `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="relative rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas-well)] h-[340px] flex items-center justify-center overflow-hidden p-2">
          <img src="${a.image_url}" alt="Image A" class="max-h-full max-w-full object-contain rounded-[6px]" />
          <span class="absolute top-2 left-2 px-2 py-0.5 rounded-[5px] liquid-popover text-[11px] font-mono">A · #${a.seed}</span>
        </div>
        <div class="relative rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas-well)] h-[340px] flex items-center justify-center overflow-hidden p-2">
          <img src="${b.image_url}" alt="Image B" class="max-h-full max-w-full object-contain rounded-[6px]" />
          <span class="absolute top-2 left-2 px-2 py-0.5 rounded-[5px] liquid-popover text-[11px] font-mono">B · #${b.seed}</span>
        </div>
      </div>`
      : `
      <div id="diff-swipe-box" class="diff-compare-wrap" onpointerdown="startDiffSwipe(event)" onpointermove="moveDiffSwipe(event)">
        <img src="${b.image_url}" alt="Image B" />
        <img id="diff-top-img" src="${a.image_url}" alt="Image A" style="clip-path: inset(0 ${100 - pct}% 0 0);" />
        <div id="diff-divider" class="diff-compare-divider" style="left: ${pct}%;"></div>
        <div id="diff-handle" class="diff-compare-handle" style="left: ${pct}%;">⇆</div>
        <span class="absolute top-2 left-2 px-2 py-0.5 rounded-[5px] liquid-popover text-[11.5px] font-mono">A · #${a.seed}</span>
        <span class="absolute top-2 right-2 px-2 py-0.5 rounded-[5px] liquid-popover text-[11.5px] font-mono">B · #${b.seed}</span>
      </div>`;

  const renderDiffChips = (arr, cls) =>
    arr.length
      ? arr.map(t => `<span class="inline-block px-1.5 py-0.5 rounded-[4px] font-mono text-[11px] ${cls}">${escapeHtml(t)}</span>`).join(" ")
      : `<span class="text-[11.5px] text-[var(--text-muted)]">无差异</span>`;

  const activeSlot = state._diffActiveSlot;
  document.getElementById("diff-content").innerHTML = `
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      <div id="diff-slot-card-A" onclick="setDiffTargetSlot('A')" class="p-2 rounded-[10px] ui-subgroup border cursor-pointer transition-colors flex items-center gap-2.5 ${activeSlot === "A" ? "border-[var(--status-warning)]" : "border-[var(--border-hairline)] hover:border-[var(--border-hover)]"}">
        <img src="${a.image_url}" alt="A" class="w-10 h-12 rounded-[6px] object-cover object-top shrink-0 border border-[var(--border-control)]" />
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5">
            <span class="px-1.5 py-0 rounded-[4px] text-[10px] font-bold bg-[var(--status-warning-tint)] text-[var(--status-warning)] whitespace-nowrap shrink-0">左侧图 A</span>
            <span class="font-mono text-[11px] text-[var(--text-primary)] truncate">#${a.seed} · ${escapeHtml(a.model_short)}</span>
          </div>
          <div class="text-[11px] text-[var(--text-muted)] truncate mt-0.5">${escapeHtml(a.notes || a.prompt || a.filename)}</div>
        </div>
        <div class="flex items-center gap-1 shrink-0" onclick="event.stopPropagation()">
          <button type="button" onclick="stepDiffSlot('A', -1)" class="spring-btn w-6 h-6 rounded-[5px] ui-btn flex items-center justify-center text-[11px]" title="上一张">‹</button>
          <button type="button" onclick="stepDiffSlot('A', 1)" class="spring-btn w-6 h-6 rounded-[5px] ui-btn flex items-center justify-center text-[11px]" title="下一张">›</button>
          <button type="button" onclick="applyDiffSideRecipe('A')" class="spring-btn px-2 py-1 rounded-[5px] ui-btn text-[11px]">采用</button>
        </div>
      </div>

      <div id="diff-slot-card-B" onclick="setDiffTargetSlot('B')" class="p-2 rounded-[10px] ui-subgroup border cursor-pointer transition-colors flex items-center gap-2.5 ${activeSlot === "B" ? "border-[var(--status-success)]" : "border-[var(--border-hairline)] hover:border-[var(--border-hover)]"}">
        <img src="${b.image_url}" alt="B" class="w-10 h-12 rounded-[6px] object-cover object-top shrink-0 border border-[var(--border-control)]" />
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5">
            <span class="px-1.5 py-0 rounded-[4px] text-[10px] font-bold bg-[var(--status-success-tint)] text-[var(--status-success)] whitespace-nowrap shrink-0">右侧图 B</span>
            <span class="font-mono text-[11px] text-[var(--text-primary)] truncate">#${b.seed} · ${escapeHtml(b.model_short)}</span>
          </div>
          <div class="text-[11px] text-[var(--text-muted)] truncate mt-0.5">${escapeHtml(b.notes || b.prompt || b.filename)}</div>
        </div>
        <div class="flex items-center gap-1 shrink-0" onclick="event.stopPropagation()">
          <button type="button" onclick="stepDiffSlot('B', -1)" class="spring-btn w-6 h-6 rounded-[5px] ui-btn flex items-center justify-center text-[11px]" title="上一张">‹</button>
          <button type="button" onclick="stepDiffSlot('B', 1)" class="spring-btn w-6 h-6 rounded-[5px] ui-btn flex items-center justify-center text-[11px]" title="下一张">›</button>
          <button type="button" onclick="applyDiffSideRecipe('B')" class="spring-btn px-2 py-1 rounded-[5px] ui-btn text-[11px]">采用</button>
        </div>
      </div>
    </div>

    ${viewportHtml}

    <!-- 可视化缩略图快选胶片条（悬停可直接点 A / B 按钮指定） -->
    <div class="p-2.5 rounded-[10px] ui-subgroup space-y-2">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span id="diff-strip-target-hint" class="text-[11px] font-medium ${activeSlot === "A" ? "text-[var(--status-warning)]" : "text-[var(--status-success)]"}">${activeSlot === "A" ? "点击缩略图设置 左侧图 A" : "点击缩略图设置 右侧图 B"}</span>
          <span class="text-[10.5px] text-[var(--text-muted)] hidden sm:inline">· 悬停缩略图可直接点 A / B 指定</span>
        </div>
        <div class="flex items-center gap-1.5">
          <input type="text" value="${escapeHtml(state._diffFilterQuery || "")}" oninput="state._diffFilterQuery=this.value;renderDiffFilmstrip()" placeholder="筛选画师/提示词/Seed..." class="w-36 sm:w-44 px-2 py-0.5 rounded-[5px] ui-well text-[11px]" />
          <button id="diff-fav-filter-btn" type="button" onclick="toggleDiffFavFilter()" class="spring-btn px-2 py-0.5 rounded-[5px] ui-btn text-[11px]">仅收藏</button>
        </div>
      </div>
      <div id="diff-thumb-strip" class="flex items-center gap-2 overflow-x-auto custom-scroll pb-1"></div>
    </div>

    <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
      ${paramRows
        .map(([lbl, va, vb]) => {
          const changed = va !== vb;
          return `
          <div class="p-2 rounded-[8px] border border-[var(--border-hairline)] ${changed ? "diff-param-changed" : "ui-subgroup"}">
            <div class="text-[10.5px] text-[var(--text-muted)]">${lbl}${changed ? " · 变动" : ""}</div>
            <div class="font-mono text-[11px] text-[var(--text-primary)] truncate" title="A: ${escapeHtml(va)}">A: ${escapeHtml(va)}</div>
            <div class="font-mono text-[11px] ${changed ? "text-[var(--accent-primary)] font-semibold" : "text-[var(--text-secondary)]"} truncate" title="B: ${escapeHtml(vb)}">B: ${escapeHtml(vb)}</div>
          </div>`;
        })
        .join("")}
    </div>

    <div class="p-3 rounded-[10px] ui-subgroup space-y-2">
      <div class="flex items-center justify-between text-[11.5px] text-[var(--text-muted)]">
        <span>提示词标签差异（共有 ${sharedCount} 项相同）</span>
        <button type="button" onclick="sendDiffToAgent()" class="spring-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] ui-btn-accent text-[11.5px] font-medium">
          ${uiIcon("agent", "ui-ic-sm")}
          <span>发给 Agent 对比分析</span>
        </button>
      </div>
      <div class="space-y-1.5">
        <div class="flex flex-wrap items-center gap-1"><span class="text-[11px] font-medium text-[var(--status-warning)] mr-1">仅在 A (${onlyA.length}):</span>${renderDiffChips(onlyA, "bg-[var(--status-warning-tint)] text-[var(--status-warning)]")}</div>
        <div class="flex flex-wrap items-center gap-1"><span class="text-[11px] font-medium text-[var(--status-success)] mr-1">仅在 B (${onlyB.length}):</span>${renderDiffChips(onlyB, "bg-[var(--status-success-tint)] text-[var(--status-success)]")}</div>
        ${
          hasUcDiff
            ? `<div class="pt-1.5 mt-1.5 border-t border-[var(--border-hairline)] space-y-1">
                <div class="text-[10.5px] text-[var(--text-muted)]">负面词 (UC) 差异</div>
                <div class="flex flex-wrap items-center gap-1"><span class="text-[10.5px] text-[var(--status-warning)] mr-1">UC 仅 A (${ucOnlyA.length}):</span>${renderDiffChips(ucOnlyA, "bg-[var(--status-warning-tint)] text-[var(--status-warning)]")}</div>
                <div class="flex flex-wrap items-center gap-1"><span class="text-[10.5px] text-[var(--status-success)] mr-1">UC 仅 B (${ucOnlyB.length}):</span>${renderDiffChips(ucOnlyB, "bg-[var(--status-success-tint)] text-[var(--status-success)]")}</div>
              </div>`
            : ""
        }
      </div>
    </div>
  `;
  renderDiffFilmstrip();
  document.getElementById("diff-modal").classList.remove("hidden");
}

function setDiffSwipePct(pct) {
  const clamped = Math.max(2, Math.min(98, pct));
  state._diffSwipePct = clamped;
  const topImg = document.getElementById("diff-top-img");
  const div = document.getElementById("diff-divider");
  const hdl = document.getElementById("diff-handle");
  if (topImg) topImg.style.clipPath = `inset(0 ${100 - clamped}% 0 0)`;
  if (div) div.style.left = `${clamped}%`;
  if (hdl) hdl.style.left = `${clamped}%`;
}

let _swipingDiff = false;
function startDiffSwipe(e) {
  _swipingDiff = true;
  e.preventDefault();
  try {
    e.currentTarget?.setPointerCapture?.(e.pointerId);
  } catch (err) {}
  moveDiffSwipe(e);
}
window.addEventListener("pointerup", () => {
  _swipingDiff = false;
});
window.addEventListener("pointercancel", () => {
  _swipingDiff = false;
});
function moveDiffSwipe(e) {
  if (!_swipingDiff) return;
  const box = document.getElementById("diff-swipe-box");
  if (!box) return;
  const r = box.getBoundingClientRect();
  setDiffSwipePct(((e.clientX - r.left) / r.width) * 100);
}

// ================= Tab 2: Artist Catalog & Mixer =================
function getArtistCategories() {
  const preferred = ["厚涂光影", "清透水彩", "幻彩插画", "日系轻小说", "赛博冷调", "私人收藏"];
  const present = new Set((state.artists || []).map(a => a.category).filter(Boolean));
  const ordered = preferred.filter(c => present.has(c));
  [...present].sort().forEach(c => {
    if (!ordered.includes(c)) ordered.push(c);
  });
  return ordered;
}

function renderArtistCatPills() {
  const wrap = document.getElementById("artist-cat-pills");
  if (!wrap) return;
  const total = state.artists.length;
  const favCount = state.artists.filter(a => a.favorite).length;
  const cats = getArtistCategories();
  const catBtn = (cat, label, count) => {
    const active = state.artistCatFilter === cat ? "is-active" : "";
    return `<button onclick="filterArtistsByCat('${escapeHtml(cat)}')" data-cat="${escapeHtml(cat)}" class="artist-cat-btn spring-btn px-2.5 py-1 rounded-[6px] ui-btn text-[12px] ${active}">${escapeHtml(label)} <span class="font-mono text-[11px] opacity-70">${count}</span></button>`;
  };
  wrap.innerHTML = [
    catBtn("all", "全部", total),
    catBtn("fav", "我的收藏", favCount),
    ...cats.map(c => catBtn(c, c, state.artists.filter(a => a.category === c).length)),
  ].join("");
  renderArtistStyleTagPills();
}

function renderArtistStyleTagPills() {
  const wrap = document.getElementById("artist-style-tag-pills");
  if (!wrap) return;
  const counts = new Map();
  state.artists.forEach(a => {
    (a.style_tags || []).forEach(t => {
      const tag = String(t || "").trim();
      if (!tag) return;
      counts.set(tag, (counts.get(tag) || 0) + 1);
    });
  });
  if (!counts.size) {
    wrap.innerHTML = `<span class="text-[var(--text-muted)]">多维标签：暂无</span>`;
    return;
  }
  const expanded = Boolean(state.artistTagsExpanded);
  wrap.className = expanded
    ? "flex items-center gap-1.5 flex-wrap text-[11.5px] py-0.5"
    : "flex items-center gap-1.5 overflow-x-auto no-scrollbar whitespace-nowrap text-[11.5px] py-0.5";
  const allSorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-Hans-CN"));
  const shownTags = expanded ? allSorted.slice(0, 28) : allSorted.slice(0, 12);
  const tagBtn = (tag, label, cnt) => {
    const active = state.artistTagFilter === tag ? "is-active" : "";
    return `<button type="button" onclick="filterArtistsByStyleTag('${escapeHtml(tag).replace(/'/g, "\\'")}')" class="artist-cat-btn spring-btn px-2 py-0.5 rounded-[5px] ui-btn text-[11px] shrink-0 ${active}">${escapeHtml(label)}${cnt !== null ? ` <span class="font-mono opacity-65">${cnt}</span>` : ""}</button>`;
  };
  const expandBtn = allSorted.length > 12
    ? `<button type="button" onclick="toggleArtistTagsExpand()" class="spring-btn px-2 py-0.5 rounded-[5px] ui-btn-ghost text-[11px] text-[var(--accent-primary)] shrink-0">${expanded ? "收起 ▴" : `全部标签 (${allSorted.length}) ▾`}</button>`
    : "";
  wrap.innerHTML = [
    `<span class="text-[var(--text-muted)] shrink-0 mr-0.5">风格维度:</span>`,
    tagBtn("all", "不限", null),
    ...shownTags.map(([tag, cnt]) => tagBtn(tag, tag, cnt)),
    expandBtn,
  ].join("");
}

function toggleArtistTagsExpand() {
  state.artistTagsExpanded = !state.artistTagsExpanded;
  renderArtistStyleTagPills();
}

function filterArtistsByStyleTag(tag) {
  state.artistTagFilter = state.artistTagFilter === tag && tag !== "all" ? "all" : (tag || "all");
  renderArtistStyleTagPills();
  renderArtistsGrid();
}

function filterArtistsByCat(cat) {
  state.artistCatFilter = cat;
  renderArtistCatPills();
  renderArtistsGrid();
}

function clearArtistSearch() {
  const inp = document.getElementById("artist-search-input");
  if (inp) inp.value = "";
  renderArtistsGrid();
}

function selectArtistSort(val) {
  state.artistSort = val || "fav_first";
  toggleGlassSelect("artist-sort-select", false);
  renderArtistSortSelect();
  renderArtistsGrid();
}

function renderArtistSortSelect() {
  renderSimpleGlassSelect(
    "artist-sort-select",
    [
      { value: "fav_first", label: "收藏置顶" },
      { value: "posts_desc", label: "Danbooru 热度 ↓" },
      { value: "name_asc", label: "名称 A–Z" },
      { value: "newest", label: "最新添加" },
      { value: "missing_preview", label: "仅看缺失预览" },
    ],
    state.artistSort,
    "selectArtistSort"
  );
}

function resetArtistFilters() {
  state.artistCatFilter = "all";
  state.artistTagFilter = "all";
  const inp = document.getElementById("artist-search-input");
  if (inp) inp.value = "";
  state.artistSort = "fav_first";
  renderArtistSortSelect();
  renderArtistCatPills();
  renderArtistsGrid();
}

function getFilteredSortedArtists() {
  const qRaw = (document.getElementById("artist-search-input")?.value || "").trim();
  const qTokens = qRaw ? qRaw.toLowerCase().split(/[\s,，/|]+/).filter(Boolean) : [];
  const sortMode = state.artistSort || "fav_first";

  let filtered = state.artists.filter(a => {
    if (state.artistCatFilter === "fav" && !a.favorite) return false;
    if (state.artistCatFilter !== "all" && state.artistCatFilter !== "fav" && a.category !== state.artistCatFilter) return false;
    if (state.artistTagFilter && state.artistTagFilter !== "all") {
      const tags = (a.style_tags || []).map(t => String(t).toLowerCase());
      if (!tags.includes(state.artistTagFilter.toLowerCase())) return false;
    }
    if (sortMode === "missing_preview" && a.preview_url) return false;
    if (qTokens.length) {
      const blob = [
        a.name,
        a.tag,
        a.category,
        (a.style_tags || []).join(" "),
        a.aliases,
        a.sample_tags,
        a.weight_hint,
        a.desc,
        a.notes,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!qTokens.every(tok => blob.includes(tok))) return false;
    }
    return true;
  });

  if (sortMode === "name_asc") {
    filtered = [...filtered].sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "zh-Hans-CN"));
  } else if (sortMode === "newest") {
    filtered = [...filtered].sort((a, b) => (b.id || 0) - (a.id || 0));
  } else if (sortMode === "posts_desc") {
    filtered = [...filtered].sort((a, b) => (Number(b.post_count) || 0) - (Number(a.post_count) || 0) || (b.favorite ? 1 : 0) - (a.favorite ? 1 : 0));
  } else {
    filtered = [...filtered].sort((a, b) => (b.favorite ? 1 : 0) - (a.favorite ? 1 : 0) || (a.id || 0) - (b.id || 0));
  }
  return { filtered, qRaw, sortMode };
}

function formatPostCountBadge(postCount) {
  const n = Number(postCount || 0);
  if (n <= 0) return "";
  if (n >= 500) return `${n}帖·高熟度`;
  if (n >= 150) return `${n}帖·主力`;
  return `${n}帖·辅料`;
}

function renderArtistsGrid() {
  const grid = document.getElementById("artists-grid");
  if (!grid) return;
  const { filtered, qRaw, sortMode } = getFilteredSortedArtists();
  const clearBtn = document.getElementById("artist-search-clear");
  if (clearBtn) clearBtn.classList.toggle("hidden", !qRaw);

  const renderKey = `${state.artistCatFilter}|${state.artistTagFilter}|${sortMode}|${qRaw}|${filtered
    .map(a =>
      `${a.id}:${a.favorite ? 1 : 0}:${a.preview_url || ""}:${a.name}:${a.tag}:${a.category}:${a.post_count || 0}:${a.weight_hint || ""}:${(a.style_tags || []).join("+")}:${a.aliases || ""}:${a.desc || ""}:${a.notes || ""}:${(a.urls || []).join("+")}:${state.artistPreviewInFlight.has(a.id) ? 1 : 0}`
    )
    .join(",")}`;
  if (grid.dataset.renderKey === renderKey) return;
  grid.dataset.renderKey = renderKey;

  if (!filtered.length) {
    grid.innerHTML = `
      <div class="col-span-full py-14 flex flex-col items-center justify-center gap-3 text-center">
        <div class="ui-body text-[var(--text-muted)]">没有匹配的画师记录</div>
        <button type="button" onclick="resetArtistFilters()" class="spring-btn px-3 py-1 rounded-[6px] ui-btn text-[12px]">重置筛选条件</button>
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered
    .map(a => {
      const hasPreview = Boolean(a.preview_url);
      const isGeneratingPrev = state.artistPreviewInFlight.has(a.id);
      const postCount = Number(a.post_count || 0);
      const styleTags = Array.isArray(a.style_tags) ? a.style_tags : [];
      const shownTags = styleTags.slice(0, 2);
      const extraTagCnt = Math.max(0, styleTags.length - shownTags.length);
      const shortDesc = a.desc || a.notes || "暂无画风描述";
      const previewHtml = hasPreview
        ? `<img src="${a.preview_url}" alt="${escapeHtml(a.name)}" loading="lazy" decoding="async" onclick="openArtistDetailModal(${a.id})" onerror="this.onerror=null;this.classList.add('hidden');this.nextElementSibling?.classList.remove('hidden');" class="w-full h-full object-cover object-top transition-opacity duration-150 group-hover:opacity-95 cursor-pointer" />
           <div onclick="openArtistDetailModal(${a.id})" class="hidden w-full h-full ui-stage-well flex flex-col items-center justify-center p-4 text-center cursor-pointer">
             <div class="ui-title text-[var(--text-primary)]">${escapeHtml(a.name)}</div>
             <div class="text-[12px] font-mono text-[var(--text-secondary)] mt-1">${escapeHtml(a.tag)}</div>
             <div class="mt-3 text-[11.5px] px-2.5 py-1 rounded-[6px] ui-badge text-[var(--status-warning)]">预览图文件丢失，请重新生成</div>
           </div>`
        : `<div onclick="openArtistDetailModal(${a.id})" class="w-full h-full ui-stage-well flex flex-col items-center justify-center p-4 text-center border-b border-[var(--border-hairline)] cursor-pointer">
             <div class="ui-title text-[var(--text-primary)]">${escapeHtml(a.name)}</div>
             <div class="text-[12px] font-mono text-[var(--text-secondary)] mt-1">${escapeHtml(a.tag)}</div>
             <div class="mt-3 text-[11.5px] px-2.5 py-1 rounded-[6px] ui-badge text-[var(--text-muted)]">点击生成标准预览图</div>
           </div>`;

      return `
        <div class="studio-grid-card rounded-[11px] ui-card overflow-hidden flex flex-col group">
          <div class="relative shrink-0 aspect-[4/5] overflow-hidden bg-[var(--bg-canvas-well)] artwork-inner-frame">
            ${previewHtml}
            <!-- 把画面还给画作：顶部仅保留右上角轻量收藏标，编辑/重绘收进底部与详情 -->
            <button onclick="toggleArtistFav(${a.id})" aria-label="收藏画师" title="${a.favorite ? "取消收藏" : "收藏画师"}" class="spring-btn absolute top-2 right-2 w-7 h-7 rounded-[7px] studio-hud flex items-center justify-center ${a.favorite ? "text-[var(--status-warning)] opacity-100" : "text-[var(--text-muted)] opacity-0 group-hover:opacity-100"} transition-opacity">
              ${uiIcon("star")}
            </button>
            <div class="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-1 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
              <span class="px-2 py-0.5 rounded-[5px] studio-hud text-[10.5px] font-medium truncate">${escapeHtml(a.category)}</span>
              ${postCount > 0 ? `<span class="px-1.5 py-0.5 rounded-[5px] studio-hud text-[10px] font-mono">${postCount}帖</span>` : ""}
            </div>
          </div>
          <div class="p-3 space-y-2 flex-1 flex flex-col justify-between">
            <div class="space-y-1.5">
              <div class="flex items-center justify-between gap-1.5">
                <button type="button" onclick="openArtistDetailModal(${a.id})" class="ui-section truncate text-left hover:text-[var(--accent-primary)] transition-colors" title="点击查看完整档案">${escapeHtml(a.name)}</button>
                <button type="button" onclick="copyArtistTag(${a.id})" title="点击复制画师 Tag" class="selectable-text text-[11px] font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)] truncate max-w-[48%] text-right">${escapeHtml(a.tag.replace(/^artist:/i, ""))}</button>
              </div>
              <div class="flex items-center flex-wrap gap-1">
                ${shownTags.map(t => `<button type="button" onclick="filterArtistsByStyleTag('${escapeHtml(t).replace(/'/g, "\\'")}')" class="px-1.5 py-0.5 rounded-[4px] ui-badge text-[10.5px] text-[var(--text-secondary)] hover:text-[var(--accent-primary)] transition-colors">${escapeHtml(t)}</button>`).join("")}
                ${extraTagCnt > 0 ? `<button type="button" onclick="openArtistDetailModal(${a.id})" class="px-1.5 py-0.5 rounded-[4px] ui-badge text-[10px] font-mono text-[var(--text-muted)]" title="查看全部 ${styleTags.length} 个风格标签">+${extraTagCnt}</button>` : ""}
              </div>
              <p onclick="openArtistDetailModal(${a.id})" title="点击查看完整档案与实测混搭笔记" class="text-[12px] text-[var(--text-muted)] line-clamp-2 leading-snug cursor-pointer hover:text-[var(--text-secondary)] transition-colors">${escapeHtml(shortDesc)}</p>
            </div>
            <div class="flex items-center gap-1 pt-1.5 border-t border-[var(--border-hairline)] text-[12px]">
              <button onclick="useArtistById(${a.id})" class="spring-btn flex-1 py-1 rounded-[6px] ui-btn font-medium">选用</button>
              <button onclick="addArtistByIdToMixer(${a.id})" class="spring-btn flex-1 py-1 rounded-[6px] ui-btn">+ 混合</button>
              <button onclick="openArtistDetailModal(${a.id})" class="spring-btn w-7 h-7 rounded-[6px] ui-btn-ghost flex items-center justify-center text-[var(--text-secondary)] shrink-0" title="查看完整画师档案与混搭笔记">
                ${uiIcon("book", "ui-ic-sm")}
              </button>
              <button id="gen-card-btn-${a.id}" ${isGeneratingPrev ? "disabled" : ""} onclick="generateArtistCard(${a.id})" class="spring-btn w-7 h-7 rounded-[6px] ui-btn-ghost flex items-center justify-center ${isGeneratingPrev ? "text-[var(--status-warning)] animate-spin" : "text-[var(--text-muted)] hover:text-[var(--status-success)]"} shrink-0" title="${isGeneratingPrev ? "生成预览中..." : hasPreview ? "重绘标准预览图 (0 Anlas)" : "生成标准预览图 (0 Anlas)"}">
                ${uiIcon("refresh", "ui-ic-sm")}
              </button>
            </div>
          </div>
        </div>
      `;
    })
    .join("");
}

function openArtistPreviewLightbox(artistId) {
  const a = state.artists.find(x => x.id === artistId);
  if (!a || !a.preview_url) return;
  const img = document.getElementById("lightbox-img");
  const cap = document.getElementById("lightbox-caption");
  state.lightboxIdx = -1;
  document.querySelectorAll('#lightbox-modal [onclick*="navigateLightbox"]').forEach(btn => {
    btn.disabled = true;
  });
  if (img) img.src = a.preview_url;
  if (cap) cap.textContent = `${a.name} · ${a.tag} (${a.category})`;
  document.getElementById("lightbox-modal")?.classList.remove("hidden");
}

async function copyArtistTag(artistId) {
  const a = state.artists.find(x => x.id === artistId);
  if (!a) return;
  try {
    await navigator.clipboard.writeText(a.tag);
    showToast(`已复制画师 Tag：${a.tag}`);
  } catch (e) {
    showToast(`画师 Tag：${a.tag}`);
  }
}

async function toggleArtistFav(artistId) {
  if (state.favArtistLocks.has(artistId)) return;
  const idx = state.artists.findIndex(x => x.id === artistId);
  if (idx === -1) return;
  state.favArtistLocks.add(artistId);
  const prevFav = Boolean(state.artists[idx].favorite);
  state.artists[idx].favorite = !prevFav;
  renderArtistCatPills();
  renderArtistsGrid();
  if (state.artistDetailId === artistId) renderArtistDetailModal();
  try {
    const res = await fetch(`/api/artists/${artistId}/favorite`, { method: "POST" });
    const data = await res.json();
    if (!res.ok) throw new Error("收藏同步失败");
    if (data.artist) {
      const latestIdx = state.artists.findIndex(x => x.id === artistId);
      if (latestIdx !== -1) state.artists[latestIdx] = data.artist;
      renderArtistCatPills();
      renderArtistsGrid();
      if (state.artistDetailId === artistId) renderArtistDetailModal();
    }
  } catch (e) {
    const latestIdx = state.artists.findIndex(x => x.id === artistId);
    if (latestIdx !== -1) state.artists[latestIdx].favorite = prevFav;
    renderArtistCatPills();
    renderArtistsGrid();
    if (state.artistDetailId === artistId) renderArtistDetailModal();
    showToast("收藏状态同步失败");
  } finally {
    state.favArtistLocks.delete(artistId);
  }
}

async function generateArtistCard(artistId, modelId = "nai-diffusion-4-5-full") {
  if (state.artistPreviewInFlight.has(artistId)) {
    showToast("该画师预览图正在生成中...");
    return;
  }
  state.artistPreviewInFlight.add(artistId);
  renderArtistsGrid();
  if (state.artistDetailId === artistId) renderArtistDetailModal();
  showToast(`正在调用 NovelAI (${modelId === "nai-diffusion-5-full" ? "V5" : "V4.5"} · 0 Anlas) 生成该画师标准预览图...`);
  try {
    const res = await fetch(`/api/artists/${artistId}/generate-preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: modelId || "nai-diffusion-4-5-full" }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "生成预览图失败");
    if (data.artist) {
      const idx = state.artists.findIndex(x => x.id === artistId);
      if (idx !== -1) state.artists[idx] = data.artist;
      showToast(`已生成并保存 ${data.artist.name} 的画风预览图`);
    }
  } catch (err) {
    showToast(err.message || "生成预览图失败");
  } finally {
    state.artistPreviewInFlight.delete(artistId);
    renderArtistsGrid();
    if (state.artistDetailId === artistId) renderArtistDetailModal();
  }
}

function injectArtistsIntoPrompt(items, toastLabel) {
  const ta = document.getElementById("prompt-input");
  const mixStr = formatMixString(items);
  if (ta && mixStr) {
    const knownTags = new Set((state.artists || []).map(a => String(a.tag || "").trim().toLowerCase()));
    const kept = parsePromptSegments(ta.value).filter(seg => {
      const clean = seg.replace(/^\{+|\[+|\}+|\]+$/g, "").replace(/^-?\d+(?:\.\d+)?::|::$/g, "").trim().toLowerCase();
      return !(clean.startsWith("artist:") || knownTags.has(clean));
    });
    kept.push(mixStr);
    ta.value = kept.join(", ");
  }
  state.activeArtistMix = [];
  renderActiveArtistMixBar();
  switchTab("workbench");
  switchInspectorTab("prompts");
  switchPromptSide("pos");
  syncPromptImmediateVisuals("pos");
  runPromptLinter("pos");
  if (state.promptWorkspaceMode === "structured") syncClassicToStructured();
  const wrap = document.getElementById("prompt-editor-wrap");
  if (wrap) {
    wrap.style.borderColor = "var(--border-focus)";
    setTimeout(() => { wrap.style.borderColor = ""; }, 900);
  }
  showToast(toastLabel || `已将画师风格写入提示词框：${mixStr}`);
}

function useArtistById(artistId) {
  const a = state.artists.find(x => x.id === artistId);
  if (!a) return;
  useSingleArtist(a.tag, a.name);
}

function addArtistByIdToMixer(artistId) {
  const a = state.artists.find(x => x.id === artistId);
  if (!a) return;
  addArtistToMixer(a.tag, a.name);
}

function useSingleArtist(tag, name) {
  injectArtistsIntoPrompt([{ tag, name, weight: 1.0 }], `已将画师「${name}」加入提示词框`);
}

function addArtistToMixer(tag, name) {
  const existing = state.mixerItems.find(x => x.tag === tag);
  if (existing) {
    existing.weight = Math.min(2.0, Math.round((existing.weight + 0.1) * 100) / 100);
  } else {
    state.mixerItems.push({ tag, name, weight: 0.8 });
  }
  renderMixer();
  showToast(`已将 ${name} 加入右侧混合器`);
}

function formatMixString(items) {
  const spec = state.models[state.currentModel];
  const useNum = !spec || spec.supports_numeric_weight;
  return items
    .map(it => {
      const w = Number(it.weight || 1.0);
      if (useNum) {
        return Math.abs(w - 1.0) < 0.03 ? it.tag : `${w.toFixed(2).replace(/\.?0+$/, "")}::${it.tag}::`;
      } else {
        const steps = Math.max(-6, Math.min(6, Math.round(Math.log(w) / Math.log(1.05))));
        if (steps > 0) return "{".repeat(steps) + it.tag + "}".repeat(steps);
        if (steps < 0) return "[".repeat(Math.abs(steps)) + it.tag + "]".repeat(Math.abs(steps));
        return it.tag;
      }
    })
    .join(", ");
}

function updateMixerSlotWeight(idx, rawVal) {
  const it = state.mixerItems[idx];
  if (!it) return;
  const w = Math.max(0.1, Math.min(2.0, Math.round(parseFloat(rawVal) * 20) / 20));
  it.weight = w;
  const slider = document.getElementById(`mixer-slider-${idx}`);
  if (slider) slider.value = String(w);
  const weightEl = document.getElementById(`mixer-weight-${idx}`);
  if (weightEl) weightEl.textContent = Number(w).toFixed(2);
  const out = document.getElementById("mixer-preview-output");
  if (out) out.textContent = formatMixString(state.mixerItems);
  const wrap = document.getElementById("mixer-slots");
  if (wrap) {
    wrap.dataset.renderKey = state.mixerItems.map(x => `${x.tag}:${Number(x.weight).toFixed(2)}`).join("|") + `|${state.currentModel}`;
  }
}

function stepMixerWeight(idx, delta) {
  const it = state.mixerItems[idx];
  if (!it) return;
  updateMixerSlotWeight(idx, Number(it.weight || 1.0) + delta);
}

function moveMixerSlot(idx, dir) {
  const target = idx + dir;
  if (target < 0 || target >= state.mixerItems.length) return;
  const arr = state.mixerItems;
  [arr[idx], arr[target]] = [arr[target], arr[idx]];
  renderMixer();
}

function removeMixerSlot(idx) {
  state.mixerItems.splice(idx, 1);
  renderMixer();
}

function renderMixer() {
  const wrap = document.getElementById("mixer-slots");
  const out = document.getElementById("mixer-preview-output");
  if (!wrap || !out) return;

  const renderKey = state.mixerItems.map(x => `${x.tag}:${Number(x.weight).toFixed(2)}`).join("|") + `|${state.currentModel}`;
  if (wrap.dataset.renderKey === renderKey) return;
  wrap.dataset.renderKey = renderKey;

  if (!state.mixerItems.length) {
    wrap.innerHTML = `<div class="ui-body text-[var(--text-muted)] py-4 text-center">从左侧点击「+ 混合」添加多位画师调配比例</div>`;
    out.textContent = "尚未添加混合画师";
    return;
  }

  wrap.innerHTML = state.mixerItems
    .map(
      (it, idx) => `
      <div class="p-3 rounded-[10px] ui-card space-y-2">
        <div class="flex items-center justify-between gap-2 ui-body">
          <span class="font-semibold truncate">${escapeHtml(it.name)} <span class="text-[11.5px] font-mono text-[var(--text-muted)]">(${escapeHtml(it.tag)})</span></span>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" onclick="moveMixerSlot(${idx}, -1)" ${idx === 0 ? "disabled" : ""} class="spring-btn px-1.5 py-0.5 rounded-[4px] ui-btn text-[11px]" title="前移顺序">↑</button>
            <button type="button" onclick="moveMixerSlot(${idx}, 1)" ${idx === state.mixerItems.length - 1 ? "disabled" : ""} class="spring-btn px-1.5 py-0.5 rounded-[4px] ui-btn text-[11px]" title="后移顺序">↓</button>
            <button type="button" onclick="removeMixerSlot(${idx})" class="text-[12px] text-[var(--status-danger)] px-1">移除</button>
          </div>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" onclick="stepMixerWeight(${idx}, -0.05)" class="spring-btn w-6 h-6 rounded-[5px] ui-btn text-[12px] font-mono">−</button>
          <input id="mixer-slider-${idx}" type="range" min="0.1" max="2.0" step="0.05" value="${it.weight}" oninput="updateMixerSlotWeight(${idx}, this.value)" class="flex-1" />
          <button type="button" onclick="stepMixerWeight(${idx}, 0.05)" class="spring-btn w-6 h-6 rounded-[5px] ui-btn text-[12px] font-mono">+</button>
          <span id="mixer-weight-${idx}" class="font-mono text-[12.5px] w-10 text-right text-[var(--text-primary)] tabular-nums">${Number(it.weight).toFixed(2)}</span>
        </div>
      </div>
    `
    )
    .join("");

  out.textContent = formatMixString(state.mixerItems);
}

async function copyMixerOutput() {
  if (!state.mixerItems.length) {
    showToast("当前未添加混合画师");
    return;
  }
  const txt = formatMixString(state.mixerItems);
  try {
    await navigator.clipboard.writeText(txt);
    showToast("已复制实时画师权重语法");
  } catch (e) {
    showToast(txt);
  }
}

function clearMixer() {
  state.mixerItems = [];
  renderMixer();
}

function applyMixerToWorkbench() {
  if (!state.mixerItems.length) {
    showToast("请先添加至少一位画师");
    return;
  }
  injectArtistsIntoPrompt(state.mixerItems, "已将混合画师权重写入提示词框");
}

function renderActiveArtistMixBar() {
  const bar = document.getElementById("active-artist-mix-bar");
  const txt = document.getElementById("active-artist-mix-text");
  if (!bar || !txt) return;
  if (!state.activeArtistMix.length) {
    bar.classList.add("hidden");
    return;
  }
  bar.classList.remove("hidden");
  txt.textContent = formatMixString(state.activeArtistMix);
}

function clearActiveArtistMix() {
  state.activeArtistMix = [];
  renderActiveArtistMixBar();
}

function renderMixPresets() {
  const wrap = document.getElementById("mix-presets-list");
  if (!wrap) return;
  if (!state.mixPresets.length) {
    wrap.innerHTML = `<div class="text-[12px] text-[var(--text-muted)] py-2 text-center">暂无已保存方案</div>`;
    return;
  }
  wrap.innerHTML = state.mixPresets
    .map(
      p => `
      <div class="flex items-center justify-between gap-2 p-2 rounded-[10px] ui-card text-[12.5px]">
        <div class="min-w-0 flex-1">
          <div class="font-medium truncate">${escapeHtml(p.name)}</div>
          <div class="text-[11.5px] font-mono text-[var(--text-muted)] truncate">${escapeHtml(formatMixString(p.items || []))}</div>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <button onclick="loadMixPresetById(${p.id})" class="spring-btn px-2 py-1 rounded-[5px] ui-btn text-[11.5px]">载入</button>
          <button onclick="applyMixPresetById(${p.id})" class="spring-btn px-2 py-1 rounded-[5px] ui-btn text-[11.5px]" title="直接写入工作台提示词">应用</button>
          <button onclick="deleteMixPresetById(${p.id})" class="spring-btn px-1.5 py-1 rounded-[5px] ui-btn text-[11.5px] text-[var(--status-danger)]" title="删除该方案">×</button>
        </div>
      </div>
    `
    )
    .join("");
}

function loadMixPresetById(id) {
  const p = state.mixPresets.find(x => x.id === id);
  if (!p) return;
  state.mixerItems = JSON.parse(JSON.stringify(p.items || []));
  renderMixer();
  showToast(`已载入方案「${p.name}」至画风混合器`);
}

function applyMixPresetById(id) {
  const p = state.mixPresets.find(x => x.id === id);
  if (!p || !(p.items || []).length) return;
  injectArtistsIntoPrompt(p.items, `已将混合方案「${p.name}」写入提示词框`);
}

async function deleteMixPresetById(id) {
  return runLockedOp(`del_mix_${id}`, async () => {
    const p = state.mixPresets.find(x => x.id === id);
    try {
      const res = await fetch(`/api/mix-presets/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("删除失败");
      state.mixPresets = state.mixPresets.filter(x => x.id !== id);
      renderMixPresets();
      showToast(`已删除方案${p ? `「${p.name}」` : ""}`);
    } catch (e) {
      showToast("删除混合方案失败");
    }
  });
}

async function saveCurrentMixPreset() {
  if (!state.mixerItems.length) {
    showToast("混合器为空，无法保存");
    return;
  }
  return runLockedOp("save_mix_preset", async () => {
    const nameInput = document.getElementById("mix-preset-name-input");
    const customName = nameInput ? nameInput.value.trim() : "";
    const name = customName || state.mixerItems.map(x => `${x.name}(${x.weight})`).join(" + ");
    try {
      const res = await fetch("/api/mix-presets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, items: state.mixerItems }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "保存失败");
      if (data.preset) {
        state.mixPresets.unshift(data.preset);
        if (nameInput) nameInput.value = "";
        renderMixPresets();
        showToast(`已保存混合方案：${name}`);
      }
    } catch (err) {
      showToast(err.message || "保存混合方案失败");
    }
  });
}

function toggleCustomArtistModal(show) {
  if (!show) state.artistEditingId = null;
  document.getElementById("custom-artist-modal")?.classList.toggle("hidden", !show);
}

function selectArtistModalCat(val) {
  state.artistModalCategory = val || "私人收藏";
  toggleGlassSelect("artist-cat-select", false);
  renderArtistModalCatSelect();
}

function renderArtistModalCatSelect() {
  const baseCats = ["私人收藏", "厚涂光影", "清透水彩", "幻彩插画", "日系轻小说", "赛博冷调"];
  if (state.artistModalCategory && !baseCats.includes(state.artistModalCategory)) {
    baseCats.unshift(state.artistModalCategory);
  }
  renderSimpleGlassSelect(
    "artist-cat-select",
    baseCats.map(c => ({ value: c, label: c })),
    state.artistModalCategory || "私人收藏",
    "selectArtistModalCat"
  );
}

function openArtistModal(artistId = null) {
  const isEdit = artistId !== null && artistId !== undefined;
  state.artistEditingId = isEdit ? artistId : null;
  const artist = isEdit ? state.artists.find(x => x.id === artistId) : null;

  const titleEl = document.getElementById("artist-modal-title");
  const hintEl = document.getElementById("artist-modal-hint");
  const delBtn = document.getElementById("delete-artist-modal-btn");
  const subBtn = document.getElementById("create-artist-submit-btn");

  const nameIn = document.getElementById("new-artist-name");
  const tagIn = document.getElementById("new-artist-tag");
  const aliasesIn = document.getElementById("new-artist-aliases");
  const styleTagsIn = document.getElementById("new-artist-style-tags");
  const weightHintIn = document.getElementById("new-artist-weight-hint");
  const descIn = document.getElementById("new-artist-desc");
  const notesIn = document.getElementById("new-artist-notes");
  const urlsIn = document.getElementById("new-artist-urls");
  const sampleIn = document.getElementById("new-artist-sample");

  if (artist) {
    if (titleEl) titleEl.textContent = `编辑画师：${artist.name}`;
    if (hintEl) hintEl.textContent = "编辑画师完整档案（多维标签、建议权重、简介与长笔记），保存后同步供 Agent 检索；如需刷新封面图，可点击「重绘预览」。";
    if (delBtn) delBtn.classList.remove("hidden");
    if (subBtn) subBtn.textContent = "保存修改";
    if (nameIn) nameIn.value = artist.name || "";
    state.artistModalCategory = artist.category || "私人收藏";
    if (tagIn) tagIn.value = artist.tag || "";
    if (aliasesIn) aliasesIn.value = artist.aliases || "";
    if (styleTagsIn) styleTagsIn.value = (artist.style_tags || []).join(", ");
    if (weightHintIn) weightHintIn.value = artist.weight_hint || "";
    if (descIn) descIn.value = artist.desc || "";
    if (notesIn) notesIn.value = artist.notes || "";
    if (urlsIn) urlsIn.value = (artist.urls || []).join("\n");
    if (sampleIn) sampleIn.value = artist.sample_tags || "";
  } else {
    if (titleEl) titleEl.textContent = "新增画师并生成预览图 (0 Anlas)";
    if (hintEl) hintEl.textContent = "使用统一基准提示词与固定 Seed (39481022) 调用 NovelAI V4.5 Full 免费生成标准画风预览图，存入 D:\\NAI-Studio\\artists。";
    if (delBtn) delBtn.classList.add("hidden");
    if (subBtn) subBtn.textContent = "生成预览并添加 (0点数)";
    if (nameIn) nameIn.value = "";
    state.artistModalCategory = "私人收藏";
    if (tagIn) tagIn.value = "";
    if (aliasesIn) aliasesIn.value = "";
    if (styleTagsIn) styleTagsIn.value = "";
    if (weightHintIn) weightHintIn.value = "";
    if (descIn) descIn.value = "";
    if (notesIn) notesIn.value = "";
    if (urlsIn) urlsIn.value = "";
    if (sampleIn) sampleIn.value = "";
  }
  renderArtistModalCatSelect();
  toggleCustomArtistModal(true);
}

async function submitArtistModal() {
  const name = document.getElementById("new-artist-name").value.trim();
  const category = state.artistModalCategory || "私人收藏";
  const tag = document.getElementById("new-artist-tag").value.trim();
  const aliases = document.getElementById("new-artist-aliases")?.value.trim() || "";
  const style_tags = (document.getElementById("new-artist-style-tags")?.value || "")
    .split(/[,，|/]+/)
    .map(s => s.trim())
    .filter(Boolean);
  const weight_hint = document.getElementById("new-artist-weight-hint")?.value.trim() || "";
  const desc = document.getElementById("new-artist-desc").value.trim();
  const notes = document.getElementById("new-artist-notes")?.value.trim() || "";
  const urls = (document.getElementById("new-artist-urls")?.value || "")
    .split(/[\r\n,，]+/)
    .map(s => s.trim())
    .filter(Boolean);
  const sample_tags = document.getElementById("new-artist-sample")?.value.trim() || "";
  if (!tag) {
    showToast("请输入画师英文 Tag");
    return;
  }
  const btn = document.getElementById("create-artist-submit-btn");
  const isEdit = Boolean(state.artistEditingId);
  btn.disabled = true;
  btn.textContent = isEdit ? "正在保存..." : "正在生成预览...";
  try {
    const url = isEdit ? `/api/artists/${state.artistEditingId}` : "/api/artists";
    const method = isEdit ? "PATCH" : "POST";
    const payload = isEdit
      ? { name: name || tag, tag, desc, category, sample_tags, style_tags, weight_hint, aliases, urls, notes }
      : { name, tag, desc, category, sample_tags, style_tags, weight_hint, aliases, urls, notes, generate_preview: true };
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "操作失败");
    if (data.artist) {
      const idx = state.artists.findIndex(x => x.id === data.artist.id);
      if (idx !== -1) state.artists[idx] = data.artist;
      else state.artists.unshift(data.artist);
      renderArtistCatPills();
      renderArtistsGrid();
      if (state.artistDetailId === data.artist.id) renderArtistDetailModal();
      toggleCustomArtistModal(false);
      showToast(isEdit ? `已更新画师「${data.artist.name}」` : `已添加 ${data.artist.name} 并生成画风预览图`);
    }
  } catch (err) {
    showToast(err.message || "操作失败");
  } finally {
    btn.disabled = false;
    btn.textContent = isEdit ? "保存修改" : "生成预览并添加 (0点数)";
  }
}

async function deleteEditingArtist() {
  if (!state.artistEditingId) return;
  const targetId = state.artistEditingId;
  return runLockedOp(`del_artist_${targetId}`, async () => {
    const artist = state.artists.find(x => x.id === targetId);
    const ok = await openStudioConfirm(
      "删除画师记录",
      `确定从画师库中移除「${artist?.name || "该画师"}」吗？工作台已写入的提示词不受影响。`,
      "确认删除"
    );
    if (!ok) return;
    try {
      const res = await fetch(`/api/artists/${targetId}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "删除失败");
      state.artists = state.artists.filter(x => x.id !== targetId);
      if (state.artistDetailId === targetId) closeArtistDetailModal();
      toggleCustomArtistModal(false);
      renderArtistCatPills();
      renderArtistsGrid();
      showToast(`已移除画师「${artist?.name || ""}」`);
    } catch (err) {
      showToast(err.message || "删除画师失败");
    }
  });
}

function openArtistDetailModal(artistId) {
  state.artistDetailId = artistId;
  renderArtistDetailModal();
  document.getElementById("artist-detail-modal")?.classList.remove("hidden");
}

function closeArtistDetailModal() {
  state.artistDetailId = null;
  document.getElementById("artist-detail-modal")?.classList.add("hidden");
}

function renderArtistDetailModal() {
  const modal = document.getElementById("artist-detail-modal");
  if (!modal || !state.artistDetailId) return;
  const a = state.artists.find(x => x.id === state.artistDetailId);
  if (!a) {
    closeArtistDetailModal();
    return;
  }
  const img = document.getElementById("ad-img");
  const empty = document.getElementById("ad-img-empty");
  const emptyName = document.getElementById("ad-empty-name");
  if (a.preview_url) {
    if (img) {
      img.src = a.preview_url;
      img.alt = a.name || "";
      img.classList.remove("hidden");
    }
    if (empty) empty.classList.add("hidden");
  } else {
    if (img) img.classList.add("hidden");
    if (empty) empty.classList.remove("hidden");
    if (emptyName) emptyName.textContent = a.name || a.tag || "暂无预览图";
  }

  const nameEl = document.getElementById("ad-name");
  const catEl = document.getElementById("ad-cat");
  const postsEl = document.getElementById("ad-posts");
  const tagBtn = document.getElementById("ad-tag-btn");
  const aliasesEl = document.getElementById("ad-aliases");
  if (nameEl) nameEl.textContent = a.name || a.tag || "未命名画师";
  if (catEl) catEl.textContent = `主类: ${a.category || "私人收藏"}`;
  if (postsEl) {
    const pBadge = formatPostCountBadge(a.post_count);
    postsEl.textContent = pBadge || "帖数未同步";
  }
  if (tagBtn) tagBtn.textContent = a.tag || "";
  if (aliasesEl) aliasesEl.textContent = a.aliases ? `别名: ${a.aliases}` : "";

  const tagsEl = document.getElementById("ad-style-tags");
  if (tagsEl) {
    const tags = Array.isArray(a.style_tags) ? a.style_tags : [];
    tagsEl.innerHTML = tags.length
      ? tags.map(t => `<button type="button" onclick="filterArtistsByStyleTag('${escapeHtml(t).replace(/'/g, "\\'")}'); closeArtistDetailModal();" class="spring-btn px-2 py-0.5 rounded-[5px] ui-btn text-[11.5px] hover:border-[var(--accent-primary)]">${escapeHtml(t)}</button>`).join("")
      : `<span class="text-[12px] text-[var(--text-muted)]">暂未标注多维风格标签</span>`;
  }

  const wWrap = document.getElementById("ad-weight-wrap");
  const wEl = document.getElementById("ad-weight");
  if (wWrap && wEl) {
    if (a.weight_hint) {
      wWrap.classList.remove("hidden");
      wEl.textContent = a.weight_hint;
    } else {
      wWrap.classList.add("hidden");
    }
  }

  const descEl = document.getElementById("ad-desc");
  if (descEl) descEl.textContent = a.desc || "暂无概览";

  const notesEl = document.getElementById("ad-notes");
  if (notesEl) notesEl.textContent = a.notes || a.desc || "暂无完整档案笔记。可点击下方「编辑档案」或让右侧 Agent 自动补齐该画师的详尽风格分析、线条色彩特点与 NAI 混搭指南。";

  const sWrap = document.getElementById("ad-sample-wrap");
  const sEl = document.getElementById("ad-sample");
  if (sWrap && sEl) {
    if (a.sample_tags) {
      sWrap.classList.remove("hidden");
      sEl.textContent = a.sample_tags;
    } else {
      sWrap.classList.add("hidden");
    }
  }

  const uWrap = document.getElementById("ad-urls-wrap");
  const uEl = document.getElementById("ad-urls");
  if (uWrap && uEl) {
    const urls = Array.isArray(a.urls) ? a.urls.filter(u => /^https?:\/\//i.test(String(u || ""))) : [];
    if (urls.length) {
      uWrap.classList.remove("hidden");
      uEl.innerHTML = urls.map(u => {
        let label = u;
        try {
          const parsed = new URL(u);
          const host = parsed.hostname.replace(/^www\./, "");
          const segs = parsed.pathname.split("/").filter(Boolean);
          if ((host === "x.com" || host === "twitter.com") && segs.length) {
            label = segs[0] === "i" && segs[2] ? `X (uid:${segs[2]})` : `X (@${segs[0]})`;
          } else if (host.includes("pixiv.net") && segs.length) {
            label = `Pixiv (${segs[segs.length - 1]})`;
          } else if (segs.length) {
            label = `${host}/${segs[0]}`;
          } else {
            label = host;
          }
        } catch {}
        return `<a href="${escapeHtml(u)}" target="_blank" rel="noopener noreferrer" class="spring-btn inline-flex items-center px-2.5 py-1 rounded-[5px] ui-btn text-[11.5px] font-mono text-[var(--accent-primary)] hover:underline" title="${escapeHtml(u)}">${escapeHtml(label)} ↗</a>`;
      }).join("");
    } else {
      uWrap.classList.add("hidden");
      uEl.innerHTML = "";
    }
  }

  const favBtn = document.getElementById("ad-fav-btn");
  const favLabel = document.getElementById("ad-fav-label");
  if (favBtn) favBtn.classList.toggle("text-[var(--status-warning)]", Boolean(a.favorite));
  if (favLabel) favLabel.textContent = a.favorite ? "已收藏" : "收藏";

  const regenBtn = document.getElementById("ad-regen-btn");
  if (regenBtn) {
    const busy = state.artistPreviewInFlight.has(a.id);
    regenBtn.disabled = busy;
    regenBtn.textContent = busy ? "生成中..." : (a.preview_url ? "重绘预览" : "生成预览");
  }

  const { filtered } = getFilteredSortedArtists();
  const idx = filtered.findIndex(x => x.id === a.id);
  const prevBtn = document.getElementById("ad-prev-btn");
  const nextBtn = document.getElementById("ad-next-btn");
  if (prevBtn) prevBtn.disabled = idx <= 0;
  if (nextBtn) nextBtn.disabled = idx === -1 || idx >= filtered.length - 1;
}

function navigateArtistDetail(step) {
  const { filtered } = getFilteredSortedArtists();
  const idx = filtered.findIndex(x => x.id === state.artistDetailId);
  if (idx === -1) return;
  const target = filtered[idx + step];
  if (target) openArtistDetailModal(target.id);
}

function toggleDetailArtistFav() {
  if (state.artistDetailId) toggleArtistFav(state.artistDetailId);
}

// ================= Tab 3: Full Local Gallery & Asset Inspector =================
let _confirmResolver = null;
function openStudioConfirm(title, msg, okLabel = "确认") {
  const modal = document.getElementById("studio-confirm-modal");
  if (!modal) return Promise.resolve(true);
  if (_confirmResolver) {
    _confirmResolver(false);
    _confirmResolver = null;
  }
  const titleEl = document.getElementById("confirm-modal-title");
  const msgEl = document.getElementById("confirm-modal-msg");
  const okEl = document.getElementById("confirm-modal-ok-btn");
  if (titleEl) titleEl.textContent = title || "确认操作";
  if (msgEl) msgEl.textContent = msg || "";
  if (okEl) okEl.textContent = okLabel || "确认";
  modal.classList.remove("hidden");
  return new Promise(resolve => {
    _confirmResolver = resolve;
  });
}

function resolveStudioConfirm(accepted) {
  const modal = document.getElementById("studio-confirm-modal");
  modal?.classList.add("hidden");
  if (_confirmResolver) {
    const fn = _confirmResolver;
    _confirmResolver = null;
    fn(Boolean(accepted));
  }
}

let _gallerySearchTimer = null;
function debouncedGallerySearch() {
  const qRaw = (document.getElementById("gallery-search-input")?.value || "").trim();
  const clearBtn = document.getElementById("gallery-search-clear");
  if (clearBtn) clearBtn.classList.toggle("hidden", !qRaw);
  clearTimeout(_gallerySearchTimer);
  _gallerySearchTimer = setTimeout(() => renderFullGallery(true), 160);
}

function clearGallerySearch() {
  const inp = document.getElementById("gallery-search-input");
  if (inp) inp.value = "";
  const clearBtn = document.getElementById("gallery-search-clear");
  if (clearBtn) clearBtn.classList.add("hidden");
  renderFullGallery(true);
}

function selectGalleryModelFilter(val) {
  state.galleryModelFilter = val || "";
  toggleGlassSelect("gallery-model-select", false);
  renderGalleryModelSelect();
  renderFullGallery(true);
}

function renderGalleryModelSelect() {
  renderSimpleGlassSelect(
    "gallery-model-select",
    [
      { value: "", label: "全部模型" },
      { value: "nai-diffusion-5-full", label: "V5 Full" },
      { value: "nai-diffusion-4-5-full", label: "V4.5 Full" },
      { value: "nai-diffusion-4-5-curated", label: "V4.5 Curated" },
      { value: "nai-diffusion-4-full", label: "V4 Full" },
      { value: "nai-diffusion-3", label: "V3" },
    ],
    state.galleryModelFilter,
    "selectGalleryModelFilter"
  );
}

function selectGallerySort(val) {
  state.gallerySort = val || "newest";
  toggleGlassSelect("gallery-sort-select", false);
  renderGallerySortSelect();
  renderFullGallery(true);
}

function renderGallerySortSelect() {
  renderSimpleGlassSelect(
    "gallery-sort-select",
    [
      { value: "newest", label: "最新出图" },
      { value: "oldest", label: "最早出图" },
      { value: "fav_first", label: "收藏优先" },
      { value: "fastest", label: "生成最快" },
      { value: "slowest", label: "生成最慢" },
    ],
    state.gallerySort,
    "selectGallerySort"
  );
}

function resetGalleryFilters() {
  const inp = document.getElementById("gallery-search-input");
  if (inp) inp.value = "";
  const clearBtn = document.getElementById("gallery-search-clear");
  if (clearBtn) clearBtn.classList.add("hidden");
  state.galleryModelFilter = "";
  state.gallerySort = "newest";
  renderGalleryModelSelect();
  renderGallerySortSelect();
  state.galleryFavOnly = false;
  const favBtn = document.getElementById("gallery-fav-filter-btn");
  if (favBtn) {
    favBtn.innerHTML = `${uiIcon("star")}<span>仅看收藏</span>`;
    favBtn.classList.remove("is-active");
  }
  renderFullGallery(true);
}

function toggleGalleryFavFilter() {
  state.galleryFavOnly = !state.galleryFavOnly;
  const btn = document.getElementById("gallery-fav-filter-btn");
  if (btn) {
    btn.innerHTML = `${uiIcon("star")}<span>${state.galleryFavOnly ? "已筛选收藏" : "仅看收藏"}</span>`;
    btn.classList.toggle("is-active", state.galleryFavOnly);
  }
  renderFullGallery(true);
}

function toggleGalleryDensity() {
  state.galleryDensity = state.galleryDensity === "compact" ? "comfortable" : "compact";
  const isCompact = state.galleryDensity === "compact";
  const btn = document.getElementById("gallery-density-btn");
  if (btn) {
    btn.textContent = isCompact ? "卡片详情" : "紧凑网格";
    btn.classList.toggle("is-active", isCompact);
  }
  renderFullGallery(false);
}

let _galleryFetchController = null;
let _galleryFetchSeq = 0;

async function fetchGalleryPage(offset = 0, append = false) {
  const mySeq = ++_galleryFetchSeq;
  if (_galleryFetchController) _galleryFetchController.abort();
  _galleryFetchController = new AbortController();

  const q = (document.getElementById("gallery-search-input")?.value || "").trim();
  const model = state.galleryModelFilter || "";
  const sort = state.gallerySort || "newest";
  const params = new URLSearchParams({
    limit: "24",
    offset: String(offset),
    sort,
  });
  if (q) params.set("search", q);
  if (model) params.set("model", model);
  if (state.galleryFavOnly) params.set("favorite_only", "true");
  try {
    const res = await fetch(`/api/gallery?${params.toString()}`, { signal: _galleryFetchController.signal });
    const data = await res.json();
    if (mySeq !== _galleryFetchSeq) return;
    const fetched = Array.isArray(data.items) ? data.items : [];
    state.galleryViewTotal = Number(data.total ?? fetched.length);
    state.galleryViewHasMore = Boolean(data.has_more);
    if (!q && !model && !state.galleryFavOnly && sort === "newest") {
      state.galleryTotal = state.galleryViewTotal;
    }
    if (append) {
      const seen = new Set(state.galleryView.map(x => x.id));
      state.galleryView.push(...fetched.filter(x => !seen.has(x.id)));
      state.galleryViewOffset = offset + fetched.length;
    } else {
      state.galleryView = fetched;
      state.galleryViewOffset = fetched.length;
    }
    state.galleryViewDirty = false;
  } catch (e) {
    if (e?.name !== "AbortError") {
      showToast("加载图库列表失败");
    }
  }
}

async function loadMoreGallery() {
  return runLockedOp("gallery_load_more", async () => {
    const btn = document.getElementById("gallery-load-more-btn");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "加载中...";
    }
    try {
      await fetchGalleryPage(state.galleryViewOffset, true);
      renderFullGallery(false);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "加载更多历史作品";
      }
    }
  });
}

function syncGalleryItemAcrossLists(updated) {
  if (!updated || !updated.id) return;
  [state.gallery, state.galleryView].forEach(list => {
    const idx = list.findIndex(x => x.id === updated.id);
    if (idx !== -1) list[idx] = updated;
  });
  if (state.galleryDetailId === updated.id && !document.getElementById("gallery-detail-modal")?.classList.contains("hidden")) {
    populateGalleryDetailModal(updated);
  }
}

function removeGalleryIdsAcrossLists(idsSet) {
  state.gallery = state.gallery.filter(x => !idsSet.has(x.id));
  state.galleryView = state.galleryView.filter(x => !idsSet.has(x.id));
  idsSet.forEach(id => state.selectedGalleryIds.delete(id));
  if (idsSet.has(state.galleryDetailId)) closeGalleryDetailModal();
}

function updateGalleryBatchBar() {
  const selCount = state.selectedGalleryIds.size;
  const bar = document.getElementById("gallery-batch-bar");
  const cntEl = document.getElementById("gallery-selected-count");
  const diffBtn = document.getElementById("gallery-batch-diff-btn");
  const pageBtn = document.getElementById("gallery-select-page-btn");
  if (bar) bar.classList.toggle("hidden", selCount === 0);
  if (cntEl) cntEl.textContent = `已选 ${selCount} 项`;
  if (diffBtn) diffBtn.disabled = selCount !== 2;
  if (pageBtn) {
    const visible = state.galleryView;
    const allSelected = visible.length > 0 && visible.every(it => state.selectedGalleryIds.has(it.id));
    pageBtn.textContent = allSelected ? "取消全选" : "全选本页";
    pageBtn.classList.toggle("is-active", allSelected);
  }
}

function toggleSelectGalleryItem(id, event) {
  if (event) event.stopPropagation();
  const visible = state.galleryView;
  if (event?.shiftKey && state.lastSelectedGalleryId !== null) {
    const idxA = visible.findIndex(x => x.id === state.lastSelectedGalleryId);
    const idxB = visible.findIndex(x => x.id === id);
    if (idxA !== -1 && idxB !== -1) {
      const [lo, hi] = [Math.min(idxA, idxB), Math.max(idxA, idxB)];
      const addMode = !state.selectedGalleryIds.has(id);
      for (let i = lo; i <= hi; i++) {
        if (addMode) state.selectedGalleryIds.add(visible[i].id);
        else state.selectedGalleryIds.delete(visible[i].id);
      }
      state.lastSelectedGalleryId = id;
      updateGalleryBatchBar();
      renderFullGallery(false);
      return;
    }
  }
  if (state.selectedGalleryIds.has(id)) state.selectedGalleryIds.delete(id);
  else state.selectedGalleryIds.add(id);
  state.lastSelectedGalleryId = id;
  updateGalleryBatchBar();
  renderFullGallery(false);
}

function toggleSelectAllGalleryPage() {
  const visible = state.galleryView;
  if (!visible.length) return;
  const allSelected = visible.every(it => state.selectedGalleryIds.has(it.id));
  if (allSelected) {
    visible.forEach(it => state.selectedGalleryIds.delete(it.id));
  } else {
    visible.forEach(it => state.selectedGalleryIds.add(it.id));
  }
  updateGalleryBatchBar();
  renderFullGallery(false);
}

function clearGallerySelection() {
  state.selectedGalleryIds.clear();
  state.lastSelectedGalleryId = null;
  updateGalleryBatchBar();
  renderFullGallery(false);
}

async function renderFullGallery(reloadFromServer = false) {
  if (reloadFromServer) {
    await fetchGalleryPage(0, false);
  }
  const grid = document.getElementById("full-gallery-grid");
  if (!grid) return;

  const qRaw = (document.getElementById("gallery-search-input")?.value || "").trim();
  const clearBtn = document.getElementById("gallery-search-clear");
  if (clearBtn) clearBtn.classList.toggle("hidden", !qRaw);

  const items = state.galleryFavOnly ? state.galleryView.filter(it => it.favorite) : state.galleryView;
  const totalCount = Math.max(state.galleryViewTotal, items.length);

  const countEl = document.getElementById("gallery-count-label");
  if (countEl) {
    countEl.textContent = `已加载 ${items.length} / 共 ${totalCount} 张匹配作品`;
  }
  const loadMoreBtn = document.getElementById("gallery-load-more-btn");
  if (loadMoreBtn) {
    loadMoreBtn.classList.toggle("hidden", !state.galleryViewHasMore && state.galleryViewOffset >= state.galleryViewTotal);
  }

  const isCompact = state.galleryDensity === "compact";
  grid.className = isCompact
    ? "grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-9 gap-2 auto-rows-max items-start"
    : "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 auto-rows-max items-start";

  updateGalleryBatchBar();

  const selKey = [...state.selectedGalleryIds].sort((a, b) => a - b).join(",");
  const renderKey = `${state.galleryDensity}|${selKey}|${totalCount}|${items.map(it => `${it.id}:${it.favorite ? 1 : 0}:${it.notes || ""}`).join(",")}`;
  if (grid.dataset.renderKey === renderKey) return;
  grid.dataset.renderKey = renderKey;

  if (!items.length) {
    grid.innerHTML = `
      <div class="col-span-full py-14 flex flex-col items-center justify-center gap-3 text-center">
        <div class="ui-body text-[var(--text-muted)]">没有匹配的本地图库记录</div>
        <button type="button" onclick="resetGalleryFilters()" class="spring-btn px-3 py-1 rounded-[6px] ui-btn text-[12px]">清空筛选条件</button>
      </div>
    `;
    return;
  }

  grid.innerHTML = items
    .map(it => {
      const selected = state.selectedGalleryIds.has(it.id);
      const ringCls = selected ? "ring-2 ring-[var(--text-primary)]" : "";
      if (isCompact) {
        return `
          <div class="studio-grid-card-compact rounded-[8px] ui-card overflow-hidden flex flex-col group ${ringCls}">
            <div class="relative shrink-0 overflow-hidden bg-[var(--bg-canvas-well)] aspect-[3/4] artwork-inner-frame flex items-center justify-center">
              <img src="${it.image_url}" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.style.opacity='0.22';" class="w-full h-full object-cover object-top transition-opacity duration-150 group-hover:opacity-90 cursor-pointer" onclick="openGalleryDetailModal(${it.id})" />
              <button type="button" onclick="toggleSelectGalleryItem(${it.id}, event)" aria-label="选择作品" class="spring-btn absolute top-1.5 left-1.5 w-5 h-5 rounded-[5px] studio-hud flex items-center justify-center text-[10px] font-bold ${selected ? "bg-[var(--text-primary)] text-[var(--cta-fg)] opacity-100" : "opacity-0 group-hover:opacity-100"} transition-opacity">
                ${selected ? "✓" : ""}
              </button>
              <button onclick="toggleGalleryFav(${it.id})" aria-label="收藏作品" class="spring-btn absolute top-1.5 right-1.5 w-5 h-5 rounded-[5px] studio-hud flex items-center justify-center ${it.favorite ? "text-[var(--status-warning)] opacity-100" : "text-[var(--text-muted)] opacity-0 group-hover:opacity-100"} transition-opacity">
                ${uiIcon("star", "ui-ic-sm")}
              </button>
              <span class="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded-[4px] studio-hud text-[10px] font-mono text-[var(--text-primary)] pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">#${it.seed}</span>
            </div>
          </div>
        `;
      }
      const footerHtml = `<div class="p-3 space-y-2 flex-1 flex flex-col justify-between">
             <div class="space-y-1.5">
               <div class="flex items-center justify-between text-[11.5px] font-mono text-[var(--text-muted)]">
                 <span>Seed #${it.seed}</span>
                 <span>${it.width}×${it.height} · ${it.generation_time || 0}s</span>
               </div>
               ${it.notes ? `<div class="text-[11.5px] px-2 py-0.5 rounded-[5px] bg-[var(--accent-primary-tint)] text-[var(--text-primary)] truncate inline-flex items-center gap-1 max-w-full">${uiIcon("edit", "ui-ic-sm")}<span>${escapeHtml(it.notes)}</span></div>` : ""}
               <p onclick="openGalleryDetailModal(${it.id})" class="selectable-text text-[12px] font-mono text-[var(--text-secondary)] line-clamp-2 leading-snug min-h-[32px] cursor-pointer hover:text-[var(--text-primary)] transition-colors">${escapeHtml(it.prompt)}</p>
             </div>
             <div class="flex items-center gap-1 pt-1.5 border-t border-[var(--border-hairline)] text-[12px]">
               <button onclick="loadGalleryItemToWorkbench(${it.id})" class="spring-btn flex-1 py-1 rounded-[6px] ui-btn font-medium" title="加载完整生成参数到工作台">载入工作台</button>
               <button onclick="openGalleryDetailModal(${it.id})" class="spring-btn w-7 h-7 rounded-[6px] ui-btn-ghost flex items-center justify-center shrink-0" title="查看作品详情与备注">
                 ${uiIcon("expand", "ui-ic-sm")}
               </button>
               <a href="${it.image_url}" download="${escapeHtml(it.filename)}" class="spring-btn w-7 h-7 rounded-[6px] ui-btn-ghost flex items-center justify-center shrink-0" title="下载高清 PNG 原图">
                 ${uiIcon("download", "ui-ic-sm")}
               </a>
               <button onclick="deleteGalleryRecord(${it.id})" class="spring-btn w-7 h-7 rounded-[6px] ui-btn-ghost flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--status-danger)] shrink-0" title="删除该作品">
                 ${uiIcon("trash", "ui-ic-sm")}
               </button>
             </div>
           </div>`;

      return `
        <div class="studio-grid-card rounded-[11px] ui-card overflow-hidden flex flex-col group ${ringCls}">
          <div class="relative shrink-0 overflow-hidden bg-[var(--bg-canvas-well)] aspect-[4/5] artwork-inner-frame flex items-center justify-center">
            <img src="${it.image_url}" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.style.opacity='0.22';" class="w-full h-full object-contain transition-opacity duration-150 group-hover:opacity-95 cursor-pointer" onclick="openGalleryDetailModal(${it.id})" />
            <div class="absolute top-2 left-2 flex items-center gap-1.5">
              <button type="button" onclick="toggleSelectGalleryItem(${it.id}, event)" aria-label="选择作品" title="选择（支持 Shift 连选）" class="spring-btn w-6 h-6 rounded-[5px] studio-hud flex items-center justify-center text-[11px] font-bold ${selected ? "bg-[var(--text-primary)] text-[var(--cta-fg)] opacity-100" : "opacity-0 group-hover:opacity-100"} transition-opacity">
                ${selected ? "✓" : ""}
              </button>
              <span class="px-2 py-0.5 rounded-[5px] studio-hud text-[11px] font-mono text-[var(--text-primary)] pointer-events-none opacity-85">${escapeHtml(it.model_short)}</span>
            </div>
            <button onclick="toggleGalleryFav(${it.id})" aria-label="收藏作品" class="spring-btn absolute top-2 right-2 w-7 h-7 rounded-[6px] studio-hud flex items-center justify-center ${it.favorite ? "text-[var(--status-warning)] opacity-100" : "text-[var(--text-muted)] opacity-0 group-hover:opacity-100"} transition-opacity">
              ${uiIcon("star")}
            </button>
          </div>
          ${footerHtml}
        </div>
      `;
    })
    .join("");
}

function loadGalleryItemToWorkbench(id) {
  const item = findGalleryItemById(id);
  if (!item) return;
  setStageFromGalleryItem(item, true);
}

function populateGalleryDetailModal(item) {
  if (!item) return;
  const img = document.getElementById("gd-img");
  if (img) img.src = item.image_url;
  const titleEl = document.getElementById("gd-title");
  if (titleEl) titleEl.textContent = `${item.model_short || item.model} · Seed #${item.seed}`;
  const metaEl = document.getElementById("gd-meta");
  if (metaEl) metaEl.textContent = `${item.width}×${item.height} · ${item.filename || ""}`;
  const notesIn = document.getElementById("gd-notes-input");
  if (notesIn) notesIn.value = item.notes || "";
  const pEl = document.getElementById("gd-prompt");
  if (pEl) pEl.textContent = item.prompt || "(空)";
  const ucEl = document.getElementById("gd-uc");
  if (ucEl) ucEl.textContent = item.uc || "(空)";
  const dlLink = document.getElementById("gd-download-link");
  if (dlLink) {
    dlLink.href = item.image_url;
    dlLink.setAttribute("download", item.filename || `nai_${item.seed}.png`);
  }
  const favBtn = document.getElementById("gd-fav-btn");
  const favLabel = document.getElementById("gd-fav-label");
  if (favBtn) favBtn.classList.toggle("text-[var(--status-warning)]", Boolean(item.favorite));
  if (favLabel) favLabel.textContent = item.favorite ? "已收藏" : "收藏";

  const specs = document.getElementById("gd-specs");
  if (specs) {
    specs.innerHTML = `
      <div>采样器: <span class="text-[var(--text-primary)]">${escapeHtml(item.sampler || "-")}</span></div>
      <div>步数 / CFG: <span class="text-[var(--text-primary)]">${item.steps || 28} / ${item.scale ?? 5.0}</span></div>
      <div>噪声调度: <span class="text-[var(--text-primary)]">${escapeHtml(item.noise_schedule || "-")}</span></div>
      <div>耗时 / 类型: <span class="text-[var(--text-primary)]">${item.generation_time || 0}s · ${escapeHtml(item.action || "generate")}</span></div>
    `;
  }

  const list = state.galleryView.length ? state.galleryView : state.gallery;
  const idx = list.findIndex(x => x.id === item.id);
  const prevBtn = document.getElementById("gd-prev-btn");
  const nextBtn = document.getElementById("gd-next-btn");
  if (prevBtn) prevBtn.disabled = list.length <= 1 || idx === -1;
  if (nextBtn) nextBtn.disabled = list.length <= 1 || idx === -1;
}

function openGalleryDetailModal(id) {
  const item = findGalleryItemById(id);
  if (!item) return;
  state.galleryDetailId = item.id;
  populateGalleryDetailModal(item);
  document.getElementById("gallery-detail-modal")?.classList.remove("hidden");
}

function closeGalleryDetailModal() {
  state.galleryDetailId = null;
  document.getElementById("gallery-detail-modal")?.classList.add("hidden");
}

function navigateGalleryDetail(step) {
  const list = state.galleryView.length ? state.galleryView : state.gallery;
  if (!list.length || !state.galleryDetailId) return;
  const idx = list.findIndex(x => x.id === state.galleryDetailId);
  if (idx === -1) return;
  const next = (idx + step + list.length) % list.length;
  openGalleryDetailModal(list[next].id);
}

async function saveGalleryDetailNotes() {
  if (!state.galleryDetailId) return;
  const targetId = state.galleryDetailId;
  return runLockedOp(`save_notes_${targetId}`, async () => {
    const notes = document.getElementById("gd-notes-input")?.value.trim() || "";
    try {
      const res = await fetch(`/api/gallery/${targetId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "保存失败");
      if (data.item) {
        syncGalleryItemAcrossLists(data.item);
        renderFullGallery(false);
        showToast("已保存作品备注");
      }
    } catch (err) {
      showToast(err.message || "更新备注失败");
    }
  });
}

async function copyDetailField(field) {
  const item = findGalleryItemById(state.galleryDetailId);
  if (!item) return;
  const val = field === "uc" ? (item.uc || "") : (item.prompt || "");
  if (!val) {
    showToast("当前字段为空");
    return;
  }
  try {
    await navigator.clipboard.writeText(val);
    showToast(field === "uc" ? "已复制负面提示词 (UC)" : "已复制正向提示词");
  } catch (e) {
    showToast("复制失败，请手动选中复制");
  }
}

async function toggleDetailGalleryFav() {
  if (!state.galleryDetailId) return;
  await toggleGalleryFav(state.galleryDetailId);
}

function applyGalleryDetail(mode) {
  const item = findGalleryItemById(state.galleryDetailId);
  if (!item) return;
  closeGalleryDetailModal();
  if (mode === "artist") {
    applyArtistTagsOnlyToWorkbench(item.prompt || "", item.artist_mix || null);
    return;
  }
  if (mode === "params") {
    restoreRecipeToWorkbench(
      {
        model: item.model,
        width: item.width,
        height: item.height,
        steps: item.steps,
        scale: item.scale,
        sampler: item.sampler,
        scheduler: item.scheduler,
        seed: item.seed,
      },
      { partial: true, silent: true }
    );
    if (item.seed) {
      state.seedLocked = true;
      updateSeedLockBtn();
    }
    showToast(`已仅载入模型、采样参数与种子 (#${item.seed || "随机"})，保留当前提示词`);
    return;
  }
  if (mode === "prompt") {
    const ta = document.getElementById("prompt-input");
    const uc = document.getElementById("uc-input");
    if (ta) ta.value = item.prompt || "";
    if (uc) uc.value = item.uc || "";
    syncPromptImmediateVisuals("pos");
    syncPromptImmediateVisuals("uc");
    runPromptLinter("pos");
    runPromptLinter("uc");
    if (state.promptWorkspaceMode === "structured") syncClassicToStructured();
    switchTab("workbench");
    switchInspectorTab("prompts");
    showToast("已载入正负面提示词至工作台");
    return;
  }
  if (mode === "i2i") {
    setStageFromGalleryItem(item, true);
    setWorkbenchAction("img2img");
    showToast("已载入参数并切换至图生图模式");
    return;
  }
  setStageFromGalleryItem(item, true);
}

function compareGalleryDetailWithStage() {
  const targetId = state.galleryDetailId;
  if (!targetId) return;
  closeGalleryDetailModal();
  openDiffModalWithStage(targetId);
}

function sendGalleryDetailToAgent() {
  const item = findGalleryItemById(state.galleryDetailId);
  if (!item) return;
  closeGalleryDetailModal();
  window.toggleAgentWindow?.(true);
  window.quickSendAgent?.(
    `请用视觉工具查看本地图库作品 #${item.id}（${item.model_short}，Seed ${item.seed}），从构图、人物五官与手部细节、光影氛围和画师还原度四个维度做专业审图，指出最值得改进的 1–3 个问题，并给出可直接应用到工作台的提示词/参数优化方案。`
  );
}

function sendStageToAgentReview() {
  if (!hasStageImage()) {
    showToast("当前画布暂无成图可审阅，请先生成或选中一张作品");
    return;
  }
  window.toggleAgentWindow?.(true);
  window.quickSendAgent?.(
    "请结合当前画布成图和我的提示词配方，先用视觉工具观察当前画布成图，从构图、人物五官/手部细节、光影氛围与画师风格还原度四个维度做快速审图，指出最影响观感的 1–3 个问题，并直接给出可一键应用的提示词与参数修正建议。"
  );
}

async function deleteDetailGalleryItem() {
  if (!state.galleryDetailId) return;
  const id = state.galleryDetailId;
  const ok = await openStudioConfirm("删除作品", "确定删除这张作品及对应的 D 盘 PNG 原图文件吗？此操作不可撤销。", "删除原图");
  if (!ok) return;
  await deleteGalleryRecord(id, true);
}

function openSelectedGalleryDiff() {
  const selectedItems = state.galleryView.filter(it => state.selectedGalleryIds.has(it.id));
  if (selectedItems.length !== 2) {
    showToast("请精确勾选 2 张作品进行对比");
    return;
  }
  openDiffModal(0, 1, selectedItems);
}

async function batchFavSelectedGallery(fav) {
  const ids = [...state.selectedGalleryIds];
  if (!ids.length) return;
  return runLockedOp("gallery_batch_fav", async () => {
    try {
      const res = await fetch("/api/gallery/batch-favorite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids, favorite: Boolean(fav) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "批量操作失败");
      const idSet = new Set(ids);
      [state.gallery, state.galleryView].forEach(list => {
        list.forEach(it => {
          if (idSet.has(it.id)) it.favorite = Boolean(fav);
        });
      });
      renderFullGallery(state.galleryFavOnly);
      showToast(fav ? `已收藏选中的 ${data.updated || ids.length} 张作品` : `已取消收藏 ${data.updated || ids.length} 张作品`);
    } catch (err) {
      showToast(err.message || "批量收藏失败");
    }
  });
}

async function copySelectedGalleryPrompts() {
  const selectedItems = state.galleryView.filter(it => state.selectedGalleryIds.has(it.id));
  if (!selectedItems.length) return;
  const text = selectedItems.map(it => `# Seed ${it.seed} (${it.model_short})\n${it.prompt}`).join("\n\n");
  try {
    await navigator.clipboard.writeText(text);
    showToast(`已复制 ${selectedItems.length} 条作品的提示词`);
  } catch (e) {
    showToast("复制失败，请检查剪贴板权限");
  }
}

async function confirmDeleteSelectedGallery() {
  const ids = [...state.selectedGalleryIds];
  if (!ids.length) return;
  return runLockedOp("gallery_batch_delete", async () => {
    const ok = await openStudioConfirm(
      `删除所选 ${ids.length} 张作品`,
      `确定删除选中的 ${ids.length} 条图库记录及对应的 D 盘 PNG 原图吗？已收藏作品也会在本次所选中一并删除。`,
      "确认删除"
    );
    if (!ok) return;
    try {
      const res = await fetch("/api/gallery/batch-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids, delete_file: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "删除失败");
      if (data.storage) state.storage = data.storage;
      if (typeof data.total === "number") state.galleryTotal = data.total;
      const idSet = new Set(ids);
      removeGalleryIdsAcrossLists(idSet);
      state.galleryViewTotal = Math.max(0, state.galleryViewTotal - (data.removed || ids.length));
      renderStorageBadges();
      renderWorkbenchHistory();
      await renderFullGallery(true);
      showToast(`已删除所选 ${data.removed || ids.length} 张作品并释放空间`);
    } catch (err) {
      showToast(err.message || "批量删除失败");
    }
  });
}

async function confirmBatchCleanUnfav() {
  return runLockedOp("gallery_clean_unfav", async () => {
    const ok = await openStudioConfirm(
      "清理未收藏作品",
      "确定一键清理所有未收藏的图库记录与 D 盘对应原图文件吗？已收藏作品将完整保留。",
      "清理未收藏"
    );
    if (!ok) return;
    try {
      const res = await fetch("/api/gallery/batch-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unfav_only: true, delete_file: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "清理失败");
      if (data.storage) state.storage = data.storage;
      if (typeof data.total === "number") state.galleryTotal = data.total;
      state.gallery = state.gallery.filter(x => x.favorite);
      state.galleryView = state.galleryView.filter(x => x.favorite);
      state.selectedGalleryIds.clear();
      renderStorageBadges();
      renderWorkbenchHistory();
      await renderFullGallery(true);
      showToast(`已清理 ${data.removed || 0} 张未收藏图片`);
    } catch (err) {
      showToast(err.message || "清理失败");
    }
  });
}

async function toggleGalleryFav(id) {
  if (state.favGalleryLocks.has(id)) return;
  const item = findGalleryItemById(id);
  if (!item) return;
  state.favGalleryLocks.add(id);
  const prevFav = Boolean(item.favorite);
  syncGalleryItemAcrossLists({ ...item, favorite: !prevFav });
  renderFullGallery(false);
  try {
    const res = await fetch(`/api/gallery/${id}/favorite`, { method: "POST" });
    const data = await res.json();
    if (!res.ok) throw new Error("收藏同步失败");
    if (data.item) {
      syncGalleryItemAcrossLists(data.item);
      renderFullGallery(false);
    }
  } catch (e) {
    syncGalleryItemAcrossLists({ ...item, favorite: prevFav });
    renderFullGallery(false);
    showToast("收藏状态同步失败");
  } finally {
    state.favGalleryLocks.delete(id);
  }
}

async function deleteGalleryRecord(id, skipConfirm = false) {
  return runLockedOp(`del_gallery_${id}`, async () => {
    if (!skipConfirm) {
      const item = findGalleryItemById(id);
      const ok = await openStudioConfirm(
        "删除图库作品",
        `确定删除「${item?.filename || `#${id}`}」及 D 盘原图文件吗？`,
        "删除"
      );
      if (!ok) return;
    }
    try {
      const res = await fetch(`/api/gallery/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "删除失败");
      if (data.storage) state.storage = data.storage;
      if (typeof data.total === "number") state.galleryTotal = data.total;
      removeGalleryIdsAcrossLists(new Set([id]));
      state.galleryViewTotal = Math.max(0, state.galleryViewTotal - 1);
      renderStorageBadges();
      renderWorkbenchHistory();
      renderFullGallery(false);
      showToast("已删除图库记录并释放 D 盘原图文件");
    } catch (err) {
      showToast(err.message || "删除作品失败");
    }
  });
}

function editGalleryNotes(id) {
  openGalleryDetailModal(id);
  setTimeout(() => document.getElementById("gd-notes-input")?.focus(), 40);
}

async function syncGalleryFolder() {
  return runLockedOp("sync_gallery_folder", async () => {
    showToast("正在扫描 D:\\NAI-Studio\\outputs 同步磁盘原图...");
    try {
      const res = await fetch("/api/gallery/sync", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "同步失败");
      if (Array.isArray(data.items)) state.gallery = data.items;
      if (typeof data.total === "number") state.galleryTotal = data.total;
      if (data.storage) state.storage = data.storage;
      const imported = data.imported ?? data.added_count ?? 0;
      const pruned = data.pruned_missing ?? 0;
      renderStorageBadges();
      renderWorkbenchHistory();
      await renderFullGallery(true);
      showToast(`同步完成：新收录 ${imported} 张，清理失效记录 ${pruned} 条`);
    } catch (err) {
      showToast(err.message || "同步目录失败");
    }
  }, "磁盘同步正在进行中，请稍候...");
}

// ================= Tab 4: Settings, Dual Prompt Mode & LLM Agent =================
function initToolbarGlassSelects() {
  renderArtistSortSelect();
  renderArtistModalCatSelect();
  renderGalleryModelSelect();
  renderGallerySortSelect();
  renderLlmModelSelect();
}

function populateSettingsForm() {
  const tokIn = document.getElementById("settings-token-input");
  const outIn = document.getElementById("settings-output-dir");
  if (tokIn) tokIn.value = state.config.api_token_masked || "";
  if (outIn) outIn.value = state.config.output_dir || "D:\\NAI-Studio\\outputs";

  const llmUrl = document.getElementById("settings-llm-url");
  const llmKey = document.getElementById("settings-llm-key");
  const llmCustom = document.getElementById("settings-llm-model-custom");
  const llmAgentSw = document.getElementById("settings-llm-agent-switch");
  const llmCtx = document.getElementById("settings-llm-context");
  const llmMaxOut = document.getElementById("settings-llm-max-output");
  if (llmUrl) llmUrl.value = state.config.llm_base_url || "https://maas.qianwenaiapi.com/compatible-mode/v1";
  if (llmKey) llmKey.value = state.config.llm_api_key_masked || "";
  if (llmCustom) llmCustom.value = state.config.llm_model || "qwen4-max";
  if (llmCtx) llmCtx.value = String(state.config.llm_context_tokens || 100000);
  if (llmMaxOut) llmMaxOut.value = String(state.config.llm_max_output_tokens || 100000);
  if (llmAgentSw) {
    const on = state.config.llm_use_knowledge_agent !== false;
    llmAgentSw.classList.toggle("on", on);
    llmAgentSw.setAttribute("aria-checked", String(on));
  }
  const fsSw = document.getElementById("settings-agent-fs-switch");
  if (fsSw) {
    const fsOn = state.config.agent_local_fs_enabled !== false;
    fsSw.classList.toggle("on", fsOn);
    fsSw.setAttribute("aria-checked", String(fsOn));
  }
  const shSw = document.getElementById("settings-agent-shell-switch");
  if (shSw) {
    const shOn = Boolean(state.config.agent_local_shell_enabled);
    shSw.classList.toggle("on", shOn);
    shSw.setAttribute("aria-checked", String(shOn));
  }
  const badge = document.getElementById("structured-agent-model-badge");
  if (badge) badge.textContent = state.config.llm_model || "qwen4-max";
  const statusPill = document.getElementById("settings-llm-status-pill");
  if (statusPill) {
    statusPill.textContent = state.config.llm_api_key_masked ? `已配置 · ${state.config.llm_model || "qwen4-max"}` : "未配置 Key";
  }
  renderLlmModelSelect();
  updatePromptWorkspaceModeButtons();
  loadMcpConsoleInfo();
  loadBackupStatus();
}

function selectLlmModel(val) {
  state.config.llm_model = val || "qwen4-max";
  const customIn = document.getElementById("settings-llm-model-custom");
  if (customIn) customIn.value = state.config.llm_model;
  const badge = document.getElementById("structured-agent-model-badge");
  if (badge) badge.textContent = state.config.llm_model;
  toggleGlassSelect("llm-model-select", false);
  renderLlmModelSelect();
}

function renderLlmModelSelect() {
  const cur = state.config.llm_model || "qwen4-max";
  const list = [...new Set([cur, ...(state.llmModels || [])].filter(Boolean))];
  renderSimpleGlassSelect(
    "llm-model-select",
    list.map(m => ({ value: m, label: m })),
    cur,
    "selectLlmModel"
  );
}

function toggleLlmKnowledgeAgent() {
  const next = state.config.llm_use_knowledge_agent === false;
  state.config.llm_use_knowledge_agent = next;
  const sw = document.getElementById("settings-llm-agent-switch");
  if (sw) {
    sw.classList.toggle("on", next);
    sw.setAttribute("aria-checked", String(next));
  }
}

async function refreshLlmModels() {
  const url = document.getElementById("settings-llm-url")?.value.trim() || "";
  const key = document.getElementById("settings-llm-key")?.value.trim() || "";
  const pill = document.getElementById("settings-llm-status-pill");
  if (pill) pill.textContent = "拉取模型列表中...";
  try {
    const res = await fetch("/api/llm/models", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ llm_base_url: url, llm_api_key: key }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "拉取模型失败");
    state.llmModels = data.all_models?.length ? data.all_models : state.llmModels;
    renderLlmModelSelect();
    if (pill) pill.textContent = `可用 ${data.all_models?.length || 0} 个对话模型`;
    showToast(`已拉取 ${(data.all_models || []).length} 个可用大模型`);
  } catch (err) {
    if (pill) pill.textContent = "拉取失败";
    showToast(err.message || "拉取模型列表失败");
  }
}

function applyLlmContextPreset(tokens) {
  const ctxEl = document.getElementById("settings-llm-context");
  if (ctxEl) ctxEl.value = String(tokens);
}

async function saveLlmSettings() {
  return runLockedOp("save_llm_settings", async () => {
    const llm_base_url = document.getElementById("settings-llm-url")?.value.trim() || "";
    const llm_api_key = document.getElementById("settings-llm-key")?.value.trim() || "";
    const customModel = document.getElementById("settings-llm-model-custom")?.value.trim() || "";
    const llm_model = customModel || state.config.llm_model || "qwen4-max";
    const llm_use_knowledge_agent = state.config.llm_use_knowledge_agent !== false;
    const llm_context_tokens = Math.max(8000, Math.min(1000000, Number(document.getElementById("settings-llm-context")?.value || 100000)));
    const llm_max_output_tokens = Math.max(2048, Math.min(128000, Number(document.getElementById("settings-llm-max-output")?.value || 100000)));
    try {
      const res = await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          llm_base_url,
          llm_api_key,
          llm_model,
          llm_use_knowledge_agent,
          llm_context_tokens,
          llm_max_output_tokens,
          prompt_workspace_mode: state.promptWorkspaceMode,
          skip_account_check: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "保存失败");
      state.config = data.config || state.config;
      populateSettingsForm();
      showToast(`已保存 AI 配置 (${llm_model} · ${Math.round(llm_context_tokens / 1000)}K 上下文)`);
    } catch (err) {
      showToast(err.message || "保存 AI 配置失败");
    }
  });
}

async function testLlmConnection() {
  return runLockedOp("test_llm_conn", async () => {
    const url = document.getElementById("settings-llm-url")?.value.trim() || "";
    const key = document.getElementById("settings-llm-key")?.value.trim() || "";
    const model = document.getElementById("settings-llm-model-custom")?.value.trim() || state.config.llm_model || "qwen4-max";
    const pill = document.getElementById("settings-llm-status-pill");
    if (pill) pill.textContent = `正在测试 ${model}...`;
    try {
      const res = await fetch("/api/llm/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ llm_base_url: url, llm_api_key: key, llm_model: model }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "连接失败");
      if (pill) pill.textContent = `连通正常 · ${data.model} (${data.latency_ms}ms)`;
      showToast(`LLM 连通成功：${data.model} (${data.latency_ms}ms)`);
    } catch (err) {
      if (pill) pill.textContent = "连通失败";
      showToast(err.message || "LLM 测试失败");
    }
  }, "正在测试 LLM 连通性...");
}

function updatePromptWorkspaceModeButtons() {
  const mode = state.promptWorkspaceMode === "structured" ? "structured" : "classic";
  document.getElementById("mode-btn-classic")?.classList.toggle("is-active", mode === "classic");
  document.getElementById("mode-btn-structured")?.classList.toggle("is-active", mode === "structured");
  const wbClassic = document.getElementById("wb-mode-pill-classic");
  const wbStruct = document.getElementById("wb-mode-pill-structured");
  if (wbClassic) {
    wbClassic.className = mode === "classic"
      ? "px-2 py-0.5 rounded-[4px] font-medium seg-pill-active transition-all"
      : "px-2 py-0.5 rounded-[4px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-all";
  }
  if (wbStruct) {
    wbStruct.className = mode === "structured"
      ? "px-2 py-0.5 rounded-[4px] font-medium seg-pill-active transition-all"
      : "px-2 py-0.5 rounded-[4px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-all";
  }
}

async function _copyTextWithFallback(txt) {
  if (!txt) return false;
  try {
    await navigator.clipboard.writeText(txt);
    return true;
  } catch (e) {
    try {
      const ta = document.createElement("textarea");
      ta.value = txt;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch (_) {
      return false;
    }
  }
}

async function copyMcpConfigJson() {
  const pre = document.getElementById("mcp-config-pre");
  const txt = pre?.textContent?.trim() || "";
  if (await _copyTextWithFallback(txt)) {
    showToast("已复制 MCP 客户端配置 JSON");
  } else {
    showToast("请手动选中代码块复制");
  }
}

async function copyMcpTestOutput() {
  const out = document.getElementById("mcp-test-output");
  const txt = out?.textContent?.trim() || "";
  if (await _copyTextWithFallback(txt)) {
    showToast("已复制 MCP 输出结果");
  }
}

async function setPromptWorkspaceMode(mode, persist = true) {
  const next = mode === "structured" ? "structured" : "classic";
  state.promptWorkspaceMode = next;
  state.config.prompt_workspace_mode = next;
  document.getElementById("prompt-mode-classic")?.classList.toggle("hidden", next !== "classic");
  document.getElementById("prompt-mode-structured")?.classList.toggle("hidden", next !== "structured");
  updatePromptWorkspaceModeButtons();

  if (next === "structured") {
    syncClassicToStructured();
  } else {
    syncPromptImmediateVisuals("pos");
    syncPromptImmediateVisuals("uc");
  }
  if (persist) {
    try {
      await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt_workspace_mode: next, skip_account_check: true }),
      });
      showToast(next === "structured" ? "已切换至四区块 + AI 导演提示词窗口" : "已切换至经典官网提示词窗口");
    } catch (e) {}
  }
}

function _isLightingOrSceneSeg(cleanLower) {
  return /\b(lighting|backlighting|rim lighting|cinematic|sunlight|sunset|sunrise|twilight|golden hour|moonlight|starry sky|cloudy sky|tyndall|sunbeam|lens flare|bokeh|depth of field|chromatic aberration|sparkles|floating petals|wind|water drop|rain|snow|rooftop|classroom|ocean|beach|underwater|cityscape|ruins|stained glass|background|cowboy shot|upper body|full body|portrait|close-up|from above|from below|from side|from behind|dynamic angle|dutch angle|atmosphere|masterpiece|best quality|very aesthetic|absurdres|high complexity|ultra complexity|low complexity)\b/.test(cleanLower);
}

function syncClassicToStructured() {
  const rawPos = document.getElementById("prompt-input")?.value || "";
  const rawUc = document.getElementById("uc-input")?.value || "";
  const knownArtists = new Set((state.artists || []).map(a => String(a.tag || "").trim().toLowerCase()));
  const artistSegs = [];
  const charSegs = [];
  const lightSegs = [];

  parsePromptSegments(rawPos).forEach(seg => {
    const clean = seg.replace(/^\{+|\[+|\}+|\]+$/g, "").replace(/^-?\d+(?:\.\d+)?::|::$/g, "").trim().toLowerCase();
    if (clean.startsWith("artist:") || knownArtists.has(clean) || clean === "watercolor (medium)" || clean === "impasto") {
      artistSegs.push(seg);
    } else if (_isLightingOrSceneSeg(clean)) {
      lightSegs.push(seg);
    } else {
      charSegs.push(seg);
    }
  });

  const aEl = document.getElementById("block-artist-input");
  const cEl = document.getElementById("block-character-input");
  const lEl = document.getElementById("block-lighting-input");
  const nEl = document.getElementById("block-negative-input");
  if (aEl) aEl.value = artistSegs.join(", ");
  if (cEl) cEl.value = charSegs.join(", ");
  if (lEl) lEl.value = lightSegs.join(", ");
  if (nEl) nEl.value = rawUc;
  updateStructuredBlockCounts();
}

function updateStructuredBlockCounts() {
  const map = [
    ["block-artist-input", "block-artist-count"],
    ["block-character-input", "block-character-count"],
    ["block-lighting-input", "block-lighting-count"],
    ["block-negative-input", "block-negative-count"],
  ];
  let posTotal = 0;
  map.forEach(([inId, cntId], idx) => {
    const val = document.getElementById(inId)?.value || "";
    const count = parsePromptSegments(val).length;
    if (idx < 3) posTotal += count;
    const el = document.getElementById(cntId);
    if (el) el.textContent = String(count);
  });
  const totEl = document.getElementById("structured-total-count");
  if (totEl) totEl.textContent = `${posTotal} tags`;
  window.refreshAgentLiveStrip?.();
}

function clearStructuredBlock(blockKey) {
  const el = document.getElementById(`block-${blockKey}-input`);
  if (!el) return;
  el.value = "";
  syncStructuredToClassic();
}

function openAgentForPromptReview() {
  window.toggleAgentWindow?.(true);
  const issues = state.lastLintResult?.issues || [];
  if (issues.length > 0) {
    window.quickSendAgent?.("请检查我当前四区块提示词里的语法或冲突问题，并直接帮我修复规范化。");
  } else {
    window.quickSendAgent?.("请审阅我当前的四区块提示词，看看画面表现力或权重配比有哪些可以进一步提升的地方。");
  }
}

function syncStructuredToClassic() {
  const aVal = (document.getElementById("block-artist-input")?.value || "").trim();
  const cVal = (document.getElementById("block-character-input")?.value || "").trim();
  const lVal = (document.getElementById("block-lighting-input")?.value || "").trim();
  const nVal = (document.getElementById("block-negative-input")?.value || "").trim();
  const combinedPos = [aVal, cVal, lVal].filter(Boolean).join(", ");

  const ta = document.getElementById("prompt-input");
  const uc = document.getElementById("uc-input");
  if (ta) ta.value = combinedPos;
  if (uc) uc.value = nVal;
  updateStructuredBlockCounts();
  syncPromptImmediateVisuals("pos");
  syncPromptImmediateVisuals("uc");
  clearTimeout(_lintTimer);
  _lintTimer = setTimeout(() => runPromptLinter("pos"), 220);
}

async function saveSettingsConfig() {
  return runLockedOp("save_nai_settings", async () => {
    const tok = document.getElementById("settings-token-input").value.trim();
    const outDir = document.getElementById("settings-output-dir").value.trim();
    try {
      const res = await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ api_token: tok, output_dir: outDir }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "保存失败");
      state.config = data.config || state.config;
      state.account = data.account || state.account;
      state.storage = data.storage || state.storage;
      renderAccountHeader();
      renderStorageBadges();
      populateSettingsForm();
      showToast("已保存配置并验证 NovelAI 官方连接");
    } catch (err) {
      showToast(err.message || "保存配置失败");
    }
  });
}

let _pendingBackupFile = null;

async function loadBackupStatus() {
  try {
    const res = await fetch("/api/backup/status");
    if (!res.ok) return;
    const data = await res.json();
    const c = data.counts || {};
    const pill = document.getElementById("backup-summary-pill");
    if (pill) {
      pill.textContent = `${c.artists || 0} 画师 · ${c.oc_cards || 0} OC · ${c.mix_presets || 0} 混搭 · ${c.skills || 0} Skills`;
    }
    renderBackupSnapshotsList(data.snapshots || []);
  } catch (e) {}
}

function renderBackupSnapshotsList(snaps) {
  const wrap = document.getElementById("backup-snapshots-list");
  if (!wrap) return;
  if (!snaps.length) {
    wrap.innerHTML = `<div class="text-[12px] text-[var(--text-muted)] py-2">暂无本地快照，点击上方「立即创建本地快照」即可存档。</div>`;
    return;
  }
  wrap.innerHTML = snaps
    .map(s => {
      const isAuto = String(s.filename || "").startsWith("auto_pre_restore");
      return `
      <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[7px] ui-subgroup border border-[var(--border-hairline)] text-[12px]">
        <div class="min-w-0 flex items-center gap-2">
          <span class="px-1.5 py-0.5 rounded-[4px] font-mono text-[10px] ${isAuto ? "bg-[var(--status-warning-tint)] text-[var(--status-warning)]" : "ui-badge text-[var(--text-secondary)]"}">${isAuto ? "恢复前保护" : "手动快照"}</span>
          <span class="font-mono text-[11.5px] text-[var(--text-primary)] truncate" title="${escapeHtml(s.filename)}">${escapeHtml(s.filename)}</span>
          <span class="font-mono text-[10.5px] text-[var(--text-muted)] shrink-0">${s.artists_count} 画师 · ${s.size_kb} KB</span>
        </div>
        <button type="button" onclick="rollbackToLocalSnapshot('${escapeHtml(s.filename)}')" class="spring-btn px-2 py-0.5 rounded-[5px] ui-btn text-[11px] shrink-0">回滚恢复</button>
      </div>`;
    })
    .join("");
}

function downloadStudioBackup(fmt = "json") {
  const url = `/api/backup/export?format=${encodeURIComponent(fmt)}`;
  const a = document.createElement("a");
  a.href = url;
  a.download = "";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  showToast(fmt === "zip" ? "正在打包完整迁移包 (.zip)..." : "正在导出轻量配置备份 (.json)...");
}

async function createBackupSnapshotNow() {
  const btn = document.getElementById("backup-snapshot-btn");
  if (btn) btn.disabled = true;
  try {
    const res = await fetch("/api/backup/snapshot", { method: "POST" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "创建快照失败");
    renderBackupSnapshotsList(data.snapshots || []);
    showToast(`已创建本地快照：${data.snapshot?.filename || ""}`);
  } catch (err) {
    showToast(err.message || "创建本地快照失败");
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function handleBackupFileSelected(event) {
  const file = event.target?.files?.[0];
  const box = document.getElementById("backup-preview-box");
  const txt = document.getElementById("backup-preview-text");
  if (!file) return;
  _pendingBackupFile = file;
  if (box) box.classList.remove("hidden");
  if (txt) txt.textContent = `正在校验备份文件 ${file.name}...`;
  try {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/backup/preview", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "备份校验失败");
    const c = data.counts || {};
    if (txt) {
      txt.textContent = `✓ 有效备份 (${String(data.format || "json").toUpperCase()} · ${data.exported_at_iso || "未知时间"})：画师 ${c.artists} 条 · OC ${c.oc_cards} 条 · 混搭 ${c.mix_presets} 条 · 积木 ${c.snippets} 条 · 通配符 ${c.wildcards} 个 · Skills ${c.skills} 个${c.artist_previews ? ` · 画师预览图 ${c.artist_previews} 张` : ""}`;
    }
  } catch (err) {
    _pendingBackupFile = null;
    if (txt) txt.textContent = `✕ 无法解析备份文件：${err.message}`;
  } finally {
    if (event.target) event.target.value = "";
  }
}

async function _refreshStateAfterBackupRestore(applyPrefs = false) {
  try {
    const res = await fetch("/api/bootstrap");
    if (!res.ok) return;
    const data = await res.json();
    state.artists = data.artists || state.artists;
    state.ocCards = data.oc_cards || state.ocCards;
    state.snippets = data.snippets || state.snippets;
    state.mixPresets = data.mix_presets || state.mixPresets;
    state.wildcards = data.wildcards || state.wildcards;
    if (applyPrefs && data.config) {
      state.config = data.config;
      initAppearanceSettings(state.config);
      populateSettingsForm();
    }
    renderArtistsGrid?.();
    renderMixPresets?.();
    renderSnippetsBar?.();
    renderOcCardsList?.();
    renderCharacterSlots?.();
    loadBackupStatus();
  } catch (e) {}
}

async function confirmBackupRestore() {
  if (!_pendingBackupFile) {
    showToast("请先选择有效的 .json 或 .zip 备份文件");
    return;
  }
  const mode = document.querySelector('input[name="backup-restore-mode"]:checked')?.value || "merge";
  const restorePrefs = Boolean(document.getElementById("backup-restore-prefs-chk")?.checked);
  if (mode === "replace") {
    const ok = await openStudioConfirm(
      "确认完整覆盖恢复",
      "系统会在覆盖前自动在 data/backups 生成一份安全快照，确定用所选备份完整替换画师/OC/混搭/积木数据吗？",
      "确认覆盖恢复"
    );
    if (!ok) return;
  }
  const btn = document.getElementById("backup-confirm-restore-btn");
  if (btn) btn.disabled = true;
  try {
    const fd = new FormData();
    fd.append("file", _pendingBackupFile);
    fd.append("mode", mode);
    fd.append("restore_preferences", String(restorePrefs));
    const res = await fetch("/api/backup/restore", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "恢复失败");
    const r = data.restored || {};
    showToast(`恢复完成：画师 ${r.artists} · OC ${r.oc_cards} · 混搭 ${r.mix_presets} · Skills ${r.skills}（已自动保存恢复前快照）`);
    _pendingBackupFile = null;
    document.getElementById("backup-preview-box")?.classList.add("hidden");
    await _refreshStateAfterBackupRestore(Boolean(data.restored?.preferences));
  } catch (err) {
    showToast(err.message || "备份恢复失败");
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function rollbackToLocalSnapshot(filename) {
  const ok = await openStudioConfirm(
    "回滚本地快照",
    `确定回滚到快照 ${filename} 吗？（回滚前系统同样会自动备份当前状态，随时可撤回）`,
    "确认回滚"
  );
  if (!ok) return;
  try {
    const res = await fetch(`/api/backup/snapshots/${encodeURIComponent(filename)}/restore`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "replace" }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "回滚失败");
    showToast(`已回滚至快照 ${filename}（画师 ${data.restored?.artists || 0} 条）`);
    await _refreshStateAfterBackupRestore();
  } catch (err) {
    showToast(err.message || "回滚快照失败");
  }
}

let _mcpCatalogCache = null;

let _extSnippetTab = "http";
let _extTasksCache = [];

async function copyTextById(elId, toastMsg = "已复制") {
  const txt = document.getElementById(elId)?.textContent?.trim() || "";
  if (await _copyTextWithFallback(txt)) showToast(toastMsg);
}

async function copyExternalClientSkillMd() {
  const txt = _mcpCatalogCache?.client_skill_md || "";
  if (!txt) {
    await loadMcpConsoleInfo();
  }
  const finalTxt = _mcpCatalogCache?.client_skill_md || "";
  if (await _copyTextWithFallback(finalTxt)) {
    showToast("已复制外部 Agent 外包 SKILL.md");
  }
}

function switchMcpSnippetTab(tab) {
  _extSnippetTab = tab === "stdio" || tab === "skill" ? tab : "http";
  ["http", "stdio", "skill"].forEach(k => {
    const btn = document.getElementById(`ext-snippet-tab-${k}`);
    if (!btn) return;
    btn.className = k === _extSnippetTab
      ? "px-2.5 py-1 rounded-[5px] seg-pill-active font-medium"
      : "px-2.5 py-1 rounded-[5px] text-[var(--text-muted)] hover:text-[var(--text-primary)]";
  });
  const pre = document.getElementById("mcp-config-pre");
  if (!pre || !_mcpCatalogCache) return;
  if (_extSnippetTab === "http") {
    pre.textContent = JSON.stringify(_mcpCatalogCache.http_client_config || {}, null, 2);
  } else if (_extSnippetTab === "stdio") {
    pre.textContent = JSON.stringify(_mcpCatalogCache.client_config || {}, null, 2);
  } else {
    pre.textContent = _mcpCatalogCache.client_skill_md || "";
  }
}

async function saveExternalAgentGuardrails() {
  const authEl = document.getElementById("ext-auth-enabled");
  const tokenEl = document.getElementById("ext-auth-token");
  const maxEl = document.getElementById("ext-max-images");
  const opusEl = document.getElementById("ext-opus-guard");
  const genEl = document.getElementById("ext-allow-generate");
  const vqaEl = document.getElementById("ext-vision-qa");
  const payload = {
    external_agent_auth_enabled: !!authEl?.checked,
    external_agent_max_images: Number(maxEl?.value || 1),
    external_agent_opus_guard: !!opusEl?.checked,
    external_agent_allow_generate: !!genEl?.checked,
    external_agent_vision_qa: !!vqaEl?.checked,
    skip_account_check: true,
  };
  const rawToken = String(tokenEl?.value || "").trim();
  if (rawToken && !rawToken.includes("...")) {
    payload.external_agent_token = rawToken;
  }
  try {
    const res = await fetch("/api/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error("保存失败");
    const data = await res.json();
    if (data.config) state.config = data.config;
    showToast("已保存外部 Agent 安全与护栏配置");
    await loadMcpConsoleInfo();
  } catch (e) {
    showToast("保存护栏配置失败: " + e.message);
  }
}

async function generateExternalAgentToken() {
  try {
    const res = await fetch("/api/external-agent/token/generate", { method: "POST" });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error("生成失败");
    const tokenEl = document.getElementById("ext-auth-token");
    const authEl = document.getElementById("ext-auth-enabled");
    if (tokenEl) tokenEl.value = data.token;
    if (authEl) authEl.checked = true;
    await _copyTextWithFallback(data.token);
    showToast("已生成并复制 Bearer Token（同时已启用鉴权）");
    await loadMcpConsoleInfo();
  } catch (e) {
    showToast("生成 Token 失败: " + e.message);
  }
}

function renderExternalAgentTasks(tasks = []) {
  _extTasksCache = Array.isArray(tasks) ? tasks : [];
  const box = document.getElementById("ext-a2a-tasks-list");
  if (!box) return;
  if (!_extTasksCache.length) {
    box.innerHTML = `<div class="text-[var(--text-muted)] text-[11.5px]">暂无外部 Agent 委派记录</div>`;
    return;
  }
  box.innerHTML = _extTasksCache.map(t => {
    const st = String(t.state || "submitted");
    const tone = st === "completed"
      ? "text-[var(--status-success)]"
      : st === "input-required"
      ? "text-[var(--status-warning)]"
      : st === "failed" || st === "canceled"
      ? "text-[var(--status-danger)]"
      : "text-[var(--accent-primary)]";
    const src = (t.metadata && t.metadata.source) ? String(t.metadata.source).toUpperCase() : "A2A";
    const arts = Array.isArray(t.artifacts) ? t.artifacts : [];
    const imgArt = [...arts].reverse().find(a => a && a.name === "generated_image");
    const rawUri = imgArt?.parts?.[0]?.file?.uri || "";
    const thumbUri = rawUri.replace(/^https?:\/\/127\.0\.0\.1:\d+(\/outputs\/)/i, "$1");
    const tidEsc = escapeHtml(t.id || "");
    const cidEsc = escapeHtml(t.context_id || "");
    return `
      <div class="px-2.5 py-2 rounded-[8px] ui-well flex items-center justify-between gap-2.5">
        <div class="flex items-center gap-2.5 min-w-0">
          ${thumbUri ? `<img src="${escapeHtml(thumbUri)}" alt="" class="w-9 h-11 rounded-[5px] object-cover object-top shrink-0 border border-[var(--border-hairline)]" />` : ""}
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="px-1.5 py-0.5 rounded-[4px] ui-badge font-mono text-[10px]">${escapeHtml(src)}</span>
              <span class="font-mono text-[10.5px] ${tone}">${escapeHtml(st)}</span>
              <span class="text-[11px] text-[var(--text-muted)] font-mono">${tidEsc}</span>
            </div>
            <div class="text-[12px] text-[var(--text-primary)] truncate mt-0.5">${escapeHtml(t.brief || "")}</div>
          </div>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <button type="button" onclick="loadExternalTaskToWorkbench('${tidEsc}')" class="spring-btn px-2 py-1 rounded-[5px] ui-btn text-[11px] whitespace-nowrap" title="将此次外部任务的成品图与配方一键载入工作台">载入画布</button>
          ${cidEsc ? `<button type="button" onclick="takeoverExternalTaskInAgent('${cidEsc}')" class="spring-btn px-2 py-1 rounded-[5px] ui-btn-ghost text-[11px] whitespace-nowrap" title="在 Studio Agent 浮窗中打开该会话继续对话">接管对话</button>` : ""}
        </div>
      </div>`;
  }).join("");
}

async function loadExternalTaskToWorkbench(taskId) {
  const t = _extTasksCache.find(x => x.id === taskId);
  if (!t) return;
  const arts = Array.isArray(t.artifacts) ? t.artifacts : [];
  const imgArt = [...arts].reverse().find(a => a && a.name === "generated_image");
  const recArt = arts.find(a => a && a.name === "art_recipe");
  const rec = recArt?.parts?.[0]?.data || {};
  const galId = imgArt?.metadata?.gallery_id || rec?.generated_images?.[rec.generated_images.length - 1]?.id;

  if (typeof switchTab === "function") switchTab("workbench");

  if (galId) {
    try {
      const res = await fetch(`/api/gallery?limit=30&offset=0`);
      const data = await res.json();
      if (Array.isArray(data.items)) {
        state.gallery = data.items;
        if (typeof renderGallery === "function") renderGallery();
        const found = data.items.find(g => Number(g.id) === Number(galId));
        if (found && typeof setStageFromGalleryItem === "function") {
          setStageFromGalleryItem(found, true);
          showToast(`已将外部任务 #${galId} 成图与配方载入画布`);
          return;
        }
      }
    } catch (e) {}
  }

  // Fallback: apply structured recipe blocks & params directly
  if (rec.blocks) {
    const map = {
      artist: "block-artist-input",
      character: "block-character-input",
      lighting: "block-lighting-input",
      negative: "block-negative-input",
    };
    Object.entries(map).forEach(([k, id]) => {
      const el = document.getElementById(id);
      if (el && rec.blocks[k] !== undefined) el.value = rec.blocks[k];
    });
    if (typeof syncStructuredToClassic === "function") syncStructuredToClassic();
  } else if (rec.prompt) {
    const pEl = document.getElementById("prompt-input");
    const uEl = document.getElementById("uc-input");
    if (pEl) pEl.value = rec.prompt;
    if (uEl && rec.uc) uEl.value = rec.uc;
  }
  showToast("已将外部任务配方载入工作台");
}

async function takeoverExternalTaskInAgent(contextId) {
  if (!contextId) return;
  if (typeof toggleAgentWindow === "function") toggleAgentWindow(true);
  if (typeof loadAgentSession === "function") {
    await loadAgentSession(contextId, true);
    showToast("已在 Studio Agent 浮窗接管该外部会话");
  }
}

async function refreshExternalAgentTasks() {
  try {
    const res = await fetch("/api/external-agent/tasks?limit=12");
    const data = await res.json();
    if (res.ok && Array.isArray(data.tasks)) {
      renderExternalAgentTasks(data.tasks);
    }
  } catch (e) {}
}

async function testA2aAgentCard() {
  const out = document.getElementById("mcp-test-output");
  const statusEl = document.getElementById("mcp-test-status");
  if (statusEl) {
    statusEl.textContent = "读取 /.well-known/agent-card.json ...";
    statusEl.className = "font-mono text-[11px] text-[var(--accent-primary)]";
  }
  try {
    const res = await fetch("/.well-known/agent-card.json");
    const data = await res.json();
    if (out) out.textContent = JSON.stringify(data, null, 2);
    if (statusEl) {
      statusEl.textContent = `A2A Agent Card 就绪 · v${data.protocolVersion || ""}`;
      statusEl.className = "font-mono text-[11px] text-[var(--status-success)]";
    }
  } catch (e) {
    if (out) out.textContent = String(e);
  }
}

async function testA2aDelegateTask() {
  const out = document.getElementById("mcp-test-output");
  const statusEl = document.getElementById("mcp-test-status");
  if (statusEl) {
    statusEl.textContent = "发送 A2A message/send（仅方案模式）...";
    statusEl.className = "font-mono text-[11px] text-[var(--accent-primary)]";
  }
  const headers = { "Content-Type": "application/json" };
  const rawTok = String(document.getElementById("ext-auth-token")?.value || "").trim();
  if (document.getElementById("ext-auth-enabled")?.checked && rawTok && !rawTok.includes("...")) {
    headers["Authorization"] = `Bearer ${rawTok}`;
  }
  try {
    const res = await fetch("/a2a", {
      method: "POST",
      headers,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: "ui-a2a-test-1",
        method: "message/send",
        params: {
          message: {
            role: "user",
            parts: [
              { kind: "text", text: "帮我构思一张 16:9 银发少女雪夜教堂逆光横图，只出配方不出图" },
              { kind: "data", data: { aspect_ratio: "16:9", plan_only: true } },
            ],
          },
        },
      }),
    });
    const data = await res.json();
    if (out) out.textContent = JSON.stringify(data, null, 2);
    if (statusEl) {
      const ok = res.ok && !data.error;
      statusEl.textContent = ok ? `A2A 联调成功 · ${data.result?.status?.state || "ok"}` : `A2A 返回 ${res.status}`;
      statusEl.className = `font-mono text-[11px] ${ok ? "text-[var(--status-success)]" : "text-[var(--status-danger)]"}`;
    }
    refreshExternalAgentTasks();
  } catch (e) {
    if (out) out.textContent = String(e);
  }
}

async function loadMcpConsoleInfo() {
  try {
    const res = await fetch("/api/mcp/info");
    if (!res.ok) return;
    const info = await res.json();
    _mcpCatalogCache = info;

    const pill = document.getElementById("mcp-tool-count-pill");
    if (pill) {
      pill.textContent = `${info.tool_count || 0} Tools · MCP ${info.protocol_version || ""} + A2A ${info.a2a_protocol_version || ""}`;
    }
    const uHttp = document.getElementById("ext-mcp-http-url");
    if (uHttp && info.streamable_http_url) uHttp.textContent = info.streamable_http_url;
    const uCard = document.getElementById("ext-a2a-card-url");
    if (uCard && info.a2a_card_url) uCard.textContent = info.a2a_card_url;
    const uA2a = document.getElementById("ext-a2a-endpoint-url");
    if (uA2a && info.a2a_endpoint_url) uA2a.textContent = info.a2a_endpoint_url;

    const g = info.guardrails || {};
    const authEl = document.getElementById("ext-auth-enabled");
    if (authEl) authEl.checked = !!g.external_agent_auth_enabled;
    const tokEl = document.getElementById("ext-auth-token");
    if (tokEl && !tokEl.value) tokEl.placeholder = g.external_agent_token_masked ? `已配置: ${g.external_agent_token_masked}` : "未设置（开启鉴权后点击右侧按钮一键生成 Bearer Token）";
    const maxEl = document.getElementById("ext-max-images");
    if (maxEl) setExtMaxImages(g.external_agent_max_images || 1);
    const opusEl = document.getElementById("ext-opus-guard");
    if (opusEl) opusEl.checked = g.external_agent_opus_guard !== false;
    const genEl = document.getElementById("ext-allow-generate");
    if (genEl) genEl.checked = g.external_agent_allow_generate !== false;
    const vqaEl = document.getElementById("ext-vision-qa");
    if (vqaEl) vqaEl.checked = !!g.external_agent_vision_qa;

    switchMcpSnippetTab(_extSnippetTab);
    renderExternalAgentTasks(info.recent_tasks || []);

    const sel = document.getElementById("mcp-tool-select");
    const lbl = document.getElementById("mcp-tool-label");
    if (sel && Array.isArray(info.tools) && info.tools.length) {
      const prev = sel.value;
      const chosen = info.tools.some(t => t.name === prev) ? prev : info.tools[0].name;
      sel.value = chosen;
      if (lbl) lbl.textContent = chosen;
      onMcpToolSelectChange(false);
    }
  } catch (e) {}
}

function setExtMaxImages(val) {
  const n = Math.max(1, Math.min(4, Number(val) || 1));
  const el = document.getElementById("ext-max-images");
  if (el) el.value = String(n);
  document.querySelectorAll("#ext-max-images-seg [data-ext-max]").forEach(btn => {
    const act = Number(btn.getAttribute("data-ext-max")) === n;
    btn.className = `spring-btn px-2 py-0.5 rounded-[4px] ${act ? "ui-btn-accent font-semibold" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"}`;
  });
}

function openMcpToolSelectMenu(triggerEl) {
  const tools = _mcpCatalogCache?.tools || [{ name: "nai_delegate_art_task", description: "端到端艺术委托与生图" }];
  const cur = document.getElementById("mcp-tool-select")?.value || tools[0]?.name || "";
  const opts = tools.map(t => ({
    value: t.name,
    label: t.name,
    sub: (t.description || "").slice(0, 44),
  }));
  openFloatingGlassMenu(triggerEl, opts, cur, val => {
    const sel = document.getElementById("mcp-tool-select");
    const lbl = document.getElementById("mcp-tool-label");
    if (sel) sel.value = val;
    if (lbl) lbl.textContent = val;
    onMcpToolSelectChange(true);
  });
}

function onMcpToolSelectChange(updateArgs = true) {
  const sel = document.getElementById("mcp-tool-select");
  const descEl = document.getElementById("mcp-tool-desc");
  const argsEl = document.getElementById("mcp-args-input");
  const name = sel?.value || "";
  const toolMeta = _mcpCatalogCache?.tools?.find(t => t.name === name);
  if (descEl && toolMeta) {
    descEl.textContent = toolMeta.description || "";
  }
  if (updateArgs && argsEl && _mcpCatalogCache?.example_args) {
    const ex = _mcpCatalogCache.example_args[name] || {};
    argsEl.value = JSON.stringify(ex);
  }
}

function runCustomMcpTest() {
  const sel = document.getElementById("mcp-tool-select");
  const argsEl = document.getElementById("mcp-args-input");
  const tool = sel?.value || "nai_studio_overview";
  const raw = (argsEl?.value || "{}").trim() || "{}";
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("参数必须是 JSON 对象，例如 {}");
    }
    runMcpTest(tool, parsed);
  } catch (err) {
    const statusEl = document.getElementById("mcp-test-status");
    const out = document.getElementById("mcp-test-output");
    if (statusEl) {
      statusEl.textContent = "参数解析错误";
      statusEl.className = "font-mono text-[11px] text-[var(--status-danger)]";
    }
    if (out) out.textContent = `JSON 参数格式有误: ${err.message}`;
  }
}

async function runMcpTest(tool, args = {}) {
  const out = document.getElementById("mcp-test-output");
  const statusEl = document.getElementById("mcp-test-status");
  const customBtn = document.getElementById("mcp-run-custom-btn");
  const sel = document.getElementById("mcp-tool-select");
  const argsEl = document.getElementById("mcp-args-input");
  if (sel && _mcpCatalogCache?.tools?.some(t => t.name === tool)) {
    sel.value = tool;
    onMcpToolSelectChange(false);
  }
  if (argsEl) argsEl.value = JSON.stringify(args || {});
  if (out) out.textContent = `正在调用 MCP 工具 ${tool}...`;
  if (statusEl) {
    statusEl.textContent = `执行中 · ${tool}`;
    statusEl.className = "font-mono text-[11px] text-[var(--accent-primary)]";
  }
  if (customBtn) customBtn.disabled = true;

  const t0 = performance.now();
  try {
    const res = await fetch("/api/mcp/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tool, arguments: args || {} }),
    });
    const elapsed = Math.round(performance.now() - t0);
    const data = await res.json();
    if (!res.ok) {
      if (statusEl) {
        statusEl.textContent = `失败 · HTTP ${res.status} (${elapsed} ms)`;
        statusEl.className = "font-mono text-[11px] text-[var(--status-danger)]";
      }
      if (out) out.textContent = JSON.stringify(data, null, 2);
      return;
    }
    if (statusEl) {
      statusEl.textContent = `成功 · ${tool} (${elapsed} ms)`;
      statusEl.className = "font-mono text-[11px] text-[var(--status-success)]";
    }
    if (out) out.textContent = JSON.stringify(data, null, 2);
  } catch (err) {
    if (statusEl) {
      statusEl.textContent = "网络异常";
      statusEl.className = "font-mono text-[11px] text-[var(--status-danger)]";
    }
    if (out) out.textContent = `调用失败: ${err.message}`;
  } finally {
    if (customBtn) customBtn.disabled = false;
  }
}

// ================= Studio Appearance Studio (Coordinated Dark/Light Presets, Texture & Blur) =================
const APPEARANCE_LOCAL_KEY = "nai_studio_appearance_v1";

const APPEARANCE_PRESETS = {
  dark: [
    {
      id: "obsidian", name: "曜石暗房", hex: "#080a0f",
      base: "#0a0c10", well: "#06080b", panel: "#0e1117", alt: "#141923", elevated: "#202736",
      inputWell: "#080a0e", wellHover: "#151b26", groupHover: "#181e2a", popover: "#151a25",
      btnBg: "rgba(255,255,255,0.054)", btnHover: "rgba(255,255,255,0.105)", btnBorder: "rgba(255,255,255,0.12)",
      segmentedBg: "rgba(0,0,0,0.28)", subgroupBg: "rgba(255,255,255,0.036)",
      borderHairline: "rgba(255,255,255,0.085)", borderControl: "rgba(255,255,255,0.15)", borderHover: "rgba(255,255,255,0.30)",
      textPrimary: "#f4f5f8", textSecondary: "#b6bfd1", textMuted: "#8893a8", placeholder: "#7a8599",
      accentPrimary: "#818cf8", accentTint: "rgba(129,140,248,0.16)", accentBorder: "rgba(129,140,248,0.38)",
      dot: "rgba(255,255,255,0.09)", grid: "rgba(255,255,255,0.055)",
      spotlight: "radial-gradient(circle at 50% 48%, rgba(255,255,255,0.075) 0%, rgba(0,0,0,0.20) 76%)",
      hudRgb: "15, 19, 27", agentBg: "rgba(14,17,23,0.94)", composerFade: "rgba(13,16,22,0.96)",
      composerBg: "rgba(255,255,255,0.045)", codeBg: "rgba(0,0,0,0.30)", inlineCodeBg: "rgba(255,255,255,0.075)",
    },
    {
      id: "slate", name: "深海石板", hex: "#091319",
      base: "#091016", well: "#060b10", panel: "#0d151c", alt: "#131e28", elevated: "#1c2b38",
      inputWell: "#070d12", wellHover: "#15222d", groupHover: "#16232f", popover: "#121d27",
      btnBg: "rgba(214,234,250,0.06)", btnHover: "rgba(214,234,250,0.115)", btnBorder: "rgba(214,234,250,0.135)",
      segmentedBg: "rgba(4,9,14,0.34)", subgroupBg: "rgba(214,234,250,0.038)",
      borderHairline: "rgba(214,234,250,0.095)", borderControl: "rgba(214,234,250,0.165)", borderHover: "rgba(214,234,250,0.32)",
      textPrimary: "#eef4f8", textSecondary: "#b0c4d4", textMuted: "#7e97ab", placeholder: "#6f879b",
      accentPrimary: "#38bdf8", accentTint: "rgba(56,189,248,0.16)", accentBorder: "rgba(56,189,248,0.38)",
      dot: "rgba(214,234,250,0.095)", grid: "rgba(214,234,250,0.058)",
      spotlight: "radial-gradient(circle at 50% 48%, rgba(190,225,255,0.075) 0%, rgba(2,6,12,0.22) 76%)",
      hudRgb: "13, 21, 28", agentBg: "rgba(12,20,27,0.94)", composerFade: "rgba(11,18,25,0.96)",
      composerBg: "rgba(214,234,250,0.048)", codeBg: "rgba(3,8,14,0.34)", inlineCodeBg: "rgba(214,234,250,0.08)",
    },
    {
      id: "graphite", name: "中性石墨", hex: "#121417",
      base: "#101113", well: "#0a0b0d", panel: "#15171a", alt: "#1d2024", elevated: "#282b31",
      inputWell: "#0d0e10", wellHover: "#22252b", groupHover: "#202328", popover: "#1b1d22",
      btnBg: "rgba(255,255,255,0.068)", btnHover: "rgba(255,255,255,0.125)", btnBorder: "rgba(255,255,255,0.145)",
      segmentedBg: "rgba(0,0,0,0.30)", subgroupBg: "rgba(255,255,255,0.04)",
      borderHairline: "rgba(255,255,255,0.095)", borderControl: "rgba(255,255,255,0.17)", borderHover: "rgba(255,255,255,0.34)",
      textPrimary: "#f5f5f6", textSecondary: "#c2c5cb", textMuted: "#9297a0", placeholder: "#80858e",
      accentPrimary: "#93c5fd", accentTint: "rgba(147,197,253,0.16)", accentBorder: "rgba(147,197,253,0.38)",
      dot: "rgba(255,255,255,0.09)", grid: "rgba(255,255,255,0.056)",
      spotlight: "radial-gradient(circle at 50% 48%, rgba(255,255,255,0.078) 0%, rgba(0,0,0,0.20) 76%)",
      hudRgb: "22, 24, 28", agentBg: "rgba(21,23,26,0.95)", composerFade: "rgba(19,21,24,0.97)",
      composerBg: "rgba(255,255,255,0.05)", codeBg: "rgba(0,0,0,0.32)", inlineCodeBg: "rgba(255,255,255,0.08)",
    },
    {
      id: "midnight", name: "午夜靛蓝", hex: "#0c1724",
      base: "#0a0e18", well: "#060912", panel: "#0e1422", alt: "#151d30", elevated: "#212c46",
      inputWell: "#080c16", wellHover: "#182238", groupHover: "#182135", popover: "#131a2b",
      btnBg: "rgba(215,225,255,0.058)", btnHover: "rgba(215,225,255,0.115)", btnBorder: "rgba(215,225,255,0.13)",
      segmentedBg: "rgba(4,6,14,0.35)", subgroupBg: "rgba(215,225,255,0.038)",
      borderHairline: "rgba(215,225,255,0.095)", borderControl: "rgba(215,225,255,0.16)", borderHover: "rgba(215,225,255,0.32)",
      textPrimary: "#f1f4fb", textSecondary: "#b8c2df", textMuted: "#8794b8", placeholder: "#7784a8",
      accentPrimary: "#a5b4fc", accentTint: "rgba(165,180,252,0.17)", accentBorder: "rgba(165,180,252,0.40)",
      dot: "rgba(215,225,255,0.095)", grid: "rgba(215,225,255,0.058)",
      spotlight: "radial-gradient(circle at 50% 48%, rgba(185,205,255,0.08) 0%, rgba(2,4,12,0.22) 76%)",
      hudRgb: "14, 20, 34", agentBg: "rgba(13,18,31,0.94)", composerFade: "rgba(12,17,29,0.96)",
      composerBg: "rgba(215,225,255,0.048)", codeBg: "rgba(3,5,14,0.34)", inlineCodeBg: "rgba(215,225,255,0.08)",
    },
    {
      id: "jade", name: "墨玉青灰", hex: "#0e1d19",
      base: "#091311", well: "#050d0b", panel: "#0d1815", alt: "#13221e", elevated: "#1c312b",
      inputWell: "#07100e", wellHover: "#172924", groupHover: "#162722", popover: "#11201c",
      btnBg: "rgba(210,245,232,0.058)", btnHover: "rgba(210,245,232,0.115)", btnBorder: "rgba(210,245,232,0.135)",
      segmentedBg: "rgba(3,10,8,0.34)", subgroupBg: "rgba(210,245,232,0.038)",
      borderHairline: "rgba(210,245,232,0.095)", borderControl: "rgba(210,245,232,0.165)", borderHover: "rgba(210,245,232,0.32)",
      textPrimary: "#eff6f4", textSecondary: "#b0cac2", textMuted: "#7e9e95", placeholder: "#6f8f86",
      accentPrimary: "#34d399", accentTint: "rgba(52,211,153,0.16)", accentBorder: "rgba(52,211,153,0.38)",
      dot: "rgba(205,245,232,0.095)", grid: "rgba(205,245,232,0.056)",
      spotlight: "radial-gradient(circle at 50% 48%, rgba(180,240,220,0.075) 0%, rgba(2,10,8,0.22) 76%)",
      hudRgb: "13, 24, 21", agentBg: "rgba(12,22,19,0.94)", composerFade: "rgba(11,20,18,0.96)",
      composerBg: "rgba(210,245,232,0.048)", codeBg: "rgba(2,9,7,0.34)", inlineCodeBg: "rgba(210,245,232,0.08)",
    },
    {
      id: "espresso", name: "暖岩炭棕", hex: "#161311",
      base: "#120f0d", well: "#0b0907", panel: "#181411", alt: "#211c18", elevated: "#2e2722",
      inputWell: "#0e0b09", wellHover: "#26201c", groupHover: "#241f1b", popover: "#1e1916",
      btnBg: "rgba(255,242,226,0.064)", btnHover: "rgba(255,242,226,0.125)", btnBorder: "rgba(255,242,226,0.145)",
      segmentedBg: "rgba(8,6,4,0.34)", subgroupBg: "rgba(255,242,226,0.042)",
      borderHairline: "rgba(255,242,226,0.10)", borderControl: "rgba(255,242,226,0.17)", borderHover: "rgba(255,242,226,0.34)",
      textPrimary: "#f7f3ee", textSecondary: "#ccc0b4", textMuted: "#9e8f81", placeholder: "#8c7d70",
      accentPrimary: "#f59e0b", accentTint: "rgba(245,158,11,0.16)", accentBorder: "rgba(245,158,11,0.40)",
      dot: "rgba(255,240,222,0.095)", grid: "rgba(255,240,222,0.056)",
      spotlight: "radial-gradient(circle at 50% 48%, rgba(255,236,210,0.078) 0%, rgba(6,4,2,0.22) 76%)",
      hudRgb: "24, 20, 17", agentBg: "rgba(22,18,16,0.95)", composerFade: "rgba(20,17,14,0.97)",
      composerBg: "rgba(255,242,226,0.05)", codeBg: "rgba(8,6,4,0.34)", inlineCodeBg: "rgba(255,242,226,0.085)",
    },
  ],
  light: [
    {
      id: "paper", name: "中性制图灰", hex: "#e3e7ee",
      base: "#eaedf2", well: "#e3e7ee", panel: "#f6f7f9", alt: "#ebeef4", elevated: "#ffffff",
      inputWell: "#ffffff", wellHover: "#edf1f7", groupHover: "#e6ebf2", popover: "#ffffff",
      btnBg: "#ffffff", btnHover: "#eef2f7", btnBorder: "rgba(15,23,42,0.145)",
      segmentedBg: "rgba(15,23,42,0.068)", subgroupBg: "rgba(15,23,42,0.042)",
      borderHairline: "rgba(15,23,42,0.105)", borderControl: "rgba(15,23,42,0.175)", borderHover: "rgba(15,23,42,0.32)",
      textPrimary: "#0f172a", textSecondary: "#334155", textMuted: "#526176", placeholder: "#64748b",
      accentPrimary: "#4f46e5", accentTint: "rgba(79,70,229,0.11)", accentBorder: "rgba(79,70,229,0.32)",
      dot: "rgba(15,23,42,0.125)", grid: "rgba(15,23,42,0.075)",
      spotlight: "radial-gradient(circle at 50% 48%, rgba(255,255,255,0.78) 0%, rgba(15,23,42,0.055) 78%)",
      hudRgb: "255, 255, 255", agentBg: "rgba(255,255,255,0.97)", composerFade: "rgba(246,247,249,0.98)",
      composerBg: "#ffffff", codeBg: "rgba(15,23,42,0.055)", inlineCodeBg: "rgba(15,23,42,0.06)",
    },
    {
      id: "gallery", name: "纯白画廊", hex: "#eaedf2",
      base: "#edf0f5", well: "#e5e9f0", panel: "#ffffff", alt: "#f1f4f9", elevated: "#ffffff",
      inputWell: "#f5f7fb", wellHover: "#e9eef5", groupHover: "#eaf0f7", popover: "#ffffff",
      btnBg: "#f2f5f9", btnHover: "#e7ecf3", btnBorder: "rgba(15,23,42,0.175)",
      segmentedBg: "#e7ecf3", subgroupBg: "rgba(15,23,42,0.048)",
      borderHairline: "rgba(15,23,42,0.12)", borderControl: "rgba(15,23,42,0.195)", borderHover: "rgba(15,23,42,0.34)",
      textPrimary: "#0f172a", textSecondary: "#334155", textMuted: "#526176", placeholder: "#64748b",
      accentPrimary: "#2563eb", accentTint: "rgba(37,99,235,0.11)", accentBorder: "rgba(37,99,235,0.34)",
      dot: "rgba(15,23,42,0.12)", grid: "rgba(15,23,42,0.072)",
      spotlight: "radial-gradient(circle at 50% 48%, rgba(255,255,255,0.92) 0%, rgba(15,23,42,0.065) 78%)",
      hudRgb: "255, 255, 255", agentBg: "rgba(255,255,255,0.98)", composerFade: "rgba(255,255,255,0.98)",
      composerBg: "#f6f8fb", codeBg: "rgba(15,23,42,0.055)", inlineCodeBg: "rgba(15,23,42,0.06)",
    },
    {
      id: "cotton", name: "暖调棉纸", hex: "#eae5dc",
      base: "#f2eee7", well: "#e8e2d7", panel: "#fbf9f5", alt: "#efeae0", elevated: "#ffffff",
      inputWell: "#ffffff", wellHover: "#f3eee4", groupHover: "#ece5d9", popover: "#fffdf9",
      btnBg: "#fffdf9", btnHover: "#f4efe5", btnBorder: "rgba(60,42,20,0.17)",
      segmentedBg: "rgba(60,42,20,0.072)", subgroupBg: "rgba(60,42,20,0.045)",
      borderHairline: "rgba(60,42,20,0.115)", borderControl: "rgba(60,42,20,0.185)", borderHover: "rgba(60,42,20,0.34)",
      textPrimary: "#241c14", textSecondary: "#514335", textMuted: "#706050", placeholder: "#827262",
      accentPrimary: "#c2410c", accentTint: "rgba(194,65,12,0.105)", accentBorder: "rgba(194,65,12,0.32)",
      dot: "rgba(65,45,20,0.125)", grid: "rgba(65,45,20,0.072)",
      spotlight: "radial-gradient(circle at 50% 48%, rgba(255,252,245,0.82) 0%, rgba(60,42,20,0.055) 78%)",
      hudRgb: "251, 249, 245", agentBg: "rgba(251,249,245,0.97)", composerFade: "rgba(251,249,245,0.98)",
      composerBg: "#ffffff", codeBg: "rgba(60,42,20,0.058)", inlineCodeBg: "rgba(60,42,20,0.065)",
    },
    {
      id: "mist", name: "雾青灰调", hex: "#e1e9ec",
      base: "#e9f0f2", well: "#dfeaed", panel: "#f6f9fa", alt: "#ebf2f4", elevated: "#ffffff",
      inputWell: "#ffffff", wellHover: "#ecf3f5", groupHover: "#e4edf0", popover: "#ffffff",
      btnBg: "#ffffff", btnHover: "#ebf2f4", btnBorder: "rgba(15,48,54,0.165)",
      segmentedBg: "rgba(15,48,54,0.07)", subgroupBg: "rgba(15,48,54,0.045)",
      borderHairline: "rgba(15,48,54,0.11)", borderControl: "rgba(15,48,54,0.18)", borderHover: "rgba(15,48,54,0.33)",
      textPrimary: "#0f2428", textSecondary: "#314b50", textMuted: "#4e6b71", placeholder: "#617d83",
      accentPrimary: "#0d9488", accentTint: "rgba(13,148,136,0.11)", accentBorder: "rgba(13,148,136,0.33)",
      dot: "rgba(15,48,54,0.125)", grid: "rgba(15,48,54,0.072)",
      spotlight: "radial-gradient(circle at 50% 48%, rgba(255,255,255,0.80) 0%, rgba(15,48,54,0.055) 78%)",
      hudRgb: "246, 249, 250", agentBg: "rgba(246,249,250,0.97)", composerFade: "rgba(246,249,250,0.98)",
      composerBg: "#ffffff", codeBg: "rgba(15,48,54,0.058)", inlineCodeBg: "rgba(15,48,54,0.062)",
    },
    {
      id: "sand", name: "砂岩浅灰", hex: "#e5e2dc",
      base: "#eeece7", well: "#e4e0d8", panel: "#f8f7f4", alt: "#ece9e2", elevated: "#ffffff",
      inputWell: "#ffffff", wellHover: "#f0ede6", groupHover: "#e9e5dd", popover: "#ffffff",
      btnBg: "#ffffff", btnHover: "#efeae1", btnBorder: "rgba(45,38,28,0.16)",
      segmentedBg: "rgba(45,38,28,0.068)", subgroupBg: "rgba(45,38,28,0.044)",
      borderHairline: "rgba(45,38,28,0.11)", borderControl: "rgba(45,38,28,0.18)", borderHover: "rgba(45,38,28,0.33)",
      textPrimary: "#1e1c18", textSecondary: "#49443c", textMuted: "#676054", placeholder: "#787166",
      accentPrimary: "#b45309", accentTint: "rgba(180,83,9,0.11)", accentBorder: "rgba(180,83,9,0.33)",
      dot: "rgba(45,38,28,0.12)", grid: "rgba(45,38,28,0.072)",
      spotlight: "radial-gradient(circle at 50% 48%, rgba(255,254,250,0.82) 0%, rgba(45,38,28,0.055) 78%)",
      hudRgb: "248, 247, 244", agentBg: "rgba(248,247,244,0.97)", composerFade: "rgba(248,247,244,0.98)",
      composerBg: "#ffffff", codeBg: "rgba(45,38,28,0.055)", inlineCodeBg: "rgba(45,38,28,0.06)",
    },
    {
      id: "ice", name: "冷调冰蓝", hex: "#dfe7f2",
      base: "#e9f0f8", well: "#dde6f2", panel: "#f5f8fc", alt: "#eaf0f8", elevated: "#ffffff",
      inputWell: "#ffffff", wellHover: "#ecf2fa", groupHover: "#e4ecf7", popover: "#ffffff",
      btnBg: "#ffffff", btnHover: "#eaf1fa", btnBorder: "rgba(15,38,72,0.16)",
      segmentedBg: "rgba(15,38,72,0.068)", subgroupBg: "rgba(15,38,72,0.044)",
      borderHairline: "rgba(15,38,72,0.11)", borderControl: "rgba(15,38,72,0.18)", borderHover: "rgba(15,38,72,0.33)",
      textPrimary: "#0d1d33", textSecondary: "#314563", textMuted: "#4f6485", placeholder: "#617697",
      accentPrimary: "#0284c7", accentTint: "rgba(2,132,199,0.11)", accentBorder: "rgba(2,132,199,0.33)",
      dot: "rgba(15,38,72,0.12)", grid: "rgba(15,38,72,0.072)",
      spotlight: "radial-gradient(circle at 50% 48%, rgba(255,255,255,0.82) 0%, rgba(15,38,72,0.055) 78%)",
      hudRgb: "245, 248, 252", agentBg: "rgba(245,248,252,0.97)", composerFade: "rgba(245,248,252,0.98)",
      composerBg: "#ffffff", codeBg: "rgba(15,38,72,0.055)", inlineCodeBg: "rgba(15,38,72,0.06)",
    },
  ],
};

const THEME_MANAGED_VARS = [
  "--bg-base", "--bg-canvas-well", "--surface-panel", "--surface-panel-alt", "--surface-elevated",
  "--surface-well", "--surface-well-hover", "--surface-group-hover", "--surface-popover",
  "--btn-bg", "--btn-hover-bg", "--btn-border", "--segmented-bg", "--surface-subgroup",
  "--border-hairline", "--border-control", "--border-hover", "--border-focus",
  "--text-primary", "--text-secondary", "--text-muted", "--placeholder",
  "--accent-primary", "--accent-primary-tint", "--accent-primary-border",
  "--canvas-dot-color", "--canvas-grid-color", "--canvas-spotlight",
  "--hud-rgb", "--surface-agent", "--surface-composer-fade", "--composer-bg",
  "--code-block-bg", "--inline-code-bg", "--surface-chrome",
];

function applyThemeTokens(tokens) {
  const root = document.documentElement.style;
  const pairs = [
    ["--bg-base", tokens.base],
    ["--bg-canvas-well", tokens.well],
    ["--surface-panel", tokens.panel],
    ["--surface-panel-alt", tokens.alt],
    ["--surface-elevated", tokens.elevated],
    ["--surface-well", tokens.inputWell],
    ["--surface-well-hover", tokens.wellHover],
    ["--surface-group-hover", tokens.groupHover],
    ["--surface-popover", tokens.popover],
    ["--btn-bg", tokens.btnBg],
    ["--btn-hover-bg", tokens.btnHover],
    ["--btn-border", tokens.btnBorder],
    ["--segmented-bg", tokens.segmentedBg],
    ["--surface-subgroup", tokens.subgroupBg],
    ["--border-hairline", tokens.borderHairline],
    ["--border-control", tokens.borderControl],
    ["--border-hover", tokens.borderHover],
    ["--border-focus", tokens.accentPrimary],
    ["--text-primary", tokens.textPrimary],
    ["--text-secondary", tokens.textSecondary],
    ["--text-muted", tokens.textMuted],
    ["--placeholder", tokens.placeholder],
    ["--accent-primary", tokens.accentPrimary],
    ["--accent-primary-tint", tokens.accentTint],
    ["--accent-primary-border", tokens.accentBorder],
    ["--canvas-dot-color", tokens.dot],
    ["--canvas-grid-color", tokens.grid],
    ["--canvas-spotlight", tokens.spotlight],
    ["--hud-rgb", tokens.hudRgb],
    ["--surface-agent", tokens.agentBg],
    ["--surface-composer-fade", tokens.composerFade],
    ["--composer-bg", tokens.composerBg],
    ["--code-block-bg", tokens.codeBg],
    ["--inline-code-bg", tokens.inlineCodeBg],
    ["--surface-chrome", `rgba(${tokens.hudRgb}, 0.92)`],
  ];
  pairs.forEach(([k, v]) => {
    if (v !== undefined && v !== null) root.setProperty(k, v);
  });
}

function hslToRgbTriplet(h, s, l) {
  const sn = s / 100, ln = l / 100;
  const k = n => (n + h / 30) % 12;
  const a = sn * Math.min(ln, 1 - ln);
  const f = n => ln - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return `${Math.round(f(0) * 255)}, ${Math.round(f(8) * 255)}, ${Math.round(f(4) * 255)}`;
}

function loadAppearanceLocal() {
  try {
    return JSON.parse(localStorage.getItem(APPEARANCE_LOCAL_KEY) || "{}");
  } catch (e) {
    return {};
  }
}

function saveAppearanceLocal(patch) {
  try {
    const cur = loadAppearanceLocal();
    localStorage.setItem(APPEARANCE_LOCAL_KEY, JSON.stringify({ ...cur, ...patch }));
  } catch (e) {}
}

function hexToHsl(hex) {
  const clean = (hex || "#091319").replace("#", "");
  let r = parseInt(clean.slice(0, 2), 16) / 255;
  let g = parseInt(clean.slice(2, 4), 16) / 255;
  let b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b);
  let h = 0,
    s = 0,
    l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}

function toggleBgMenu(force) {
  const m = document.getElementById("bg-menu");
  if (!m) return;
  const nextHidden = typeof force === "boolean" ? !force : !m.classList.contains("hidden");
  m.classList.toggle("hidden", nextHidden);
  if (!nextHidden) renderAppearanceMenu();
}

let _bgConfigTimer = null;
let _clarityConfigTimer = null;

function clearCustomSurfaceVars() {
  const root = document.documentElement.style;
  THEME_MANAGED_VARS.forEach(v => root.removeProperty(v));
}

function renderAppearanceMenu() {
  const isLight = document.documentElement.classList.contains("light");
  const modeKey = isLight ? "light" : "dark";
  const darkBtn = document.getElementById("appearance-mode-dark");
  const lightBtn = document.getElementById("appearance-mode-light");
  if (darkBtn) {
    darkBtn.className = !isLight
      ? "appearance-mode-btn spring-btn px-2.5 py-1 rounded-[5px] seg-pill-active"
      : "appearance-mode-btn spring-btn px-2.5 py-1 rounded-[5px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]";
  }
  if (lightBtn) {
    lightBtn.className = isLight
      ? "appearance-mode-btn spring-btn px-2.5 py-1 rounded-[5px] seg-pill-active"
      : "appearance-mode-btn spring-btn px-2.5 py-1 rounded-[5px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]";
  }

  const local = loadAppearanceLocal();
  const activePresetId = isLight ? local.lightPresetId || "paper" : local.darkPresetId || "obsidian";
  const presets = APPEARANCE_PRESETS[modeKey];
  const activePreset = presets.find(p => p.id === activePresetId);
  const labelEl = document.getElementById("appearance-preset-label");
  if (labelEl) {
    labelEl.textContent = !local[`customHex_${modeKey}`] && activePreset ? activePreset.name : state.config.bg_preset_name || "自定义色";
  }

  const grid = document.getElementById("appearance-presets-grid");
  if (grid) {
    grid.innerHTML = presets
      .map(p => {
        const isAct = p.id === activePresetId && !local[`customHex_${modeKey}`];
        return `
        <button type="button" onclick="applyAppearancePreset('${p.id}')" class="spring-btn text-left rounded-[8px] p-1.5 border transition-colors ${
          isAct
            ? "border-[var(--accent-primary)] bg-[var(--accent-primary-tint)]"
            : "border-[var(--border-hairline)] hover:border-[var(--border-hover)] bg-[var(--surface-panel-alt)]"
        }">
          <div class="h-5 rounded-[5px] overflow-hidden flex items-center border border-[var(--border-control)] mb-1 relative">
            <span class="w-1/2 h-full block" style="background:${p.panel}"></span>
            <span class="w-1/2 h-full block" style="background:${p.well}"></span>
            <span class="w-2 h-2 rounded-full absolute right-1.5 shadow-sm" style="background:${p.accentPrimary}"></span>
          </div>
          <div class="text-[11px] font-medium truncate text-[var(--text-primary)]">${escapeHtml(p.name)}</div>
        </button>
      `;
      })
      .join("");
  }

  document.querySelectorAll(".canvas-tex-btn").forEach(btn => {
    const act = btn.dataset.tex === state.canvasTexture;
    btn.className = act
      ? "canvas-tex-btn spring-btn py-1 rounded-[5px] seg-pill-active"
      : "canvas-tex-btn spring-btn py-1 rounded-[5px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]";
  });
}

function applyAppearancePreset(presetId, persist = true) {
  const isLight = document.documentElement.classList.contains("light");
  const modeKey = isLight ? "light" : "dark";
  const presets = APPEARANCE_PRESETS[modeKey];
  const preset = presets.find(p => p.id === presetId) || presets[0];

  applyThemeTokens(preset);

  state.config.bg_hex = preset.hex;
  state.config.bg_preset_name = preset.name;
  const picker = document.getElementById("bg-color-picker");
  const hexLbl = document.getElementById("bg-hex-label");
  if (picker) picker.value = preset.well;
  if (hexLbl) hexLbl.textContent = preset.well.toUpperCase();

  saveAppearanceLocal({
    [`${modeKey}PresetId`]: preset.id,
    [`customHex_${modeKey}`]: "",
  });

  setGlassClarity(state.config.glass_clarity || 88, false);
  renderAppearanceMenu();

  if (persist) {
    showToast(`已应用外观：${preset.name}`);
    clearTimeout(_bgConfigTimer);
    _bgConfigTimer = setTimeout(() => {
      fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bg_hex: preset.hex, bg_preset_name: preset.name }),
      });
    }, 0);
  }
}

function applyBgHex(hex, presetName = null, persist = true) {
  const normalizedHex = /^#[0-9a-f]{6}$/i.test(hex || "") ? hex : "#091319";
  const isLight = document.documentElement.classList.contains("light");
  const modeKey = isLight ? "light" : "dark";
  state.config.bg_hex = normalizedHex;
  const picker = document.getElementById("bg-color-picker");
  const label = document.getElementById("bg-hex-label");
  if (picker) picker.value = normalizedHex;
  if (label) label.textContent = normalizedHex.toUpperCase();

  const [h, s, l] = hexToHsl(normalizedHex);
  const sat = Math.min(s, isLight ? 16 : 24);
  const accentH = s >= 12 ? h : isLight ? 234 : 230;
  const accentS = s >= 12 ? Math.min(Math.max(s, 55), 82) : 78;

  if (isLight) {
    const hudRgb = hslToRgbTriplet(h, Math.min(sat, 10), 98);
    const inkRgb = hslToRgbTriplet(h, Math.min(sat, 22), 14);
    const accentPrimary = `hsl(${accentH}, ${accentS}%, 44%)`;
    applyThemeTokens({
      base: `hsl(${h}, ${sat}%, 92%)`,
      well: `hsl(${h}, ${Math.min(s, 20)}%, 87%)`,
      panel: `hsl(${h}, ${Math.min(sat, 10)}%, 97%)`,
      alt: `hsl(${h}, ${Math.min(sat, 12)}%, 93%)`,
      elevated: "#ffffff",
      inputWell: "#ffffff",
      wellHover: `hsl(${h}, ${Math.min(sat, 12)}%, 92%)`,
      groupHover: `hsl(${h}, ${sat}%, 90%)`,
      popover: "#ffffff",
      btnBg: "#ffffff",
      btnHover: `hsl(${h}, ${Math.min(sat, 14)}%, 91%)`,
      btnBorder: `rgba(${inkRgb}, 0.16)`,
      segmentedBg: `rgba(${inkRgb}, 0.07)`,
      subgroupBg: `rgba(${inkRgb}, 0.044)`,
      borderHairline: `rgba(${inkRgb}, 0.11)`,
      borderControl: `rgba(${inkRgb}, 0.18)`,
      borderHover: `rgba(${inkRgb}, 0.34)`,
      textPrimary: `hsl(${h}, ${Math.min(sat, 24)}%, 11%)`,
      textSecondary: `hsl(${h}, ${Math.min(sat, 18)}%, 27%)`,
      textMuted: `hsl(${h}, ${Math.min(sat, 14)}%, 40%)`,
      placeholder: `hsl(${h}, ${Math.min(sat, 12)}%, 48%)`,
      accentPrimary,
      accentTint: `hsla(${accentH}, ${accentS}%, 44%, 0.11)`,
      accentBorder: `hsla(${accentH}, ${accentS}%, 44%, 0.33)`,
      dot: `rgba(${inkRgb}, 0.125)`,
      grid: `rgba(${inkRgb}, 0.075)`,
      spotlight: `radial-gradient(circle at 50% 48%, rgba(255,255,255,0.82) 0%, rgba(${inkRgb},0.055) 78%)`,
      hudRgb,
      agentBg: `rgba(${hudRgb}, 0.97)`,
      composerFade: `rgba(${hudRgb}, 0.98)`,
      composerBg: "#ffffff",
      codeBg: `rgba(${inkRgb}, 0.055)`,
      inlineCodeBg: `rgba(${inkRgb}, 0.062)`,
    });
  } else {
    const baseL = Math.min(Math.max(l, 5), 11);
    const hudRgb = hslToRgbTriplet(h, sat, baseL + 3);
    const tintRgb = hslToRgbTriplet(h, Math.min(sat, 28), 90);
    const accentPrimary = `hsl(${accentH}, ${accentS}%, 68%)`;
    applyThemeTokens({
      base: `hsl(${h}, ${sat}%, ${baseL}%)`,
      well: `hsl(${h}, ${sat}%, ${Math.max(2, baseL - 3)}%)`,
      panel: `hsl(${h}, ${sat}%, ${baseL + 2}%)`,
      alt: `hsl(${h}, ${sat}%, ${baseL + 6}%)`,
      elevated: `hsl(${h}, ${sat}%, ${baseL + 11}%)`,
      inputWell: `hsl(${h}, ${sat}%, ${Math.max(2, baseL - 2)}%)`,
      wellHover: `hsl(${h}, ${sat}%, ${baseL + 8}%)`,
      groupHover: `hsl(${h}, ${sat}%, ${baseL + 8}%)`,
      popover: `hsl(${h}, ${sat}%, ${baseL + 5}%)`,
      btnBg: `rgba(${tintRgb}, 0.06)`,
      btnHover: `rgba(${tintRgb}, 0.12)`,
      btnBorder: `rgba(${tintRgb}, 0.14)`,
      segmentedBg: "rgba(0, 0, 0, 0.32)",
      subgroupBg: `rgba(${tintRgb}, 0.04)`,
      borderHairline: `rgba(${tintRgb}, 0.095)`,
      borderControl: `rgba(${tintRgb}, 0.165)`,
      borderHover: `rgba(${tintRgb}, 0.32)`,
      textPrimary: `hsl(${h}, ${Math.min(sat, 18)}%, 95%)`,
      textSecondary: `hsl(${h}, ${Math.min(sat, 16)}%, 76%)`,
      textMuted: `hsl(${h}, ${Math.min(sat, 14)}%, 59%)`,
      placeholder: `hsl(${h}, ${Math.min(sat, 12)}%, 52%)`,
      accentPrimary,
      accentTint: `hsla(${accentH}, ${accentS}%, 68%, 0.16)`,
      accentBorder: `hsla(${accentH}, ${accentS}%, 68%, 0.38)`,
      dot: `rgba(${tintRgb}, 0.095)`,
      grid: `rgba(${tintRgb}, 0.058)`,
      spotlight: `radial-gradient(circle at 50% 48%, rgba(${tintRgb},0.075) 0%, rgba(0,0,0,0.22) 76%)`,
      hudRgb,
      agentBg: `rgba(${hudRgb}, 0.94)`,
      composerFade: `rgba(${hudRgb}, 0.97)`,
      composerBg: `rgba(${tintRgb}, 0.048)`,
      codeBg: "rgba(0, 0, 0, 0.32)",
      inlineCodeBg: `rgba(${tintRgb}, 0.08)`,
    });
  }

  saveAppearanceLocal({ [`customHex_${modeKey}`]: normalizedHex });
  setGlassClarity(state.config.glass_clarity || 88, false);
  renderAppearanceMenu();

  if (persist) {
    clearTimeout(_bgConfigTimer);
    _bgConfigTimer = setTimeout(() => {
      fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bg_hex: normalizedHex, bg_preset_name: presetName || "自定义色" }),
      });
    }, 180);
  }
}

function setCanvasTexture(tex = "dots", persist = true) {
  const valid = ["dots", "grid", "frame", "solid"].includes(tex) ? tex : "dots";
  state.canvasTexture = valid;
  document.querySelectorAll(".studio-canvas-grid").forEach(el => {
    el.classList.remove("tex-grid", "tex-frame", "tex-solid");
    if (valid !== "dots") el.classList.add(`tex-${valid}`);
  });
  if (persist) saveAppearanceLocal({ canvasTexture: valid });
  renderAppearanceMenu();
}

function setGlassClarity(val, persist = true) {
  const clarity = Math.max(50, Math.min(96, Number(val) || 88));
  state.config.glass_clarity = clarity;
  const valEl = document.getElementById("glass-clarity-val");
  const slider = document.getElementById("glass-clarity-slider");
  if (valEl) valEl.textContent = `${clarity}%`;
  if (slider) slider.value = String(clarity);

  const isLight = document.documentElement.classList.contains("light");
  const alpha = Math.max(0.5, Math.min(0.96, clarity / 100));
  const root = document.documentElement.style;
  const hudRgb = root.getPropertyValue("--hud-rgb").trim() || (isLight ? "255, 255, 255" : "15, 19, 27");
  const rgbaVal = `rgba(${hudRgb}, ${alpha.toFixed(2)})`;
  root.setProperty("--surface-glass", rgbaVal);
  root.setProperty("--surface-hud", rgbaVal);

  if (persist) {
    clearTimeout(_clarityConfigTimer);
    _clarityConfigTimer = setTimeout(() => {
      fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ glass_clarity: clarity }),
      });
    }, 180);
  }
}

function setGlassBlur(val, persist = true) {
  const px = Math.max(0, Math.min(24, Number(val)));
  state.glassBlur = px;
  document.documentElement.style.setProperty("--hud-blur", `${px}px`);
  const valEl = document.getElementById("glass-blur-val");
  const slider = document.getElementById("glass-blur-slider");
  if (valEl) valEl.textContent = `${px}px`;
  if (slider) slider.value = String(px);
  if (persist) saveAppearanceLocal({ glassBlur: px });
}

function applySavedThemeSurface(isLight) {
  const local = loadAppearanceLocal();
  const modeKey = isLight ? "light" : "dark";
  const customHex = local[`customHex_${modeKey}`];
  if (customHex) {
    applyBgHex(customHex, "自定义微调", false);
  } else {
    const presetId = local[`${modeKey}PresetId`] || (isLight ? "paper" : "obsidian");
    applyAppearancePreset(presetId, false);
  }
}

function initAppearanceSettings(cfg = {}) {
  const rootEl = document.documentElement;
  const isLight = cfg.theme === "light";
  rootEl.classList.toggle("light", isLight);
  document.getElementById("theme-label").textContent = isLight ? "深色模式" : "浅色模式";
  document.getElementById("theme-icon-use")?.setAttribute("href", isLight ? "#ic-moon" : "#ic-sun");

  const local = loadAppearanceLocal();
  // Map legacy saved dark preset hex if user hasn't picked a per-theme preset yet
  if (cfg.bg_hex && !local.darkPresetId) {
    const matchDark = APPEARANCE_PRESETS.dark.find(p => p.hex.toLowerCase() === cfg.bg_hex.toLowerCase());
    if (matchDark) saveAppearanceLocal({ darkPresetId: matchDark.id });
  }
  applySavedThemeSurface(isLight);
  setCanvasTexture(local.canvasTexture || "dots", false);
  setGlassClarity(cfg.glass_clarity || 88, false);
  setGlassBlur(local.glassBlur !== undefined ? local.glassBlur : 18, false);
}

function setThemeMode(mode) {
  const wantLight = mode === "light";
  const isCurrentlyLight = document.documentElement.classList.contains("light");
  if (wantLight === isCurrentlyLight) return;
  toggleTheme();
}

function resetAppearanceDefaults() {
  const isLight = document.documentElement.classList.contains("light");
  const modeKey = isLight ? "light" : "dark";
  const defaultId = isLight ? "paper" : "obsidian";
  saveAppearanceLocal({
    [`${modeKey}PresetId`]: defaultId,
    [`customHex_${modeKey}`]: "",
    canvasTexture: "dots",
    glassBlur: 18,
  });
  clearCustomSurfaceVars();
  applyAppearancePreset(defaultId, true);
  setCanvasTexture("dots", true);
  setGlassClarity(88, true);
  setGlassBlur(18, true);
  showToast("已恢复当前主题默认外观");
}

function toggleTheme() {
  const rootEl = document.documentElement;
  rootEl.classList.add("theme-sync");
  const isLight = rootEl.classList.toggle("light");
  document.getElementById("theme-label").textContent = isLight ? "深色模式" : "浅色模式";
  document.getElementById("theme-icon-use")?.setAttribute("href", isLight ? "#ic-moon" : "#ic-sun");
  applySavedThemeSurface(isLight);
  void rootEl.offsetHeight;
  requestAnimationFrame(() => rootEl.classList.remove("theme-sync"));
  fetch("/api/config", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ theme: isLight ? "light" : "dark" }),
  });
}

function scrollToSettingsSection(sectionId, btnEl) {
  const target = document.getElementById(sectionId);
  if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
  document.querySelectorAll(".settings-nav-btn").forEach(btn => {
    const active = btn === btnEl || btn.dataset.sec === sectionId;
    btn.className = active
      ? "settings-nav-btn w-full text-left flex items-center gap-2 px-2.5 py-1.5 rounded-[7px] text-[12.5px] font-medium text-[var(--text-primary)] bg-[var(--surface-subgroup)] border border-[var(--border-hairline)] transition-colors"
      : "settings-nav-btn w-full text-left flex items-center gap-2 px-2.5 py-1.5 rounded-[7px] text-[12.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subgroup)] border border-transparent transition-colors";
    const ic = btn.querySelector("svg");
    if (ic) ic.classList.toggle("text-[var(--accent-primary)]", active);
  });
}

// ================= V2.1 Interactive Tag Pills (Pos + UC Unified) & Dynamic Wildcard Preview =================
const QUICK_CN_HINTS = {
  "1girl": "单人女孩", "1boy": "单人男孩", "solo": "单人", "silver hair": "银发",
  "blue eyes": "蓝眼", "serafuku": "水手服", "sunset": "夕阳", "backlighting": "逆光",
  "wind": "微风", "detailed eyes": "精致瞳孔", "rooftop": "天台",
  "transparent background": "透明底", "masterpiece": "杰作", "best quality": "最佳画质",
  "lowres": "低分辨率", "bad anatomy": "人体崩坏", "bad hands": "手部崩坏",
  "missing fingers": "缺指", "extra digit": "多指", "fewer digits": "少指",
  "blurry": "模糊", "watermark": "水印", "worst quality": "最差画质",
  "bad quality": "低质量", "jpeg artifacts": "压缩噪点", "extra arms": "多余手臂", "extra legs": "多余腿部"
};

function parsePromptSegments(text) {
  const parts = [];
  let buf = "";
  let depthCurly = 0;
  let depthSq = 0;
  for (const ch of String(text || "")) {
    if (ch === "{") depthCurly++;
    else if (ch === "}" && depthCurly > 0) depthCurly--;
    else if (ch === "[") depthSq++;
    else if (ch === "]" && depthSq > 0) depthSq--;

    if (ch === "," && depthCurly === 0 && depthSq === 0) {
      const t = buf.trim();
      if (t) parts.push(t);
      buf = "";
    } else {
      buf += ch;
    }
  }
  const tail = buf.trim();
  if (tail) parts.push(tail);
  return parts;
}

function getActiveEffectiveSidePrompt(side = "pos") {
  const { ta, mutedSet } = getSideElements(side);
  const raw = ta?.value || "";
  if (!mutedSet || mutedSet.size === 0) return raw.trim();
  const kept = parsePromptSegments(raw).filter(seg => !mutedSet.has(seg.toLowerCase()));
  return kept.join(", ");
}

function getActiveEffectivePrompt() {
  return getActiveEffectiveSidePrompt("pos");
}

function getActiveEffectiveUc() {
  return getActiveEffectiveSidePrompt("uc");
}

let _dragTagIdx = null;
let _dragTagSide = "pos";
function handleTagDragStart(idx, ev, side = "pos") {
  _dragTagIdx = idx;
  _dragTagSide = side;
  if (ev.dataTransfer) {
    ev.dataTransfer.effectAllowed = "move";
    ev.dataTransfer.setData("text/plain", String(idx));
  }
}
function handleTagDragOver(ev) {
  ev.preventDefault();
  ev.currentTarget?.classList.add("drag-over");
}
function handleTagDragLeave(ev) {
  ev.currentTarget?.classList.remove("drag-over");
}
function handleTagDrop(targetIdx, ev, side = "pos") {
  ev.preventDefault();
  ev.currentTarget?.classList.remove("drag-over");
  const fromIdx = _dragTagIdx;
  const fromSide = _dragTagSide;
  _dragTagIdx = null;
  if (fromIdx === null || fromIdx === targetIdx || fromSide !== side) return;
  const { ta } = getSideElements(side);
  if (!ta) return;
  const segs = parsePromptSegments(ta.value);
  if (fromIdx < 0 || fromIdx >= segs.length || targetIdx < 0 || targetIdx >= segs.length) return;
  const [moved] = segs.splice(fromIdx, 1);
  segs.splice(targetIdx, 0, moved);
  ta.value = segs.join(", ");
  syncPromptImmediateVisuals(side);
  runPromptLinter(side);
}

function renderTagPillsBar(side = "pos") {
  const { ta, pillsBar: bar, countEl: cnt, mutedSet } = getSideElements(side);
  if (!bar || !ta) return;

  const segments = parsePromptSegments(ta.value);
  if (cnt) cnt.textContent = `${segments.length}` + (mutedSet.size ? `·${mutedSet.size}静音` : "");
  if (!segments.length) {
    bar.innerHTML = `<span class="text-[12px] text-[var(--text-muted)]">${
      side === "uc" ? "输入负面词后自动生成可调权重的 Tag 胶囊..." : "输入提示词后自动生成可拖拽排序的 Tag 胶囊..."
    }</span>`;
    return;
  }

  bar.innerHTML = segments
    .map((seg, idx) => {
      const isMuted = mutedSet.has(seg.toLowerCase());
      const isWildcard = /\{[^}]*\|[^}]*\}|__[a-zA-Z0-9_\-]+__/.test(seg);
      const hasWeight = /^(\{+|\[+|-?\d+(?:\.\d+)?::)/.test(seg);
      const cleanKey = seg.replace(/^\{+|\[+|\}+|\]+$/g, "").replace(/^-?\d+(?:\.\d+)?::|::$/g, "").trim().toLowerCase();
      const cn = QUICK_CN_HINTS[cleanKey] || "";
      const cls = `tag-pill ${isMuted ? "muted" : ""} ${isWildcard ? "wildcard" : hasWeight ? "weighted" : ""}`;
      return `
        <span class="${cls}" draggable="true" ondragstart="handleTagDragStart(${idx}, event, '${side}')" ondragover="handleTagDragOver(event)" ondragleave="handleTagDragLeave(event)" ondrop="handleTagDrop(${idx}, event, '${side}')" onclick="toggleMuteTagPill(${idx}, '${side}')" title="单击静音/恢复，拖拽调整词序，右侧 +/- 调权重">
          <span class="font-mono">${escapeHtml(seg)}</span>
          ${cn ? `<span class="tag-pill-cn">${escapeHtml(cn)}</span>` : ""}
          <button type="button" onclick="event.stopPropagation();adjustTagPillWeight(${idx}, 1, '${side}')" class="px-1 rounded-[6px] hover:bg-[var(--accent-tint)] text-[12px] font-bold" title="增加权重">+</button>
          <button type="button" onclick="event.stopPropagation();adjustTagPillWeight(${idx}, -1, '${side}')" class="px-1 rounded-[6px] hover:bg-[var(--accent-tint)] text-[12px] font-bold" title="降低权重">−</button>
        </span>
      `;
    })
    .join("");
}

function toggleMuteTagPill(idx, side = "pos") {
  const { ta, mutedSet } = getSideElements(side);
  if (!ta) return;
  const segs = parsePromptSegments(ta.value);
  const seg = segs[idx];
  if (!seg) return;
  const key = seg.toLowerCase();
  if (mutedSet.has(key)) mutedSet.delete(key);
  else mutedSet.add(key);
  syncPromptImmediateVisuals(side);
}

function clientAdjustTokenWeight(tok, delta) {
  const spec = state.models[state.currentModel];
  const useNum = state.weightMode === "numeric" && (!spec || spec.supports_numeric_weight);
  const clean = tok.replace(/^\{+|\[+|\}+|\]+$/g, "").replace(/^-?\d+(?:\.\d+)?::|::$/g, "").trim();
  if (!clean) return tok;

  if (useNum) {
    const m = tok.match(/^(-?\d+(?:\.\d+)?)::(.*?)::$/);
    let w = m ? parseFloat(m[1]) : 1.0;
    w = Math.max(0.2, Math.min(3.0, Math.round((w + delta * 0.1) * 100) / 100));
    return Math.abs(w - 1.0) < 0.02 ? clean : `${w}::${clean}::`;
  }
  let level = 0;
  if (tok.startsWith("{")) level = (tok.match(/^\{+/) || [""])[0].length;
  else if (tok.startsWith("[")) level = -((tok.match(/^\[+/) || [""])[0].length);
  level = Math.max(-6, Math.min(6, level + delta));
  if (level > 0) return "{".repeat(level) + clean + "}".repeat(level);
  if (level < 0) return "[".repeat(Math.abs(level)) + clean + "]".repeat(Math.abs(level));
  return clean;
}

function adjustTagPillWeight(idx, delta, side = "pos") {
  const { ta } = getSideElements(side);
  if (!ta) return;
  const segs = parsePromptSegments(ta.value);
  if (idx < 0 || idx >= segs.length) return;
  segs[idx] = clientAdjustTokenWeight(segs[idx], delta);
  ta.value = segs.join(", ");
  syncPromptImmediateVisuals(side);
  runPromptLinter(side);
}

function updateDynamicPromptIndicator() {
  const ta = document.getElementById("prompt-input");
  const bar = document.getElementById("dynamic-prompt-bar");
  const prev = document.getElementById("dynamic-prompt-preview");
  if (!ta || !bar || !prev) return;
  const hasDyn = /\{[^}]*\|[^}]*\}|__[a-zA-Z0-9_\-]+__/.test(ta.value);
  bar.classList.toggle("hidden", !hasDyn);
  if (hasDyn) previewDynamicPrompt();
}

async function previewDynamicPrompt() {
  const ta = document.getElementById("prompt-input");
  const prev = document.getElementById("dynamic-prompt-preview");
  if (!ta || !prev) return;
  try {
    const res = await fetch("/api/prompt/expand", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: ta.value }),
    });
    const data = await res.json();
    prev.textContent = data.expanded || ta.value;
  } catch (e) {}
}

// ================= V2.1 Inline Cursor Autocomplete =================
let _inlineTimer = null;
let _inlineController = null;

function getCursorTagFragment(el) {
  const pos = el.selectionStart || 0;
  const before = el.value.slice(0, pos);
  const lastSep = Math.max(before.lastIndexOf(","), before.lastIndexOf("\n"));
  return {
    start: lastSep + 1,
    end: pos,
    frag: before.slice(lastSep + 1).trim(),
  };
}

async function toggleAgentLocalPermission(kind) {
  const isFs = kind === "fs";
  const key = isFs ? "agent_local_fs_enabled" : "agent_local_shell_enabled";
  const cur = isFs ? state.config[key] !== false : Boolean(state.config[key]);
  const next = !cur;
  state.config[key] = next;
  const sw = document.getElementById(isFs ? "settings-agent-fs-switch" : "settings-agent-shell-switch");
  if (sw) {
    sw.classList.toggle("on", next);
    sw.setAttribute("aria-checked", String(next));
  }
  try {
    const res = await fetch("/api/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [key]: next, skip_account_check: true }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.config) state.config = data.config;
      showToast(
        isFs
          ? (next ? "已开启 Agent 本机文件与 PNG 元数据读取权限" : "已关闭 Agent 本机文件读取权限")
          : (next ? "已开启 Agent 本机 PowerShell 命令执行权限" : "已关闭 Agent 本机命令执行权限")
      );
    }
  } catch (e) {
    showToast("保存权限设置失败：" + e.message);
  }
}

function hideInlineAutocompleteMenu() {
  const menu = document.getElementById("inline-autocomplete-menu");
  if (menu) menu.classList.add("hidden");
  state.inlineMatches = [];
}

function positionInlineAutocompleteMenu(menu, el) {
  if (!menu || !el) return;
  if (menu.parentElement !== document.body) {
    document.body.appendChild(menu);
  }
  menu.classList.add("is-portal");
  const rect = el.getBoundingClientRect();
  const targetW = Math.max(260, Math.min(420, rect.width));
  menu.style.width = `${Math.round(targetW)}px`;
  menu.classList.remove("hidden");
  const mRect = menu.getBoundingClientRect();
  let left = rect.left;
  if (left + mRect.width > window.innerWidth - 12) {
    left = Math.max(12, window.innerWidth - mRect.width - 12);
  }
  let top = rect.bottom + 5;
  if (top + mRect.height > window.innerHeight - 12 && rect.top - mRect.height - 5 > 12) {
    top = rect.top - mRect.height - 5;
  }
  menu.style.left = `${Math.round(left)}px`;
  menu.style.top = `${Math.round(top)}px`;
}

function setupInlineAutocomplete() {
  const menu = document.getElementById("inline-autocomplete-menu");
  if (!menu) return;
  if (menu.parentElement !== document.body) {
    document.body.appendChild(menu);
  }
  menu.classList.add("is-portal");

  const handleInput = el => {
    state.inlineTarget = el;
    const { frag } = getCursorTagFragment(el);
    if (!frag || frag.length < 2) {
      clearTimeout(_inlineTimer);
      if (_inlineController) _inlineController.abort();
      hideInlineAutocompleteMenu();
      return;
    }
    if (frag.startsWith("__")) {
      clearTimeout(_inlineTimer);
      const wq = frag.replace(/_/g, "").toLowerCase();
      state.inlineMatches = (state.wildcards || [])
        .filter(w => !wq || w.name.toLowerCase().includes(wq))
        .map(w => ({ tag: w.token, cn: `词库通配符 (${w.count}项)`, cat: "Wildcard" }))
        .slice(0, 8);
      state.inlineSelIdx = 0;
      renderInlineMenu();
      return;
    }
    clearTimeout(_inlineTimer);
    _inlineTimer = setTimeout(async () => {
      if (_inlineController) _inlineController.abort();
      _inlineController = new AbortController();
      try {
        const res = await fetch(`/api/tags/suggest?q=${encodeURIComponent(frag)}&model=${encodeURIComponent(state.currentModel)}`, {
          signal: _inlineController.signal,
        });
        const data = await res.json();
        const matches = data.tags || [];
        state.inlineMatches = matches.slice(0, 8);
        state.inlineSelIdx = 0;
        renderInlineMenu();
      } catch (e) {}
    }, 55);
  };

  const handleKeyDown = (el, e) => {
    if (menu.classList.contains("hidden") || !state.inlineMatches.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      state.inlineSelIdx = (state.inlineSelIdx + 1) % state.inlineMatches.length;
      renderInlineMenu();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      state.inlineSelIdx = (state.inlineSelIdx - 1 + state.inlineMatches.length) % state.inlineMatches.length;
      renderInlineMenu();
    } else if (e.key === "Tab" || (e.key === "Enter" && !e.ctrlKey && !e.metaKey)) {
      e.preventDefault();
      acceptInlineSuggestion(state.inlineSelIdx);
    } else if (e.key === "Escape") {
      e.preventDefault();
      hideInlineAutocompleteMenu();
    }
  };

  [
    "prompt-input",
    "uc-input",
    "block-artist-input",
    "block-character-input",
    "block-lighting-input",
    "block-negative-input",
    "ps-artist-input",
    "ps-character-input",
    "ps-lighting-input",
    "ps-negative-input",
  ].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("input", () => handleInput(el));
    el.addEventListener("keydown", e => handleKeyDown(el, e));
    el.addEventListener("blur", () => setTimeout(() => {
      if (document.activeElement !== el) hideInlineAutocompleteMenu();
    }, 150));
  });

  const charList = document.getElementById("char-slots-list");
  if (charList) {
    charList.addEventListener("input", e => {
      if (e.target.classList.contains("char-prompt-ta")) handleInput(e.target);
    });
    charList.addEventListener("keydown", e => {
      if (e.target.classList.contains("char-prompt-ta")) handleKeyDown(e.target, e);
    });
  }
  window.addEventListener("resize", hideInlineAutocompleteMenu);
}

function renderInlineMenu() {
  const menu = document.getElementById("inline-autocomplete-menu");
  if (!menu) return;
  if (!state.inlineMatches.length || !state.inlineTarget) {
    menu.classList.add("hidden");
    return;
  }
  menu.innerHTML = state.inlineMatches
    .map(
      (m, i) => `
      <button type="button" onmousedown="event.preventDefault(); acceptInlineSuggestion(${i})" class="ui-menu-item w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left text-[12.5px] ${
        i === state.inlineSelIdx ? "is-selected" : ""
      }">
        <div class="truncate min-w-0">
          <span class="font-mono font-semibold text-[var(--text-primary)]">${escapeHtml(m.tag)}</span>
          ${m.cn ? `<span class="ml-2 text-[11.5px] text-[var(--accent-primary)]">${escapeHtml(m.cn)}</span>` : ""}
        </div>
        <span class="text-[11px] font-mono text-[var(--text-muted)] shrink-0">${m.count ? (m.count / 1000).toFixed(0) + "k" : m.cat || ""}</span>
      </button>
    `
    )
    .join("");
  positionInlineAutocompleteMenu(menu, state.inlineTarget);
}

function acceptInlineSuggestion(idx) {
  const el = state.inlineTarget;
  const item = state.inlineMatches[idx];
  if (!el || !item) return;
  const { start, end } = getCursorTagFragment(el);
  const leading = start > 0 && el.value[start - 1] === "," ? " " : "";
  const after = el.value.slice(end);
  const needsComma = !/^\s*,/.test(after);
  const inserted = leading + item.tag + (needsComma ? ", " : "");
  el.value = el.value.slice(0, start) + inserted + after;
  const caret = start + inserted.length;
  el.focus();
  el.setSelectionRange(caret, caret);
  hideInlineAutocompleteMenu();
  if (el.id === "prompt-input") {
    syncPromptImmediateVisuals("pos");
    runPromptLinter("pos");
  } else if (el.id === "uc-input") {
    syncPromptImmediateVisuals("uc");
    runPromptLinter("uc");
  } else if (el.id.startsWith("block-")) {
    syncStructuredToClassic();
  } else if (el.id.startsWith("ps-")) {
    schedulePromptStudioSync();
  } else if (el.classList.contains("char-prompt-ta")) {
    el.dispatchEvent(new Event("input"));
  }
}

// ================= Large Prompt Studio Modal & Bilingual Tag Translator =================
let _psSyncTimer = null;
const _tagCnCache = {};

function openPromptStudioModal() {
  if (state.promptWorkspaceMode === "classic" && typeof syncClassicToStructured === "function") {
    syncClassicToStructured();
  }
  const map = [
    ["ps-artist-input", "block-artist-input"],
    ["ps-character-input", "block-character-input"],
    ["ps-lighting-input", "block-lighting-input"],
    ["ps-negative-input", "block-negative-input"],
  ];
  map.forEach(([dst, src]) => {
    const dEl = document.getElementById(dst);
    const sEl = document.getElementById(src);
    if (dEl && sEl) dEl.value = sEl.value || "";
  });
  document.getElementById("prompt-studio-modal")?.classList.remove("hidden");
  renderPromptStudioChips();
  translatePromptStudioTags(false);
}

function closePromptStudioModal() {
  hideInlineAutocompleteMenu();
  document.getElementById("prompt-studio-modal")?.classList.add("hidden");
}

function savePromptStudioModal() {
  const map = [
    ["block-artist-input", "ps-artist-input"],
    ["block-character-input", "ps-character-input"],
    ["block-lighting-input", "ps-lighting-input"],
    ["block-negative-input", "ps-negative-input"],
  ];
  map.forEach(([dst, src]) => {
    const dEl = document.getElementById(dst);
    const sEl = document.getElementById(src);
    if (dEl && sEl) dEl.value = sEl.value || "";
  });
  if (typeof syncStructuredToClassic === "function") syncStructuredToClassic();
  closePromptStudioModal();
  showToast("已将大视窗提示词同步到工作台");
}

function _getPromptStudioBlocks() {
  return [
    { key: "artist", title: "01 · 画师串", id: "ps-artist-input" },
    { key: "character", title: "02 · 主体与角色", id: "ps-character-input" },
    { key: "lighting", title: "03 · 光影与场景", id: "ps-lighting-input" },
    { key: "negative", title: "04 · 负面规避 (UC)", id: "ps-negative-input" },
  ];
}

function schedulePromptStudioSync() {
  renderPromptStudioChips();
  clearTimeout(_psSyncTimer);
  _psSyncTimer = setTimeout(() => translatePromptStudioTags(false), 320);
}

function removePromptStudioTag(inputId, tagIdx) {
  const el = document.getElementById(inputId);
  if (!el) return;
  const segs = el.value.split(",").map(s => s.trim()).filter(Boolean);
  if (tagIdx < 0 || tagIdx >= segs.length) return;
  segs.splice(tagIdx, 1);
  el.value = segs.join(", ");
  renderPromptStudioChips();
}

function renderPromptStudioChips() {
  const listEl = document.getElementById("ps-chips-list");
  const totalEl = document.getElementById("ps-total-count");
  if (!listEl) return;
  let totalCount = 0;
  let unknownCount = 0;
  const html = _getPromptStudioBlocks()
    .map(b => {
      const val = document.getElementById(b.id)?.value || "";
      const segs = val.split(",").map(s => s.trim()).filter(Boolean);
      totalCount += segs.length;
      if (!segs.length) return "";
      const chips = segs
        .map((seg, i) => {
          const cn = _tagCnCache[seg] || "";
          if (!cn) unknownCount += 1;
          return `<span class="ps-tag-chip">
            <span class="font-mono text-[var(--text-primary)] truncate">${escapeHtml(seg)}</span>
            ${cn ? `<span class="ps-cn shrink-0">${escapeHtml(cn)}</span>` : ""}
            <button type="button" onclick="removePromptStudioTag('${b.id}', ${i})" class="ps-rm" title="移除该词条">×</button>
          </span>`;
        })
        .join("");
      return `<div class="space-y-1.5">
        <div class="text-[11.5px] font-semibold text-[var(--text-secondary)]">${b.title} <span class="font-mono opacity-65">(${segs.length})</span></div>
        <div class="flex flex-wrap gap-1.5">${chips}</div>
      </div>`;
    })
    .filter(Boolean)
    .join("");

  listEl.innerHTML = html || `<div class="text-[12px] text-[var(--text-muted)]">左侧输入提示词后，这里会自动拆解并展示中文释义</div>`;
  if (totalEl) totalEl.textContent = `${totalCount} tags`;
  const hintEl = document.getElementById("ps-unknown-hint");
  if (hintEl) {
    hintEl.textContent = unknownCount > 0 ? `${unknownCount} 个生词可点上方「AI 补全中文释义」` : "全部词条已有中文释义 ✓";
  }
}

async function translatePromptStudioTags(useLlm = false) {
  const allSegs = [];
  _getPromptStudioBlocks().forEach(b => {
    const val = document.getElementById(b.id)?.value || "";
    val.split(",").map(s => s.trim()).filter(Boolean).forEach(s => {
      if (useLlm || !_tagCnCache[s]) allSegs.push(s);
    });
  });
  if (!allSegs.length) {
    renderPromptStudioChips();
    return;
  }
  const btn = document.getElementById("ps-ai-translate-btn");
  if (useLlm && btn) { btn.disabled = true; btn.textContent = "AI 翻译中..."; }
  try {
    const res = await fetch("/api/tags/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tags: allSegs, use_llm: useLlm }),
    });
    if (res.ok) {
      const data = await res.json();
      Object.assign(_tagCnCache, data.translations || {});
      renderPromptStudioChips();
      if (useLlm) {
        showToast(data.llm_translated ? `AI 已补全 ${data.llm_translated} 个词条的中文释义` : "所有词条已翻译完成");
      }
    }
  } catch (e) {
    if (useLlm) showToast("翻译失败：" + e.message);
  } finally {
    if (useLlm && btn) {
      btn.disabled = false;
      btn.innerHTML = '<svg class="ui-ic-sm ui-ic text-[var(--accent-primary)]" aria-hidden="true"><use href="#ic-agent"/></svg><span>AI 补全中文释义</span>';
    }
  }
}

// ================= V2.1 Stage Zoom/Pan, Clipboard, Lightbox & Draggable Char Dots =================
function applyStageTransform() {
  const stage = document.getElementById("artwork-stage");
  const lbl = document.getElementById("stage-zoom-label");
  if (stage) {
    stage.style.transform = `translate(${state.stagePanX}px, ${state.stagePanY}px) scale(${state.stageZoom})`;
  }
  if (lbl) lbl.textContent = `${Math.round(state.stageZoom * 100)}%`;
  updateStageActionButtons();
}

function zoomStage(delta) {
  if (!hasStageImage()) return;
  state.stageZoom = Math.max(0.5, Math.min(3.5, Math.round((state.stageZoom + delta) * 100) / 100));
  if (state.stageZoom <= 1.0) {
    state.stagePanX = 0;
    state.stagePanY = 0;
  }
  applyStageTransform();
}

function resetStageZoom() {
  state.stageZoom = 1;
  state.stagePanX = 0;
  state.stagePanY = 0;
  applyStageTransform();
}

function setupStageInteraction() {
  const wrap = document.getElementById("stage-pan-wrap");
  if (!wrap) return;
  let panning = false;
  let sx = 0,
    sy = 0,
    ox = 0,
    oy = 0;

  wrap.addEventListener(
    "wheel",
    e => {
      if (state.action === "infill" || !hasStageImage()) return;
      e.preventDefault();
      zoomStage(e.deltaY < 0 ? 0.12 : -0.12);
    },
    { passive: false }
  );

  wrap.addEventListener("pointerdown", e => {
    if (!hasStageImage() || state.stageZoom <= 1.0 || state.action === "infill" || e.target.closest(".char-stage-dot")) return;
    panning = true;
    sx = e.clientX;
    sy = e.clientY;
    ox = state.stagePanX;
    oy = state.stagePanY;
    wrap.classList.add("is-panning");
  });
  window.addEventListener("pointermove", e => {
    if (!panning) return;
    state.stagePanX = ox + (e.clientX - sx);
    state.stagePanY = oy + (e.clientY - sy);
    applyStageTransform();
  });
  const endPan = () => {
    if (!panning) return;
    panning = false;
    wrap.classList.remove("is-panning");
  };
  window.addEventListener("pointerup", endPan);
  window.addEventListener("pointercancel", endPan);
}

function toggleCheckerboard() {
  state.checkerboard = !state.checkerboard;
  document.getElementById("stage-dropzone")?.classList.toggle("checkerboard-bg", state.checkerboard);
  document.getElementById("lightbox-stage")?.classList.toggle("checkerboard-bg", state.checkerboard);
  [document.getElementById("checkerboard-btn"), document.getElementById("lightbox-checkerboard-btn")].forEach(btn => {
    if (!btn) return;
    btn.classList.toggle("is-active", state.checkerboard);
    btn.setAttribute("aria-pressed", String(state.checkerboard));
  });
}

async function copyImageSource(url) {
  if (!url) {
    showToast("当前画布暂无可复制的图片");
    return;
  }
  try {
    const resp = await fetch(url);
    const blob = await resp.blob();
    if (navigator.clipboard && window.ClipboardItem) {
      await navigator.clipboard.write([new ClipboardItem({ [blob.type || "image/png"]: blob })]);
      showToast("已将高清原图复制到剪贴板");
    } else {
      throw new Error("ClipboardItem 不可用");
    }
  } catch (err) {
    showToast("浏览器限制了直接写图片剪贴板，请右键图片复制或点击「保存」");
  }
}

async function copyStageImage() {
  await copyImageSource(getActiveStageImageSource());
}

async function copyLightboxImage() {
  const img = document.getElementById("lightbox-img");
  const rawSrc = img?.getAttribute("src") || "";
  await copyImageSource(rawSrc);
}

function openLightbox(idx = null) {
  const activeStageSrc = getActiveStageImageSource();
  if (!state.gallery.length && !activeStageSrc) {
    showToast("当前暂无可全屏查看的图片");
    return;
  }
  const img = document.getElementById("lightbox-img");
  const cap = document.getElementById("lightbox-caption");
  const canNavigate = state.gallery.length > 1;
  document.querySelectorAll('#lightbox-modal [onclick*="navigateLightbox"]').forEach(btn => {
    btn.disabled = !canNavigate;
  });

  if (idx === null && state.stageImageB64) {
    state.lightboxIdx = -1;
    if (img) img.src = state.stageImageB64;
    if (cap) cap.textContent = "当前画布预览（本地载入）";
    document.getElementById("lightbox-modal")?.classList.remove("hidden");
    return;
  }

  if (idx === null) {
    const found = state.gallery.findIndex(g => g.image_url === state.stageImageUrl);
    state.lightboxIdx = found >= 0 ? found : 0;
  } else {
    state.lightboxIdx = Math.max(0, Math.min(idx, state.gallery.length - 1));
  }
  const item = state.gallery[state.lightboxIdx];
  if (img) img.src = item ? item.image_url : activeStageSrc;
  if (cap) {
    cap.textContent = item
      ? `[${state.lightboxIdx + 1}/${state.gallery.length}] ${item.model_short} · Seed #${item.seed} · ${item.width}×${item.height}`
      : "当前画布预览";
  }
  document.getElementById("lightbox-modal")?.classList.remove("hidden");
}

function navigateLightbox(step) {
  if (!state.gallery.length) return;
  const next = (state.lightboxIdx + step + state.gallery.length) % state.gallery.length;
  openLightbox(next);
}

function closeLightbox() {
  document.getElementById("lightbox-modal")?.classList.add("hidden");
}

function renderCharStageOverlay() {
  const overlay = document.getElementById("char-stage-overlay");
  if (!overlay) return;
  const spec = state.models[state.currentModel];
  const active = Boolean(spec?.supports_multi_char && state.useCoords && state.characters.length > 0 && state.action !== "infill");
  overlay.classList.toggle("hidden", !active);
  if (!active) {
    overlay.innerHTML = "";
    return;
  }
  overlay.innerHTML = state.characters
    .map((ch, idx) => {
      const slotColor = CHAR_SLOT_COLORS[idx % CHAR_SLOT_COLORS.length];
      return `
      <div class="char-stage-dot" data-cidx="${idx}" style="left:${(ch.x * 100).toFixed(1)}%;top:${(ch.y * 100).toFixed(1)}%;background-color:${slotColor};" title="拖拽调整角色 #${idx + 1}${ch.oc_name ? ` (${escapeHtml(ch.oc_name)})` : ""} 站位">
        ${idx + 1}
      </div>
    `;
    })
    .join("");

  overlay.querySelectorAll(".char-stage-dot").forEach(dot => {
    dot.addEventListener("pointerdown", e => {
      e.preventDefault();
      e.stopPropagation();
      const idx = Number(dot.dataset.cidx);
      const rect = overlay.getBoundingClientRect();
      const onMove = mv => {
        const nx = Math.max(0.05, Math.min(0.95, (mv.clientX - rect.left) / rect.width));
        const ny = Math.max(0.05, Math.min(0.95, (mv.clientY - rect.top) / rect.height));
        state.characters[idx].x = Math.round(nx * 20) / 20;
        state.characters[idx].y = Math.round(ny * 20) / 20;
        dot.style.left = `${(state.characters[idx].x * 100).toFixed(1)}%`;
        dot.style.top = `${(state.characters[idx].y * 100).toFixed(1)}%`;
      };
      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        renderCharacterSlots();
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    });
  });
}

function toggleShortcutsModal(force) {
  const m = document.getElementById("shortcuts-modal");
  if (!m) return;
  const nextHidden = typeof force === "boolean" ? !force : !m.classList.contains("hidden");
  m.classList.toggle("hidden", nextHidden);
}

function stepStageHistory(delta) {
  const list = state.gallery || [];
  if (!list.length) return;
  let idx = list.findIndex(x => Number(x.id) === Number(state.stageItemId));
  if (idx < 0) idx = 0;
  const nextIdx = Math.max(0, Math.min(list.length - 1, idx + delta));
  if (nextIdx === idx && state.stageItemId != null) return;
  setStageFromGalleryItem(list[nextIdx], false);
  const el = document.querySelector(`.history-film-item[data-id="${list[nextIdx].id}"]`);
  el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

async function toggleCurrentStageFav() {
  if (!state.stageItemId) {
    showToast("当前画布暂无可收藏的图库作品");
    return;
  }
  await toggleGalleryFav(state.stageItemId);
}

// ================= V2.1 Global Hotkeys & Clipboard PNG Paste =================
function setupGlobalHotkeys() {
  window.addEventListener("keydown", e => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      triggerGenerate();
      return;
    }
    if (e.key === "Escape") {
      const overlayIds = [
        "studio-confirm-modal",
        "shortcuts-modal",
        "artist-detail-modal",
        "gallery-detail-modal",
        "lightbox-modal",
        "diff-modal",
        "oc-modal",
        "wildcard-modal",
        "inspect-png-modal",
        "xyz-modal",
        "snapshot-modal",
        "snippet-modal",
        "custom-artist-modal",
        "bg-menu",
        "director-menu",
        "inline-autocomplete-menu",
      ];
      const anyOverlayOpen = overlayIds.some(id => {
        const el = document.getElementById(id);
        return el && !el.classList.contains("hidden");
      });
      resolveStudioConfirm(false);
      toggleShortcutsModal(false);
      closeArtistDetailModal();
      closeGalleryDetailModal();
      closeLightbox();
      closeInspectPngModal();
      toggleOcModal(false);
      toggleWildcardModal(false);
      toggleXyzModal(false);
      toggleSnapshotModal(false);
      toggleSnippetModal(false);
      toggleCustomArtistModal(false);
      toggleBgMenu(false);
      document.getElementById("diff-modal")?.classList.add("hidden");
      document.getElementById("director-menu")?.classList.add("hidden");
      document.getElementById("inline-autocomplete-menu")?.classList.add("hidden");
      hideFastTooltip(true);
      if (!anyOverlayOpen && state.selectedGalleryIds?.size > 0) {
        clearGallerySelection();
      } else if (!anyOverlayOpen && state.immersionMode) {
        toggleImmersionMode(false);
      }
      return;
    }
    const diffOpen = !document.getElementById("diff-modal")?.classList.contains("hidden");
    if (diffOpen) {
      const aTag = document.activeElement?.tagName;
      if (aTag === "INPUT" || aTag === "TEXTAREA" || aTag === "SELECT") return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setDiffSwipePct((state._diffSwipePct ?? 50) - 5);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setDiffSwipePct((state._diffSwipePct ?? 50) + 5);
      } else if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        setDiffViewMode(state._diffViewMode === "side" ? "swipe" : "side");
      }
      return;
    }
    const detailOpen = !document.getElementById("gallery-detail-modal")?.classList.contains("hidden");
    if (detailOpen) {
      if (e.key === "ArrowLeft") navigateGalleryDetail(-1);
      if (e.key === "ArrowRight") navigateGalleryDetail(1);
      return;
    }
    const lbOpen = !document.getElementById("lightbox-modal")?.classList.contains("hidden");
    if (lbOpen) {
      if (e.key === "ArrowLeft") navigateLightbox(-1);
      if (e.key === "ArrowRight") navigateLightbox(1);
      return;
    }
    const activePromptId = document.activeElement?.id;
    if ((e.ctrlKey || e.metaKey) && (activePromptId === "prompt-input" || activePromptId === "uc-input")) {
      const targetSide = activePromptId === "uc-input" ? "uc" : "pos";
      if (e.key === "ArrowUp") {
        e.preventDefault();
        adjustSelectedWeight(1, targetSide);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        adjustSelectedWeight(-1, targetSide);
      }
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && state.action === "infill") {
      const tag = document.activeElement?.tagName;
      if (tag !== "INPUT" && tag !== "TEXTAREA") {
        e.preventDefault();
        undoInpaintStroke();
      }
    }
    const activeTag = document.activeElement?.tagName;
    const isEditable = activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT" || document.activeElement?.isContentEditable;
    const modalIds = [
      "studio-confirm-modal",
      "artist-detail-modal",
      "gallery-detail-modal",
      "lightbox-modal",
      "diff-modal",
      "oc-modal",
      "wildcard-modal",
      "inspect-png-modal",
      "xyz-modal",
      "snapshot-modal",
      "snippet-modal",
      "custom-artist-modal",
    ];
    const anyModalOpen = modalIds.some(id => {
      const el = document.getElementById(id);
      return el && !el.classList.contains("hidden");
    });
    if (!e.ctrlKey && !e.metaKey && !e.altKey && !isEditable) {
      if (e.key === "?" || (e.shiftKey && e.key === "/")) {
        e.preventDefault();
        toggleShortcutsModal();
        return;
      }
      const shortcutsOpen = !document.getElementById("shortcuts-modal")?.classList.contains("hidden");
      if (anyModalOpen || shortcutsOpen) return;
      if (e.key === "[") {
        toggleLeftPanel();
      } else if (e.key === "]") {
        toggleRightPanel();
      } else if (e.key === "ArrowUp" && !document.getElementById("view-workbench")?.classList.contains("hidden")) {
        e.preventDefault();
        stepStageHistory(-1);
      } else if (e.key === "ArrowDown" && !document.getElementById("view-workbench")?.classList.contains("hidden")) {
        e.preventDefault();
        stepStageHistory(1);
      } else if (e.key.toLowerCase() === "c") {
        openDiffModalWithStage();
      } else if (e.key.toLowerCase() === "f") {
        toggleCurrentStageFav();
      } else if (e.key.toLowerCase() === "r") {
        randomizeSeed();
        showToast("已随机化 Seed 种子 (0)");
      }
    }
  });

  window.addEventListener("paste", e => {
    const items = e.clipboardData?.items || [];
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        const blob = item.getAsFile();
        if (!blob) continue;
        const reader = new FileReader();
        reader.onload = ev => {
          setStageLocalImage(ev.target.result);
          setWorkbenchAction("img2img");
          showToast("已从剪贴板粘贴图像并切换至图生图模式");
        };
        reader.readAsDataURL(blob);
        break;
      }
    }
  });
}

// ================= V2.1 Director 24-Emotion Picker & Artist AB Test =================
function populateDirectorEmotions() {
  const sel = document.getElementById("director-emotion-select");
  const lbl = document.getElementById("director-emotion-label");
  if (!sel || !state.emotions.length) return;
  const cur = state.emotions.find(e => e.id === sel.value) || state.emotions[0];
  sel.value = cur.id;
  if (lbl) lbl.textContent = cur.label;
}

function openDirectorEmotionMenu(triggerEl) {
  const sel = document.getElementById("director-emotion-select");
  const lbl = document.getElementById("director-emotion-label");
  const opts = (state.emotions || []).map(em => ({
    value: em.id,
    label: em.label,
    sub: em.id,
  }));
  openFloatingGlassMenu(triggerEl, opts, sel?.value || "happy", (val, item) => {
    if (sel) sel.value = val;
    if (lbl && item) lbl.textContent = item.label;
  });
}

function openXyzTypeMenu(axis, triggerEl) {
  const isY = axis === "y";
  const opts = [
    ...(isY ? [{ value: "none", label: "单轴对照（仅 X 轴）", sub: "仅沿 X 轴生成单行对比图" }] : []),
    { value: "scale", label: "CFG / 引导系数", sub: "对比不同提示词引导强度" },
    { value: "steps", label: "步数 (Steps)", sub: "对比采样步数细节收敛" },
    { value: "sampler", label: "采样器 (Sampler)", sub: "对比不同采样算法质感" },
    { value: "prompt_prepend", label: "画师 / 前缀词替换", sub: "固定种子横向对比不同画师串" },
  ];
  const inp = document.getElementById(`xyz-${axis}-type`);
  const lbl = document.getElementById(`xyz-${axis}-label`);
  openFloatingGlassMenu(triggerEl, opts, inp?.value || (isY ? "none" : "scale"), (val, item) => {
    if (inp) inp.value = val;
    if (lbl && item) lbl.textContent = item.label;
    applyXyzPreset(axis);
  });
}

function openDirectorEmotionBar() {
  document.getElementById("director-menu")?.classList.add("hidden");
  document.getElementById("director-emotion-bar")?.classList.toggle("hidden");
}

function executeSelectedEmotion() {
  const emotion = document.getElementById("director-emotion-select")?.value || "happy";
  const defry = parseInt(document.getElementById("director-defry-range")?.value || "0", 10);
  document.getElementById("director-emotion-bar")?.classList.add("hidden");
  runDirectorTool("emotion", { emotion, defry });
}

async function runArtistAbTest() {
  let candidates = state.mixerItems.length >= 2 ? state.mixerItems : state.artists.slice(0, 4).map(a => ({ tag: a.tag, name: a.name, weight: 1.0 }));
  if (!candidates.length) {
    showToast("请先至少添加 2 位画师到画风混合器后再执行对照测试");
    return;
  }
  const abList = candidates.slice(0, 8).map(c => ({ tag: c.tag, weight: c.weight || 1.0, label: c.name }));
  const fixedSeed = parseInt(document.getElementById("seed-input")?.value || "0", 10) || 39481022;
  document.getElementById("seed-input").value = String(fixedSeed);

  const payload = buildGeneratePayload();
  payload.seed = fixedSeed;
  payload.action = "generate";
  payload.ab_artists = abList;

  return runLockedOp("artist_ab_queue", async () => {
    try {
      const res = await fetch("/api/queue/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "启动对照失败");
      switchTab("workbench");
      startQueuePolling();
      showToast(`已启动 ${abList.length} 位画师同 Seed (#${fixedSeed}) 对照跑图`);
    } catch (err) {
      showToast(err.message || "画师对照队列启动失败");
    }
  });
}

// ================= V2.1 OC Character Cards & Snippets CRUD =================
function toggleOcModal(show) {
  document.getElementById("oc-modal")?.classList.toggle("hidden", !show);
  if (show) renderOcCardsList();
}

function fillOcFromCurrentPrompt() {
  const p = document.getElementById("prompt-input")?.value.trim() || "";
  const uc = document.getElementById("uc-input")?.value.trim() || "";
  document.getElementById("oc-prompt-input").value = p;
  document.getElementById("oc-uc-input").value = uc;
}

function renderOcCardsList() {
  const wrap = document.getElementById("oc-cards-list");
  if (!wrap) return;
  if (!state.ocCards.length) {
    wrap.innerHTML = `<div class="text-center py-6 text-[var(--text-muted)]">暂无 OC 角色卡，可在上方新建保存常用设定</div>`;
    return;
  }
  wrap.innerHTML = state.ocCards
    .map(
      c => `
      <div class="p-3 rounded-[10px] ui-card flex items-start gap-3">
        ${
          c.avatar_url
            ? `<img src="${escapeHtml(c.avatar_url)}" alt="" class="w-11 h-11 rounded-[6px] object-cover shrink-0 border border-[var(--border-control)]" />`
            : `<div class="w-11 h-11 rounded-[6px] ui-subgroup flex items-center justify-center text-[var(--text-muted)] shrink-0">${uiIcon("user")}</div>`
        }
        <div class="flex-1 min-w-0 space-y-1">
          <div class="flex items-center justify-between gap-2">
            <span class="font-semibold text-[var(--text-primary)] truncate">${escapeHtml(c.name)}</span>
            <div class="flex items-center gap-1 text-[12px] shrink-0">
              <button onclick="bindOcAvatarFromStage(${c.id})" class="spring-btn px-2 py-1 rounded-[6px] ui-btn" title="用当前画布图像作为该 OC 头像">设当前图为头像</button>
              <button onclick="injectOcAsCharSlot(${c.id})" class="spring-btn px-2 py-1 rounded-[6px] ui-btn">+ 添加至角色</button>
              <button onclick="injectOcIntoPrompt(${c.id})" class="spring-btn px-2 py-1 rounded-[6px] ui-btn">覆盖主提示词</button>
              <button onclick="deleteOcCardRecord(${c.id})" class="text-[var(--status-danger)] hover:underline px-1">删除</button>
            </div>
          </div>
          <div class="selectable-text font-mono text-[12px] text-[var(--text-muted)] line-clamp-2">${escapeHtml(c.prompt)}</div>
        </div>
      </div>
    `
    )
    .join("");
}

function handleOcAvatarFileSelect(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    state.pendingOcAvatarB64 = ev.target.result;
    const prev = document.getElementById("oc-avatar-preview");
    if (prev) {
      prev.src = ev.target.result;
      prev.classList.remove("hidden");
    }
  };
  reader.readAsDataURL(file);
}

async function pickOcAvatarFromGallery() {
  if (!state.stageImageB64 && !state.stageImageUrl) {
    showToast("当前画布还没有图像哦");
    return;
  }
  const b64 = state.stageImageB64 || (await urlToBase64(state.stageImageUrl));
  state.pendingOcAvatarB64 = b64;
  const prev = document.getElementById("oc-avatar-preview");
  if (prev) {
    prev.src = b64;
    prev.classList.remove("hidden");
  }
  showToast("已选中当前画布作为新 OC 头像");
}

async function bindOcAvatarFromStage(cardId) {
  return runLockedOp(`oc_avatar_${cardId}`, async () => {
    const body = state.stageImageUrl
      ? { image_url: state.stageImageUrl }
      : state.stageImageB64
      ? { image_b64: state.stageImageB64 }
      : null;
    if (!body) {
      showToast("当前画布没有可用图像");
      return;
    }
    const res = await fetch(`/api/oc-cards/${cardId}/avatar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (res.ok && data.card) {
      const idx = state.ocCards.findIndex(x => x.id === cardId);
      if (idx !== -1) state.ocCards[idx] = data.card;
      renderOcCardsList();
      showToast(`已更新「${data.card.name}」的头像`);
    } else {
      showToast(data.detail || "设置头像失败");
    }
  });
}

async function submitNewOcCard() {
  const name = document.getElementById("oc-name-input").value.trim();
  const prompt = document.getElementById("oc-prompt-input").value.trim();
  const uc = document.getElementById("oc-uc-input").value.trim();
  if (!name || !prompt) {
    showToast("请填写 OC 名称与角色外貌 Prompt");
    return;
  }
  return runLockedOp("save_oc_card", async () => {
    const res = await fetch("/api/oc-cards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, prompt, uc }),
    });
    const data = await res.json();
    if (data.card) {
      let savedCard = data.card;
      if (state.pendingOcAvatarB64) {
        try {
          const avRes = await fetch(`/api/oc-cards/${savedCard.id}/avatar`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ image_b64: state.pendingOcAvatarB64 }),
          });
          const avData = await avRes.json();
          if (avRes.ok && avData.card) savedCard = avData.card;
        } catch (e) {}
        state.pendingOcAvatarB64 = "";
        document.getElementById("oc-avatar-preview")?.classList.add("hidden");
      }
      const idx = state.ocCards.findIndex(x => x.id === savedCard.id);
      if (idx !== -1) state.ocCards[idx] = savedCard;
      else state.ocCards.unshift(savedCard);
      renderOcCardsList();
      document.getElementById("oc-name-input").value = "";
      showToast(`已保存 OC 角色卡：${savedCard.name}`);
    }
  });
}

function injectOcAsCharSlot(id) {
  const card = state.ocCards.find(c => c.id === id);
  if (!card) return;
  if (state.characters.length >= 6) {
    showToast("多角色槽位已满 6 个");
    return;
  }
  const nextX = state.characters.length % 2 === 0 ? 0.3 : 0.7;
  state.characters.push({
    prompt: card.prompt,
    uc: card.uc || "",
    x: nextX,
    y: 0.5,
    avatar_url: card.avatar_url || "",
    oc_name: card.name || "",
  });
  renderCharacterSlots();
  toggleOcModal(false);
  showToast(`已将 OC「${card.name}」添加至角色 #${state.characters.length}`);
}

function injectOcIntoPrompt(id) {
  const card = state.ocCards.find(c => c.id === id);
  if (!card) return;
  document.getElementById("prompt-input").value = card.prompt;
  if (card.uc) document.getElementById("uc-input").value = card.uc;
  syncPromptImmediateVisuals("pos");
  syncPromptImmediateVisuals("uc");
  runPromptLinter("pos");
  runPromptLinter("uc");
  toggleOcModal(false);
  showToast(`已载入 OC「${card.name}」为主提示词`);
}

async function deleteOcCardRecord(id) {
  return runLockedOp(`del_oc_${id}`, async () => {
    await fetch(`/api/oc-cards/${id}`, { method: "DELETE" });
    state.ocCards = state.ocCards.filter(c => c.id !== id);
    renderOcCardsList();
  });
}

function toggleSnippetModal(show) {
  document.getElementById("snippet-modal")?.classList.toggle("hidden", !show);
}

async function submitNewSnippet() {
  const label = document.getElementById("snippet-label-input").value.trim();
  const tags = document.getElementById("snippet-tags-input").value.trim();
  if (!label || !tags) {
    showToast("请填写词条名称和对应 Tags");
    return;
  }
  return runLockedOp("save_snippet", async () => {
    const res = await fetch("/api/snippets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label, tags, cat: "custom" }),
    });
    const data = await res.json();
    if (data.snippet) {
      state.snippets.push(data.snippet);
      renderSnippetsBar();
      toggleSnippetModal(false);
      document.getElementById("snippet-label-input").value = "";
      document.getElementById("snippet-tags-input").value = "";
      showToast(`已添加预设词条：${data.snippet.label}`);
    }
  });
}

async function deleteSnippetRecord(id) {
  return runLockedOp(`del_snip_${id}`, async () => {
    await fetch(`/api/snippets/${id}`, { method: "DELETE" });
    state.snippets = state.snippets.filter(s => s.id !== id);
    renderSnippetsBar();
  });
}

// ================= V2.2 & V2.3: Immersion, Backfill, Wildcard Editor, XYZ Matrix & Snapshots =================
function toggleImmersionMode(force) {
  state.immersionMode = typeof force === "boolean" ? force : !state.immersionMode;
  const view = document.getElementById("view-workbench");
  const btn = document.getElementById("immersion-btn");
  const lbl = document.getElementById("immersion-btn-label");
  if (view) view.classList.toggle("immersion-active", state.immersionMode);
  if (lbl) lbl.textContent = state.immersionMode ? "退出" : "沉浸";
  if (btn) {
    btn.classList.toggle("is-active", state.immersionMode);
    btn.setAttribute("aria-pressed", String(state.immersionMode));
    setElementTooltip(btn, state.immersionMode ? "退出沉浸模式 (快捷键 Esc)" : "隐藏左右面板专注看图 (Esc 退出)");
  }
  syncCollapsedGenerateVisibility();
}

// ================= Fast Custom Tooltip & Modal Backdrop UX =================
let _tooltipTimer = null;
let _tooltipTarget = null;
let _tooltipLastHideAt = 0;

function hideFastTooltip(immediate = false) {
  clearTimeout(_tooltipTimer);
  _tooltipTimer = null;
  _tooltipTarget = null;
  const tipEl = document.getElementById("studio-tooltip");
  if (tipEl && tipEl.classList.contains("is-visible")) {
    tipEl.classList.remove("is-visible");
    tipEl.setAttribute("aria-hidden", "true");
    if (!immediate) _tooltipLastHideAt = performance.now();
  }
}

function renderTooltipText(tipEl, raw) {
  const m = raw.match(/^(.*?)\s*\(([^()]{1,22})\)\s*$/);
  if (m && /(快捷键|Esc|Ctrl|\[|\])/i.test(m[2])) {
    tipEl.innerHTML = `${escapeHtml(m[1])}<kbd>${escapeHtml(m[2])}</kbd>`;
  } else {
    tipEl.textContent = raw;
  }
}

function showFastTooltipFor(el) {
  const text = el?.dataset?.tip;
  const tipEl = document.getElementById("studio-tooltip");
  if (!el || !text || !tipEl) return;
  renderTooltipText(tipEl, text);
  tipEl.classList.add("is-visible");
  tipEl.setAttribute("aria-hidden", "false");

  const r = el.getBoundingClientRect();
  const tw = tipEl.offsetWidth;
  const th = tipEl.offsetHeight;
  const pad = 8;
  const topSpace = r.top - pad;
  const bottomSpace = window.innerHeight - r.bottom - pad;
  const placeBelow = bottomSpace >= th + 8 || bottomSpace >= topSpace;
  const top = placeBelow ? Math.min(window.innerHeight - th - pad, r.bottom + 7) : Math.max(pad, r.top - th - 7);
  const left = Math.max(pad, Math.min(window.innerWidth - tw - pad, r.left + r.width / 2 - tw / 2));
  tipEl.style.top = `${Math.round(top)}px`;
  tipEl.style.left = `${Math.round(left)}px`;
}

function setupFastTooltips() {
  const migrateTitles = root => {
    root?.querySelectorAll?.("[title]").forEach(el => {
      const t = el.getAttribute("title");
      if (t) el.dataset.tip = t;
      el.removeAttribute("title");
    });
  };
  migrateTitles(document);

  const resolveTipHost = node => {
    const el = node?.nodeType === 1 ? node.closest("[title], [data-tip]") : null;
    if (!el) return null;
    if (el.hasAttribute("title")) {
      const t = el.getAttribute("title");
      if (t) el.dataset.tip = t;
      el.removeAttribute("title");
    }
    return el.dataset.tip ? el : null;
  };

  document.addEventListener("pointerover", e => {
    if (e.pointerType === "touch") return;
    const host = resolveTipHost(e.target);
    if (!host) return;
    if (_tooltipTarget === host) return;
    clearTimeout(_tooltipTimer);
    _tooltipTarget = host;
    const warm = performance.now() - _tooltipLastHideAt < 260;
    _tooltipTimer = setTimeout(() => showFastTooltipFor(host), warm ? 24 : 90);
  });

  document.addEventListener("pointerout", e => {
    if (!_tooltipTarget) return;
    if (!_tooltipTarget.contains(e.relatedTarget)) {
      hideFastTooltip(false);
    }
  });

  document.addEventListener("pointerdown", () => hideFastTooltip(true), true);
  window.addEventListener("scroll", () => hideFastTooltip(true), true);
  document.addEventListener("focusin", e => {
    const host = resolveTipHost(e.target);
    if (host && host.matches(":focus-visible")) {
      clearTimeout(_tooltipTimer);
      _tooltipTarget = host;
      showFastTooltipFor(host);
    }
  });
  document.addEventListener("focusout", () => hideFastTooltip(true));
}

function setupModalBackdropClose() {
  const closers = {
    "studio-confirm-modal": () => resolveStudioConfirm(false),
    "artist-detail-modal": () => closeArtistDetailModal(),
    "gallery-detail-modal": () => closeGalleryDetailModal(),
    "custom-artist-modal": () => toggleCustomArtistModal(false),
    "diff-modal": () => document.getElementById("diff-modal")?.classList.add("hidden"),
    "shortcuts-modal": () => toggleShortcutsModal(false),
    "oc-modal": () => toggleOcModal(false),
    "wildcard-modal": () => toggleWildcardModal(false),
    "inspect-png-modal": () => closeInspectPngModal(),
    "xyz-modal": () => toggleXyzModal(false),
    "snapshot-modal": () => toggleSnapshotModal(false),
    "snippet-modal": () => toggleSnippetModal(false),
    "lightbox-modal": () => closeLightbox(),
  };
  Object.entries(closers).forEach(([id, closeFn]) => {
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.addEventListener("pointerdown", e => {
      if (e.target === modal || (id === "lightbox-modal" && e.target.id === "lightbox-stage")) {
        closeFn();
      }
    });
  });
}

async function startArtistBackfillQueue(modelId = "nai-diffusion-4-5-full") {
  const missing = state.artists.filter(a => !a.preview_url);
  if (!missing.length) {
    showToast("所有画师都已有预览图，无需补齐");
    return;
  }
  return runLockedOp("artist_backfill_queue", async () => {
    const targetModel = modelId || "nai-diffusion-4-5-full";
    try {
      const res = await fetch("/api/queue/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ artist_backfill: true, model: targetModel }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "启动画师补齐队列失败");
      startQueuePolling();
      showToast(`已开启静默补齐队列：共 ${missing.length} 位缺失画师 (0 Anlas ${targetModel.includes("5") ? "V5" : "V4.5"})`);
    } catch (err) {
      showToast(err.message || "启动失败");
    }
  });
}

// --- Wildcard Online Editor ---
function toggleWildcardModal(show) {
  document.getElementById("wildcard-modal")?.classList.toggle("hidden", !show);
}

async function openWildcardModal() {
  toggleWildcardModal(true);
  try {
    const res = await fetch("/api/wildcards");
    const data = await res.json();
    state.wildcards = data.wildcards || [];
  } catch (e) {}
  renderWildcardFileList();
  if (state.wildcards.length && !state.currentWildcardName) {
    await selectWildcardFile(state.wildcards[0].name);
  } else if (state.currentWildcardName) {
    await selectWildcardFile(state.currentWildcardName);
  }
}

function renderWildcardFileList() {
  const wrap = document.getElementById("wildcard-file-list");
  if (!wrap) return;
  if (!state.wildcards.length) {
    wrap.innerHTML = `<div class="text-[12px] text-[var(--text-muted)] p-2">暂无词库文件，点击上方新建</div>`;
    return;
  }
  wrap.innerHTML = state.wildcards
    .map(
      w => `
      <button type="button" onclick="selectWildcardFile('${escapeHtml(w.name)}')" class="ui-menu-item w-full text-left px-3 py-2 text-[12px] flex items-center justify-between ${
        state.currentWildcardName === w.name ? "is-selected font-semibold" : ""
      }">
        <span class="font-mono truncate">${escapeHtml(w.token || `__${w.name}__`)}</span>
        <span class="text-[12px] text-[var(--text-muted)] font-mono shrink-0">${w.count || 0}行</span>
      </button>
    `
    )
    .join("");
}

async function selectWildcardFile(name) {
  state.currentWildcardName = name;
  renderWildcardFileList();
  try {
    const res = await fetch(`/api/wildcards/${encodeURIComponent(name)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "读取失败");
    document.getElementById("wildcard-name-input").value = data.name || name;
    document.getElementById("wildcard-content-input").value = data.content || "";
    document.getElementById("wildcard-roll-preview")?.classList.add("hidden");
  } catch (err) {
    showToast(err.message || "读取词库失败");
  }
}

function newWildcardDraft() {
  state.currentWildcardName = "";
  document.getElementById("wildcard-name-input").value = "";
  document.getElementById("wildcard-content-input").value = "";
  document.getElementById("wildcard-roll-preview")?.classList.add("hidden");
  renderWildcardFileList();
  document.getElementById("wildcard-name-input").focus();
}

async function saveCurrentWildcard() {
  const name = document.getElementById("wildcard-name-input").value.trim();
  const content = document.getElementById("wildcard-content-input").value;
  if (!name) {
    showToast("请先输入词库英文文件名（如 hair_color）");
    return;
  }
  try {
    const res = await fetch("/api/wildcards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, content }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "保存失败");
    state.wildcards = data.wildcards || [];
    state.currentWildcardName = data.name;
    renderWildcardFileList();
    showToast(`已保存词库 ${data.token}（${data.count} 项）`);
  } catch (err) {
    showToast(err.message || "保存词库失败");
  }
}

async function deleteCurrentWildcard() {
  const name = document.getElementById("wildcard-name-input").value.trim() || state.currentWildcardName;
  if (!name) return;
  try {
    const res = await fetch(`/api/wildcards/${encodeURIComponent(name)}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "删除失败");
    state.wildcards = data.wildcards || [];
    state.currentWildcardName = state.wildcards[0]?.name || "";
    renderWildcardFileList();
    if (state.currentWildcardName) await selectWildcardFile(state.currentWildcardName);
    else newWildcardDraft();
    showToast(`已删除词库 ${name}.txt`);
  } catch (err) {
    showToast(err.message || "删除失败");
  }
}

function testRollWildcard() {
  const raw = document.getElementById("wildcard-content-input").value || "";
  const lines = raw.split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith("#"));
  const prev = document.getElementById("wildcard-roll-preview");
  if (!lines.length) {
    showToast("当前词库没有有效条目");
    return;
  }
  const picked = lines[Math.floor(Math.random() * lines.length)];
  if (prev) {
    prev.textContent = `试抽结果：${picked}`;
    prev.classList.remove("hidden");
  }
}

function insertCurrentWildcardToken() {
  const name = document.getElementById("wildcard-name-input").value.trim().replace(/\.txt$/i, "");
  if (!name) {
    showToast("请先选择或填写词库文件名");
    return;
  }
  const token = `__${name}__`;
  const ta = document.getElementById("prompt-input");
  if (ta) {
    const v = ta.value.trim();
    ta.value = v ? `${v}, ${token}` : token;
    runPromptLinter();
  }
  toggleWildcardModal(false);
  showToast(`已插入动态词库标签 ${token}`);
}

// --- X/Y Parameter Matrix ---
function toggleXyzModal(show) {
  document.getElementById("xyz-modal")?.classList.toggle("hidden", !show);
}

function openXyzModal() {
  toggleXyzModal(true);
  updateXyzCountPreview();
}

function applyXyzPreset(axis) {
  const typeEl = document.getElementById(`xyz-${axis}-type`);
  const valEl = document.getElementById(`xyz-${axis}-values`);
  if (!typeEl || !valEl) return;
  const presets = {
    none: "",
    scale: "4.0, 5.5, 7.0",
    steps: "16, 24, 28",
    sampler: "k_euler_ancestral, k_dpmpp_2m_sde, k_euler",
    prompt_prepend: "artist:rella, artist:ciloranko, artist:mika_pikazo",
  };
  valEl.value = presets[typeEl.value] ?? "";
  updateXyzCountPreview();
}

function parseXyzValues(axis) {
  const t = document.getElementById(`xyz-${axis}-type`)?.value || "none";
  if (t === "none") return [];
  const raw = document.getElementById(`xyz-${axis}-values`)?.value || "";
  return raw.split(/[,，\n]/).map(s => s.trim()).filter(Boolean);
}

function updateXyzCountPreview() {
  const xs = parseXyzValues("x");
  const ys = parseXyzValues("y");
  const cols = Math.max(1, xs.length || 1);
  const rows = Math.max(1, ys.length || 1);
  const el = document.getElementById("xyz-count-preview");
  if (el) el.textContent = `预计生成 ${cols * rows} 张并拼接 ${cols}×${rows} 矩阵大图`;
}

document.addEventListener("input", e => {
  if (e.target?.id === "xyz-x-values" || e.target?.id === "xyz-y-values") {
    updateXyzCountPreview();
  }
});

async function startXyzMatrixQueue() {
  const xType = document.getElementById("xyz-x-type").value;
  const yType = document.getElementById("xyz-y-type").value;
  const xVals = parseXyzValues("x");
  const yVals = yType === "none" ? [""] : parseXyzValues("y");
  if (!xVals.length || (yType !== "none" && !yVals.length)) {
    showToast("请至少填写 1 个有效的 X 轴参数值");
    return;
  }
  const basePayload = buildGeneratePayload();
  const basePrompt = basePayload.prompt || "";
  const applyAxisOverride = (overrides, axisType, val) => {
    if (!axisType || axisType === "none" || !val) return;
    if (axisType === "scale") overrides.scale = parseFloat(val);
    else if (axisType === "steps") overrides.steps = parseInt(val, 10);
    else if (axisType === "sampler") overrides.sampler = val;
    else if (axisType === "prompt_prepend") overrides.prompt = basePrompt ? `${val}, ${basePrompt}` : val;
  };

  const xyzJobs = [];
  const yLabels = yType === "none" ? ["Baseline"] : yVals.map(v => `${yType}:${v}`);
  const xLabels = xVals.map(v => `${xType}:${v}`);
  for (let r = 0; r < yVals.length; r++) {
    for (let c = 0; c < xVals.length; c++) {
      const overrides = {};
      applyAxisOverride(overrides, yType, yVals[r]);
      applyAxisOverride(overrides, xType, xVals[c]);
      xyzJobs.push({
        row_idx: r,
        col_idx: c,
        x_label: xLabels[c],
        y_label: yLabels[r],
        overrides,
      });
    }
  }
  if (xyzJobs.length > 16) {
    showToast("单次矩阵最多支持 16 个格位 (例如 4×4)");
    return;
  }
  toggleXyzModal(false);
  try {
    const fixedSeed = basePayload.seed || Math.floor(Math.random() * 2000000000) + 1;
    const res = await fetch("/api/queue/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...basePayload,
        seed: fixedSeed,
        xyz_jobs: xyzJobs,
        x_labels: xLabels,
        y_labels: yLabels,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "启动矩阵任务失败");
    startQueuePolling();
    showToast(`已启动 ${xLabels.length}×${yLabels.length} 参数矩阵 (Seed #${fixedSeed})`);
  } catch (err) {
    showToast(err.message || "启动矩阵失败");
  }
}

// --- Prompt Snapshots & Portable Recipe JSON ---
const SNAPSHOT_KEY = "nai_studio_prompt_snapshots_v1";

function loadPromptSnapshots() {
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function savePromptSnapshot(label = "手动存档") {
  const prompt = (document.getElementById("prompt-input")?.value || "").trim();
  const uc = (document.getElementById("uc-input")?.value || "").trim();
  if (!prompt) return;
  const snaps = loadPromptSnapshots();
  if (snaps[0] && snaps[0].prompt === prompt && snaps[0].uc === uc) return;
  snaps.unshift({
    id: Date.now(),
    label,
    time: new Date().toLocaleString(),
    model: state.currentModel,
    width: state.width,
    height: state.height,
    steps: state.steps,
    scale: state.scale,
    sampler: state.sampler,
    scheduler: state.scheduler,
    prompt,
    uc,
  });
  localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snaps.slice(0, 30)));
  if (!document.getElementById("snapshot-modal")?.classList.contains("hidden")) {
    renderSnapshotList();
  }
}

function toggleSnapshotModal(show) {
  document.getElementById("snapshot-modal")?.classList.toggle("hidden", !show);
}

function openSnapshotModal() {
  toggleSnapshotModal(true);
  renderSnapshotList();
}

function renderSnapshotList() {
  const wrap = document.getElementById("snapshot-list");
  if (!wrap) return;
  const snaps = loadPromptSnapshots();
  if (!snaps.length) {
    wrap.innerHTML = `<div class="text-center py-6 text-[var(--text-muted)]">暂无草稿记录，每次生成或点击上方「+ 保存当前草稿」会自动存档</div>`;
    return;
  }
  wrap.innerHTML = snaps
    .map(
      (s, i) => `
      <div class="p-3 rounded-[10px] ui-card space-y-1">
        <div class="flex items-center justify-between text-[12px]">
          <span class="font-semibold text-[var(--text-primary)]">${escapeHtml(s.label)} · ${escapeHtml(s.time)}</span>
          <button onclick="restorePromptSnapshot(${i})" class="spring-btn px-2 py-1 rounded-[6px] ui-btn text-[12px]">加载此参数</button>
        </div>
        <div class="selectable-text font-mono text-[12px] text-[var(--text-muted)] line-clamp-2">${escapeHtml(s.prompt)}</div>
      </div>
    `
    )
    .join("");
}

function restorePromptSnapshot(idx) {
  const snaps = loadPromptSnapshots();
  const s = snaps[idx];
  if (!s) return;
  restoreRecipeToWorkbench(s);
  toggleSnapshotModal(false);
  showToast(`已恢复草稿：${s.time}`);
}

async function exportWorkbenchRecipeJson() {
  const payload = {
    model: state.currentModel,
    width: state.width,
    height: state.height,
    steps: state.steps,
    scale: state.scale,
    cfg_rescale: state.cfg_rescale,
    sampler: state.sampler,
    scheduler: state.scheduler,
    uc_preset: state.ucPreset,
    auto_quality_tags: state.autoQuality,
    prompt: document.getElementById("prompt-input")?.value || "",
    uc: document.getElementById("uc-input")?.value || "",
    characters: state.characters,
    artist_mix: state.activeArtistMix,
  };
  const jsonStr = JSON.stringify(payload, null, 2);
  try {
    await navigator.clipboard.writeText(jsonStr);
    showToast("完整参数 JSON 已复制到剪贴板");
  } catch (e) {
    window.prompt("复制下方参数 JSON：", jsonStr);
  }
}

function importWorkbenchRecipeJson() {
  const raw = window.prompt("请粘贴 NAI Studio 导出的参数 JSON 文本：");
  if (!raw) return;
  try {
    const obj = JSON.parse(raw);
    restoreRecipeToWorkbench(obj);
    toggleSnapshotModal(false);
    showToast("已导入参数 JSON 至当前工作台");
  } catch (e) {
    showToast("JSON 格式解析失败，请检查粘贴内容是否完整");
  }
}

function initElectronDesktopChrome() {
  if (!window.naiDesktop || !window.naiDesktop.isElectron) return;
  document.documentElement.classList.add("is-electron-desktop");
  document.body.classList.add("electron-pre-reveal");
  const revealBody = () => {
    if (!document.body.classList.contains("electron-pre-reveal")) return;
    document.body.classList.add("electron-revealing");
    document.body.classList.remove("electron-pre-reveal");
    setTimeout(() => document.body.classList.remove("electron-revealing"), 550);
  };
  if (typeof window.naiDesktop.onAppReveal === "function") {
    window.naiDesktop.onAppReveal(revealBody);
  }
  // Safety fallback so reloads/disabled-splash can never stay stuck in pre-reveal
  setTimeout(revealBody, 2500);
  const ctrl = document.getElementById("electron-win-controls");
  if (ctrl) {
    ctrl.classList.remove("hidden");
    ctrl.classList.add("flex");
  }
  const maxBtn = document.getElementById("electron-max-btn");
  const setMaxIcon = (isMax) => {
    if (!maxBtn) return;
    maxBtn.innerHTML = isMax
      ? '<svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.25"><rect x="2" y="3.5" width="6.5" height="6.5" rx="0.8"/><path d="M3.8 3.5V2.3a.8.8 0 0 1 .8-.8h5.1a.8.8 0 0 1 .8.8v5.1a.8.8 0 0 1-.8.8H8.5"/></svg>'
      : '<svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="2.2" y="2.2" width="7.6" height="7.6" rx="1"/></svg>';
  };
  if (typeof window.naiDesktop.isMaximized === "function") {
    window.naiDesktop.isMaximized().then(setMaxIcon).catch(() => {});
  }
  if (typeof window.naiDesktop.onMaximizeChange === "function") {
    window.naiDesktop.onMaximizeChange(setMaxIcon);
  }
}

let _splashInfoCache = null;

async function loadDesktopSplashConfig() {
  try {
    const res = await fetch("/api/desktop/splash");
    if (!res.ok) return;
    const info = await res.json();
    _splashInfoCache = info;
    const thumb = document.getElementById("splash-preview-thumb");
    if (thumb && info.image_url) thumb.src = info.image_url;
    const badge = document.getElementById("splash-mode-badge");
    const modeLabel = { default: "默认星夜图", custom: "自定义插画", favorites: "随机收藏画廊" }[info.mode] || "默认星夜图";
    if (badge) badge.textContent = modeLabel;
    const tog = document.getElementById("splash-enabled-toggle");
    if (tog) tog.checked = info.enabled !== false;
    ["default", "favorites"].forEach(k => {
      const btn = document.getElementById(`splash-btn-${k}`);
      if (btn) btn.classList.toggle("is-active", info.mode === k);
    });
  } catch (e) {}
}

async function setDesktopSplashMode(mode) {
  try {
    const res = await fetch("/api/desktop/splash/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode }),
    });
    if (!res.ok) return;
    await loadDesktopSplashConfig();
    showToast(mode === "favorites" ? "已切换为「每次启动随机展示收藏作品」" : "已恢复默认星夜开屏插画");
  } catch (e) {}
}

async function toggleDesktopSplashEnabled() {
  const enabled = !!document.getElementById("splash-enabled-toggle")?.checked;
  try {
    await fetch("/api/desktop/splash/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled }),
    });
    showToast(enabled ? "已开启桌面端星环光圈开屏动画" : "已关闭桌面端开屏动画");
  } catch (e) {}
}

async function uploadDesktopSplashFile(event) {
  const file = event?.target?.files?.[0];
  if (!file) return;
  const fd = new FormData();
  fd.append("file", file);
  try {
    const res = await fetch("/api/desktop/splash/upload", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.detail || "上传失败");
    await loadDesktopSplashConfig();
    showToast("已更新自定义桌面开屏插画，下次启动自动自适应配色");
  } catch (e) {
    showToast("上传开屏插画失败: " + e.message);
  } finally {
    if (event.target) event.target.value = "";
  }
}

async function setDetailGalleryAsSplash() {
  const item = typeof getActiveGalleryDetailItem === "function" ? getActiveGalleryDetailItem() : findGalleryItemById(state.galleryDetailId);
  if (!item?.id) return;
  try {
    const res = await fetch("/api/desktop/splash/select-gallery", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ item_id: item.id }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.detail || "设置失败");
    await loadDesktopSplashConfig();
    showToast("已将该作品设为 Vesperloom 桌面端启动开屏插画");
  } catch (e) {
    showToast("设置开屏图失败: " + e.message);
  }
}

async function openSplashPreviewModal() {
  await loadDesktopSplashConfig();
  const imgUrl = _splashInfoCache?.image_url || "/static/default_splash.jpg";
  let overlay = document.getElementById("vesperloom-splash-preview-overlay");
  if (overlay) overlay.remove();
  overlay = document.createElement("div");
  overlay.id = "vesperloom-splash-preview-overlay";
  overlay.className = "fixed inset-0 z-[90] bg-black/75 backdrop-blur-md flex flex-col items-center justify-center gap-4 p-4";
  overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };
  const frameUrl = `/static/vesperloom_splash.html?art=${encodeURIComponent(imgUrl)}&t=${Date.now()}`;
  overlay.innerHTML = `
    <div class="w-full max-w-[760px] aspect-video rounded-[18px] overflow-hidden shadow-2xl">
      <iframe id="vesperloom-splash-iframe" src="${frameUrl}" class="w-full h-full border-0 bg-transparent"></iframe>
    </div>
    <div class="flex items-center gap-2">
      <button type="button" onclick="document.getElementById('vesperloom-splash-iframe').src='${frameUrl}&r='+Date.now()" class="spring-btn px-3.5 py-1.5 rounded-[8px] ui-btn-accent text-[12.5px]">↻ 重播动画</button>
      <button type="button" onclick="document.getElementById('vesperloom-splash-preview-overlay')?.remove()" class="spring-btn px-3.5 py-1.5 rounded-[8px] ui-btn text-[12.5px]">关闭预览</button>
    </div>`;
  document.body.appendChild(overlay);
}

// ================= LLM Provider Quick Presets & First-Run API Onboarding =================
const LLM_PROVIDER_PRESETS = {
  deepseek: {
    label: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    model: "deepseek-chat",
    models: ["deepseek-chat", "deepseek-reasoner"],
    context: 64000,
    maxOut: 8192,
  },
  dashscope: {
    label: "阿里云百炼",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    model: "qwen-max",
    models: ["qwen-max", "qwen-plus", "qwq-plus", "qwen3-235b-a22b"],
    context: 128000,
    maxOut: 16384,
  },
  siliconflow: {
    label: "硅基流动",
    baseUrl: "https://api.siliconflow.cn/v1",
    model: "deepseek-ai/DeepSeek-V3",
    models: ["deepseek-ai/DeepSeek-V3", "deepseek-ai/DeepSeek-R1", "Qwen/Qwen2.5-72B-Instruct"],
    context: 64000,
    maxOut: 8192,
  },
  openrouter: {
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "anthropic/claude-3.7-sonnet",
    models: ["anthropic/claude-3.7-sonnet", "openai/gpt-4o", "google/gemini-2.5-pro", "deepseek/deepseek-chat-v3-0324"],
    context: 200000,
    maxOut: 16384,
  },
  moonshot: {
    label: "Kimi (Moonshot)",
    baseUrl: "https://api.moonshot.cn/v1",
    model: "moonshot-v1-128k",
    models: ["moonshot-v1-128k", "moonshot-v1-32k", "kimi-k2-0711-preview"],
    context: 128000,
    maxOut: 16384,
  },
  zhipu: {
    label: "智谱 GLM",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    model: "glm-4-plus",
    models: ["glm-4-plus", "glm-4-air", "glm-z1-plus"],
    context: 128000,
    maxOut: 16384,
  },
  openai: {
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o",
    models: ["gpt-4o", "gpt-4.1", "o4-mini"],
    context: 128000,
    maxOut: 16384,
  },
  ollama: {
    label: "Ollama 本地",
    baseUrl: "http://127.0.0.1:11434/v1",
    model: "qwen2.5:14b",
    models: ["qwen2.5:14b", "qwen2.5:7b", "deepseek-r1:14b"],
    context: 32000,
    maxOut: 8192,
  },
};

function toggleSecretInputVisibility(inputId, btnEl) {
  const el = document.getElementById(inputId);
  if (!el) return;
  const nextType = el.type === "password" ? "text" : "password";
  el.type = nextType;
  if (btnEl) btnEl.textContent = nextType === "text" ? "隐藏" : "显示";
}

function renderOnboardingModelChips(models) {
  const wrap = document.getElementById("onboard-llm-model-chips");
  const dl = document.getElementById("onboard-llm-model-datalist");
  const list = Array.isArray(models) ? models.slice(0, 12) : [];
  if (dl) {
    dl.innerHTML = list.map((m) => `<option value="${escapeHtml(m)}"></option>`).join("");
  }
  if (!wrap) return;
  wrap.innerHTML = list.slice(0, 6).map((m) =>
    `<button type="button" data-onboard-model="${escapeHtml(m)}" class="spring-btn px-2 py-0.5 rounded-[5px] ui-btn font-mono text-[10.5px]">${escapeHtml(m)}</button>`
  ).join("");
  wrap.querySelectorAll("[data-onboard-model]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const inp = document.getElementById("onboard-llm-model");
      if (inp) inp.value = btn.getAttribute("data-onboard-model") || "";
    });
  });
}

function applyLlmProviderPreset(key, target = "settings") {
  const p = LLM_PROVIDER_PRESETS[key];
  if (!p) return;
  if (target === "onboard") {
    const u = document.getElementById("onboard-llm-url");
    const m = document.getElementById("onboard-llm-model");
    if (u) u.value = p.baseUrl;
    if (m) m.value = p.model;
    renderOnboardingModelChips(p.models);
    showToast(`已填入 ${p.label} 推荐接口与模型（请填写对应 API Key）`);
    return;
  }
  const u = document.getElementById("settings-llm-url");
  const m = document.getElementById("settings-llm-model-custom");
  const ctx = document.getElementById("settings-llm-context");
  const maxOut = document.getElementById("settings-llm-max-output");
  if (u) u.value = p.baseUrl;
  if (m) m.value = p.model;
  if (ctx) ctx.value = p.context;
  if (maxOut) maxOut.value = p.maxOut;
  state.llmModels = [...p.models];
  if (typeof renderLlmModelSelect === "function") renderLlmModelSelect();
  showToast(`已套用 ${p.label} 预设，填写 API Key 后点击保存即可`);
}

function openApiOnboardingModal(manual = false) {
  const modal = document.getElementById("api-onboarding-modal");
  if (!modal) return;
  const cfg = state.config || {};
  const naiInput = document.getElementById("onboard-nai-token");
  const llmUrl = document.getElementById("onboard-llm-url");
  const llmKey = document.getElementById("onboard-llm-key");
  const llmModel = document.getElementById("onboard-llm-model");
  const naiBadge = document.getElementById("onboard-nai-status");
  const llmBadge = document.getElementById("onboard-llm-status");

  if (naiInput) naiInput.value = cfg.api_token_masked || "";
  if (llmUrl) llmUrl.value = cfg.llm_base_url || "https://api.deepseek.com/v1";
  if (llmKey) llmKey.value = cfg.llm_api_key_masked || "";
  if (llmModel) llmModel.value = cfg.llm_model || "deepseek-chat";

  if (naiBadge) {
    naiBadge.textContent = cfg.api_token_set ? "已配置" : "未配置";
    naiBadge.style.color = cfg.api_token_set ? "var(--status-success)" : "var(--status-warn, #f59e0b)";
  }
  if (llmBadge) {
    llmBadge.textContent = cfg.llm_api_key_set ? "已配置" : "未配置";
    llmBadge.style.color = cfg.llm_api_key_set ? "var(--status-success)" : "var(--status-warn, #f59e0b)";
  }
  renderOnboardingModelChips(state.llmModels || ["deepseek-chat", "qwen-max", "gpt-4o"]);
  modal.dataset.manual = manual ? "1" : "0";
  modal.classList.remove("hidden");
}

function closeApiOnboardingModal() {
  const modal = document.getElementById("api-onboarding-modal");
  if (modal) modal.classList.add("hidden");
}

async function testOnboardingNaiConnection() {
  const btn = document.getElementById("onboard-nai-test-btn");
  const badge = document.getElementById("onboard-nai-status");
  const tok = (document.getElementById("onboard-nai-token")?.value || "").trim();
  if (!tok) { showToast("请先输入 NovelAI Persistent API Token"); return; }
  if (btn) { btn.disabled = true; btn.textContent = "测试中..."; }
  try {
    const payload = tok.includes("...") ? {} : { api_token: tok };
    if (Object.keys(payload).length) {
      const cfgRes = await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (cfgRes.ok) {
        const cfgData = await cfgRes.json();
        if (cfgData.config) state.config = cfgData.config;
      }
    }
    const res = await fetch("/api/account");
    const acc = await res.json();
    state.account = acc;
    if (typeof renderAccountHeader === "function") renderAccountHeader();
    if (acc.connected) {
      if (badge) { badge.textContent = `已连通 · ${acc.tier_name || "Opus"} (${(acc.anlas ?? acc.total_anlas ?? 0).toLocaleString()} Anlas)`; badge.style.color = "var(--status-success)"; }
      showToast("NovelAI 连接成功！");
    } else {
      if (badge) { badge.textContent = "验证失败"; badge.style.color = "var(--status-danger)"; }
      showToast("NovelAI 验证失败：" + (acc.error || "请检查 Token 是否有效"));
    }
  } catch (e) {
    showToast("连接测试失败：" + e.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "测试连接"; }
  }
}

async function fetchOnboardingLlmModels() {
  const btn = document.getElementById("onboard-llm-fetch-btn");
  const baseUrl = (document.getElementById("onboard-llm-url")?.value || "").trim();
  const apiKey = (document.getElementById("onboard-llm-key")?.value || "").trim();
  if (btn) { btn.disabled = true; btn.textContent = "拉取中..."; }
  try {
    const res = await fetch("/api/llm/models", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ llm_base_url: baseUrl, llm_api_key: apiKey }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "拉取失败");
    const list = data.recommended?.length ? data.recommended : (data.all_models || []);
    if (list.length) {
      state.llmModels = list;
      renderOnboardingModelChips(list);
      const modelEl = document.getElementById("onboard-llm-model");
      if (modelEl && !modelEl.value.trim()) modelEl.value = list[0];
      showToast(`已拉取 ${list.length} 个模型，点击下方标签即可快选`);
    } else {
      showToast("该接口未返回模型列表，可直接手动输入 Model ID");
    }
  } catch (e) {
    showToast(e.message || "拉取模型失败");
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "↻ 拉取模型列表"; }
  }
}

async function testOnboardingLlmConnection() {
  const btn = document.getElementById("onboard-llm-test-btn");
  const badge = document.getElementById("onboard-llm-status");
  const baseUrl = (document.getElementById("onboard-llm-url")?.value || "").trim();
  const apiKey = (document.getElementById("onboard-llm-key")?.value || "").trim();
  const model = (document.getElementById("onboard-llm-model")?.value || "").trim();
  if (btn) { btn.disabled = true; btn.textContent = "测试中..."; }
  try {
    const res = await fetch("/api/llm/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ llm_base_url: baseUrl, llm_api_key: apiKey, llm_model: model }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.detail || "连接失败");
    if (badge) { badge.textContent = `已连通 · ${data.latency_ms}ms`; badge.style.color = "var(--status-success)"; }
    showToast(`LLM 连通成功 (${data.latency_ms}ms)`);
  } catch (e) {
    if (badge) { badge.textContent = "连接失败"; badge.style.color = "var(--status-danger)"; }
    showToast("LLM 测试失败：" + e.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "测试连通性"; }
  }
}

async function saveApiOnboarding() {
  const btn = document.getElementById("onboard-save-btn");
  const tok = (document.getElementById("onboard-nai-token")?.value || "").trim();
  const llmUrl = (document.getElementById("onboard-llm-url")?.value || "").trim();
  const llmKey = (document.getElementById("onboard-llm-key")?.value || "").trim();
  const llmModel = (document.getElementById("onboard-llm-model")?.value || "").trim();

  const payload = { onboarding_completed: true };
  if (tok && !tok.includes("...")) payload.api_token = tok;
  if (llmUrl) payload.llm_base_url = llmUrl;
  if (llmKey && !llmKey.includes("...")) payload.llm_api_key = llmKey;
  if (llmModel) payload.llm_model = llmModel;

  if (btn) { btn.disabled = true; btn.textContent = "保存中..."; }
  try {
    const res = await fetch("/api/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "保存失败");
    if (data.config) state.config = data.config;
    if (data.account) {
      state.account = data.account;
      if (typeof renderAccountHeader === "function") renderAccountHeader();
    }
    if (typeof populateSettingsForm === "function") populateSettingsForm();
    if (typeof renderAgentModelPill === "function") renderAgentModelPill();
    closeApiOnboardingModal();
    showToast("API 配置已保存，欢迎开始创作！");
  } catch (e) {
    showToast("保存失败：" + e.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "保存并开始创作"; }
  }
}

async function skipApiOnboarding() {
  closeApiOnboardingModal();
  try {
    const res = await fetch("/api/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ onboarding_completed: true }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.config) state.config = data.config;
    }
  } catch (_) {}
  showToast("随时可在「设置」或 Agent 顶部模型栏中打开 API 配置向导");
}

function maybeShowFirstRunOnboarding() {
  const cfg = state.config || {};
  if (cfg.onboarding_completed) return;
  const needsNai = !cfg.api_token_set;
  const needsLlm = !cfg.llm_api_key_set;
  if (!needsNai && !needsLlm) return;
  // Wait until splash crossfade finishes so modal enters gracefully
  setTimeout(() => openApiOnboardingModal(false), 900);
}

window.addEventListener("DOMContentLoaded", async () => {
  initElectronDesktopChrome();
  try {
    await bootstrapApp();
  } finally {
    loadDesktopSplashConfig();
    maybeShowFirstRunOnboarding();
    if (window.naiDesktop && typeof window.naiDesktop.notifyAppReady === "function") {
      // Wait 2 animation frames so initial hydrated DOM paints cleanly before splash crossfades out
      requestAnimationFrame(() => requestAnimationFrame(() => window.naiDesktop.notifyAppReady()));
    }
  }
});
