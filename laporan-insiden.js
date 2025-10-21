/*
 * Nama File: laporan-insiden.js
 * Deskripsi: Logika untuk halaman Laporan Insiden di sisi Admin.
 * Versi: 1.0
*/

document.addEventListener('DOMContentLoaded', () => {
    // Pastikan hanya admin yang bisa mengakses
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'admin') {
        window.location.href = 'login.html';
        return;
    }

    loadIncidentReports();
});


/**
 * Memuat semua laporan insiden dari Firestore dan menampilkannya dalam tabel.
 */
function loadIncidentReports() {
    const tableBody = document.getElementById('insiden-table-body');
    if (!tableBody) return;

    tableBody.innerHTML = '<tr><td colspan="3" style="text-align:center;">Memuat laporan...</td></tr>';

    db.collection('insiden')
      .orderBy('timestamp', 'desc') // Tampilkan yang terbaru di atas
      .onSnapshot(snapshot => {
        
        if (snapshot.empty) {
            tableBody.innerHTML = '<tr><td colspan="3" style="text-align:center;">Belum ada laporan insiden yang tercatat.</td></tr>';
            return;
        }
        
        tableBody.innerHTML = ''; // Kosongkan tabel
        snapshot.forEach(doc => {
            const data = doc.data();
            const row = `
                <tr>
                    <td>${data.tanggal || ''} <br> <span style="color:var(--text-light);">${data.waktu || ''}</span></td>
                    <td>${data.pelapor || 'N/A'}</td>
                    <td style="white-space:normal;">${data.deskripsi || ''}</td>
                </tr>
            `;
            tableBody.innerHTML += row;
        });

      }, error => {
        console.error("Gagal memuat laporan insiden:", error);
        tableBody.innerHTML = '<tr><td colspan="3" style="text-align:center;">Gagal memuat data. Cek konsol.</td></tr>';
        showToast("Gagal memuat laporan.", "error");
      });
}
