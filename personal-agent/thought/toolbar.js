/**
 * Train of Thought: the drawing toolbar, our own, in place of Excalidraw's
 * top bar (hidden in ui.css). Same tools, same order, same icons (taken
 * from Excalidraw 0.17.6, MIT); it drives the editor through its API and
 * follows the active tool however it changes. A grip at its left end moves
 * it anywhere over the canvas; the place is kept on this device.
 */
(() => {
const ICONS = {"lock": "<svg aria-hidden=\"true\" focusable=\"false\" role=\"img\" viewBox=\"0 0 20 20\" class=\"\" fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><g><path d=\"M13.542 8.542H6.458a2.5 2.5 0 0 0-2.5 2.5v3.75a2.5 2.5 0 0 0 2.5 2.5h7.084a2.5 2.5 0 0 0 2.5-2.5v-3.75a2.5 2.5 0 0 0-2.5-2.5Z\" stroke=\"currentColor\" stroke-width=\"1.25\"></path><path d=\"M10 13.958a1.042 1.042 0 1 0 0-2.083 1.042 1.042 0 0 0 0 2.083Z\" stroke=\"currentColor\" stroke-width=\"1.25\"></path><mask id=\"UnlockedIcon\" maskUnits=\"userSpaceOnUse\" x=\"6\" y=\"1\" width=\"9\" height=\"9\" style=\"mask-type: alpha;\"><path stroke=\"none\" d=\"M6.399 9.561V5.175c0-.93.401-1.823 1.116-2.48a3.981 3.981 0 0 1 2.693-1.028c1.01 0 1.98.37 2.694 1.027.715.658 1.116 1.55 1.116 2.481\" fill=\"#fff\"></path></mask><g mask=\"url(#UnlockedIcon)\"><path stroke=\"none\" d=\"M5.149 9.561v1.25h2.5v-1.25h-2.5Zm5.06-7.894V.417v1.25Zm2.559 3.508v1.25h2.5v-1.25h-2.5ZM7.648 8.51V5.175h-2.5V8.51h2.5Zm0-3.334c0-.564.243-1.128.713-1.561L6.668 1.775c-.959.883-1.52 2.104-1.52 3.4h2.5Zm.713-1.561a2.732 2.732 0 0 1 1.847-.697v-2.5c-1.31 0-2.585.478-3.54 1.358L8.36 3.614Zm1.847-.697c.71 0 1.374.26 1.847.697l1.694-1.839a5.231 5.231 0 0 0-3.54-1.358v2.5Zm1.847.697c.47.433.713.997.713 1.561h2.5c0-1.296-.56-2.517-1.52-3.4l-1.693 1.839Z\" fill=\"currentColor\"></path></g></g></svg>", "hand": "<svg aria-hidden=\"true\" focusable=\"false\" role=\"img\" viewBox=\"0 0 24 24\" class=\"\" fill=\"none\" stroke-width=\"2\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><g stroke-width=\"1.25\"><path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\"></path><path d=\"M8 13v-7.5a1.5 1.5 0 0 1 3 0v6.5\"></path><path d=\"M11 5.5v-2a1.5 1.5 0 1 1 3 0v8.5\"></path><path d=\"M14 5.5a1.5 1.5 0 0 1 3 0v6.5\"></path><path d=\"M17 7.5a1.5 1.5 0 0 1 3 0v8.5a6 6 0 0 1 -6 6h-2h.208a6 6 0 0 1 -5.012 -2.7a69.74 69.74 0 0 1 -.196 -.3c-.312 -.479 -1.407 -2.388 -3.286 -5.728a1.5 1.5 0 0 1 .536 -2.022a1.867 1.867 0 0 1 2.28 .28l1.47 1.47\"></path></g></svg>", "selection": "<svg aria-hidden=\"true\" focusable=\"false\" role=\"img\" viewBox=\"0 0 22 22\" class=\"\" fill=\"none\" stroke-width=\"1.25\"><g stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\"></path><path d=\"M6 6l4.153 11.793a0.365 .365 0 0 0 .331 .207a0.366 .366 0 0 0 .332 -.207l2.184 -4.793l4.787 -1.994a0.355 .355 0 0 0 .213 -.323a0.355 .355 0 0 0 -.213 -.323l-11.787 -4.36z\"></path><path d=\"M13.5 13.5l4.5 4.5\"></path></g></svg>", "rectangle": "<svg aria-hidden=\"true\" focusable=\"false\" role=\"img\" viewBox=\"0 0 24 24\" class=\"\" fill=\"none\" stroke-width=\"2\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><g stroke-width=\"1.5\"><path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\"></path><rect x=\"4\" y=\"4\" width=\"16\" height=\"16\" rx=\"2\"></rect></g></svg>", "diamond": "<svg aria-hidden=\"true\" focusable=\"false\" role=\"img\" viewBox=\"0 0 24 24\" class=\"\" fill=\"none\" stroke-width=\"2\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><g stroke-width=\"1.5\"><path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\"></path><path d=\"M10.5 20.4l-6.9 -6.9c-.781 -.781 -.781 -2.219 0 -3l6.9 -6.9c.781 -.781 2.219 -.781 3 0l6.9 6.9c.781 .781 .781 2.219 0 3l-6.9 6.9c-.781 .781 -2.219 .781 -3 0z\"></path></g></svg>", "ellipse": "<svg aria-hidden=\"true\" focusable=\"false\" role=\"img\" viewBox=\"0 0 24 24\" class=\"\" fill=\"none\" stroke-width=\"2\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><g stroke-width=\"1.5\"><path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\"></path><circle cx=\"12\" cy=\"12\" r=\"9\"></circle></g></svg>", "arrow": "<svg aria-hidden=\"true\" focusable=\"false\" role=\"img\" viewBox=\"0 0 24 24\" class=\"\" fill=\"none\" stroke-width=\"2\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><g stroke-width=\"1.5\"><path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\"></path><line x1=\"5\" y1=\"12\" x2=\"19\" y2=\"12\"></line><line x1=\"15\" y1=\"16\" x2=\"19\" y2=\"12\"></line><line x1=\"15\" y1=\"8\" x2=\"19\" y2=\"12\"></line></g></svg>", "line": "<svg aria-hidden=\"true\" focusable=\"false\" role=\"img\" viewBox=\"0 0 20 20\" class=\"\" fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4.167 10h11.666\" stroke-width=\"1.5\"></path></svg>", "freedraw": "<svg aria-hidden=\"true\" focusable=\"false\" role=\"img\" viewBox=\"0 0 20 20\" class=\"\" fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><g stroke-width=\"1.25\"><path clip-rule=\"evenodd\" d=\"m7.643 15.69 7.774-7.773a2.357 2.357 0 1 0-3.334-3.334L4.31 12.357a3.333 3.333 0 0 0-.977 2.357v1.953h1.953c.884 0 1.732-.352 2.357-.977Z\"></path><path d=\"m11.25 5.417 3.333 3.333\"></path></g></svg>", "text": "<svg aria-hidden=\"true\" focusable=\"false\" role=\"img\" viewBox=\"0 0 24 24\" class=\"\" fill=\"none\" stroke-width=\"2\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><g stroke-width=\"1.5\"><path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\"></path><line x1=\"4\" y1=\"20\" x2=\"7\" y2=\"20\"></line><line x1=\"14\" y1=\"20\" x2=\"21\" y2=\"20\"></line><line x1=\"6.9\" y1=\"15\" x2=\"13.8\" y2=\"15\"></line><line x1=\"10.2\" y1=\"6.3\" x2=\"16\" y2=\"20\"></line><polyline points=\"5 20 11 4 13 4 20 20\"></polyline></g></svg>", "image": "<svg aria-hidden=\"true\" focusable=\"false\" role=\"img\" viewBox=\"0 0 20 20\" class=\"\" fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><g stroke-width=\"1.25\"><path d=\"M12.5 6.667h.01\"></path><path d=\"M4.91 2.625h10.18a2.284 2.284 0 0 1 2.285 2.284v10.182a2.284 2.284 0 0 1-2.284 2.284H4.909a2.284 2.284 0 0 1-2.284-2.284V4.909a2.284 2.284 0 0 1 2.284-2.284Z\"></path><path d=\"m3.333 12.5 3.334-3.333c.773-.745 1.726-.745 2.5 0l4.166 4.166\"></path><path d=\"m11.667 11.667.833-.834c.774-.744 1.726-.744 2.5 0l1.667 1.667\"></path></g></svg>", "eraser": "<svg aria-hidden=\"true\" focusable=\"false\" role=\"img\" viewBox=\"0 0 24 24\" class=\"\" fill=\"none\" stroke-width=\"2\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><g stroke-width=\"1.5\"><path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\"></path><path d=\"M19 20h-10.5l-4.21 -4.3a1 1 0 0 1 0 -1.41l10 -10a1 1 0 0 1 1.41 0l5 5a1 1 0 0 1 0 1.41l-9.2 9.3\"></path><path d=\"M18 13.3l-6.3 -6.3\"></path></g></svg>", "more": "<svg aria-hidden=\"true\" focusable=\"false\" role=\"img\" viewBox=\"0 0 24 24\" class=\"\" fill=\"none\" stroke-width=\"2\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><g stroke-width=\"1.5\"><path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\"></path><path d=\"M12 3l-4 7h8z\"></path><path d=\"M17 17m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0\"></path><path d=\"M4 14m0 1a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z\"></path></g></svg>", "lockOn": "<svg aria-hidden=\"true\" focusable=\"false\" role=\"img\" viewBox=\"0 0 20 20\" class=\"\" fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><g stroke-width=\"1.25\"><path d=\"M13.542 8.542H6.458a2.5 2.5 0 0 0-2.5 2.5v3.75a2.5 2.5 0 0 0 2.5 2.5h7.084a2.5 2.5 0 0 0 2.5-2.5v-3.75a2.5 2.5 0 0 0-2.5-2.5Z\"></path><path d=\"M10 13.958a1.042 1.042 0 1 0 0-2.083 1.042 1.042 0 0 0 0 2.083Z\"></path><path d=\"M6.667 8.333V5.417C6.667 3.806 8.159 2.5 10 2.5c1.841 0 3.333 1.306 3.333 2.917v2.916\"></path></g></svg>"};
const KEYS = {"lock": "", "hand": "", "selection": "1", "rectangle": "2", "diamond": "3", "ellipse": "4", "arrow": "5", "line": "6", "freedraw": "7", "text": "8", "image": "9", "eraser": "0"};
const EXTRA = [{"type": "frame", "label": "Frame tool", "shortcut": "F", "svg": "<svg aria-hidden=\"true\" focusable=\"false\" role=\"img\" viewBox=\"0 0 24 24\" class=\"\" fill=\"none\" stroke-width=\"2\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><g stroke-width=\"1.5\"><path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\"></path><path d=\"M4 7l16 0\"></path><path d=\"M4 17l16 0\"></path><path d=\"M7 4l0 16\"></path><path d=\"M17 4l0 16\"></path></g></svg>"}, {"type": "embeddable", "label": "Web Embed", "shortcut": "", "svg": "<svg aria-hidden=\"true\" focusable=\"false\" role=\"img\" viewBox=\"0 0 20 20\" class=\"\" fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><g stroke-width=\"1.25\"><polyline points=\"12 16 18 10 12 4\"></polyline><polyline points=\"8 4 2 10 8 16\"></polyline></g></svg>"}, {"type": "laser", "label": "Laser pointer", "shortcut": "K", "svg": "<svg aria-hidden=\"true\" focusable=\"false\" role=\"img\" viewBox=\"0 0 20 20\" class=\"\"><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.25\" stroke-linecap=\"round\" stroke-linejoin=\"round\" transform=\"rotate(90 10 10)\"><path clip-rule=\"evenodd\" d=\"m9.644 13.69 7.774-7.773a2.357 2.357 0 0 0-3.334-3.334l-7.773 7.774L8 12l1.643 1.69Z\"></path><path d=\"m13.25 3.417 3.333 3.333M10 10l2-2M5 15l3-3M2.156 17.894l1-1M5.453 19.029l-.144-1.407M2.377 11.887l.866 1.118M8.354 17.273l-1.194-.758M.953 14.652l1.408.13\"></path></g></svg>"}, {"type": "mermaid", "label": "Mermaid to Excalidraw", "shortcut": "", "svg": "<svg aria-hidden=\"true\" focusable=\"false\" role=\"img\" viewBox=\"0 0 512 512\" class=\"\"><path fill=\"currentColor\" d=\"M407.48,111.18C335.587,108.103 269.573,152.338 245.08,220C220.587,152.338 154.573,108.103 82.68,111.18C80.285,168.229 107.577,222.632 154.74,254.82C178.908,271.419 193.35,298.951 193.27,328.27L193.27,379.13L296.9,379.13L296.9,328.27C296.816,298.953 311.255,271.42 335.42,254.82C382.596,222.644 409.892,168.233 407.48,111.18Z\"></path></svg>"}];
const TOOLS = [
  ["hand", "Hand (panning tool) — H"], ["selection", "Selection — V or 1"], ["rectangle", "Rectangle — R or 2"],
  ["diamond", "Diamond — D or 3"], ["ellipse", "Ellipse — O or 4"], ["arrow", "Arrow — A or 5"], ["line", "Line — L or 6"],
  ["freedraw", "Draw — P or 7"], ["text", "Text — T or 8"], ["image", "Insert image — 9"], ["eraser", "Eraser — E or 0"]
];
const KEY_POS = "shsf-thought-toolbar";   // { fx, fy }: where in the free space, 0..1, the same for every page
const M = 8;                               // kept this far inside the canvas

function mount({ main, board, api }) {
  const bar = document.createElement("div");
  bar.className = "th-tools";
  bar.setAttribute("role", "toolbar");
  bar.setAttribute("aria-label", "Drawing tools");
  bar.innerHTML = `<span class="th-grip" role="button" aria-label="Move the toolbar" title="Drag to move"></span>`
    + `<button type="button" class="th-tool th-lock" data-lock aria-pressed="false" title="Keep selected tool active after drawing — Q" aria-label="Keep selected tool active after drawing">${ICONS.lock}</button>`
    + `<span class="th-div"></span>`
    + TOOLS.map(([t, title]) => `<button type="button" class="th-tool" data-tool="${t}" aria-pressed="false" title="${title}" aria-label="${title.split(" — ")[0]}">${ICONS[t]}${KEYS[t] ? `<span class="th-key">${KEYS[t]}</span>` : ""}</button>`).join("")
    + `<span class="th-div"></span>`
    + `<button type="button" class="th-tool th-more" data-more aria-haspopup="menu" aria-expanded="false" title="More tools" aria-label="More tools">${ICONS.more}</button>`;
  const menu = document.createElement("div");
  menu.className = "th-menu"; menu.setAttribute("role", "menu"); menu.hidden = true;
  menu.innerHTML = EXTRA.map((e) => `<button type="button" role="menuitem" class="th-mi" data-extra="${e.type}">${e.svg}<span class="th-mt">${e.label}</span>${e.shortcut ? `<span class="th-ms">${e.shortcut}</span>` : ""}</button>`).join("");
  main.append(bar, menu);
  const lockBtn = bar.querySelector("[data-lock]"), moreBtn = bar.querySelector("[data-more]");

  /* ---- tools ---- */
  let lastType = null, lastLocked = null, pointerType = "mouse";
  /* Keys go back to the drawing after a click here, so shortcuts still work. */
  const refocus = () => { const c = board.querySelector(".excalidraw"); if (c && c.focus) c.focus({ preventScroll: true }); };
  bar.addEventListener("pointerdown", (e) => { pointerType = e.pointerType || "mouse"; });
  bar.addEventListener("click", (e) => {
    const x = api();
    if (!x) return;
    const t = e.target.closest("[data-tool]");
    if (t) {
      const type = t.dataset.tool;
      x.setActiveTool(type === "image" ? { type, insertOnCanvasDirectly: pointerType !== "mouse" } : { type });
      closeMenu(); sync(x.getAppState()); if (type !== "image") refocus();
      return;
    }
    if (e.target.closest("[data-lock]")) {
      /* As Excalidraw's own lock: on keeps the tool; off goes back to selection. */
      const a = x.getAppState().activeTool;
      x.updateScene({ appState: { activeTool: a.locked ? { ...a, type: "selection", customType: null, locked: false } : { ...a, locked: true } } });
      sync(x.getAppState()); refocus();
      return;
    }
    if (e.target.closest("[data-more]")) { menu.hidden ? openMenu() : closeMenu(); }
  });
  menu.addEventListener("click", (e) => {
    const b = e.target.closest("[data-extra]"), x = api();
    if (!b || !x) return;
    const type = b.dataset.extra;
    if (type === "mermaid") x.updateScene({ appState: { openDialog: "mermaid" } });
    else x.setActiveTool({ type });
    closeMenu(); sync(x.getAppState()); if (type !== "mermaid") refocus();
  });
  function openMenu() {
    menu.hidden = false; moreBtn.setAttribute("aria-expanded", "true");
    const m = main.getBoundingClientRect(), r = moreBtn.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
    let left = Math.min(Math.max(r.right - w, m.left + M), m.right - w - M) - m.left;
    let top = r.bottom + 6 + h <= m.bottom - M ? r.bottom + 6 - m.top : r.top - 6 - h - m.top;
    menu.style.left = left + "px"; menu.style.top = Math.max(M, top) + "px";
  }
  function closeMenu() { if (!menu.hidden) { menu.hidden = true; moreBtn.setAttribute("aria-expanded", "false"); } }
  document.addEventListener("pointerdown", (e) => { if (!menu.hidden && !menu.contains(e.target) && !moreBtn.contains(e.target)) closeMenu(); }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenu(); }, true);

  /** Show the active tool, whatever chose it (a key, Escape, the editor itself). */
  function sync(a) {
    if (!a || !a.activeTool) return;
    const type = a.activeTool.type, locked = !!a.activeTool.locked;
    if (type === lastType && locked === lastLocked) return;
    lastType = type; lastLocked = locked;
    bar.querySelectorAll("[data-tool]").forEach((b) => { const on = b.dataset.tool === type; b.classList.toggle("th-active", on); b.setAttribute("aria-pressed", String(on)); });
    lockBtn.innerHTML = locked ? ICONS.lockOn : ICONS.lock;
    lockBtn.classList.toggle("th-active", locked); lockBtn.setAttribute("aria-pressed", String(locked));
    const ex = EXTRA.find((e) => e.type === type);
    moreBtn.innerHTML = ex ? ex.svg : ICONS.more;
    moreBtn.classList.toggle("th-active", !!ex);
    menu.querySelectorAll("[data-extra]").forEach((b) => b.classList.toggle("th-active", b.dataset.extra === type));
  }

  /* ---- place: top centre unless moved; always fully inside the canvas ---- */
  let pos = null;
  try { const p = JSON.parse(localStorage.getItem(KEY_POS) || "null"); if (p && isFinite(p.fx) && isFinite(p.fy)) pos = p; } catch (e) {}
  function area() {
    const m = main.getBoundingClientRect(), b = board.getBoundingClientRect();
    return { left: b.left - m.left + M, top: b.top - m.top + M, w: b.width - 2 * M, h: b.height - 2 * M };
  }
  function place() {
    const A = area();
    if (A.w <= 0) return;
    bar.style.maxWidth = A.w + "px";
    const w = bar.offsetWidth, h = bar.offsetHeight;
    const fx = pos ? pos.fx : 0.5, fy = pos ? pos.fy : 0;
    const x = A.left + Math.max(0, A.w - w) * Math.min(1, Math.max(0, fx));
    const y = A.top + Math.max(0, A.h - h) * Math.min(1, Math.max(0, fy));
    bar.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    if (!menu.hidden) openMenu();
  }
  new ResizeObserver(place).observe(board);
  window.addEventListener("resize", place);
  window.addEventListener("orientationchange", () => setTimeout(place, 250));

  /* ---- the grip: only it drags, with mouse, finger or pencil ---- */
  const grip = bar.querySelector(".th-grip");
  let drag = null;
  grip.addEventListener("pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault(); e.stopPropagation();
    try { grip.setPointerCapture(e.pointerId); } catch (err) {}
    const r = bar.getBoundingClientRect();
    drag = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top };
    bar.classList.add("th-dragging"); closeMenu();
  });
  grip.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    e.preventDefault();
    const A = area(), m = main.getBoundingClientRect(), w = bar.offsetWidth, h = bar.offsetHeight;
    const x = e.clientX - drag.dx - m.left, y = e.clientY - drag.dy - m.top;
    pos = { fx: A.w > w ? (x - A.left) / (A.w - w) : 0.5, fy: A.h > h ? (y - A.top) / (A.h - h) : 0 };
    pos.fx = Math.min(1, Math.max(0, pos.fx)); pos.fy = Math.min(1, Math.max(0, pos.fy));
    place();
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null; bar.classList.remove("th-dragging");
    try { grip.releasePointerCapture(e.pointerId); } catch (err) {}
    if (pos) try { localStorage.setItem(KEY_POS, JSON.stringify(pos)); } catch (err) {}
  };
  grip.addEventListener("pointerup", end);
  grip.addEventListener("pointercancel", end);
  grip.addEventListener("lostpointercapture", end);

  place();
  return { sync, place };
}
window.ThoughtToolbar = { mount };
})();
