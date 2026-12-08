/* Map picker for the dashboard: opens on South Africa, search for a place or tap the spot. */
(function () {
  var SA = [-29.0, 25.0];
  var SAMap = createClass({
    getInitialState: function () { return { q: '', msg: '' }; },
    point: function () {
      try { var g = JSON.parse(this.props.value || ''); return g && g.coordinates ? [g.coordinates[1], g.coordinates[0]] : null; } catch (e) { return null; }
    },
    place: function (lat, lng) {
      lat = Math.round(lat * 1e5) / 1e5; lng = Math.round(lng * 1e5) / 1e5;
      if (this.marker) this.marker.setLatLng([lat, lng]); else this.marker = L.marker([lat, lng]).addTo(this.map);
      this.props.onChange(JSON.stringify({ type: 'Point', coordinates: [lng, lat] }));
    },
    componentDidMount: function () {
      var self = this, p = this.point();
      this.map = L.map(this.el, { scrollWheelZoom: false }).setView(p || SA, p ? 13 : 5);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap contributors' }).addTo(this.map);
      if (p) this.marker = L.marker(p).addTo(this.map);
      this.map.on('click', function (e) { self.place(e.latlng.lat, e.latlng.lng); });
      // the map is drawn while its card may still be folded shut: redraw whenever it gets its real size
      setTimeout(function () { self.map.invalidateSize(); }, 300);
      if (window.ResizeObserver) { this.ro = new ResizeObserver(function () { if (self.map) self.map.invalidateSize(); }); this.ro.observe(this.el); }
    },
    componentWillUnmount: function () { if (this.ro) this.ro.disconnect(); if (this.map) this.map.remove(); },
    search: function (e) {
      if (e) e.preventDefault();
      var self = this, q = this.state.q.trim(); if (!q) return;
      this.setState({ msg: 'Searching…' });
      fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=za&q=' + encodeURIComponent(q))
        .then(function (r) { return r.json(); })
        .then(function (res) {
          if (!res.length) { self.setState({ msg: 'Not found. Try a town name, or zoom in and tap the spot.' }); return; }
          var lat = +res[0].lat, lng = +res[0].lon;
          self.map.setView([lat, lng], 14); self.place(lat, lng);
          self.setState({ msg: 'Pin placed. Tap the map to fine-tune it.' });
        })
        .catch(function () { self.setState({ msg: 'Search is not available right now. Zoom in and tap the spot instead.' }); });
    },
    render: function () {
      var self = this;
      return h('div', { className: this.props.classNameWrapper, style: { padding: '12px' } },
        h('div', { style: { display: 'flex', gap: '8px', marginBottom: '10px' } },
          h('input', { type: 'text', value: this.state.q, placeholder: 'Search, e.g. Lion’s Head or Babylonstoren',
            onChange: function (e) { self.setState({ q: e.target.value }); },
            onKeyDown: function (e) { if (e.key === 'Enter') self.search(e); },
            style: { flex: '1', padding: '10px 12px', border: '1px solid #dfdfe3', borderRadius: '5px', fontSize: '15px' } }),
          h('button', { type: 'button', onClick: this.search, style: { padding: '0 16px', border: '0', borderRadius: '5px', background: '#5C5248', color: '#fff', fontSize: '14px', cursor: 'pointer' } }, 'Find')),
        h('div', { ref: function (el) { self.el = el; }, style: { height: '360px', borderRadius: '5px' } }),
        h('div', { style: { fontSize: '13px', color: '#6B645A', marginTop: '8px' } }, this.state.msg || (this.point() ? 'Pin placed. Tap the map to move it.' : 'Search for the place, or zoom in and tap the exact spot.')));
    }
  });
  CMS.registerWidget('samap', SAMap);
})();
