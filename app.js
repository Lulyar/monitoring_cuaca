/**
 * =============================================
 * WEATHER MONITORING GIS DASHBOARD
 * Main Application Logic
 * =============================================
 */

// ---- State ----
let map;
let markers = [];
let weatherData = [];
let activeMarkerIndex = null;
let currentPage = 1;
let itemsPerPage = 5;
let filteredData = [];

// ---- Weather color mapping ----
const WEATHER_COLORS = {
    0: '#FFD700',    // Cerah
    1: '#FFD700',    // Cerah
    2: '#87CEEB',    // Cerah Berawan
    3: '#708090',    // Berawan
    4: '#4682B4',    // Berawan Tebal (Overcast handled as Berawan)
    5: '#4682B4',    // Hujan Ringan
    10: '#4682B4',   // Hujan Ringan
    45: '#708090',   // Kabut
    60: '#1E90FF',   // Hujan Sedang
    61: '#1E90FF',   // Hujan Sedang
    63: '#0000CD',   // Hujan Lebat
    80: '#1E90FF',   // Hujan Lokal (isolated shower)
    95: '#FF4500',   // Hujan Petir
    97: '#FF4500',   // Hujan Petir
};

// ---- Temperature color ----
function getTempClass(t) {
    if (t >= 35) return 'temp-hot';
    if (t >= 30) return 'temp-warm';
    if (t >= 26) return 'temp-mild';
    if (t >= 22) return 'temp-cool';
    return 'temp-cold';
}

function getTempColor(t) {
    if (t >= 35) return '#ff6b6b';
    if (t >= 30) return '#ffa94d';
    if (t >= 26) return '#ffd43b';
    if (t >= 22) return '#69db7c';
    return '#74c0fc';
}

function getWeatherColor(code) {
    return WEATHER_COLORS[code] || '#708090';
}

// ---- Weather category for filtering ----
function getWeatherCategory(code) {
    if (code <= 1) return 'cerah';
    if (code <= 4 || code === 45) return 'berawan';
    return 'hujan';
}

// ---- Get today's forecast summary from allCuaca ----
function getTodayForecast(allCuaca) {
    if (!allCuaca || allCuaca.length === 0) return '—';
    
    const now = new Date();
    const target = new Date(now.getTime() + 2 * 60 * 60 * 1000); // 2 jam ke depan
    const allEntries = allCuaca.flat();
    
    // Cari entry terdekat dengan 2 jam dari sekarang
    let closest = allEntries[0];
    let minDiff = Infinity;
    allEntries.forEach(e => {
        const dt = new Date(e.local_datetime.replace(' ', 'T'));
        const diff = Math.abs(dt - target);
        if (diff < minDiff) {
            minDiff = diff;
            closest = e;
        }
    });
    
    return closest?.weather_desc || '—';
}

// ---- Initialize App ----
document.addEventListener('DOMContentLoaded', () => {
    initMap();
    loadWeatherData();
    setupEventListeners();
});

// ---- Map Initialization ----
function initMap() {
    map = L.map('map', {
        center: [-2.5, 118],
        zoom: 5,
        minZoom: 4,
        maxZoom: 18,
        zoomControl: true,
        attributionControl: true
    });

    // Use CartoDB dark tiles for dark theme
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>',
        subdomains: 'abcd',
        maxZoom: 20
    }).addTo(map);
}

// ---- Fetch Weather Data ----
async function loadWeatherData() {
    showLoading(true);
    const btn = document.getElementById('btnRefresh');
    btn.classList.add('loading');

    try {
        const response = await fetch('api.php?mode=all');
        if (!response.ok) throw new Error('Gagal memuat data');
        const result = await response.json();

        if (result.success && result.data) {
            weatherData = processWeatherData(result.data);
            renderMarkers();
            renderTable();
            updateStats();
            updateTimestamp();
        } else {
            showError('Data cuaca tidak tersedia.');
        }
    } catch (err) {
        console.error('Error loading weather data:', err);
        showError('Gagal memuat data. Pastikan PHP server berjalan.');
    } finally {
        showLoading(false);
        btn.classList.remove('loading');
    }
}

// ---- Process API Response ----
function processWeatherData(rawData) {
    const processed = [];

    rawData.forEach(item => {
        const loc = item.lokasi || (item.data && item.data[0] && item.data[0].lokasi);
        if (!loc) return;

        // Get the latest/current weather (first item from first day)
        let currentWeather = null;
        const cuacaData = item.data ? item.data[0].cuaca : null;

        if (cuacaData && cuacaData.length > 0) {
            // Flatten all weather entries and find the closest to current time
            const allEntries = cuacaData.flat();
            const now = new Date();
            let closest = allEntries[0];
            let minDiff = Infinity;

            allEntries.forEach(entry => {
                const entryTime = new Date(entry.local_datetime.replace(' ', 'T'));
                const diff = Math.abs(now - entryTime);
                if (diff < minDiff) {
                    minDiff = diff;
                    closest = entry;
                }
            });

            currentWeather = closest;
        }

        if (currentWeather) {
            processed.push({
                lokasi: {
                    desa: loc.desa || 'N/A',
                    kecamatan: loc.kecamatan || 'N/A',
                    kotkab: loc.kotkab || 'N/A',
                    provinsi: loc.provinsi || 'N/A',
                    lat: parseFloat(loc.lat),
                    lon: parseFloat(loc.lon),
                },
                cuaca: currentWeather,
                allCuaca: cuacaData
            });
        }
    });

    return processed;
}

// ---- Render Map Markers ----
function renderMarkers() {
    // Clear existing markers
    markers.forEach(m => map.removeLayer(m));
    markers = [];

    weatherData.forEach((item, index) => {
        const { lokasi, cuaca } = item;
        const weatherColor = getWeatherColor(cuaca.weather);
        const tempColor = getTempColor(cuaca.t);

        // Create custom div icon
        const icon = L.divIcon({
            className: 'weather-marker-wrapper',
            html: `
                <div class="weather-marker" style="background: ${weatherColor}; box-shadow: 0 0 14px ${weatherColor}80;">
                    <img src="${fixImageUrl(cuaca.image)}" alt="${cuaca.weather_desc}" onerror="this.style.display='none'">
                    <span class="weather-marker-label">${cuaca.t}°C</span>
                </div>
            `,
            iconSize: [44, 56],
            iconAnchor: [22, 44],
            popupAnchor: [0, -44]
        });

        const marker = L.marker([lokasi.lat, lokasi.lon], { icon })
            .addTo(map)
            .on('click', () => {
                highlightTableRow(index);
            });

        // Build popup content
        const popupHtml = buildPopupHtml(item);
        marker.bindPopup(popupHtml, {
            maxWidth: 300,
            closeButton: true
        });

        markers.push(marker);
    });
}

// ---- Build Popup HTML ----
function buildPopupHtml(item) {
    const { lokasi, cuaca } = item;
    const tempClass = getTempClass(cuaca.t);
    const tempColor = getTempColor(cuaca.t);

    return `
        <div class="popup-content">
            <div class="popup-header">
                <img class="popup-weather-icon" src="${fixImageUrl(cuaca.image)}" alt="${cuaca.weather_desc}" onerror="this.style.display='none'">
                <div class="popup-title-group">
                    <div class="popup-title">${lokasi.kotkab}</div>
                    <div class="popup-subtitle">${lokasi.kecamatan}, ${lokasi.provinsi}</div>
                </div>
                <div class="popup-temp" style="color: ${tempColor}">${cuaca.t}°</div>
            </div>
            <div class="popup-grid">
                <div class="popup-stat">
                    <span class="popup-stat-label">Cuaca</span>
                    <span class="popup-stat-value">${cuaca.weather_desc}</span>
                </div>
                <div class="popup-stat">
                    <span class="popup-stat-label">Kelembapan</span>
                    <span class="popup-stat-value">${cuaca.hu}%</span>
                </div>
                <div class="popup-stat">
                    <span class="popup-stat-label">Kec. Angin</span>
                    <span class="popup-stat-value">${cuaca.ws} km/j</span>
                </div>
                <div class="popup-stat">
                    <span class="popup-stat-label">Arah Angin</span>
                    <span class="popup-stat-value">${cuaca.wd} → ${cuaca.wd_to}</span>
                </div>
                <div class="popup-stat">
                    <span class="popup-stat-label">Jarak Pandang</span>
                    <span class="popup-stat-value">${cuaca.vs_text}</span>
                </div>
                <div class="popup-stat">
                    <span class="popup-stat-label">Tutup Awan</span>
                    <span class="popup-stat-value">${cuaca.tcc}%</span>
                </div>
            </div>
            <div class="popup-time">Waktu: ${formatDateTime(cuaca.local_datetime)}</div>
        </div>
    `;
}

// ---- Render Table ----
function renderTable() {
    const tbody = document.getElementById('weatherTableBody');
    const searchTerm = document.getElementById('searchInput').value.toLowerCase();
    const filterCuaca = document.getElementById('filterCuaca').value;

    filteredData = weatherData.map((item, idx) => ({ ...item, _origIndex: idx })).filter(item => {
        const matchSearch = !searchTerm ||
            item.lokasi.kotkab.toLowerCase().includes(searchTerm) ||
            item.lokasi.kecamatan.toLowerCase().includes(searchTerm) ||
            item.lokasi.provinsi.toLowerCase().includes(searchTerm) ||
            item.lokasi.desa.toLowerCase().includes(searchTerm);

        const matchFilter = filterCuaca === 'all' ||
            getWeatherCategory(item.cuaca.weather) === filterCuaca;

        return matchSearch && matchFilter;
    });

    if (filteredData.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6">
                    <div class="no-results">
                        <span class="no-results-icon">🔍</span>
                        <span class="no-results-text">Tidak ada data yang cocok</span>
                    </div>
                </td>
            </tr>
        `;
        document.getElementById('eventCount').textContent = '0 lokasi';
        updatePagination(0, 1);
        return;
    }

    const totalPages = Math.max(1, Math.ceil(filteredData.length / itemsPerPage));
    if (currentPage > totalPages) currentPage = totalPages;
    const startIdx = (currentPage - 1) * itemsPerPage;
    const pageData = filteredData.slice(startIdx, startIdx + itemsPerPage);

    document.getElementById('eventCount').textContent = `${filteredData.length} lokasi`;

    tbody.innerHTML = pageData.map((item) => {
        const { lokasi, cuaca, _origIndex } = item;
        const tempClass = getTempClass(cuaca.t);

        return `
            <tr data-index="${_origIndex}" onclick="zoomToLocation(${_origIndex})" class="${_origIndex === activeMarkerIndex ? 'active' : ''}">
                <td>
                    <div class="cell-weather">
                        <img class="weather-icon-img" src="${fixImageUrl(cuaca.image)}" alt="${cuaca.weather_desc}" onerror="this.style.display='none'">
                        <span class="weather-desc">${cuaca.weather_desc}</span>
                    </div>
                </td>
                <td>
                    <span class="cell-temp ${tempClass}">${cuaca.t}°C</span>
                </td>
                <td>
                    <div class="cell-location">
                        <span class="location-name">${lokasi.kotkab}</span>
                        <span class="location-detail">${lokasi.kecamatan}, ${lokasi.provinsi}</span>
                    </div>
                </td>
                <td>${cuaca.hu}%</td>
                <td>
                    <div class="cell-wind">
                        <span class="wind-speed">${cuaca.ws} km/j</span>
                        <span class="wind-dir">dari ${cuaca.wd}</span>
                    </div>
                </td>
                <td><span class="cell-forecast">${getTodayForecast(item.allCuaca)}</span></td>
            </tr>
        `;
    }).join('');

    updatePagination(totalPages, currentPage);
}

// ---- Pagination ----
function updatePagination(totalPages, page) {
    document.getElementById('btnPrev').disabled = page <= 1;
    document.getElementById('btnNext').disabled = page >= totalPages;
    document.getElementById('pageInfo').textContent = `Halaman ${page} dari ${totalPages}`;
}

function changePage(delta) {
    const totalPages = Math.max(1, Math.ceil(filteredData.length / itemsPerPage));
    const newPage = currentPage + delta;
    if (newPage < 1 || newPage > totalPages) return;
    currentPage = newPage;
    renderTable();
}

// ---- Zoom to Location ----
function zoomToLocation(index) {
    if (index < 0 || index >= weatherData.length) return;

    const item = weatherData[index];
    map.flyTo([item.lokasi.lat, item.lokasi.lon], 12, {
        duration: 1.2
    });

    // Open popup
    if (markers[index]) {
        markers[index].openPopup();
    }

    highlightTableRow(index);
}

// ---- Highlight Table Row ----
function highlightTableRow(index) {
    activeMarkerIndex = index;

    // Update active class on rows
    document.querySelectorAll('.weather-table tbody tr').forEach(row => {
        row.classList.remove('active');
        if (parseInt(row.dataset.index) === index) {
            row.classList.add('active');
            // Scroll row into view
            row.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    });
}

// ---- Update Stats ----
function updateStats() {
    document.getElementById('statTotal').textContent = weatherData.length;

    if (weatherData.length > 0) {
        const avgTemp = (weatherData.reduce((sum, d) => sum + (d.cuaca.t || 0), 0) / weatherData.length).toFixed(1);
        const avgHu = (weatherData.reduce((sum, d) => sum + (d.cuaca.hu || 0), 0) / weatherData.length).toFixed(0);

        document.getElementById('statAvgTemp').textContent = avgTemp + '°C';
        document.getElementById('statAvgHumidity').textContent = avgHu + '%';
    }
}

// ---- Update Timestamp ----
function updateTimestamp() {
    const now = new Date();
    const formatted = now.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
    }) + ', ' + now.toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });

    document.getElementById('lastUpdate').textContent = 'Terakhir diperbarui: ' + formatted;
}

// ---- Event Listeners ----
function setupEventListeners() {
    // Refresh button
    document.getElementById('btnRefresh').addEventListener('click', () => {
        loadWeatherData();
    });

    // Search input
    let searchTimeout;
    document.getElementById('searchInput').addEventListener('input', () => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            currentPage = 1;
            renderTable();
            updateMarkerVisibility();
        }, 300);
    });

    // Filter dropdown
    document.getElementById('filterCuaca').addEventListener('change', () => {
        currentPage = 1;
        renderTable();
        updateMarkerVisibility();
    });

    // Theme toggle
    initTheme();
    document.getElementById('themeToggle').addEventListener('click', toggleTheme);
}

// ---- Theme ----
function initTheme() {
    const saved = localStorage.getItem('weather-theme') || 'dark';
    applyTheme(saved);
}

function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') || 'dark';
    const next = current === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    localStorage.setItem('weather-theme', next);
}

function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const icon = document.getElementById('themeIcon');
    if (theme === 'light') {
        icon.setAttribute('icon', 'mdi:white-balance-sunny');
    } else {
        icon.setAttribute('icon', 'mdi:weather-night');
    }
}

// ---- Update marker visibility based on filters ----
function updateMarkerVisibility() {
    const searchTerm = document.getElementById('searchInput').value.toLowerCase();
    const filterCuaca = document.getElementById('filterCuaca').value;

    weatherData.forEach((item, idx) => {
        const matchSearch = !searchTerm ||
            item.lokasi.kotkab.toLowerCase().includes(searchTerm) ||
            item.lokasi.kecamatan.toLowerCase().includes(searchTerm) ||
            item.lokasi.provinsi.toLowerCase().includes(searchTerm) ||
            item.lokasi.desa.toLowerCase().includes(searchTerm);

        const matchFilter = filterCuaca === 'all' ||
            getWeatherCategory(item.cuaca.weather) === filterCuaca;

        if (markers[idx]) {
            if (matchSearch && matchFilter) {
                markers[idx].setOpacity(1);
            } else {
                markers[idx].setOpacity(0.15);
            }
        }
    });
}

// ---- Show/Hide Loading ----
function showLoading(show) {
    const overlay = document.getElementById('loadingOverlay');
    if (show) {
        overlay.classList.remove('hidden');
    } else {
        overlay.classList.add('hidden');
    }
}

// ---- Show Error ----
function showError(msg) {
    const tbody = document.getElementById('weatherTableBody');
    tbody.innerHTML = `
        <tr>
            <td colspan="6">
                <div class="no-results">
                    <span class="no-results-icon">⚠️</span>
                    <span class="no-results-text">${msg}</span>
                </div>
            </td>
        </tr>
    `;
}

// ---- Fix image URL (handle spaces) ----
function fixImageUrl(url) {
    if (!url) return '';
    return url.replace(/ /g, '%20');
}

// ---- Format datetime ----
function formatDateTime(dtStr) {
    if (!dtStr) return 'N/A';
    try {
        const dt = new Date(dtStr.replace(' ', 'T'));
        return dt.toLocaleDateString('id-ID', {
            day: 'numeric',
            month: 'short',
            year: 'numeric'
        }) + ' ' + dt.toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit'
        });
    } catch {
        return dtStr;
    }
}
