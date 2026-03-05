<?php
/**
 * API Proxy untuk BMKG Prakiraan Cuaca
 * Menggunakan curl_multi untuk parallel fetching (CEPAT)
 * Mendukung seluruh provinsi Indonesia (38 kota)
 */

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');

// Cache file path
$cache_file = __DIR__ . '/cache_weather.json';
$cache_duration = 1800; // 30 menit cache

// ========================================
// Daftar 38 Kota Besar Seluruh Indonesia 
// (Mencakup semua 34 provinsi + kota besar tambahan)
// ========================================
$default_locations = [
    // Sumatera
    ['adm4' => '11.71.01.1003', 'nama' => 'Banda Aceh'],       // Aceh
    ['adm4' => '11.73.01.1001', 'nama' => 'Lhokseumawe'],      // Aceh
    ['adm4' => '12.71.01.1001', 'nama' => 'Medan'],             // Sumatera Utara
    ['adm4' => '12.75.01.1001', 'nama' => 'Binjai'],            // Sumatera Utara
    ['adm4' => '13.71.01.1001', 'nama' => 'Padang'],            // Sumatera Barat
    ['adm4' => '13.73.01.1001', 'nama' => 'Bukittinggi'],       // Sumatera Barat
    ['adm4' => '14.71.01.1001', 'nama' => 'Pekanbaru'],         // Riau
    ['adm4' => '14.72.01.1001', 'nama' => 'Dumai'],             // Riau
    ['adm4' => '15.71.01.1001', 'nama' => 'Jambi'],             // Jambi
    ['adm4' => '16.71.01.1001', 'nama' => 'Palembang'],         // Sumatera Selatan
    ['adm4' => '16.74.01.1001', 'nama' => 'Lubuklinggau'],      // Sumatera Selatan
    ['adm4' => '17.71.01.1001', 'nama' => 'Bengkulu'],          // Bengkulu
    ['adm4' => '18.71.01.1001', 'nama' => 'Bandar Lampung'],    // Lampung
    ['adm4' => '18.72.01.1001', 'nama' => 'Metro'],             // Lampung
    ['adm4' => '19.71.01.1001', 'nama' => 'Pangkal Pinang'],    // Kep. Bangka Belitung
    ['adm4' => '21.71.01.1001', 'nama' => 'Tanjung Pinang'],    // Kep. Riau
    ['adm4' => '21.72.01.1001', 'nama' => 'Batam'],             // Kep. Riau
    // Jawa
    ['adm4' => '31.71.01.1001', 'nama' => 'Jakarta Pusat'],     // DKI Jakarta
    ['adm4' => '32.73.01.1001', 'nama' => 'Bandung'],           // Jawa Barat
    ['adm4' => '32.71.01.1001', 'nama' => 'Bogor'],             // Jawa Barat
    ['adm4' => '32.75.01.1001', 'nama' => 'Bekasi'],            // Jawa Barat
    ['adm4' => '32.74.01.1001', 'nama' => 'Cirebon'],           // Jawa Barat
    ['adm4' => '32.76.01.1001', 'nama' => 'Depok'],             // Jawa Barat
    ['adm4' => '33.74.01.1001', 'nama' => 'Semarang'],          // Jawa Tengah
    ['adm4' => '33.72.01.1001', 'nama' => 'Surakarta'],         // Jawa Tengah
    ['adm4' => '33.75.01.1001', 'nama' => 'Pekalongan'],        // Jawa Tengah
    ['adm4' => '34.71.01.1001', 'nama' => 'Yogyakarta'],        // DI Yogyakarta
    ['adm4' => '35.78.01.1001', 'nama' => 'Surabaya'],          // Jawa Timur
    ['adm4' => '35.73.01.1001', 'nama' => 'Malang'],            // Jawa Timur
    ['adm4' => '35.74.01.1001', 'nama' => 'Kediri'],            // Jawa Timur
    ['adm4' => '36.71.01.1001', 'nama' => 'Tangerang'],         // Banten
    ['adm4' => '36.72.01.1001', 'nama' => 'Cilegon'],           // Banten
    ['adm4' => '36.73.01.1001', 'nama' => 'Serang'],            // Banten
    // Kalimantan
    ['adm4' => '61.71.01.1001', 'nama' => 'Pontianak'],         // Kalimantan Barat
    ['adm4' => '61.72.01.1001', 'nama' => 'Singkawang'],        // Kalimantan Barat
    ['adm4' => '62.71.01.1001', 'nama' => 'Palangkaraya'],      // Kalimantan Tengah
    ['adm4' => '63.71.01.1001', 'nama' => 'Banjarmasin'],       // Kalimantan Selatan
    ['adm4' => '63.72.01.1001', 'nama' => 'Banjarbaru'],        // Kalimantan Selatan
    ['adm4' => '64.71.01.1001', 'nama' => 'Balikpapan'],        // Kalimantan Timur
    ['adm4' => '64.72.01.1001', 'nama' => 'Samarinda'],         // Kalimantan Timur
    ['adm4' => '65.71.01.1001', 'nama' => 'Tarakan'],           // Kalimantan Utara
    // Sulawesi
    ['adm4' => '71.71.01.1001', 'nama' => 'Manado'],            // Sulawesi Utara
    ['adm4' => '71.72.01.1001', 'nama' => 'Bitung'],            // Sulawesi Utara
    ['adm4' => '72.71.01.1001', 'nama' => 'Palu'],              // Sulawesi Tengah
    ['adm4' => '73.71.01.1001', 'nama' => 'Makassar'],          // Sulawesi Selatan
    ['adm4' => '73.73.01.1001', 'nama' => 'Palopo'],            // Sulawesi Selatan
    ['adm4' => '74.71.01.1001', 'nama' => 'Kendari'],           // Sulawesi Tenggara
    ['adm4' => '75.71.01.1001', 'nama' => 'Gorontalo'],         // Gorontalo
    ['adm4' => '76.71.01.1001', 'nama' => 'Mamuju'],            // Sulawesi Barat
    // Bali & Nusa Tenggara
    ['adm4' => '51.71.01.1001', 'nama' => 'Denpasar'],          // Bali
    ['adm4' => '52.71.01.1001', 'nama' => 'Mataram'],           // NTB
    ['adm4' => '52.72.01.1001', 'nama' => 'Bima'],              // NTB
    ['adm4' => '53.71.01.1001', 'nama' => 'Kupang'],            // NTT
    // Maluku & Papua
    ['adm4' => '81.71.01.1001', 'nama' => 'Ambon'],             // Maluku
    ['adm4' => '81.72.01.1001', 'nama' => 'Tual'],              // Maluku
    ['adm4' => '82.71.01.1001', 'nama' => 'Ternate'],           // Maluku Utara
    ['adm4' => '82.72.01.1001', 'nama' => 'Tidore'],            // Maluku Utara
    ['adm4' => '91.71.01.1001', 'nama' => 'Jayapura'],          // Papua
    ['adm4' => '92.71.01.1002', 'nama' => 'Manokwari'],         // Papua Barat
    ['adm4' => '93.71.01.1001', 'nama' => 'Sorong'],            // Papua Barat Daya
    ['adm4' => '94.71.01.1001', 'nama' => 'Merauke'],           // Papua Selatan
    ['adm4' => '95.71.01.1001', 'nama' => 'Nabire'],            // Papua Tengah
    ['adm4' => '96.71.01.1001', 'nama' => 'Sentani'],           // Papua Pegunungan
];

$mode = isset($_GET['mode']) ? $_GET['mode'] : 'all';
$adm4_param = isset($_GET['adm4']) ? $_GET['adm4'] : '';

// ========================================
// Mode: single location
// ========================================
if ($mode === 'single' && !empty($adm4_param)) {
    $data = fetchSingleWeather($adm4_param);
    if ($data !== null) {
        echo json_encode(['success' => true, 'data' => [$data]]);
    } else {
        echo json_encode(['success' => false, 'error' => 'Gagal mengambil data untuk ' . $adm4_param]);
    }
    exit;
}

// ========================================
// Mode: all — Cek cache dulu
// ========================================
if (file_exists($cache_file)) {
    $cache_time = filemtime($cache_file);
    if (time() - $cache_time < $cache_duration) {
        // Cache masih valid, langsung kirim
        readfile($cache_file);
        exit;
    }
}

// Cache expired atau belum ada, fetch baru pakai curl_multi
$results = fetchAllWeatherParallel($default_locations);

$response = [
    'success' => true,
    'timestamp' => date('Y-m-d H:i:s'),
    'total' => count($results),
    'data' => $results
];

$json = json_encode($response);

// Simpan cache
file_put_contents($cache_file, $json);

echo $json;

// ========================================
// FUNCTIONS
// ========================================

/**
 * Fetch satu lokasi (untuk mode single)
 */
function fetchSingleWeather($adm4) {
    $url = "https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=" . urlencode($adm4);
    $ctx = stream_context_create(['http' => ['timeout' => 15]]);
    $res = @file_get_contents($url, false, $ctx);
    if ($res === false) return null;
    $data = json_decode($res, true);
    return ($data !== null) ? $data : null;
}

/**
 * Fetch SEMUA lokasi secara PARALEL menggunakan curl_multi
 * Jauh lebih cepat daripada sequential!
 */
function fetchAllWeatherParallel($locations) {
    $multi = curl_multi_init();
    $handles = [];

    foreach ($locations as $i => $loc) {
        $url = "https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=" . urlencode($loc['adm4']);
        $ch = curl_init();
        curl_setopt_array($ch, [
            CURLOPT_URL => $url,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 15,
            CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_USERAGENT => 'WeatherMonitoringDashboard/1.0'
        ]);
        curl_multi_add_handle($multi, $ch);
        $handles[$i] = $ch;
    }

    // Execute all requests in parallel
    $running = null;
    do {
        $status = curl_multi_exec($multi, $running);
        if ($running > 0) {
            curl_multi_select($multi, 1.0);
        }
    } while ($running > 0 && $status === CURLM_OK);

    // Collect results
    $results = [];
    foreach ($handles as $i => $ch) {
        $response = curl_multi_getcontent($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);

        if ($httpCode === 200 && $response) {
            $data = json_decode($response, true);
            if ($data !== null) {
                $results[] = $data;
            }
        }

        curl_multi_remove_handle($multi, $ch);
        curl_close($ch);
    }

    curl_multi_close($multi);
    return $results;
}
