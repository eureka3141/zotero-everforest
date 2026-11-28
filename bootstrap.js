/* Everforest Theme for Zotero — bootstrap.js
 *
 * 注入方式：把 CSS 作为 <style> 节点插进 Zotero 主窗口、阅读器外层文档
 * 以及阅读器内嵌的 PDF.js iframe，不依赖 userChrome.css / userContent.css，
 * 也不要求任何 about:config 开关。
 * 颜色全部由 CSS 里的 prefers-color-scheme 决定，跟随 Zotero 自身的深浅色。
 */

/* Ethereal Style（zoterostyle@polygon.org）把 PDF 页面底色存在下面这个 pref 里，
 * 只有存在 selected 条目时才会给 PDF 画布上色。该 pref 不在 Zotero 同步范围内，
 * 所以换设备要重新配。这里在该设备“没有任何已选 PDF 样式”时写一份带 Everforest
 * 的种子，用户已经选过的设备一律不动。
 */
const PDF_STYLE_PREF = "zoterostyle.PDFStyles";
const PDF_STYLE_FEATURE_PREF = "zoterostyle.function.PDFStyles.enable";
const PDF_STYLE_LIGHT = "Everforest 浅";
const PDF_STYLE_DARK = "Everforest 深";
const PDF_STYLE_DARK_CSS = "canvas{filter: invert(0.92) hue-rotate(180deg) brightness(0.9) contrast(0.95) sepia(0.1) !important; }";

// Ethereal Style 6.1.5 的内置预设（zh-CN 文案）。只在该 pref 从未写过时用来补齐菜单，
// 避免我们的种子把原有预设挤掉。
const PDF_STYLE_STOCK = [
  { name: "☀️", selected: false, css: "canvas{filter: none !important; }" },
  { name: "✨", selected: false, css: "canvas{filter: invert(84%) sepia(59%) saturate(210%) hue-rotate(185deg) brightness(93%) contrast(88%) !important; }" },
  { name: "🌙", selected: false, css: "canvas{filter: brightness(0.91) grayscale(0.15) invert(0.95) sepia(0.65) hue-rotate(180deg) !important; }" },
  { name: "米色", selected: false, color: "#ede9e1" },
  { name: "绿色", selected: false, color: "#e8ede4" },
  { name: "豆沙绿", selected: false, color: "#c8edcc" },
  { name: "海天蓝", selected: false, color: "#dbe2f2" },
  { name: "青草绿", selected: false, color: "#e2eccd" },
];

const HTML_NS = "http://www.w3.org/1999/xhtml";

var EverforestTheme = {
  id: null,
  rootURI: null,
  active: false,
  mainStyleID: "everforest-theme-main",
  readerStyleID: "everforest-theme-reader",
  mainCSS: "",
  readerCSS: "",
  readerHandler: null,
  readerListenerRegistered: false,
  observedDocs: new WeakSet(),
  hookedIframes: new WeakSet(),
  cleanups: [],

  createStyleElement(doc, styleID, cssText) {
    let style = doc.createElementNS
      ? doc.createElementNS(HTML_NS, "style")
      : doc.createElement("style");
    style.id = styleID;
    style.setAttribute("type", "text/css");
    style.textContent = cssText;
    return style;
  },

  injectStyleIntoDoc(doc, styleID, cssText, preferHead) {
    if (!doc || !doc.documentElement) {
      return false;
    }
    if (doc.getElementById(styleID)) {
      return false;
    }
    let style = this.createStyleElement(doc, styleID, cssText);
    let container = (preferHead && doc.head) ? doc.head : doc.documentElement;
    container.appendChild(style);
    return true;
  },

  injectMainWindow(win) {
    if (!this.active) {
      return false;
    }
    try {
      if (!win || win.closed || !win.document) {
        return false;
      }
      return this.injectStyleIntoDoc(win.document, this.mainStyleID, this.mainCSS, false);
    }
    catch (e) {
      Zotero.logError(e);
    }
    return false;
  },

  removeMainWindow(win) {
    try {
      let el = win && win.document && win.document.getElementById(this.mainStyleID);
      if (el) {
        el.remove();
      }
    }
    catch (e) {}
  },

  isPdfViewerDoc(doc) {
    if (!doc || !doc.documentElement) {
      return false;
    }
    let href = (doc.location && doc.location.href) || "";
    if (!href || href === "about:blank") {
      return false;
    }
    // 命中 PDF.js viewer（避免误伤 EPUB / Snapshot 等非 PDF 内容文档）
    return href.includes("/pdf/") || !!doc.getElementById("viewerContainer");
  },

  injectPdfIframeDoc(iframe) {
    if (!this.active || !iframe) {
      return false;
    }
    try {
      let idoc = iframe.contentDocument;
      if (!this.isPdfViewerDoc(idoc)) {
        return false;
      }
      if (this.injectStyleIntoDoc(idoc, this.readerStyleID, this.readerCSS, true)) {
        Zotero.debug("Everforest: styles injected into PDF viewer iframe");
        return true;
      }
    }
    catch (e) {
      Zotero.logError(e);
    }
    return false;
  },

  attachPdfIframe(iframe) {
    if (!this.active || !iframe || this.hookedIframes.has(iframe)) {
      return;
    }
    this.hookedIframes.add(iframe);
    this.injectPdfIframeDoc(iframe);

    let onLoad = () => {
      if (!this.active) {
        return;
      }
      this.injectPdfIframeDoc(iframe);
    };
    try {
      iframe.addEventListener("load", onLoad);
      this.cleanups.push(() => {
        try {
          iframe.removeEventListener("load", onLoad);
        }
        catch (e) {}
      });
    }
    catch (e) {}
  },

  hookReaderIframes(doc) {
    if (!this.active || !doc || !doc.documentElement) {
      return;
    }
    try {
      let iframes = doc.querySelectorAll("iframe");
      for (let iframe of iframes) {
        this.attachPdfIframe(iframe);
      }

      if (this.observedDocs.has(doc)) {
        return;
      }
      this.observedDocs.add(doc);

      let win = doc.defaultView;
      let Observer = win && win.MutationObserver;
      if (!Observer) {
        return;
      }
      let observer = new Observer((mutations) => {
        if (!this.active) {
          return;
        }
        for (let m of mutations) {
          for (let node of m.addedNodes) {
            if (!node || node.nodeType !== 1) {
              continue;
            }
            if (node.localName === "iframe") {
              this.attachPdfIframe(node);
            }
            else if (node.querySelectorAll) {
              for (let nested of node.querySelectorAll("iframe")) {
                this.attachPdfIframe(nested);
              }
            }
          }
        }
      });
      observer.observe(doc.documentElement, { childList: true, subtree: true });
      this.cleanups.push(() => {
        try {
          observer.disconnect();
        }
        catch (e) {}
      });
    }
    catch (e) {
      Zotero.logError(e);
    }
  },

  injectReaderDoc(doc) {
    if (!this.active) {
      return false;
    }
    try {
      if (!doc || !doc.documentElement) {
        return false;
      }
      let href = (doc.location && doc.location.href) || "";
      if (!href.startsWith("resource://zotero/reader/")) {
        return false;
      }
      let injected = this.injectStyleIntoDoc(doc, this.readerStyleID, this.readerCSS, true);
      if (injected) {
        Zotero.debug("Everforest: styles injected into reader " + href);
      }
      // 同步处理 reader.html 内嵌的 PDF.js iframe（含分屏新增 iframe）
      this.hookReaderIframes(doc);
      return injected;
    }
    catch (e) {
      Zotero.logError(e);
    }
    return false;
  },

  // 阅读器可能还没初始化完（_iframeWindow 为 null），等 _initPromise
  injectReader(reader) {
    if (!this.active || !reader) {
      return;
    }
    try {
      let doc = reader._iframeWindow && reader._iframeWindow.document;
      if (doc) {
        this.injectReaderDoc(doc);
        return;
      }
      if (reader._initPromise && !reader.__everforestHooked) {
        reader.__everforestHooked = true;
        reader._initPromise.then(() => {
          reader.__everforestHooked = false;
          if (!this.active) {
            return;
          }
          this.injectReader(reader);
        }).catch(() => {
          reader.__everforestHooked = false;
        });
      }
    }
    catch (e) {
      Zotero.logError(e);
    }
  },

  registerReaderListener() {
    if (!this.active || this.readerListenerRegistered) {
      return;
    }
    if (!Zotero.Reader || !Zotero.Reader.registerEventListener) {
      Zotero.debug("Everforest: Zotero.Reader not ready yet, will retry");
      return;
    }
    if (!this.readerHandler) {
      this.readerHandler = (event) => {
        if (!this.active) {
          return;
        }
        try {
          if (event && event.doc) {
            this.injectReaderDoc(event.doc);
          }
        }
        catch (e) {
          Zotero.logError(e);
        }
      };
    }
    Zotero.Reader.registerEventListener("renderToolbar", this.readerHandler, this.id);
    this.readerListenerRegistered = true;
    Zotero.debug("Everforest: reader listener registered");
  },

  isDarkMode() {
    try {
      let win = (Zotero.getMainWindow && Zotero.getMainWindow())
        || (Zotero.getMainWindows && Zotero.getMainWindows()[0]);
      return !!(win && win.matchMedia && win.matchMedia("(prefers-color-scheme: dark)").matches);
    }
    catch (e) {
      return false;
    }
  },

  // 给没配过 PDF 样式的设备自动补上 Everforest（依赖 Ethereal Style）
  async applyPdfStylePreset() {
    if (!this.active) {
      return;
    }
    try {
      if (Zotero.Prefs.get("everforest.autoPdfStyle") === false) {
        return;
      }

      // 用 AddonManager 判断插件是否真的在运行；不要只看 pref，启动早期可能还没注册
      let { AddonManager } = ChromeUtils.importESModule(
        "resource://gre/modules/AddonManager.sys.mjs"
      );
      let addon = await AddonManager.getAddonByID("zoterostyle@polygon.org");
      if (!this.active) {
        return;
      }
      if (!addon || !addon.isActive) {
        Zotero.debug("Everforest: Ethereal Style not available, PDF style skipped");
        return;
      }
      // 明确关掉 PDF 样式功能时尊重设置（pref 还没注册则按默认开启处理）
      if (Zotero.Prefs.get(PDF_STYLE_FEATURE_PREF) === false) {
        Zotero.debug("Everforest: PDFStyles feature disabled, skipped");
        return;
      }

      let raw = Zotero.Prefs.get(PDF_STYLE_PREF);
      let styles;
      if (typeof raw == "string" && raw.trim()) {
        try {
          styles = JSON.parse(raw);
        }
        catch (e) {
          Zotero.logError(e);
          return;
        }
        if (!Array.isArray(styles)) {
          return;
        }
      }
      else {
        styles = JSON.parse(JSON.stringify(PDF_STYLE_STOCK));
      }

      let hadSelection = styles.some(s => s && s.selected);
      let changed = false;

      let light = styles.find(s => s && s.name === PDF_STYLE_LIGHT);
      if (!light) {
        light = { name: PDF_STYLE_LIGHT, selected: false, color: "#fdf6e3" };
        styles.push(light);
        changed = true;
      }
      let dark = styles.find(s => s && s.name === PDF_STYLE_DARK);
      if (!dark) {
        dark = { name: PDF_STYLE_DARK, selected: false, css: PDF_STYLE_DARK_CSS };
        styles.push(dark);
        changed = true;
      }

      if (!hadSelection) {
        for (let s of styles) {
          if (s) {
            s.selected = false;
          }
        }
        let target = this.isDarkMode() ? dark : light;
        target.selected = true;
        changed = true;
        Zotero.Prefs.set(PDF_STYLE_PREF, JSON.stringify(styles));
        Zotero.debug("Everforest: PDF style preset written and selected (" + target.name + ")");
      }
      else if (changed) {
        // 用户已选过其他样式时不改动当前选中项，仅把 Everforest 预设补进菜单供随时切换
        Zotero.Prefs.set(PDF_STYLE_PREF, JSON.stringify(styles));
        Zotero.debug("Everforest: PDF style presets appended (existing selection kept)");
      }
      else {
        Zotero.debug("Everforest: PDF style presets already present, skipped");
      }
    }
    catch (e) {
      Zotero.logError(e);
    }
  },

  injectAll() {
    if (!this.active) {
      return;
    }
    let n = 0;
    for (let win of Zotero.getMainWindows()) {
      if (this.injectMainWindow(win)) {
        n++;
      }
    }
    if (n) {
      Zotero.debug("Everforest: styles injected into " + n + " main window(s)");
    }
    let readers = (Zotero.Reader && Zotero.Reader._readers) || [];
    for (let reader of readers) {
      this.injectReader(reader);
    }
  },

  removeAll() {
    for (let fn of this.cleanups) {
      try {
        fn();
      }
      catch (e) {}
    }
    this.cleanups = [];
    this.observedDocs = new WeakSet();
    this.hookedIframes = new WeakSet();

    for (let win of Zotero.getMainWindows()) {
      this.removeMainWindow(win);
    }
    let readers = (Zotero.Reader && Zotero.Reader._readers) || [];
    for (let reader of readers) {
      try {
        let doc = reader._iframeWindow && reader._iframeWindow.document;
        if (!doc) {
          continue;
        }
        let el = doc.getElementById(this.readerStyleID);
        if (el) {
          el.remove();
        }
        for (let iframe of doc.querySelectorAll("iframe")) {
          try {
            let idoc = iframe.contentDocument;
            let iel = idoc && idoc.getElementById(this.readerStyleID);
            if (iel) {
              iel.remove();
            }
          }
          catch (e) {}
        }
      }
      catch (e) {}
    }
  },
};

function startup({ id, version, rootURI }) {
  EverforestTheme.id = id;
  EverforestTheme.rootURI = rootURI;
  EverforestTheme.active = true;

  let styleScope = {};
  Services.scriptloader.loadSubScript(rootURI + "content/styles.js", styleScope);
  if (
    typeof styleScope.EverforestMainCSS != "string"
    || typeof styleScope.EverforestReaderCSS != "string"
  ) {
    EverforestTheme.active = false;
    Zotero.logError("Everforest: content/styles.js did not load");
    return;
  }
  EverforestTheme.mainCSS = styleScope.EverforestMainCSS;
  EverforestTheme.readerCSS = styleScope.EverforestReaderCSS;

  EverforestTheme.registerReaderListener();

  // 插件在运行中启用时，已有窗口不会触发 onMainWindowLoad
  EverforestTheme.injectAll();
  if (Zotero.uiReadyPromise) {
    Zotero.uiReadyPromise.then(async () => {
      if (!EverforestTheme.active) {
        return;
      }
      EverforestTheme.registerReaderListener();
      EverforestTheme.injectAll();
      try {
        await EverforestTheme.applyPdfStylePreset();
      }
      catch (e) {
        Zotero.logError(e);
      }
    }).catch(() => {});
  }
  Zotero.debug("Everforest: started " + version);
}

function shutdown() {
  EverforestTheme.active = false;
  try {
    if (EverforestTheme.readerListenerRegistered && EverforestTheme.readerHandler && Zotero.Reader) {
      Zotero.Reader.unregisterEventListener("renderToolbar", EverforestTheme.readerHandler);
    }
  }
  catch (e) {}
  EverforestTheme.readerListenerRegistered = false;
  EverforestTheme.readerHandler = null;
  EverforestTheme.removeAll();
  Zotero.debug("Everforest: shutdown");
}

function onMainWindowLoad({ window }) {
  EverforestTheme.injectMainWindow(window);
}

function onMainWindowUnload({ window }) {
  EverforestTheme.removeMainWindow(window);
}

function install() {}
function uninstall() {}
