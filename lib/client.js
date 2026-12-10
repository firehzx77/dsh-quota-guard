window.__ModuleLoader__.load({
  id: "dsh-quota-guard",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
    const react = require("react");
    const h = react.createElement;
    const PLUGIN = "dsh-quota-guard";
    const STYLE_ID = "dsh-quota-guard-style";
    const CSS = [
      ".qg-wrap{display:flex;flex-direction:column;gap:14px;padding:4px 2px}",
      ".qg-head{display:flex;align-items:center;justify-content:space-between;gap:12px}",
      ".qg-title{font-size:16px;font-weight:650}",
      ".qg-sub{font-size:12px;opacity:.6;margin-top:2px}",
      ".qg-btn{border:1px solid rgba(128,128,128,.35);background:transparent;color:inherit;border-radius:7px;padding:5px 12px;font-size:12px;cursor:pointer}",
      ".qg-btn:hover:not(:disabled){background:rgba(128,128,128,.12)}",
      ".qg-btn:disabled{opacity:.5;cursor:wait}",
      ".qg-err{font-size:12px;color:#e5484d}",
      ".qg-table{width:100%;border-collapse:collapse;font-size:13px}",
      ".qg-table th{text-align:left;font-weight:600;opacity:.65;padding:8px 10px;border-bottom:1px solid rgba(128,128,128,.25);font-size:12px}",
      ".qg-table td{padding:9px 10px;border-bottom:1px solid rgba(128,128,128,.12)}",
      ".qg-row-alert td{background:rgba(229,72,77,.10)}",
      ".qg-row-alert td:first-child{box-shadow:inset 3px 0 0 #e5484d}",
      ".qg-low{color:#e5484d;font-weight:600}",
      ".qg-badge{display:inline-block;padding:1px 8px;border-radius:999px;font-size:11px;background:rgba(128,128,128,.16)}",
      ".qg-badge-dead{background:rgba(229,72,77,.18);color:#e5484d}",
      ".qg-badge-ok{background:rgba(24,163,3,.16);color:#18A303}",
      ".qg-badge-warn{background:rgba(217,138,0,.18);color:#b8730a}",
      ".qg-note{font-size:11.5px;opacity:.55}",
      ".qg-foot{font-size:11.5px;opacity:.55}"
    ].join("");
    function ensureStyle() {
      if (typeof document === "undefined") return;
      if (document.getElementById(STYLE_ID) !== null) return;
      const tag = document.createElement("style");
      tag.id = STYLE_ID; tag.dataset.plugin = PLUGIN; tag.textContent = CSS;
      document.head.appendChild(tag);
    }
    function formatTime(ts) {
      if (!ts) return "尚未检查";
      try { return "更新于 " + new Date(ts).toLocaleString(); } catch { return String(ts); }
    }
    function statusLabel(s) {
      if (s === "quota-dead") return "已用尽";
      if (s === "model-excluded") return "部分模型不可用";
      if (s === "unknown") return "不可查";
      if (s === "interactive-only") return "需 /usage";
      if (s === "logged-in") return "已登录";
      return s || "—";
    }
    function QuotaPanel() {
      const [state, setState] = react.useState({ rows: [], checkedAt: null, threshold: 15 });
      const [busy, setBusy] = react.useState(false);
      const [err, setErr] = react.useState(null);
      async function load() {
        try {
          const r = await fetch("/quota-guard/status", { cache: "no-store" });
          if (!r.ok) throw new Error("HTTP " + r.status);
          const d = await r.json();
          setState({ rows: d.rows || [], checkedAt: d.checkedAt || null, threshold: d.threshold || 15 });
          setErr(null);
        } catch (e) { setErr(String(e && e.message ? e.message : e)); }
      }
      react.useEffect(() => {
        let alive = true;
        async function tick() { if (alive) await load(); }
        tick();
        const id = setInterval(tick, 30000);
        return () => { alive = false; clearInterval(id); };
      }, []);
      async function onCheck() {
        setBusy(true); setErr(null);
        try {
          await fetch("/quota-guard/check", { method: "POST" });
          await load();
        } catch (e) { setErr(String(e && e.message ? e.message : e)); }
        finally { setBusy(false); }
      }
      const rows = state.rows || [];
      return h("div", { className: "qg-wrap" },
        h("div", { className: "qg-head" },
          h("div", null,
            h("div", { className: "qg-title" }, "额度哨兵"),
            h("div", { className: "qg-sub" }, formatTime(state.checkedAt))),
          h("button", { className: "qg-btn", onClick: onCheck, disabled: busy }, busy ? "检查中…" : "立即检查")),
        err !== null ? h("div", { className: "qg-err" }, err) : null,
        h("table", { className: "qg-table" },
          h("thead", null, h("tr", null,
            h("th", null, "引擎"), h("th", null, "分组"), h("th", null, "窗口"),
            h("th", null, "剩余"), h("th", null, "状态"), h("th", null, "说明"))),
          h("tbody", null, rows.map((x, i) => {
            const low = x.remaining !== null && x.remaining !== undefined && Number(x.remaining) <= state.threshold;
            const dead = x.status === "quota-dead";
            const alert = low || dead;
            return h("tr", { key: i, className: alert ? "qg-row-alert" : "" },
              h("td", null, x.engine),
              h("td", null, x.group),
              h("td", null, x.window),
              h("td", { className: low ? "qg-low" : "" }, x.remaining === null || x.remaining === undefined ? "—" : x.remaining + "%"),
              h("td", null, h("span", { className: "qg-badge " + (dead ? "qg-badge-dead" : (x.status === "model-excluded" || x.status === "unknown" ? "qg-badge-warn" : "qg-badge-ok")) }, statusLabel(x.status))),
              h("td", { className: "qg-note" }, x.note || "—"));
          }))),
        h("div", { className: "qg-foot" }, "阈值 " + state.threshold + "% · 低于阈值整行标红 · 每 30 秒自动刷新"));
    }
    function QuotaIcon(props) {
      const size = props.size || 16;
      return h("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" },
        h("path", { d: "M4 15a8 8 0 0 1 16 0" }),
        h("path", { d: "M12 15l4-4" }),
        h("circle", { cx: 12, cy: 15, r: 1.5, fill: "currentColor", stroke: "none" }));
    }
    const name = PLUGIN;
    const inject = ["slots"];
    function apply(ctx) {
      ensureStyle();
      ctx.slots.inject("settings.section.icon", () => ctx.slots.register({
        name: "settings.section.icon", id: PLUGIN
      }, (owner = {}) => h(QuotaIcon, { size: owner.size || 16 })));
      ctx.slots.inject("settings.section", () => ctx.slots.register({
        name: "settings.section", id: PLUGIN, order: 60, label: () => "额度哨兵"
      }, () => h(QuotaPanel)));
    }
    exports.apply = apply;
    exports.inject = inject;
    exports.name = name;
    return module.exports;
  }
});
