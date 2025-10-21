/*
 * Nama File: konfirmasi.js
 * Deskripsi: Logika untuk halaman konfirmasi status siswa oleh Admin.
 * Versi: 2.0 (Perbaikan Alur Konfirmasi Admin)
*/

document.addEventListener('DOMContentLoaded', () => {
    // Pastikan hanya admin yang bisa mengakses
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'admin') {
        window.location.href = 'login.html';
        return;
    }

    loadPendingConfirmations();
});


/**
 * Memuat daftar siswa yang statusnya 'pending' dari koleksi pending_confirmations.
 */
function loadPendingConfirmations() {
    const listContainer = document.getElementById('konfirmasi-list-container');
    const today = getLocalDateString(); // Fungsi dari main.js

    db.collection('pending_confirmations')
      .where('tanggal', '==', today)
      .onSnapshot(snapshot => {
        
        if (snapshot.empty) {
            listContainer.innerHTML = '<p style="text-align: center; color: var(--text-light);">Tidak ada siswa yang perlu dikonfirmasi hari ini.</p>';
            return;
        }

        // Buat struktur tabel
        listContainer.innerHTML = `
            <table>
                <thead>
                    <tr>
                        <th>Nama Siswa</th>
                        <th>Kelas</th>
                        <th>Ubah Status</th>
                        <th>Aksi</th>
                    </tr>
                </thead>
                <tbody id="pending-tbody"></tbody>
            </table>
        `;
        const tbody = document.getElementById('pending-tbody');
        
        // Urutkan berdasarkan kelas lalu nama
        const pendingDocs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        pendingDocs.sort((a, b) => {
            if (a.kelas < b.kelas) return -1;
            if (a.kelas > b.kelas) return 1;
            return a.nama.localeCompare(b.nama);
        });

        pendingDocs.forEach(data => {
            const row = document.createElement('tr');
            row.dataset.docId = data.id; // Simpan doc id di elemen TR

            row.innerHTML = `
                <td>${data.nama} (${data.nis})</td>
                <td>${data.kelas.replace(/_/g, ' ')}</td>
                <td>
                    <select class="status-confirm-select">
                        <option value="Alpha">Alpha</option>
                        <option value="Sakit">Sakit</option>
                        <option value="Izin">Izin</option>
                        <option value="Hadir">Hadir</option>
                    </select>
                </td>
                <td>
                    <button class="btn btn-secondary btn-confirm">Simpan</button>
                </td>
            `;
            tbody.appendChild(row);
        });

    }, error => {
        console.error("Gagal memuat daftar konfirmasi:", error);
        listContainer.innerHTML = '<p>Gagal memuat data. Cek konsol.</p>';
    });

    // Gunakan event delegation untuk menangani klik tombol simpan
    listContainer.addEventListener('click', async e => {
        if (e.target.classList.contains('btn-confirm')) {
            const button = e.target;
            button.disabled = true;
            button.textContent = 'Menyimpan...';

            const row = button.closest('tr');
            const docId = row.dataset.docId;
            const selectElement = row.querySelector('.status-confirm-select');
            const newStatus = selectElement.value;
            
            await handleAdminConfirmation(docId, newStatus);
        }
    });
}

/**
 * Menangani logika saat Admin menyimpan konfirmasi status siswa.
 * @param {string} docId - ID dokumen dari koleksi pending_confirmations.
 * @param {string} newStatus - Status baru yang dipilih ('Alpha', 'Sakit', 'Izin', 'Hadir').
 */
async function handleAdminConfirmation(docId, newStatus) {
    const pendingRef = db.collection('pending_confirmations').doc(docId);

    try {
        const pendingDoc = await pendingRef.get();
        if (!pendingDoc.exists) {
            showToast("Data konfirmasi tidak ditemukan lagi (mungkin sudah diproses).", "warning");
            return;
        }
        
        const data = pendingDoc.data();
        const attendanceRef = db.collection('absensi').doc(data.tanggal).collection('data').doc(data.nis);

        // Tentukan status final
        let finalStatus = newStatus;
        let waktu = '-';
        const now = new Date();

        if (newStatus === 'Hadir') {
            const lateThreshold = new Date();
            lateThreshold.setHours(6, 30, 0, 0);
            finalStatus = now > lateThreshold ? 'Hadir (Telat)' : 'Hadir';
            waktu = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
        }
        
        const attendanceRecord = {
            nis: data.nis,
            nama: data.nama,
            kelas: data.kelas,
            status: finalStatus,
            waktu: waktu,
            timestamp: serverTimestamp(),
            metode: 'konfirmasi_admin'
        };

        // Buat batch untuk menulis ke absensi dan menghapus dari pending
        const batch = db.batch();
        batch.set(attendanceRef, attendanceRecord);
        batch.delete(pendingRef);
        
        await batch.commit();
        showToast(`Status untuk ${data.nama} berhasil dikonfirmasi.`, "success");

    } catch (error) {
        console.error("Gagal memproses konfirmasi:", error);
        showToast("Gagal menyimpan konfirmasi. Cek konsol.", "error");
        // Kembalikan tombol ke state semula jika error
        const button = document.querySelector(`tr[data-doc-id="${docId}"] .btn-confirm`);
        if (button) {
            button.disabled = false;
            button.textContent = 'Simpan';
        }
    }
}

