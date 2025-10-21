document.addEventListener('DOMContentLoaded', () => {
    // Keamanan: Pastikan hanya admin yang bisa mengakses halaman ini
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'admin') {
        showToast('Akses ditolak.', 'error');
        setTimeout(() => { window.location.href = 'login.html'; }, 1500);
        return;
    }

    const startBtn = document.getElementById('start-generation-btn');
    if (startBtn) {
        startBtn.addEventListener('click', startGenerationProcess);
    }
});

const logContainer = document.getElementById('log-container');
const progressBar = document.getElementById('progress-bar');
const progressStatus = document.getElementById('progress-status');
const progressContainer = document.getElementById('progress-container');

function logMessage(message, type = 'info') {
    if (logContainer) {
        logContainer.innerHTML += `<div class="log-${type}">${message}</div>`;
        logContainer.scrollTop = logContainer.scrollHeight;
    }
}

function updateProgress(processed, total) {
    const percentage = total > 0 ? Math.round((processed / total) * 100) : 0;
    if (progressBar) {
        progressBar.style.width = `${percentage}%`;
        progressBar.textContent = `${percentage}%`;
    }
    if (progressStatus) {
        progressStatus.textContent = `Memproses ${processed} dari ${total} siswa...`;
    }
}

async function startGenerationProcess() {
    if (!confirm('Apakah Anda yakin ingin memulai proses pembuatan akun massal? Proses ini mungkin memakan waktu beberapa saat.')) {
        return;
    }

    const startBtn = document.getElementById('start-generation-btn');
    const passwordInput = document.getElementById('default-password');
    const defaultPassword = passwordInput.value;

    if (!defaultPassword || defaultPassword.length < 6) {
        showToast('Password default harus diisi dan minimal 6 karakter.', 'error');
        return;
    }

    startBtn.disabled = true;
    startBtn.textContent = 'Sedang Memproses...';
    logContainer.innerHTML = '';
    logContainer.style.display = 'block';
    progressContainer.style.display = 'block';

    let successCount = 0;
    let failCount = 0;

    try {
        // 1. Ambil data semua siswa dari koleksi 'siswa'
        logMessage('Membaca data siswa dari database...', 'info');
        const allSiswa = [];
        for (const kelas of window.KELAS_LIST || []) {
            const siswaSnapshot = await db.collection('siswa').doc(kelas).collection('data').get();
            siswaSnapshot.forEach(doc => allSiswa.push(doc.data()));
        }

        if (allSiswa.length === 0) {
            throw new Error('Tidak ada data siswa ditemukan di koleksi "siswa". Impor data siswa terlebih dahulu.');
        }
        logMessage(`Ditemukan total ${allSiswa.length} data siswa.`, 'info');

        // 2. Ambil data pengguna yang sudah ada di koleksi 'users'
        logMessage('Memeriksa akun yang sudah ada...', 'info');
        const existingUsersSnapshot = await db.collection('users').get();
        const existingNis = new Set();
        existingUsersSnapshot.forEach(doc => {
            const userData = doc.data();
            if (userData.nis) {
                existingNis.add(userData.nis);
            }
        });
        logMessage(`Ditemukan ${existingNis.size} akun yang sudah terdaftar.`, 'info');

        // 3. Filter siswa yang belum punya akun
        const siswaToCreate = allSiswa.filter(siswa => !existingNis.has(siswa.nis));
        const totalToCreate = siswaToCreate.length;
        
        if (totalToCreate === 0) {
            logMessage('Semua siswa sudah memiliki akun. Tidak ada yang perlu dibuat.', 'success');
            updateProgress(1, 1);
            return;
        }
        logMessage(`Akan membuat ${totalToCreate} akun baru.`, 'info');

        // 4. Mulai proses pembuatan akun
        for (let i = 0; i < totalToCreate; i++) {
            const siswa = siswaToCreate[i];
            const email = `${siswa.nis}@smkwu.sch.id`;
            updateProgress(i + 1, totalToCreate);

            try {
                // Buat akun di Firebase Authentication
                const userCredential = await firebase.auth().createUserWithEmailAndPassword(email, defaultPassword);
                const uid = userCredential.user.uid;

                // Simpan data di koleksi 'users' Firestore
                await db.collection('users').doc(uid).set({
                    name: siswa.nama,
                    nis: siswa.nis,
                    kelas: siswa.kelas,
                    role: 'siswa'
                });
                logMessage(`[OK] Akun untuk ${siswa.nama} (${siswa.nis}) berhasil dibuat.`, 'success');
                successCount++;

            } catch (error) {
                let errorMessage = `[GAGAL] Gagal membuat akun untuk ${siswa.nama} (${siswa.nis}). Alasan: `;
                if (error.code === 'auth/email-already-in-use') {
                    errorMessage += 'Email sudah digunakan.';
                } else {
                    errorMessage += error.message;
                }
                logMessage(errorMessage, 'error');
                failCount++;
            }
            // Jeda singkat untuk menghindari rate limit Firebase
            await new Promise(resolve => setTimeout(resolve, 100));
        }

        logMessage('------------------------------------', 'info');
        logMessage(`PROSES SELESAI`, 'success');
        logMessage(`Berhasil dibuat: ${successCount}`, 'success');
        logMessage(`Gagal dibuat: ${failCount}`, failCount > 0 ? 'error' : 'info');

    } catch (error) {
        logMessage(`ERROR KRITIS: ${error.message}`, 'error');
    } finally {
        startBtn.disabled = false;
        startBtn.textContent = 'Mulai Proses Pembuatan Akun';
    }
}
