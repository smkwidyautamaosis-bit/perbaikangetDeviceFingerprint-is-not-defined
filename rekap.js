/*
 * Nama File: rekap.js
 * Proyek: Redesign Aplikasi Absensi SMK Widya Utama
 * Deskripsi: Logika untuk halaman Laporan Rekap Kehadiran dengan deteksi hari libur nasional otomatis.
 * Versi: 4.0 (Integrasi API Hari Libur Nasional dengan Caching)
*/

// Variabel global untuk menyimpan data rekap terakhir
let currentRekapData = null;

// Inisialisasi saat halaman dimuat
document.addEventListener('DOMContentLoaded', () => {
    initializeRecapFilters();

    const lihatRekapBtn = document.getElementById('lihat-rekap-btn');
    if(lihatRekapBtn) {
        lihatRekapBtn.addEventListener('click', loadRecap);
    }

    const downloadBtn = document.getElementById('download-excel-btn');
    if (downloadBtn) {
        downloadBtn.addEventListener('click', downloadRekapExcel);
    }
});

// === FUNGSI BARU: Manajemen Hari Libur Nasional ===

/**
 * Mengambil daftar hari libur nasional untuk tahun tertentu,
 * dengan sistem caching di localStorage untuk efisiensi.
 * @param {string|number} year - Tahun yang akan diperiksa.
 * @returns {Promise<string[]>} - Promise yang resolve dengan array tanggal libur (format YYYY-MM-DD).
 */
async function getNationalHolidays(year) {
    const cacheKey = `holidays_${year}`;
    const cachedData = localStorage.getItem(cacheKey);

    // 1. Cek data di cache terlebih dahulu
    if (cachedData) {
        console.log(`[Cache] Menggunakan data hari libur dari cache untuk tahun ${year}.`);
        return JSON.parse(cachedData);
    }

    // 2. Jika tidak ada di cache, ambil dari API
    console.log(`[API] Mengambil data hari libur dari internet untuk tahun ${year}...`);
    const apiUrl = `https://api-harilibur.vercel.app/api?year=${year}`;
    
    try {
        const response = await fetch(apiUrl);
        if (!response.ok) {
            throw new Error(`Gagal mengambil data dari API (Status: ${response.status})`);
        }
        const data = await response.json();
        
        // 3. Proses data dan format ke YYYY-MM-DD
        const holidays = data
            .filter(item => item.is_national_holiday)
            .map(item => item.holiday_date.split('T')[0]); // Ambil bagian tanggal saja

        // 4. Simpan ke cache untuk penggunaan selanjutnya
        localStorage.setItem(cacheKey, JSON.stringify(holidays));
        console.log(`[Cache] Berhasil menyimpan ${holidays.length} hari libur untuk tahun ${year}.`);
        
        return holidays;
    } catch (error) {
        console.error("Gagal mengambil data hari libur:", error);
        showToast("Gagal mengambil data hari libur. Cek koneksi internet.", "error");
        return []; // Kembalikan array kosong jika gagal
    }
}


function initializeRecapFilters() {
    const periodeFilter = document.getElementById('rekap-periode-filter');
    const bulanContainer = document.getElementById('bulan-filter-container');
    const tahunFilter = document.getElementById('rekap-tahun-filter');
    
    if (!periodeFilter || !bulanContainer) return;

    populateTahunDropdown('rekap-tahun-filter');
    populateBulanDropdown('rekap-bulan-filter');
    populateKelasDropdown('rekap-kelas-filter'); 

    bulanContainer.style.display = 'block';
    tahunFilter.value = new Date().getFullYear(); 

    periodeFilter.addEventListener('change', () => {
        if (periodeFilter.value === 'tahunan') {
            bulanContainer.style.display = 'none';
        } else {
            bulanContainer.style.display = 'block';
        }
    });
}

async function loadRecap() {
    const periode = document.getElementById('rekap-periode-filter').value;
    const tahun = document.getElementById('rekap-tahun-filter').value;
    const bulan = document.getElementById('rekap-bulan-filter').value;
    const kelas = document.getElementById('rekap-kelas-filter').value;
    
    const hasilContainer = document.getElementById('hasil-rekap-container');
    const placeholder = document.getElementById('rekap-placeholder');
    const tableBody = document.getElementById('rekap-table-body');

    if (!kelas) {
        showToast("Silakan pilih kelas terlebih dahulu.", "error");
        return;
    }

    hasilContainer.style.display = 'none';
    placeholder.style.display = 'block';
    tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center;">Memuat data & hari libur...</td></tr>';
    currentRekapData = null;

    try {
        // --- PERUBAHAN: Panggil fungsi untuk mendapatkan hari libur ---
        const holidays = await getNationalHolidays(tahun);

        const siswaSnapshot = await db.collection('siswa').doc(kelas).collection('data').get();
        if (siswaSnapshot.empty) {
            tableBody.innerHTML = `<tr><td colspan="7" style="text-align:center;">Tidak ada data siswa di kelas ${kelas.replace(/_/g, ' ')}.</td></tr>`;
            return;
        }

        let rekapData = {};
        siswaSnapshot.forEach(doc => {
            const siswa = doc.data();
            rekapData[siswa.nis] = { nama: siswa.nama, hadir: 0, telat: 0, sakitIzin: 0, alpha: 0 };
        });
        
        const absensiSnapshot = await db.collectionGroup('data').get();
        
        absensiSnapshot.forEach(doc => {
            const absensi = doc.data();
            
            if (absensi.kelas === kelas && absensi.timestamp && absensi.timestamp.toDate) {
                const absensiDate = absensi.timestamp.toDate();
                let shouldCount = false;

                if (periode === 'tahunan' && absensiDate.getFullYear() == tahun) {
                    shouldCount = true;
                } else if (periode === 'bulanan' && absensiDate.getFullYear() == tahun && absensiDate.getMonth() == (bulan - 1)) {
                    shouldCount = true;
                }

                if (shouldCount && rekapData[absensi.nis]) {
                    if (absensi.status === 'Hadir') {
                        rekapData[absensi.nis].hadir++;
                    } else if (absensi.status === 'Hadir (Telat)') {
                        rekapData[absensi.nis].hadir++;
                        rekapData[absensi.nis].telat++;
                    } else if (absensi.status === 'Sakit' || absensi.status === 'Izin') {
                        rekapData[absensi.nis].sakitIzin++;
                    } else if (absensi.status === 'Alpha') {
                        rekapData[absensi.nis].alpha++;
                    }
                }
            }
        });
        
        // --- PERUBAHAN: Kirim data libur ke fungsi hitungHariSekolah ---
        const totalHariSekolah = hitungHariSekolah(tahun, bulan, kelas, periode, holidays);

        Object.keys(rekapData).forEach(nis => {
            const data = rekapData[nis];
            if (totalHariSekolah > 0) {
                data.persentase = ((data.hadir / totalHariSekolah) * 100).toFixed(1);
            } else {
                data.persentase = '0.0';
            }
        });

        currentRekapData = rekapData;
        renderRekapTable(rekapData);
        renderRekapChart(rekapData);
        
        placeholder.style.display = 'none';
        hasilContainer.style.display = 'block';

    } catch (error) {
        console.error("Gagal memuat rekap:", error);
        tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center;">Terjadi kesalahan.</td></tr>';
        showToast("Gagal memuat rekap.", "error");
    }
}

function renderRekapTable(rekapData) {
    const tableBody = document.getElementById('rekap-table-body');
    tableBody.innerHTML = '';
    const sortedNis = Object.keys(rekapData).sort();

    if (sortedNis.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center;">Tidak ada data untuk ditampilkan.</td></tr>';
        return;
    }

    sortedNis.forEach(nis => {
        const data = rekapData[nis];
        
        // --- PERUBAHAN: Nama siswa menjadi link ke profil.html ---
        const namaSiswaHTML = `<a href="profil.html?nis=${nis}" class="student-link">${data.nama}</a>`;

        tableBody.innerHTML += `
            <tr>
                <td>${nis}</td>
                <td>${namaSiswaHTML}</td>
                <td>${data.hadir}</td>
                <td>${data.telat}</td>
                <td>${data.sakitIzin}</td>
                <td>${data.alpha}</td>
                <td>${data.persentase}%</td>
            </tr>
        `;
    });
}

// --- PERUBAHAN: Fungsi hitungHariSekolah kini menerima daftar hari libur ---
function hitungHariSekolah(tahun, bulan, kelas, periode, holidays) {
    const isKelasX = kelas.startsWith('X_');
    const hariSekolah = isKelasX ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5];
    const holidaysSet = new Set(holidays); // Gunakan Set untuk pencarian lebih cepat O(1)
    
    let totalHari = 0;
    const formatDate = (d) => {
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    if (periode === 'tahunan') {
        for (let m = 0; m < 12; m++) {
            const startDate = new Date(tahun, m, 1);
            const endDate = new Date(tahun, m + 1, 0);
            for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
                const formattedDate = formatDate(d);
                // Cek apakah hari ini adalah hari sekolah DAN BUKAN hari libur
                if (hariSekolah.includes(d.getDay()) && !holidaysSet.has(formattedDate)) {
                    totalHari++;
                }
            }
        }
    } else { // Asumsi 'bulanan'
        if (!bulan) return 0;
        const startDate = new Date(tahun, bulan - 1, 1);
        const endDate = new Date(tahun, bulan, 0);

        for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
            const formattedDate = formatDate(d);
            // Cek apakah hari ini adalah hari sekolah DAN BUKAN hari libur
            if (hariSekolah.includes(d.getDay()) && !holidaysSet.has(formattedDate)) {
                totalHari++;
            }
        }
    }
    return totalHari;
}

// === Fungsi Grafik (Chart.js) ===
let rekapChartInstance = null;
function renderRekapChart(rekapData) {
    const ctx = document.getElementById('rekapChart').getContext('2d');
    if (rekapChartInstance) {
        rekapChartInstance.destroy();
    }

    const sortedNis = Object.keys(rekapData).sort();
    const labels = sortedNis.map(nis => rekapData[nis].nama);
    const dataPoints = sortedNis.map(nis => rekapData[nis].persentase);

    rekapChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Persentase Kehadiran (%)',
                data: dataPoints,
                backgroundColor: 'rgba(106, 90, 224, 0.7)',
                borderColor: 'rgba(106, 90, 224, 1)',
                borderWidth: 1
            }]
        },
        options: {
            scales: {
                y: {
                    beginAtZero: true,
                    max: 100
                }
            },
            responsive: true,
            maintainAspectRatio: false
        }
    });
}

// === Fungsi Export Excel (SheetJS) ===
function downloadRekapExcel() {
    if (!currentRekapData) {
        showToast("Tidak ada data untuk diunduh.", "error");
        return;
    }

    const kelasNama = document.getElementById('rekap-kelas-filter').selectedOptions[0].text;
    const periode = document.getElementById('rekap-periode-filter').value;
    const bulanNama = document.getElementById('rekap-bulan-filter').selectedOptions[0].text;
    const tahun = document.getElementById('rekap-tahun-filter').value;

    const header = [
        ["REKAPITULASI KEHADIRAN SISWA"],
        [`Kelas: ${kelasNama}`],
        [`Periode: ${periode === 'bulanan' ? `${bulanNama} ${tahun}` : `Tahun ${tahun}`}`],
        [], // Baris kosong
        ["NIS", "Nama", "Total Hadir", "Total Telat", "Total Sakit/Izin", "Total Alpha", "Persentase Kehadiran (%)"]
    ];

    const data = Object.entries(currentRekapData).sort().map(([nis, d]) => [
        nis, d.nama, d.hadir, d.telat, d.sakitIzin, d.alpha, `${d.persentase}%`
    ]);

    const worksheet = XLSX.utils.aoa_to_sheet([...header, ...data]);

    worksheet['!cols'] = [
        { wch: 15 }, { wch: 30 }, { wch: 12 }, { wch: 12 }, { wch: 15 }, { wch: 12 }, { wch: 20 }
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, kelasNama.replace(/ /g, '_'));

    const fileName = `Rekap_Kehadiran_${kelasNama.replace(/ /g, '_')}_${periode === 'bulanan' ? bulanNama : ''}_${tahun}.xlsx`;
    XLSX.writeFile(workbook, fileName);
}
