/*
 * Nama File: location.js
 * Deskripsi: Helper untuk fungsi terkait geolokasi.
 * Versi: 1.0
*/

/**
 * Mendapatkan koordinat GPS pengguna saat ini.
 * @returns {Promise<{latitude: number, longitude: number}>} Promise yang resolve dengan objek koordinat.
 */
function getCurrentLocation() {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
            reject(new Error('Geolocation tidak didukung oleh browser Anda.'));
            return;
        }

        navigator.geolocation.getCurrentPosition(
            (position) => {
                resolve({
                    latitude: position.coords.latitude,
                    longitude: position.coords.longitude
                });
            },
            (error) => {
                let errorMessage = 'Gagal mendapatkan lokasi. ';
                switch (error.code) {
                    case error.PERMISSION_DENIED:
                        errorMessage += 'Anda menolak izin lokasi.';
                        break;
                    case error.POSITION_UNAVAILABLE:
                        errorMessage += 'Informasi lokasi tidak tersedia.';
                        break;
                    case error.TIMEOUT:
                        errorMessage += 'Waktu permintaan lokasi habis.';
                        break;
                    default:
                        errorMessage += 'Terjadi kesalahan tidak diketahui.';
                        break;
                }
                reject(new Error(errorMessage));
            },
            {
                enableHighAccuracy: true, // Meminta akurasi terbaik
                timeout: 10000,           // Batas waktu 10 detik
                maximumAge: 0             // Jangan gunakan cache lokasi
            }
        );
    });
}

/**
 * Menghitung jarak antara dua titik koordinat GPS dalam meter menggunakan formula Haversine.
 * @param {{latitude: number, longitude: number}} coords1 - Koordinat titik pertama.
 * @param {{latitude: number, longitude: number}} coords2 - Koordinat titik kedua.
 * @returns {number} Jarak dalam meter.
 */
function calculateDistance(coords1, coords2) {
    const R = 6371e3; // Radius bumi dalam meter
    const φ1 = coords1.latitude * Math.PI / 180;
    const φ2 = coords2.latitude * Math.PI / 180;
    const Δφ = (coords2.latitude - coords1.latitude) * Math.PI / 180;
    const Δλ = (coords2.longitude - coords1.longitude) * Math.PI / 180;

    const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
              Math.cos(φ1) * Math.cos(φ2) *
              Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c; // Jarak dalam meter
}

