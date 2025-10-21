/*
 * Nama File: piket.js
 * Deskripsi: Logika untuk dasbor Guru Piket.
 * Versi: 1.0
*/

document.addEventListener('DOMContentLoaded', () => {
    // Pastikan hanya guru piket yang bisa mengakses
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'guru_piket') {
        window.location.href = 'login.html';
        return;
    }

    // Memuat data dasbor
    loadPiketDashboard();
});

/**
 * Memuat dan menampilkan data absensi real-time untuk seluruh sekolah.
 */
function loadPiketDashboard() {
    const today = getLocalDateString(); // Fungsi dari main.js

    const totalAlphaEl = document.getElementById('total-alpha');
    const totalSakitEl = document.getElementById('total-sakit');
    const totalIzinEl = document.getElementById('total-izin');
    const tableBody = document.getElementById('piket-table-body');

    db.collection('absensi').doc(today).collection('data')
      .onSnapshot(snapshot => {
        let alphaCount = 0;
        let sakitCount = 0;
        let izinCount = 0;
        const nonPresentStudents = [];

        snapshot.forEach(doc => {
            const data = doc.data();
            switch (data.status) {
                case 'Alpha':
                    alphaCount++;
                    nonPresentStudents.push(data);
                    break;
                case 'Sakit':
                    sakitCount++;
                    nonPresentStudents.push(data);
                    break;
                case 'Izin':
                    izinCount++;
                    nonPresentStudents.push(data);
                    break;
            }
        });

        // Update ringkasan kartu
        totalAlphaEl.textContent = alphaCount;
        totalSakitEl.textContent = sakitCount;
        totalIzinEl.textContent = izinCount;

        // Urutkan siswa berdasarkan kelas, lalu nama
        nonPresentStudents.sort((a, b) => {
            if (a.kelas < b.kelas) return -1;
            if (a.kelas > b.kelas) return 1;
            return a.nama.localeCompare(b.nama);
        });

        // Render tabel
        renderPiketTable(nonPresentStudents);

      }, error => {
        console.error("Gagal memuat data piket:", error);
        showToast("Gagal memuat data real-time.", "error");
      });
}

/**
 * Merender tabel siswa yang tidak hadir.
 * @param {Array} students - Array data siswa yang tidak hadir.
 */
function renderPiketTable(students) {
    const tableBody = document.getElementById('piket-table-body');
    tableBody.innerHTML = '';

    if (students.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="3" style="text-align:center;">Semua siswa yang terdata telah hadir.</td></tr>';
        return;
    }

    students.forEach(data => {
        let statusClass = '';
        if (data.status === 'Alpha') statusClass = 'status-alpha';
        if (data.status === 'Sakit') statusClass = 'status-telat'; // Menggunakan style 'telat' untuk warna kuning
        if (data.status === 'Izin') statusClass = 'status-hadir'; // Menggunakan style 'hadir' untuk warna biru/hijau
        
        const row = `
            <tr>
                <td>${data.nama}</td>
                <td>${data.kelas.replace(/_/g, ' ')}</td>
                <td><span class="status ${statusClass}">${data.status}</span></td>
            </tr>
        `;
        tableBody.innerHTML += row;
    });
}
