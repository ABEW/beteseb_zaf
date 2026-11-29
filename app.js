const STORAGE_KEY = "family_flowchart_v26";

const DEFAULT_TREE = {
  id: "gf-1",
  name: "Grandfather",
  collapsedGroups: {},
  partners: [
    { id: "gm-1", name: "Grandmother", status: "current" }
  ],
  children: [
    {
      id: "m-1",
      name: "Mother",
      parentSpouseId: "gm-1",
      collapsedGroups: {},
      partners: [
        { id: "f-1", name: "Father", status: "current" }
      ],
      children: []
    },
    {
      id: "u-1",
      name: "Uncle",
      parentSpouseId: "gm-1",
      collapsedGroups: {},
      partners: [
        { id: "old-a-1", name: "Old Aunt", status: "ex" },
        { id: "a-1", name: "Aunt", status: "current" }
      ],
      children: [
        {
          id: "u-old-c-1",
          name: "Cousin 1 (Old Aunt)",
          parentSpouseId: "old-a-1",
          collapsedGroups: {},
          partners: [],
          children: []
        },
        {
          id: "u-old-c-2",
          name: "Cousin 2 (Old Aunt)",
          parentSpouseId: "old-a-1",
          collapsedGroups: {},
          partners: [],
          children: []
        },
        {
          id: "u-old-c-3",
          name: "Cousin 3 (Old Aunt)",
          parentSpouseId: "old-a-1",
          collapsedGroups: {},
          partners: [],
          children: []
        },
        {
          id: "u-cur-c-1",
          name: "Cousin 1 (Aunt)",
          parentSpouseId: "a-1",
          collapsedGroups: {},
          partners: [],
          children: []
        },
        {
          id: "u-cur-c-2",
          name: "Cousin 2 (Aunt)",
          parentSpouseId: "a-1",
          collapsedGroups: {},
          partners: [],
          children: []
        },
        {
          id: "u-cur-c-3",
          name: "Cousin 3 (Aunt)",
          parentSpouseId: "a-1",
          collapsedGroups: {},
          partners: [],
          children: []
        }
      ]
    }
  ]
};

function cloneDefault() {
  return JSON.parse(JSON.stringify(DEFAULT_TREE));
}

function loadTree() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefault();
    const parsed = JSON.parse(raw);
    return parsed && parsed.name ? parsed : cloneDefault();
  } catch (err) {
    console.error("Failed to load saved tree:", err);
    return cloneDefault();
  }
}

let treeData = loadTree();
let isEditingMode = false;
let pendingAdd = null;
let pendingEdit = null;
let zoomScale = 1;
let panX = 0;
let panY = 0;
let hasInitialCentered = false;
let isPanMode = false;
let isSpaceHeldPan = false;
let isDraggingPan = false;
let panPointerId = null;
let panStartX = 0;
let panStartY = 0;
let panOriginX = 0;
let panOriginY = 0;
let activeCardDrag = null;
const activeTouchPoints = new Map();
let activePinch = null;
let dragLayoutPending = false;

const treeCanvas = document.getElementById("tree-canvas");
const zoomStage = document.getElementById("zoom-stage");
const zoomLabel = document.getElementById("zoom-label");
const panToggleBtn = document.getElementById("pan-toggle-btn");
const connectorsSvg = document.getElementById("connectors-svg");
const treeContent = document.getElementById("tree-content");
const editModeBtn = document.getElementById("edit-mode-btn");

const addModal = document.getElementById("add-modal");
const addForm = document.getElementById("add-form");
const addModalTitle = document.getElementById("add-modal-title");
const addNameInput = document.getElementById("add-name");
const partnerTypeField = document.getElementById("partner-type-field");
const partnerTypeSelect = document.getElementById("partner-type");
const childSpouseField = document.getElementById("child-spouse-field");
const childSpouseSelect = document.getElementById("child-spouse-select");

const editModal = document.getElementById("edit-modal");
const editForm = document.getElementById("edit-form");
const editNameInput = document.getElementById("edit-name");
const editPartnerTypeField = document.getElementById("edit-partner-type-field");
const editPartnerTypeSelect = document.getElementById("edit-partner-type");
const editChildSpouseField = document.getElementById("edit-child-spouse-field");
const editChildSpouseSelect = document.getElementById("edit-child-spouse-select");

function renderStageTransform() {
  zoomStage.style.transform = `translate3d(${panX}px, ${panY}px, 0) scale(${zoomScale})`;
  zoomLabel.textContent = `${Math.round(zoomScale * 100)}%`;
}

function centerStageAtScale(targetScale, centerRootOnMobile = false) {
  zoomScale = Math.min(2.5, Math.max(0.25, Number(targetScale.toFixed(3))));
  const canvasW = treeCanvas.clientWidth || window.innerWidth;
  const contentW = treeContent.scrollWidth || 1;
  panX = Math.max(24, (canvasW - contentW * zoomScale) / 2);
  panY = 84;
  renderStageTransform();

  if (centerRootOnMobile && window.innerWidth <= 640) {
    const rootCard = Array.from(treeContent.querySelectorAll(".person-card"))
      .find((card) => card.dataset.nodeId === treeData.id && !card.dataset.partnerId);
    if (rootCard) {
      const cardRect = rootCard.getBoundingClientRect();
      const canvasRect = treeCanvas.getBoundingClientRect();
      const headerBottom = document.querySelector(".floating-hud").getBoundingClientRect().bottom;
      const controlsTop = document.querySelector(".zoom-controls").getBoundingClientRect().top;
      const safeTop = Math.max(canvasRect.top + 16, headerBottom + 16);
      const safeBottom = Math.min(canvasRect.bottom - 16, controlsTop - 16);
      const targetY = (safeTop + Math.max(safeTop, safeBottom)) / 2;
      panX += canvasRect.left + canvasRect.width / 2 - (cardRect.left + cardRect.width / 2);
      panY += targetY - (cardRect.top + cardRect.height / 2);
      renderStageTransform();
    }
  }
}

function syncPanClasses() {
  const activePan = isPanMode || isSpaceHeldPan;
  panToggleBtn.classList.toggle("active", isPanMode);
  treeCanvas.classList.toggle("pan-mode", activePan);
  if (!activePan && !isDraggingPan) {
    treeCanvas.classList.remove("panning");
  }
}

function setPanMode(enabled) {
  isPanMode = enabled;
  if (!isPanMode && !isSpaceHeldPan) {
    isDraggingPan = false;
  }
  syncPanClasses();
}

panToggleBtn.addEventListener("click", () => {
  setPanMode(!isPanMode);
});

window.addEventListener("keydown", (e) => {
  if (e.code !== "Space") return;
  if (addModal.classList.contains("open") || editModal.classList.contains("open")) return;
  const tag = e.target && e.target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  e.preventDefault();
  if (!isSpaceHeldPan) {
    isSpaceHeldPan = true;
    syncPanClasses();
  }
});

window.addEventListener("keyup", (e) => {
  if (e.code !== "Space") return;
  if (isSpaceHeldPan) {
    isSpaceHeldPan = false;
    if (!isPanMode) {
      isDraggingPan = false;
    }
    syncPanClasses();
  }
});

treeCanvas.addEventListener("pointerdown", (e) => {
  const panActive = isPanMode || isSpaceHeldPan;
  const isTouch = e.pointerType === "touch";
  const interactiveTarget = e.target.closest("button, input, select, .add-menu");

  if (isTouch && !interactiveTarget) {
    activeTouchPoints.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activeTouchPoints.size >= 2) {
      beginTouchPinch();
      e.preventDefault();
      return;
    }
  }

  const touchCanvasPan = e.pointerType === "touch"
    && !panActive
    && !e.target.closest(".person-card, button, input, select, .add-menu");
  const allowDrag = (panActive && (e.button === 0 || e.pointerType === "touch")) || touchCanvasPan;
  const allowMiddleDrag = e.pointerType === "mouse" && e.button === 1;
  if (!e.isPrimary || (!allowDrag && !allowMiddleDrag)) return;
  if (interactiveTarget) return;

  isDraggingPan = true;
  panPointerId = e.pointerId;
  treeCanvas.classList.add("panning");
  panStartX = e.clientX;
  panStartY = e.clientY;
  panOriginX = panX;
  panOriginY = panY;
  treeCanvas.setPointerCapture(e.pointerId);
  e.preventDefault();
});

window.addEventListener("pointermove", (e) => {
  if (e.pointerType === "touch" && activeTouchPoints.has(e.pointerId)) {
    activeTouchPoints.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activeTouchPoints.size >= 2 && activePinch) {
      updateTouchPinch();
      return;
    }
  }

  if (!isDraggingPan || e.pointerId !== panPointerId) return;
  panX = panOriginX + (e.clientX - panStartX);
  panY = panOriginY + (e.clientY - panStartY);
  renderStageTransform();
});

function endCanvasPan(e) {
  if (!isDraggingPan || e.pointerId !== panPointerId) return;
  isDraggingPan = false;
  panPointerId = null;
  treeCanvas.classList.remove("panning");
}

function touchGeometry() {
  const points = Array.from(activeTouchPoints.values()).slice(0, 2);
  if (points.length < 2) return null;
  const [first, second] = points;
  return {
    distance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
    midpointX: (first.x + second.x) / 2,
    midpointY: (first.y + second.y) / 2
  };
}

function beginTouchPinch() {
  const geometry = touchGeometry();
  if (!geometry) return;

  if (activeCardDrag) cancelCardDrag();
  isDraggingPan = false;
  panPointerId = null;
  treeCanvas.classList.remove("panning");
  activePinch = {
    distance: geometry.distance,
    scale: zoomScale,
    stageX: (geometry.midpointX - panX) / zoomScale,
    stageY: (geometry.midpointY - panY) / zoomScale
  };

  for (const pointerId of activeTouchPoints.keys()) {
    if (!treeCanvas.hasPointerCapture(pointerId)) treeCanvas.setPointerCapture(pointerId);
  }
}

function updateTouchPinch() {
  const geometry = touchGeometry();
  if (!geometry || !activePinch) return;

  zoomScale = Math.min(2.5, Math.max(0.25, activePinch.scale * geometry.distance / activePinch.distance));
  panX = geometry.midpointX - activePinch.stageX * zoomScale;
  panY = geometry.midpointY - activePinch.stageY * zoomScale;
  renderStageTransform();
}

function resumeSingleTouchPan(pointerId, point) {
  activePinch = null;
  isDraggingPan = true;
  panPointerId = pointerId;
  panStartX = point.x;
  panStartY = point.y;
  panOriginX = panX;
  panOriginY = panY;
  treeCanvas.classList.add("panning");
  if (!treeCanvas.hasPointerCapture(pointerId)) treeCanvas.setPointerCapture(pointerId);
}

function endCanvasPointer(e) {
  if (e.pointerType === "touch" && activeTouchPoints.has(e.pointerId)) {
    activeTouchPoints.delete(e.pointerId);
    if (activeTouchPoints.size >= 2) {
      beginTouchPinch();
    } else if (activeTouchPoints.size === 1 && activePinch) {
      const [pointerId, point] = activeTouchPoints.entries().next().value;
      resumeSingleTouchPan(pointerId, point);
    } else {
      activePinch = null;
    }
  }
  endCanvasPan(e);
}

window.addEventListener("pointerup", endCanvasPointer);
window.addEventListener("pointercancel", endCanvasPointer);

function applyZoom(newScale, anchorClientX = null, anchorClientY = null) {
  const prevScale = zoomScale;
  const nextScale = Math.min(2.5, Math.max(0.25, Number(newScale.toFixed(3))));
  if (nextScale === prevScale) return;

  const canvasRect = treeCanvas.getBoundingClientRect();
  const cursorX = anchorClientX !== null ? (anchorClientX - canvasRect.left) : (canvasRect.width / 2);
  const cursorY = anchorClientY !== null ? (anchorClientY - canvasRect.top) : (canvasRect.height / 2);

  const stagePtX = (cursorX - panX) / prevScale;
  const stagePtY = (cursorY - panY) / prevScale;

  zoomScale = nextScale;
  panX = cursorX - stagePtX * zoomScale;
  panY = cursorY - stagePtY * zoomScale;
  renderStageTransform();
}

treeCanvas.addEventListener("wheel", (e) => {
  if (e.ctrlKey || e.metaKey) {
    e.preventDefault();
    const factor = Math.exp(-e.deltaY * 0.0045);
    applyZoom(zoomScale * factor, e.clientX, e.clientY);
  } else {
    e.preventDefault();
    panX -= e.deltaX;
    panY -= e.deltaY;
    renderStageTransform();
  }
}, { passive: false });

document.getElementById("zoom-in-btn").addEventListener("click", () => {
  applyZoom(zoomScale + 0.15);
});

document.getElementById("zoom-out-btn").addEventListener("click", () => {
  applyZoom(zoomScale - 0.15);
});

document.getElementById("zoom-home-btn").addEventListener("click", () => {
  centerStageAtScale(1, true);
});

document.getElementById("zoom-fit-btn").addEventListener("click", () => {
  const contentW = treeContent.scrollWidth || 1;
  const contentH = treeContent.scrollHeight || 1;
  const availW = Math.max(240, treeCanvas.clientWidth - 96);
  const availH = Math.max(240, treeCanvas.clientHeight - 160);
  const fitScale = Math.min(availW / contentW, availH / contentH, 1);
  centerStageAtScale(fitScale);
});

function updateEditModeButton() {
  editModeBtn.textContent = isEditingMode ? "Done" : "Edit";
  editModeBtn.classList.toggle("active", isEditingMode);
}

editModeBtn.addEventListener("click", () => {
  isEditingMode = !isEditingMode;
  closeAllMenus();
  updateEditModeButton();
  renderTree();
});

document.getElementById("clear-storage-btn").addEventListener("click", () => {
  if (!confirm("Clear the saved family tree from this browser and restore the default tree?")) return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (err) {
    console.error("Failed to clear saved tree:", err);
    alert("Could not clear saved browser data.");
    return;
  }
  treeData = cloneDefault();
  isEditingMode = false;
  closeAllMenus();
  updateEditModeButton();
  hasInitialCentered = false;
  renderTree();
});

function saveTree() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(treeData));
  } catch (err) {
    console.error("Failed to save tree:", err);
  }
}

function findNode(node, id) {
  if (!node) return null;
  if (node.id === id) return node;
  for (const child of node.children || []) {
    const match = findNode(child, id);
    if (match) return match;
  }
  return null;
}

function getCardPerson(card) {
  const node = findNode(treeData, card.dataset.nodeId);
  if (!node) return null;
  if (!card.dataset.partnerId) return node;
  return (node.partners || []).find((partner) => partner.id === card.dataset.partnerId) || null;
}

function scheduleDragLayout() {
  if (dragLayoutPending) return;
  dragLayoutPending = true;
  requestAnimationFrame(() => {
    dragLayoutPending = false;
    layoutAndRender();
  });
}

function startCardDrag(e) {
  if (isEditingMode || isPanMode || isSpaceHeldPan || e.button !== 0 || !e.isPrimary) return;
  const person = getCardPerson(e.currentTarget);
  if (!person) return;

  const offsetX = Number.isFinite(person.horizontalOffset) ? person.horizontalOffset : 0;
  activeCardDrag = {
    card: e.currentTarget,
    slot: e.currentTarget.closest(".card-slot"),
    person,
    pointerId: e.pointerId,
    startX: e.clientX,
    startOffset: offsetX,
    moved: false,
    nextOffset: offsetX
  };
  e.currentTarget.setPointerCapture(e.pointerId);
  e.preventDefault();
}

function moveCardDrag(e) {
  if (!activeCardDrag || e.pointerId !== activeCardDrag.pointerId) return;
  const deltaScreenX = e.clientX - activeCardDrag.startX;
  const deltaX = deltaScreenX / zoomScale;
  activeCardDrag.moved = Math.abs(deltaScreenX) >= 4;
  activeCardDrag.nextOffset = activeCardDrag.startOffset + deltaX;
  activeCardDrag.slot.style.setProperty(
    "--horizontal-offset",
    `${activeCardDrag.moved ? activeCardDrag.nextOffset : activeCardDrag.startOffset}px`
  );
  if (activeCardDrag.moved) {
    activeCardDrag.card.classList.add("dragging");
    activeCardDrag.slot.classList.add("dragging");
    scheduleDragLayout();
  }
  e.preventDefault();
}

function endCardDrag(e) {
  if (!activeCardDrag || e.pointerId !== activeCardDrag.pointerId) return;
  const drag = activeCardDrag;
  activeCardDrag = null;
  drag.card.classList.remove("dragging");
  drag.slot.classList.remove("dragging");

  if (drag.moved) {
    drag.person.horizontalOffset = drag.nextOffset;
    saveTree();
  } else {
    drag.slot.style.setProperty("--horizontal-offset", `${drag.startOffset}px`);
  }
  layoutAndRender();
}

function cancelCardDrag() {
  if (!activeCardDrag) return;
  const drag = activeCardDrag;
  activeCardDrag = null;
  drag.card.classList.remove("dragging");
  drag.slot.classList.remove("dragging");
  drag.slot.style.setProperty("--horizontal-offset", `${drag.startOffset}px`);
  if (drag.card.hasPointerCapture(drag.pointerId)) {
    drag.card.releasePointerCapture(drag.pointerId);
  }
  layoutAndRender();
}

window.addEventListener("pointermove", moveCardDrag);
window.addEventListener("pointerup", endCardDrag);
window.addEventListener("pointercancel", endCardDrag);

function findParentOfNode(current, targetId, parent = null) {
  if (!current) return null;
  if (current.id === targetId) return parent;
  for (const child of current.children || []) {
    const found = findParentOfNode(child, targetId, current);
    if (found) return found;
  }
  return null;
}

function removeChildNode(parent, childId) {
  if (!parent || !Array.isArray(parent.children)) return false;
  const idx = parent.children.findIndex((c) => c.id === childId);
  if (idx !== -1) {
    parent.children.splice(idx, 1);
    return true;
  }
  for (const child of parent.children) {
    if (removeChildNode(child, childId)) return true;
  }
  return false;
}

function handleDelete({ nodeId, partnerId = null, name }) {
  closeAllMenus();
  if (partnerId) {
    if (!confirm(`Remove spouse "${name}"?`)) return;
    const node = findNode(treeData, nodeId);
    if (node && Array.isArray(node.partners)) {
      node.partners = node.partners.filter((p) => p.id !== partnerId);
      (node.children || []).forEach((ch) => {
        if (ch.parentSpouseId === partnerId) {
          ch.parentSpouseId = null;
        }
      });
      if (node.collapsedGroups) {
        delete node.collapsedGroups[partnerId];
      }
      saveTree();
      renderTree();
    }
    return;
  }

  if (treeData.id === nodeId) {
    if (!confirm(`Remove root person "${name}" and any children under them?`)) return;
    if (treeData.children && treeData.children.length > 0) {
      const nextRoot = treeData.children[0];
      nextRoot.children = [...(nextRoot.children || []), ...treeData.children.slice(1)];
      treeData = nextRoot;
    } else {
      treeData = cloneDefault();
    }
    saveTree();
    renderTree();
    return;
  }

  if (!confirm(`Remove "${name}" and any descendants below them?`)) return;
  if (removeChildNode(treeData, nodeId)) {
    saveTree();
    renderTree();
  }
}

function groupKey(spouseId) {
  return spouseId || "__solo__";
}

function toggleGroupCollapse(nodeId, spouseId) {
  closeAllMenus();
  const node = findNode(treeData, nodeId);
  if (!node) return;
  node.collapsedGroups = node.collapsedGroups || {};
  const k = groupKey(spouseId);
  node.collapsedGroups[k] = !node.collapsedGroups[k];
  saveTree();
  renderTree();
}

function closeAllMenus() {
  document.querySelectorAll(".add-menu.open").forEach((m) => m.classList.remove("open"));
  document.querySelectorAll(".card-slot.menu-open").forEach((slot) => slot.classList.remove("menu-open"));
}

document.addEventListener("click", (e) => {
  if (!e.target.closest(".outside-plus-btn") && !e.target.closest(".add-menu")) {
    closeAllMenus();
  }
});

function populateSpouseOptions(selectEl, parentNode, selectedSpouseId = null) {
  selectEl.innerHTML = "";
  const soloOpt = document.createElement("option");
  soloOpt.value = "";
  soloOpt.textContent = "None (Solo / Unassigned)";
  selectEl.appendChild(soloOpt);

  (parentNode.partners || []).forEach((sp) => {
    const opt = document.createElement("option");
    opt.value = sp.id;
    const labelStatus = sp.status === "ex" ? "Ex" : "Current";
    opt.textContent = `${sp.name} (${labelStatus})`;
    selectEl.appendChild(opt);
  });

  selectEl.value = selectedSpouseId || "";
}

function openAddModal(mode, targetId) {
  closeAllMenus();
  const target = findNode(treeData, targetId);
  if (!target) return;

  pendingAdd = { mode, targetId };
  addForm.reset();

  if (mode === "partner") {
    addModalTitle.textContent = "Add Spouse";
    partnerTypeField.style.display = "block";
    childSpouseField.style.display = "none";
  } else if (mode === "child") {
    addModalTitle.textContent = "Add Child";
    partnerTypeField.style.display = "none";
    childSpouseField.style.display = "block";
    const defaultSpouse = (target.partners || []).find((p) => p.status !== "ex") || (target.partners || [])[0] || null;
    populateSpouseOptions(childSpouseSelect, target, defaultSpouse ? defaultSpouse.id : "");
  } else {
    addModalTitle.textContent = "Add Parent";
    partnerTypeField.style.display = "none";
    childSpouseField.style.display = "none";
  }

  addModal.classList.add("open");
  addNameInput.focus();
}

function closeAddModal() {
  addModal.classList.remove("open");
  pendingAdd = null;
}

document.getElementById("cancel-add").addEventListener("click", closeAddModal);

addForm.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!pendingAdd) return;
  const name = addNameInput.value.trim();
  if (!name) return;

  const target = findNode(treeData, pendingAdd.targetId);
  if (!target) return;

  const id = "id-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);

  if (pendingAdd.mode === "parent") {
    target.parentSpouseId = null;
    treeData = {
      id,
      name,
      collapsedGroups: {},
      partners: [],
      children: [target]
    };
  } else if (pendingAdd.mode === "partner") {
    target.partners = target.partners || [];
    target.partners.push({
      id,
      name,
      status: partnerTypeSelect.value
    });
  } else {
    const chosenSpouseId = childSpouseSelect.value || null;
    target.children = target.children || [];
    target.collapsedGroups = target.collapsedGroups || {};
    target.collapsedGroups[groupKey(chosenSpouseId)] = false;
    target.children.push({
      id,
      name,
      parentSpouseId: chosenSpouseId,
      collapsedGroups: {},
      partners: [],
      children: []
    });
  }

  saveTree();
  closeAddModal();
  renderTree();
});

function openEditModal(info, currentName) {
  closeAllMenus();
  pendingEdit = info;
  editNameInput.value = currentName;

  if (info.kind === "partner") {
    editPartnerTypeField.style.display = "block";
    editChildSpouseField.style.display = "none";
    const ownerNode = findNode(treeData, info.nodeId);
    const partner = (ownerNode && ownerNode.partners || []).find((p) => p.id === info.partnerId);
    editPartnerTypeSelect.value = partner && partner.status === "ex" ? "ex" : "current";
  } else if (info.kind === "node") {
    editPartnerTypeField.style.display = "none";
    const parentNode = findParentOfNode(treeData, info.nodeId);
    const childNode = findNode(treeData, info.nodeId);
    if (parentNode && childNode) {
      editChildSpouseField.style.display = "block";
      populateSpouseOptions(editChildSpouseSelect, parentNode, childNode.parentSpouseId || "");
    } else {
      editChildSpouseField.style.display = "none";
    }
  } else {
    editPartnerTypeField.style.display = "none";
    editChildSpouseField.style.display = "none";
  }

  editModal.classList.add("open");
  editNameInput.focus();
  editNameInput.select();
}

function closeEditModal() {
  editModal.classList.remove("open");
  pendingEdit = null;
}

document.getElementById("cancel-edit").addEventListener("click", closeEditModal);

editForm.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!pendingEdit) return;
  const name = editNameInput.value.trim();
  if (!name) return;

  const node = findNode(treeData, pendingEdit.nodeId);
  if (!node) return;

  if (pendingEdit.kind === "node") {
    node.name = name;
    const parentNode = findParentOfNode(treeData, pendingEdit.nodeId);
    if (parentNode) {
      const newSpouseId = editChildSpouseSelect.value || null;
      node.parentSpouseId = newSpouseId;
      parentNode.collapsedGroups = parentNode.collapsedGroups || {};
      parentNode.collapsedGroups[groupKey(newSpouseId)] = false;
    }
  } else if (pendingEdit.kind === "partner") {
    const partner = (node.partners || []).find((p) => p.id === pendingEdit.partnerId);
    if (partner) {
      partner.name = name;
      partner.status = editPartnerTypeSelect.value;
    }
  }

  saveTree();
  closeEditModal();
  renderTree();
});

function buildCardSlot({
  name,
  role = "related",
  isPrimary = false,
  showPlus = false,
  nodeId,
  partnerId = null,
  horizontalOffset = 0,
  showParentOption = false
}) {
  const slot = document.createElement("div");
  slot.className = "card-slot";
  const safeHorizontalOffset = Number.isFinite(horizontalOffset) ? horizontalOffset : 0;
  slot.style.setProperty("--horizontal-offset", `${safeHorizontalOffset}px`);

  const card = document.createElement("div");
  card.className = `person-card ${role}${isPrimary ? " primary-card" : ""}`;
  card.dataset.nodeId = nodeId;
  if (!isEditingMode) {
    card.classList.add("movable");
    card.addEventListener("pointerdown", startCardDrag);
    card.title = "Drag horizontally to reposition";
  }
  if (partnerId) card.dataset.partnerId = partnerId;

  const editTarget = partnerId ? { kind: "partner", nodeId, partnerId } : { kind: "node", nodeId };

  const nameEl = document.createElement("div");
  nameEl.className = `person-name${isEditingMode ? " editable-name" : ""}`;
  nameEl.textContent = name;
  if (isEditingMode) {
    nameEl.title = "Click to edit name";
    nameEl.addEventListener("click", (e) => {
      e.stopPropagation();
      openEditModal(editTarget, name);
    });
  }
  card.appendChild(nameEl);

  slot.appendChild(card);

  if (isEditingMode) {
    const actions = document.createElement("div");
    actions.className = "outside-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "outside-btn";
    editBtn.title = "Edit";
    editBtn.textContent = "✎";
    editBtn.addEventListener("click", () => {
      openEditModal(editTarget, name);
    });
    actions.appendChild(editBtn);

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "outside-btn outside-del-btn";
    delBtn.title = "Delete";
    delBtn.textContent = "×";
    delBtn.addEventListener("click", () => handleDelete({ nodeId, partnerId, name }));
    actions.appendChild(delBtn);

    if (showPlus) {
      const plusBtn = document.createElement("button");
      plusBtn.type = "button";
      plusBtn.className = "outside-btn outside-plus-btn";
      plusBtn.title = "Add spouse or child";
      plusBtn.textContent = "+";

      const menu = document.createElement("div");
      menu.className = "add-menu";

      if (showParentOption) {
        const parentOption = document.createElement("button");
        parentOption.type = "button";
        parentOption.textContent = "+ Parent";
        parentOption.addEventListener("click", () => openAddModal("parent", nodeId));
        menu.appendChild(parentOption);
      }

      const partnerOption = document.createElement("button");
      partnerOption.type = "button";
      partnerOption.textContent = "+ Spouse";
      partnerOption.addEventListener("click", () => openAddModal("partner", nodeId));

      const childOption = document.createElement("button");
      childOption.type = "button";
      childOption.textContent = "+ Child";
      childOption.addEventListener("click", () => openAddModal("child", nodeId));

      menu.appendChild(partnerOption);
      menu.appendChild(childOption);

      plusBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const willOpen = !menu.classList.contains("open");
        closeAllMenus();
        if (willOpen) {
          menu.classList.add("open");
          slot.classList.add("menu-open");
        }
      });

      actions.appendChild(plusBtn);
      actions.appendChild(menu);
    }

    slot.appendChild(actions);
  }

  return slot;
}

function getOrderedChildGroups(node) {
  const children = Array.isArray(node.children) ? node.children : [];
  if (children.length === 0) return [];

  const validPartnerIds = new Set((node.partners || []).map((p) => p.id));
  const groupsMap = new Map();

  children.forEach((child) => {
    const spId = child.parentSpouseId && validPartnerIds.has(child.parentSpouseId)
      ? child.parentSpouseId
      : null;
    const key = groupKey(spId);
    if (!groupsMap.has(key)) {
      groupsMap.set(key, { spouseId: spId, key, children: [] });
    }
    groupsMap.get(key).children.push(child);
  });

  const ordered = [];
  (node.partners || []).forEach((sp) => {
    const k = groupKey(sp.id);
    if (groupsMap.has(k)) {
      ordered.push(groupsMap.get(k));
      groupsMap.delete(k);
    }
  });
  if (groupsMap.has("__solo__")) {
    ordered.push(groupsMap.get("__solo__"));
  }
  groupsMap.forEach((g) => ordered.push(g));

  return ordered;
}

function renderNode(node) {
  const block = document.createElement("div");
  block.className = "node-block";
  block.dataset.nodeId = node.id;

  const coupleRow = document.createElement("div");
  coupleRow.className = "couple-row";

  const allPartners = Array.isArray(node.partners) ? node.partners : [];
  const exPartners = allPartners.filter((p) => p.status === "ex");
  const currentPartners = allPartners.filter((p) => p.status !== "ex");

  if (exPartners.length > 0) {
    const exRow = document.createElement("div");
    exRow.className = "partners-row";
    exPartners.forEach((partner) => {
      exRow.appendChild(
        buildCardSlot({
          name: partner.name,
          role: "spouse",
          isPrimary: false,
          showPlus: false,
          nodeId: node.id,
          partnerId: partner.id,
          horizontalOffset: partner.horizontalOffset
        })
      );
    });
    coupleRow.appendChild(exRow);
  }

  coupleRow.appendChild(
    buildCardSlot({
      name: node.name,
      role: "related",
      isPrimary: true,
      showPlus: true,
      nodeId: node.id,
      horizontalOffset: node.horizontalOffset,
      showParentOption: node.id === treeData.id
    })
  );

  if (currentPartners.length > 0) {
    const currentRow = document.createElement("div");
    currentRow.className = "partners-row";
    currentPartners.forEach((partner) => {
      currentRow.appendChild(
        buildCardSlot({
          name: partner.name,
          role: "spouse",
          isPrimary: false,
          showPlus: false,
          nodeId: node.id,
          partnerId: partner.id,
          horizontalOffset: partner.horizontalOffset
        })
      );
    });
    coupleRow.appendChild(currentRow);
  }

  block.appendChild(coupleRow);

  const childGroups = getOrderedChildGroups(node);
  if (childGroups.length > 0) {
    const band = document.createElement("div");
    band.className = "children-row-band";
    band.dataset.parentNodeId = node.id;

    childGroups.forEach((grp) => {
      const isCollapsed = Boolean((node.collapsedGroups || {})[grp.key]);
      if (!isCollapsed) {
        const subgroup = document.createElement("div");
        subgroup.className = "child-subgroup";
        subgroup.dataset.groupKey = grp.key;
        grp.children.forEach((child) => {
          subgroup.appendChild(renderNode(child));
        });
        band.appendChild(subgroup);
      }
    });

    if (band.children.length > 0) {
      block.appendChild(band);
    }
  }

  return block;
}

function getOwnCoupleCard(block, nodeId) {
  if (!block) return null;
  const coupleRow = block.querySelector(":scope > .couple-row");
  if (!coupleRow) return null;
  return coupleRow.querySelector(`.primary-card[data-node-id="${nodeId}"]`);
}

function getOwnSpouseCard(block, partnerId) {
  if (!block) return null;
  const coupleRow = block.querySelector(":scope > .couple-row");
  if (!coupleRow) return null;
  return coupleRow.querySelector(`.person-card.spouse[data-partner-id="${partnerId}"]`);
}

function getChildCardInBand(band, childId) {
  if (!band) return null;
  const childBlock = band.querySelector(`.node-block[data-node-id="${childId}"]`);
  return getOwnCoupleCard(childBlock, childId);
}

function renderCollapseButtons(node) {
  if (!node) return;
  const childGroups = getOrderedChildGroups(node);
  const block = treeContent.querySelector(`.node-block[data-node-id="${node.id}"]`);
  const parentCard = getOwnCoupleCard(block, node.id);
  const lineColor = getComputedStyle(document.documentElement).getPropertyValue("--line").trim() || "#64748b";

  if (parentCard && childGroups.length > 0) {
    const stageRect = zoomStage.getBoundingClientRect();
    const scale = zoomScale || 1;
    const pRect = parentCard.getBoundingClientRect();
    const pCenterX = (pRect.left - stageRect.left + pRect.width / 2) / scale;
    const pMidY = (pRect.top - stageRect.top + pRect.height / 2) / scale;

    childGroups.forEach((grp) => {
      const isCollapsed = Boolean((node.collapsedGroups || {})[grp.key]);
      let btnX = pCenterX;
      let btnY = (pRect.bottom - stageRect.top) / scale;

      if (grp.spouseId) {
        const spCard = getOwnSpouseCard(block, grp.spouseId);
        if (spCard) {
          const sRect = spCard.getBoundingClientRect();
          const isEx = (node.partners || []).some((p) => p.id === grp.spouseId && p.status === "ex");
          const startX = isEx ? (pRect.left - stageRect.left) / scale : (pRect.right - stageRect.left) / scale;
          const endX = isEx ? (sRect.right - stageRect.left) / scale : (sRect.left - stageRect.left) / scale;
          btnX = (startX + endX) / 2;
          btnY = pMidY;
        }
      }

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "branch-toggle-btn";
      btn.title = isCollapsed ? "Expand children" : "Collapse children";
      btn.textContent = isCollapsed ? "+" : "-";
      btn.style.left = `${btnX}px`;
      btn.style.top = `${btnY}px`;
      btn.style.transform = "translate(-50%, -50%)";
      btn.style.borderColor = lineColor;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleGroupCollapse(node.id, grp.spouseId);
      });
      zoomStage.appendChild(btn);
    });
  }

  (node.children || []).forEach((child) => renderCollapseButtons(child));
}

function drawConnectors(node) {
  if (!node) return;

  const stageRect = zoomStage.getBoundingClientRect();
  const scale = zoomScale || 1;
  const block = treeContent.querySelector(`.node-block[data-node-id="${node.id}"]`);
  const parentCard = getOwnCoupleCard(block, node.id);
  const lineColor = getComputedStyle(document.documentElement).getPropertyValue("--line").trim() || "#64748b";

  const spouseMidpoints = new Map();

  if (parentCard && Array.isArray(node.partners) && node.partners.length > 0) {
    const pRect = parentCard.getBoundingClientRect();
    const midY = (pRect.top - stageRect.top + pRect.height / 2) / scale;

    node.partners.forEach((partner) => {
      const spCard = getOwnSpouseCard(block, partner.id);
      if (!spCard) return;
      const sRect = spCard.getBoundingClientRect();
      const isEx = partner.status === "ex";

      const startX = isEx ? (pRect.left - stageRect.left) / scale : (pRect.right - stageRect.left) / scale;
      const endX = isEx ? (sRect.right - stageRect.left) / scale : (sRect.left - stageRect.left) / scale;

      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("x1", startX);
      line.setAttribute("y1", midY);
      line.setAttribute("x2", endX);
      line.setAttribute("y2", midY);
      line.setAttribute("stroke", lineColor);
      line.setAttribute("stroke-width", "2.5");
      if (isEx) {
        line.setAttribute("stroke-dasharray", "3 4");
      }
      connectorsSvg.appendChild(line);

      spouseMidpoints.set(partner.id, {
        x: (startX + endX) / 2,
        y: midY
      });
    });
  }

  const childGroups = getOrderedChildGroups(node);
  const band = block ? block.querySelector(":scope > .children-row-band") : null;
  if (childGroups.length > 0 && parentCard && band) {
    const pRect = parentCard.getBoundingClientRect();
    const soloOrigin = {
      x: (pRect.left - stageRect.left + pRect.width / 2) / scale,
      y: (pRect.bottom - stageRect.top) / scale
    };

    childGroups.forEach((grp, idx) => {
      const isCollapsed = Boolean((node.collapsedGroups || {})[grp.key]);
      if (isCollapsed) return;

      const origin = grp.spouseId && spouseMidpoints.has(grp.spouseId)
        ? spouseMidpoints.get(grp.spouseId)
        : soloOrigin;

      const childTargets = [];
      grp.children.forEach((child) => {
        const childCard = getChildCardInBand(band, child.id);
        if (childCard) {
          const r = childCard.getBoundingClientRect();
          childTargets.push({
            x: (r.left - stageRect.left + r.width / 2) / scale,
            topY: (r.top - stageRect.top) / scale
          });
        }
      });

      if (childTargets.length === 0) return;

      const minChildTopY = Math.min(...childTargets.map((t) => t.topY));
      const maxBusY = minChildTopY - 12;
      const desiredBusY = origin.y + Math.max(20, (minChildTopY - origin.y) * 0.5) + idx * 7;
      const busY = Math.max(origin.y + 8, Math.min(maxBusY, desiredBusY));

      const stem = document.createElementNS("http://www.w3.org/2000/svg", "line");
      stem.setAttribute("x1", origin.x);
      stem.setAttribute("y1", origin.y);
      stem.setAttribute("x2", origin.x);
      stem.setAttribute("y2", busY);
      stem.setAttribute("stroke", lineColor);
      stem.setAttribute("stroke-width", "2");
      connectorsSvg.appendChild(stem);

      const xs = [origin.x, ...childTargets.map((t) => t.x)];
      const bus = document.createElementNS("http://www.w3.org/2000/svg", "line");
      bus.setAttribute("x1", Math.min(...xs));
      bus.setAttribute("y1", busY);
      bus.setAttribute("x2", Math.max(...xs));
      bus.setAttribute("y2", busY);
      bus.setAttribute("stroke", lineColor);
      bus.setAttribute("stroke-width", "2");
      connectorsSvg.appendChild(bus);

      childTargets.forEach((target) => {
        const drop = document.createElementNS("http://www.w3.org/2000/svg", "line");
        drop.setAttribute("x1", target.x);
        drop.setAttribute("y1", busY);
        drop.setAttribute("x2", target.x);
        drop.setAttribute("y2", target.topY - 7);
        drop.setAttribute("stroke", lineColor);
        drop.setAttribute("stroke-width", "2");
        connectorsSvg.appendChild(drop);

        const arrow = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
        const tipY = target.topY - 1;
        const baseY = tipY - 7;
        arrow.setAttribute("points", `${target.x - 5},${baseY} ${target.x + 5},${baseY} ${target.x},${tipY}`);
        arrow.setAttribute("fill", lineColor);
        connectorsSvg.appendChild(arrow);
      });
    });
  }

  (node.children || []).forEach((child) => drawConnectors(child));
}

function updateConnectors() {
  connectorsSvg.innerHTML = "";
  const width = Math.max(treeContent.scrollWidth + 96, 600);
  const height = Math.max(treeContent.scrollHeight + 96, 400);
  connectorsSvg.setAttribute("width", width);
  connectorsSvg.setAttribute("height", height);
  connectorsSvg.style.width = `${width}px`;
  connectorsSvg.style.height = `${height}px`;
  drawConnectors(treeData);
}

function layoutAndRender() {
  zoomStage.querySelectorAll(".branch-toggle-btn").forEach((b) => b.remove());
  renderCollapseButtons(treeData);
  updateConnectors();
  if (!hasInitialCentered) {
    hasInitialCentered = true;
    centerStageAtScale(1, true);
  } else {
    renderStageTransform();
  }
}

function renderTree() {
  treeContent.innerHTML = "";
  treeContent.appendChild(renderNode(treeData));
  requestAnimationFrame(layoutAndRender);
}

window.addEventListener("resize", () => {
  requestAnimationFrame(layoutAndRender);
});

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

document.getElementById("export-btn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(treeData, null, 2)], { type: "application/json" });
  downloadBlob(blob, "family-flowchart.json");
});

async function exportTreeAsPng() {
  let imageUrl;
  try {
    const stageRect = zoomStage.getBoundingClientRect();
    const scale = zoomScale || 1;
    const textRange = document.createRange();
    const cardData = Array.from(treeContent.querySelectorAll(".person-card"), (card) => {
      const rect = card.getBoundingClientRect();
      const nameElement = card.querySelector(".person-name");
      const nameText = nameElement.firstChild;
      const cardStyle = getComputedStyle(card);
      const nameStyle = getComputedStyle(nameElement);
      const lines = [];
      let line = "";
      let lineTop = null;
      let textOffset = 0;

      if (nameText) {
        for (const character of nameText.textContent) {
          textRange.setStart(nameText, textOffset);
          textRange.setEnd(nameText, textOffset + character.length);
          const characterRect = textRange.getBoundingClientRect();
          const nextLineTop = Math.round(characterRect.top);
          if (lineTop !== null && nextLineTop !== lineTop && characterRect.height > 0) {
            lines.push(line.trim());
            line = "";
          }
          lineTop = nextLineTop;
          line += character;
          textOffset += character.length;
        }
      }
      if (line) lines.push(line.trim());

      return {
        left: (rect.left - stageRect.left) / scale,
        top: (rect.top - stageRect.top) / scale,
        right: (rect.right - stageRect.left) / scale,
        bottom: (rect.bottom - stageRect.top) / scale,
        width: rect.width / scale,
        height: rect.height / scale,
        background: cardStyle.backgroundColor,
        borderColor: cardStyle.borderTopColor,
        borderWidth: parseFloat(cardStyle.borderTopWidth),
        borderRadius: parseFloat(cardStyle.borderTopLeftRadius),
        paddingTop: parseFloat(cardStyle.paddingTop),
        color: nameStyle.color,
        fontFamily: nameStyle.fontFamily,
        fontSize: parseFloat(nameStyle.fontSize),
        fontWeight: nameStyle.fontWeight,
        lineHeight: parseFloat(nameStyle.lineHeight),
        lines: lines.length ? lines : [nameElement.textContent]
      };
    });
    const connectorBounds = Array.from(connectorsSvg.children, (element) => element.getBBox());
    const minX = Math.min(...cardData.map((card) => card.left), ...connectorBounds.map((rect) => rect.x));
    const minY = Math.min(...cardData.map((card) => card.top), ...connectorBounds.map((rect) => rect.y));
    const maxX = Math.max(...cardData.map((card) => card.right), ...connectorBounds.map((rect) => rect.x + rect.width));
    const maxY = Math.max(...cardData.map((card) => card.bottom), ...connectorBounds.map((rect) => rect.y + rect.height));
    const padding = 12;
    const width = Math.ceil(maxX - minX + padding * 2);
    const height = Math.ceil(maxY - minY + padding * 2);
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2, 8192 / width, 8192 / height);

    const svgNamespace = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNamespace, "svg");
    svg.setAttribute("width", String(width));
    svg.setAttribute("height", String(height));
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

    const background = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
    const backgroundRect = document.createElementNS(svgNamespace, "rect");
    backgroundRect.setAttribute("width", String(width));
    backgroundRect.setAttribute("height", String(height));
    backgroundRect.setAttribute("fill", background);
    svg.appendChild(backgroundRect);

    const chartGroup = document.createElementNS(svgNamespace, "g");
    chartGroup.setAttribute("transform", `translate(${padding - minX} ${padding - minY})`);
    Array.from(connectorsSvg.children).forEach((element) => {
      chartGroup.appendChild(element.cloneNode(true));
    });

    cardData.forEach((card) => {
      const rect = document.createElementNS(svgNamespace, "rect");
      rect.setAttribute("x", String(card.left));
      rect.setAttribute("y", String(card.top));
      rect.setAttribute("width", String(card.width));
      rect.setAttribute("height", String(card.height));
      rect.setAttribute("rx", String(card.borderRadius));
      rect.setAttribute("fill", card.background);
      rect.setAttribute("stroke", card.borderColor);
      rect.setAttribute("stroke-width", String(card.borderWidth));
      chartGroup.appendChild(rect);

      const text = document.createElementNS(svgNamespace, "text");
      text.setAttribute("x", String(card.left + card.width / 2));
      text.setAttribute("fill", card.color);
      text.setAttribute("font-family", card.fontFamily);
      text.setAttribute("font-size", String(card.fontSize));
      text.setAttribute("font-weight", card.fontWeight);
      text.setAttribute("text-anchor", "middle");
      const lineHeight = card.lineHeight || card.fontSize * 1.3;
      const baselineOffset = (lineHeight - card.fontSize) / 2 + card.fontSize * 0.8;
      card.lines.forEach((line, index) => {
        const tspan = document.createElementNS(svgNamespace, "tspan");
        tspan.setAttribute("x", String(card.left + card.width / 2));
        tspan.setAttribute("y", String(card.top + card.paddingTop + baselineOffset + lineHeight * index));
        tspan.textContent = line;
        text.appendChild(tspan);
      });
      chartGroup.appendChild(text);
    });
    svg.appendChild(chartGroup);

    const svgBlob = new Blob([new XMLSerializer().serializeToString(svg)], {
      type: "image/svg+xml;charset=utf-8"
    });
    imageUrl = URL.createObjectURL(svgBlob);

    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("The chart image could not be rendered."));
      image.src = imageUrl;
    });

    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(width * pixelRatio);
    canvas.height = Math.ceil(height * pixelRatio);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("A canvas context could not be created.");
    context.scale(pixelRatio, pixelRatio);
    context.drawImage(image, 0, 0, width, height);

    const pngBlob = await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("The PNG image could not be created."));
      }, "image/png");
    });
    downloadBlob(pngBlob, "family-flowchart.png");
  } catch (err) {
    console.error("Failed to export chart as PNG:", err);
    alert("Could not export the flowchart as PNG. See the browser console for details.");
  } finally {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
  }
}

document.getElementById("export-png-btn").addEventListener("click", exportTreeAsPng);

document.getElementById("import-input").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (parsed && parsed.name) {
        treeData = parsed;
        saveTree();
        renderTree();
      }
    } catch {
      alert("Invalid JSON file.");
    }
  };
  reader.readAsText(file);
});

document.getElementById("reset-btn").addEventListener("click", () => {
  if (confirm("Reset the flowchart back to default?")) {
    treeData = cloneDefault();
    saveTree();
    renderTree();
  }
});

updateEditModeButton();
renderTree();
