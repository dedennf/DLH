// === Ambil parameter dari URL ===
function getParam(name) {
  const url = new URL(window.location.href);
  return url.searchParams.get(name);
}

const id = getParam('id');
const judul = document.getElementById('judul-titik');
const deskripsiDiv = document.getElementById('deskripsi');
const galeriDiv = document.getElementById('galeri');
const metaTable = document.getElementById('meta-table');

// === Tab Navigasi ===
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
  });
});

judul.textContent = id ? `Detail: ${decodeURIComponent(id)}` : 'Detail Titik';

// === Fungsi bantu cari fitur berdasarkan Nama_Titik ===
function findFeatureByNama(geojson, nameKey, nameVal) {
  if (!geojson || !geojson.features) return null;
  nameVal = (nameVal || '').toLowerCase();
  for (const f of geojson.features) {
    const props = f.properties || {};
    const nm = (props[nameKey] || '').toLowerCase();
    if (nm === nameVal) return f;
  }
  return null;
}

// === Ambil semua data GeoJSON & detail.json ===
Promise.all([
  fetch('data/titik_sampah_legal.geojson').then(r => r.json()).catch(() => null),
  fetch('data/titik_sampah_ilegal.geojson').then(r => r.json()).catch(() => null),
  fetch('data/detail.json').then(r => r.json()).catch(() => ({}))
]).then(([gjLegal, gjIlegal, detail]) => {
  const key = 'Nama_Titik';
  let feature = null;

  if (id) {
    feature = findFeatureByNama(gjLegal, key, id) || findFeatureByNama(gjIlegal, key, id);
  }

  if (!feature) {
    deskripsiDiv.innerHTML = '<p>Titik tidak ditemukan. Pastikan parameter <code>?id=</code> sesuai <strong>Nama_Titik</strong>.</p>';
    return;
  }

  const p = feature.properties || {};
  const nama = p['Nama_Titik'] ?? '-';
  const kec  = p['Kecamatan'] ?? '-';
  const ket  = p['Keterangan'] ?? '-';

  // === Deskripsi ===
  const extra = (detail[nama]?.deskripsi_tambahan) ? `<p>${detail[nama].deskripsi_tambahan}</p>` : '';
  deskripsiDiv.innerHTML = `
    <h3>${nama}</h3>
    <p><strong>Kecamatan:</strong> ${kec}</p>
    <p><strong>Keterangan:</strong> ${ket}</p>
    ${extra}
  `;

  // === Galeri Foto ===
  galeriDiv.innerHTML = '';
  const fotos = detail[nama]?.foto || [];
  if (fotos.length === 0) {
    galeriDiv.innerHTML = '<p>Belum ada foto.</p>';
  } else {
    fotos.forEach(path => {
      const figure = document.createElement('figure');
      figure.className = 'gallery-item';

      // Bungkus gambar dalam div agar rasio tetap 4:5
      const wrapper = document.createElement('div');
      wrapper.className = 'img-wrapper';

      const img = document.createElement('img');
      img.src = 'img/' + path;
      img.alt = nama;

      wrapper.appendChild(img);
      figure.appendChild(wrapper);

      // Caption (nama file tanpa ekstensi)
      const caption = document.createElement('figcaption');
      const fileName = path.split('/').pop().split('.')[0];
      caption.textContent = fileName;

      figure.appendChild(caption);
      galeriDiv.appendChild(figure);
    });
  }

  // === Metadata tabel ===
  metaTable.innerHTML = '';
  const md = detail[nama]?.metadata || {};
  const allProps = Object.assign({}, p, md);
  Object.keys(allProps).forEach(k => {
    const tr = document.createElement('tr');
    const th = document.createElement('th');
    const td = document.createElement('td');
    th.textContent = k;
    td.textContent = allProps[k];
    tr.appendChild(th);
    tr.appendChild(td);
    metaTable.appendChild(tr);
  });
}).catch(err => {
  deskripsiDiv.innerHTML = '<p>Gagal memuat data.</p>';
  console.error(err);
});

// === MODAL ZOOM FOTO ===
const modal = document.createElement('div');
modal.className = 'modal';
modal.innerHTML = `
  <span class="close-modal">&times;</span>
  <img class="modal-content" id="zoomed-img">
  <div class="modal-caption" id="zoomed-caption"></div>
`;
document.body.appendChild(modal);

const zoomImg = document.getElementById('zoomed-img');
const zoomCaption = document.getElementById('zoomed-caption');
const closeModal = modal.querySelector('.close-modal');

// Event listener klik foto di galeri
galeriDiv.addEventListener('click', e => {
  if (e.target.tagName === 'IMG') {
    zoomImg.src = e.target.src;
    zoomCaption.textContent = e.target.alt || '';
    modal.style.display = 'block';
  }
});

// Tutup modal saat klik tombol × atau area luar gambar
closeModal.onclick = () => modal.style.display = 'none';
modal.onclick = e => { if (e.target === modal) modal.style.display = 'none'; };
