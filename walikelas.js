/*
 * Nama File: walikelas.js
 * Deskripsi: Logika untuk dasbor Wali Kelas.
 * Versi: 3.0 (Dasbor Disederhanakan: Fokus pada Pemantauan & Input Manual)
*/

document.addEventListener('DOMContentLoaded', () => {
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'wali_kelas') {
        window.location.href = 'login.html';
        return;
    }

    // Memperbarui header
    document.getElementById('header-title').textContent = user.name || 'Dasbor Wali Kelas';
    document.getElementById('header-subtitle').textContent = `Manajemen Kelas: ${user.class.replace(/_/g, ' ')}`;
    
    // Mengatur tanggal default ke hari ini
    document.getElementById('tanggal-input').valueAsDate = new Date();

    // Memuat daftar siswa ke dalam dropdown untuk form manual
    loadSiswaDropdown(user.class);

    // Menangani pengiriman formulir izin/sakit
    const form = document.getElementById('izin-sakit-form');
    form.addEventListener('submit', (e) => handleIzinSakitSubmit(e, user));

    // --- FUNGSI UTAMA BARU: Memuat status kehadiran seluruh siswa di kelas ---
    loadFullClassStatus(user.class);
});


/**
 * Memuat status kehadiran real-time untuk SEMUA siswa di kelas yang diajar.
 * @param {string} kelas - Nama kelas yang diajar oleh wali kelas.
 */
function loadFullClassStatus(kelas) {
    const today = getLocalDateString();
    const tableBody = document.getElementById('rekap-walikelas-table-body');
    if (!tableBody) return;

    // Listener real-time untuk setiap perubahan di data absensi hari ini
    db.collection('absensi').doc(today).collection('data')
      .where('kelas', '==', kelas)
      .onSnapshot(async () => {
        
        tableBody.innerHTML = '<tr><td colspan="3" style="text-align:center;">Memuat data terbaru...</td></tr>';
        
        try {
            // 1. Ambil daftar lengkap siswa dari koleksi 'siswa'
            const siswaSnapshot = await db.collection('siswa').doc(kelas).collection('data').get();
            const semuaSiswa = [];
            siswaSnapshot.forEach(doc => semuaSiswa.push(doc.data()));
            semuaSiswa.sort((a, b) => a.nama.localeCompare(b.nama));

            // 2. Ambil data absensi hari ini
            const absensiSnapshot = await db.collection('absensi').doc(today).collection('data').where('kelas', '==', kelas).get();
            const absensiHariIni = new Map();
            absensiSnapshot.forEach(doc => {
                const data = doc.data();
                absensiHariIni.set(data.nis, data);
            });

            // 3. Gabungkan data dan render tabel
            tableBody.innerHTML = '';
            if (semuaSiswa.length === 0) {
                 tableBody.innerHTML = '<tr><td colspan="3" style="text-align:center;">Data siswa untuk kelas ini belum ada.</td></tr>';
                 return;
            }

            semuaSiswa.forEach(siswa => {
                const absensi = absensiHariIni.get(siswa.nis);
                
                let status, statusClass, waktu;

                if (absensi) {
                    status = absensi.status || 'Hadir';
                    waktu = absensi.waktu || '-';
                    if (status === 'Hadir (Telat)') statusClass = 'status-telat';
                    else if (status === 'Alpha') statusClass = 'status-alpha';
                    else if (status === 'Sakit' || status === 'Izin') statusClass = 'status-izin'; // Anda bisa menambahkan style untuk .status-izin di CSS jika perlu
                    else statusClass = 'status-hadir';
                } else {
                    status = 'Belum Ada Keterangan';
                    waktu = '-';
                    statusClass = 'status-belum'; // Anda bisa menambahkan style untuk .status-belum di CSS jika perlu
                }

                tableBody.innerHTML += `
                    <tr>
                        <td>${siswa.nama}</td>
                        <td><span class="status ${statusClass}">${status}</span></td>
                        <td>${waktu}</td>
                    </tr>
                `;
            });

        } catch (error) {
            console.error("Gagal memuat rekap kelas:", error);
            tableBody.innerHTML = '<tr><td colspan="3" style="text-align:center;">Gagal memuat data.</td></tr>';
        }
    });
}

/**
 * Memuat daftar siswa untuk kelas spesifik ke dalam dropdown.
 * (Fungsi ini tidak berubah)
 * @param {string} kelas - Nama kelas.
 */
async function loadSiswaDropdown(kelas) {
    const siswaSelect = document.getElementById('siswa-select');
    siswaSelect.innerHTML = '<option value="">-- Memuat Siswa... --</option>';
    
    try {
        const snapshot = await db.collection('siswa').doc(kelas).collection('data').get();
        if (snapshot.empty) {
            siswaSelect.innerHTML = '<option value="">Tidak ada siswa di kelas ini</option>';
            return;
        }

        siswaSelect.innerHTML = '<option value="">-- Pilih Siswa --</option>';
        let siswaList = [];
        snapshot.forEach(doc => siswaList.push(doc.data()));
        siswaList.sort((a, b) => a.nama.localeCompare(b.nama));

        siswaList.forEach(siswa => {
            const option = document.createElement('option');
            option.value = siswa.nis;
            option.textContent = `${siswa.nama} (${siswa.nis})`;
            option.dataset.nama = siswa.nama;
            siswaSelect.appendChild(option);
        });
    } catch (error) {
        console.error("Gagal memuat daftar siswa:", error);
        siswaSelect.innerHTML = '<option value="">Gagal memuat data</option>';
    }
}

/**
 * Menangani logika saat formulir izin/sakit disubmit.
 * (Fungsi ini tidak berubah)
 * @param {Event} e - Event submit.
 * @param {object} user - Data pengguna wali kelas.
 */
async function handleIzinSakitSubmit(e, user) {
    e.preventDefault();
    
    const nis = document.getElementById('siswa-select').value;
    const selectedOption = document.getElementById('siswa-select').selectedOptions[0];
    const nama = selectedOption.dataset.nama;
    const tanggal = document.getElementById('tanggal-input').value;
    const status = document.getElementById('status-select').value;
    const keterangan = document.getElementById('keterangan-input').value;

    if (!nis || !tanggal || !status || !keterangan) {
        showToast("Semua kolom harus diisi.", "error");
        return;
    }
    
    const attendanceRef = db.collection('absensi').doc(tanggal).collection('data').doc(nis);
    const doc = await attendanceRef.get();
    if (doc.exists) {
        showToast(`Siswa ini sudah memiliki catatan absensi pada tanggal ${tanggal}.`, "warning");
        return;
    }
    
    const attendanceRecord = {
        nis: nis,
        nama: nama,
        kelas: user.class,
        status: status,
        waktu: '-',
        timestamp: serverTimestamp(),
        metode: `manual_wk_${user.username}`
    };

    try {
        await attendanceRef.set(attendanceRecord);
        showToast("Absensi berhasil disimpan.", "success");
        e.target.reset();
        document.getElementById('tanggal-input').valueAsDate = new Date();
    } catch (error) {
        console.error("Gagal menyimpan absensi:", error);
        showToast("Gagal menyimpan data. Cek konsol.", "error");
    }
}

