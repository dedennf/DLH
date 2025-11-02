let map = L.map('map', { zoomControl: true }).setView([-6.9, 107.6], 11);

/* Basemaps */
const basemapOSM = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' });
const basemapEsri = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Tiles &copy; Esri' });
const basemapCarto = L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', { maxZoom: 20, attribution: '&copy; Carto' });
basemapOSM.addTo(map);

/* Switch basemap by radio */
document.querySelectorAll('input[name="basemap"]').forEach(r => {
  r.addEventListener('change', () => {
    [basemapOSM, basemapEsri, basemapCarto].forEach(b => map.removeLayer(b));
    if (r.value === 'osm') basemapOSM.addTo(map);
    if (r.value === 'esri') basemapEsri.addTo(map);
    if (r.value === 'carto') basemapCarto.addTo(map);
  });
});

/* Style helpers */
function markerStyle(color) {
  return {
    radius: 7,
    fillColor: color,
    color: '#fff',
    weight: 2,
    opacity: 1,
    fillOpacity: 0.9
  };
}
function toDetailLink(namaTitik) {
  const id = encodeURIComponent(namaTitik || '');
  return `detail.html?id=${id}`;
}
function makePopup(props, latlng) {
  const nama = props['Nama_Titik'] ?? '-';
  const kec = props['Kecamatan'] ?? '-';
  const ket = props['Keterangan'] ?? '-';
  return `
    <div class="popup">
      <h4>${nama}</h4>
      <p><strong>Kecamatan:</strong> ${kec}</p>
      <p><strong>Keterangan:</strong> ${ket}</p>
      <a class="btn-detail" href="${toDetailLink(nama)}">Detail</a>
    </div>
  `;
}

/* Clusters */
const clusterLegal = L.markerClusterGroup();
const clusterIlegal = L.markerClusterGroup();
let layerLegal, layerIlegal; // raw geojson layers (for filtering addData/clearLayers)
let geojsonLegal, geojsonIlegal;

let lastClickedLatLng = null;

/* Load data and build layers */
Promise.all([
  fetch('data/titik_sampah_legal.geojson').then(r => r.json()),
  fetch('data/titik_sampah_ilegal.geojson').then(r => r.json())
]).then(([gjLegal, gjIlegal]) => {
  geojsonLegal = gjLegal; geojsonIlegal = gjIlegal;

  layerLegal = L.geoJSON(geojsonLegal, {
    pointToLayer: (feat, latlng) => L.circleMarker(latlng, markerStyle('#10b981')),
    onEachFeature: (feat, layer) => {
      layer.bindPopup(makePopup(feat.properties));
      layer.on('click', (e) => { lastClickedLatLng = e.latlng; });
    }
  });
  layerIlegal = L.geoJSON(geojsonIlegal, {
    pointToLayer: (feat, latlng) => L.circleMarker(latlng, markerStyle('#ef4444')),
    onEachFeature: (feat, layer) => {
      layer.bindPopup(makePopup(feat.properties));
      layer.on('click', (e) => { lastClickedLatLng = e.latlng; });
    }
  });

  clusterLegal.addLayer(layerLegal);
  clusterIlegal.addLayer(layerIlegal);
  map.addLayer(clusterLegal);
  map.addLayer(clusterIlegal);

  fitAll();
  populateKecamatanFilter();
  renderStats();
}).catch(err => console.error(err));

function fitAll() {
  const group = L.featureGroup([clusterLegal, clusterIlegal]);
  try { map.fitBounds(group.getBounds().pad(0.2)); } catch (e) {}
}

/* Filter Kecamatan */
const selectKec = document.getElementById('filter-kecamatan');
document.getElementById('btn-reset').addEventListener('click', () => {
  selectKec.value = '';
  applyFilter();
});
selectKec.addEventListener('change', applyFilter);

function populateKecamatanFilter() {
  const set = new Set();
  [geojsonLegal, geojsonIlegal].forEach(gj => {
    (gj.features || []).forEach(f => { if (f.properties && f.properties.Kecamatan) set.add(f.properties.Kecamatan); });
  });
  const sorted = Array.from(set).sort((a,b)=>a.localeCompare(b));
  for (const k of sorted) {
    const opt = document.createElement('option');
    opt.value = k; opt.textContent = k;
    selectKec.appendChild(opt);
  }
}

function applyFilter() {
  const kec = selectKec.value;
  // Clear existing layers inside clusters
  clusterLegal.clearLayers(); clusterIlegal.clearLayers();

  // Build filtered layers anew
  const filteredLegal = {
    type: 'FeatureCollection',
    features: !kec ? geojsonLegal.features : geojsonLegal.features.filter(f => (f.properties?.Kecamatan) === kec)
  };
  const filteredIlegal = {
    type: 'FeatureCollection',
    features: !kec ? geojsonIlegal.features : geojsonIlegal.features.filter(f => (f.properties?.Kecamatan) === kec)
  };

  layerLegal = L.geoJSON(filteredLegal, {
    pointToLayer: (feat, latlng) => L.circleMarker(latlng, markerStyle('#10b981')),
    onEachFeature: (feat, layer) => {
      layer.bindPopup(makePopup(feat.properties));
      layer.on('click', (e) => { lastClickedLatLng = e.latlng; });
    }
  });
  layerIlegal = L.geoJSON(filteredIlegal, {
    pointToLayer: (feat, latlng) => L.circleMarker(latlng, markerStyle('#ef4444')),
    onEachFeature: (feat, layer) => {
      layer.bindPopup(makePopup(feat.properties));
      layer.on('click', (e) => { lastClickedLatLng = e.latlng; });
    }
  });

  clusterLegal.addLayer(layerLegal);
  clusterIlegal.addLayer(layerIlegal);
  renderStats(); // update stats for current filter
  fitAll();
}

/* Stats */
function countByKecamatan(gj) {
  const counts = {};
  (gj.features || []).forEach(f => {
    const k = f.properties?.Kecamatan || '(Tanpa Kecamatan)';
    counts[k] = (counts[k] || 0) + 1;
  });
  return counts;
}
function renderStats() {
  const kec = selectKec.value;
  const legalSrc = !kec ? geojsonLegal : { features: geojsonLegal.features.filter(f => f.properties?.Kecamatan === kec) };
  const ilegalSrc = !kec ? geojsonIlegal : { features: geojsonIlegal.features.filter(f => f.properties?.Kecamatan === kec) };

  const c1 = countByKecamatan(legalSrc);
  const c2 = countByKecamatan(ilegalSrc);

  const s1 = document.getElementById('stats-legal');
  const s2 = document.getElementById('stats-ilegal');
  s1.innerHTML = '<strong>Legal</strong>' + renderCounts(c1);
  s2.innerHTML = '<strong>Ilegal</strong>' + renderCounts(c2);
}
function renderCounts(counts) {
  const ks = Object.keys(counts).sort((a,b)=>a.localeCompare(b));
  if (ks.length === 0) return '<div><em>Tidak ada data</em></div>';
  return ks.map(k => `<div class="row"><span>🏙️ ${k}</span><span>${counts[k]} titik</span></div>`).join('');
}

/* Layer toggles */
document.getElementById('layer-legal').addEventListener('change', (e) => {
  if (e.target.checked) map.addLayer(clusterLegal);
  else map.removeLayer(clusterLegal);
});
document.getElementById('layer-ilegal').addEventListener('change', (e) => {
  if (e.target.checked) map.addLayer(clusterIlegal);
  else map.removeLayer(clusterIlegal);
});

/* Routing */
let routingControl = null;
document.getElementById('btn-lacak').addEventListener('click', () => {
  if (!lastClickedLatLng) {
    alert('Klik salah satu titik terlebih dahulu (untuk tujuan)');
    return;
  }
  if (!navigator.geolocation) {
    alert('Geolocation tidak didukung browser ini.');
    return;
  }
  navigator.geolocation.getCurrentPosition((pos) => {
    const start = L.latLng(pos.coords.latitude, pos.coords.longitude);
    const end = lastClickedLatLng;
    if (routingControl) map.removeControl(routingControl);
    routingControl = L.Routing.control({
      waypoints: [start, end],
      lineOptions: { addWaypoints: false },
      routeWhileDragging: false,
      show: true,
      collapsible: true
    }).addTo(map);
  }, (err) => {
    alert('Gagal mendapatkan lokasi: ' + err.message);
  });
});
