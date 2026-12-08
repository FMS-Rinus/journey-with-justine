/* Journey with Justine — tiny template runtime.
   Renders <template id="jw-tpl"> with values from Component.renderVals():
   {{holes}}, <sc-for>, <sc-if>, and onClick / onInput / onSubmit / onMouseEnter /
   onMouseLeave / onFocus / onBlur, patching the page in place (morphdom). */
(function () {
  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  var WHOLE = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;
  var EVENTS = { onclick: 'click', oninput: 'input', onsubmit: 'submit', onmouseenter: 'mouseenter', onmouseleave: 'mouseleave', onfocus: 'focus', onblur: 'blur' };
  var handlers = [];
  function lookup(path, scopes) {
    path = path.trim();
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    var parts = path.split('.');
    for (var i = 0; i < scopes.length; i++) {
      var sc = scopes[i];
      if (sc && Object.prototype.hasOwnProperty.call(sc, parts[0])) {
        var v = sc[parts[0]];
        for (var j = 1; j < parts.length; j++) { if (v == null) return undefined; v = v[parts[j]]; }
        return v;
      }
    }
    return undefined;
  }
  function interp(str, scopes) { return str.replace(HOLE, function (_, p) { var v = lookup(p, scopes); return v == null ? '' : String(v); }); }
  function proc(node, scopes, out) {
    if (node.nodeType === 3) { out.appendChild(document.createTextNode(node.data.indexOf('{{') >= 0 ? interp(node.data, scopes) : node.data)); return; }
    if (node.nodeType !== 1) return;
    var tag = node.localName, m, i;
    if (tag === 'sc-for') {
      m = WHOLE.exec(node.getAttribute('list') || '');
      var list = m ? lookup(m[1], scopes) : [];
      var as = node.getAttribute('as') || 'item';
      (list || []).forEach(function (it, idx) {
        var local = { $index: idx }; local[as] = it;
        var sc = [local].concat(scopes);
        for (var c = 0; c < node.childNodes.length; c++) proc(node.childNodes[c], sc, out);
      });
      return;
    }
    if (tag === 'sc-if') {
      m = WHOLE.exec(node.getAttribute('value') || '');
      if (m && lookup(m[1], scopes)) for (i = 0; i < node.childNodes.length; i++) proc(node.childNodes[i], scopes, out);
      return;
    }
    var el = document.importNode(node, false);
    var attrs = Array.prototype.slice.call(el.attributes);
    for (i = 0; i < attrs.length; i++) {
      var a = attrs[i], name = a.name.toLowerCase(), val = a.value;
      if (name.indexOf('hint-') === 0) { el.removeAttribute(a.name); continue; }
      if (EVENTS[name]) {
        el.removeAttribute(a.name);
        m = WHOLE.exec(val);
        var fn = m ? lookup(m[1], scopes) : null;
        if (typeof fn === 'function') { handlers.push(fn); el.setAttribute('data-jw-' + EVENTS[name], String(handlers.length - 1)); }
        continue;
      }
      if (name.indexOf('data-jwa-') === 0) {
        el.removeAttribute(a.name);
        var real = name.slice(9); real = { viewbox: 'viewBox', patterntransform: 'patternTransform' }[real] || real;
        el.setAttribute(real, interp(val, scopes)); continue;
      }
      if (val.indexOf('{{') >= 0) el.setAttribute(a.name, interp(val, scopes));
    }
    var kids = node.localName === 'template' ? node.content.childNodes : node.childNodes;
    for (i = 0; i < kids.length; i++) proc(kids[i], scopes, el);
    out.appendChild(el);
  }
  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (patch) {
    var p = typeof patch === 'function' ? patch(this.state, this.props) : patch;
    this.state = Object.assign({}, this.state, p); schedule();
  };
  DCLogic.prototype.forceUpdate = function () { schedule(); };
  window.DCLogic = DCLogic;
  var app, tpl, comp, queued = false;
  function render() {
    queued = false; handlers = [];
    var next = document.createElement('div'); next.id = 'app';
    var vals = comp.renderVals(), kids = tpl.content.childNodes;
    for (var i = 0; i < kids.length; i++) proc(kids[i], [vals], next);
    if (!app.firstChild) { while (next.firstChild) app.appendChild(next.firstChild); }
    else window.morphdom(app, next, { onBeforeElUpdated: function (from, to) {
      // keep what the visitor is typing
      if ((from.tagName === 'INPUT' || from.tagName === 'TEXTAREA') && from === document.activeElement) { to.value = from.value; }
      return true; } });
  }
  function schedule() { if (!queued) { queued = true; requestAnimationFrame(render); } }
  function find(e, attr) { var t = e.target && e.target.closest ? e.target.closest('[' + attr + ']') : null; return t && app.contains(t) ? t : null; }
  function call(t, attr, e) { var h = handlers[Number(t.getAttribute(attr))]; if (h) h(e); }
  function delegate(type, attr) { document.addEventListener(type, function (e) { var t = find(e, attr); if (t) call(t, attr, e); }); }
  // Content lives in /content/*.json (edited from /admin). Load it, then draw the page.
  var FILES = ['general', 'stories', 'stamps', 'services', 'brands', 'testimonials', 'presets', 'instagram', 'bucket'];
  var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  function optimise(v) {
    // photos uploaded from the dashboard are resized by Netlify's image service on the live site
    if (typeof v === 'string') return (!LOCAL && v.indexOf('/assets/uploads/') === 0 && !/\.svg$/i.test(v)) ? '/.netlify/images?url=' + encodeURIComponent(v) + '&w=1600&q=76' : v;
    if (Array.isArray(v)) return v.map(optimise);
    if (v && typeof v === 'object') { var o = {}; for (var k in v) o[k] = optimise(v[k]); return o; }
    return v;
  }
  function loadContent() {
    return Promise.all(FILES.map(function (f) {
      return fetch('/content/' + f + '.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    })).then(function (parts) {
      var c = {};
      parts.forEach(function (p, i) { if (!p) return; if (FILES[i] === 'general') c.general = p; else Object.assign(c, p); });
      window.JW_CONTENT = optimise(c);
    });
  }
  window.addEventListener('DOMContentLoaded', function () { loadContent().then(start, start); });
  function start() {
    app = document.getElementById('app'); tpl = document.getElementById('jw-tpl');
    comp = new window.Component({}); render();
    delegate('click', 'data-jw-click'); delegate('input', 'data-jw-input'); delegate('submit', 'data-jw-submit');
    document.addEventListener('focusin', function (e) { var t = find(e, 'data-jw-focus'); if (t && t === e.target.closest('[data-jw-focus]')) call(t, 'data-jw-focus', e); });
    document.addEventListener('focusout', function (e) { var t = find(e, 'data-jw-blur'); if (t) call(t, 'data-jw-blur', e); });
    document.addEventListener('mouseover', function (e) {
      var t = find(e, 'data-jw-mouseenter');
      if (t && !(e.relatedTarget && t.contains(e.relatedTarget))) call(t, 'data-jw-mouseenter', e);
    });
    document.addEventListener('mouseout', function (e) {
      var t = find(e, 'data-jw-mouseleave');
      if (t && !(e.relatedTarget && t.contains(e.relatedTarget))) call(t, 'data-jw-mouseleave', e);
    });
    if (comp.componentDidMount) comp.componentDidMount();
    document.documentElement.classList.add('jw-ready');
  }
})();
