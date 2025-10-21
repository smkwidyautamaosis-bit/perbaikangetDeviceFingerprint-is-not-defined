/*
 * Nama File: pengaturan.js
 * Deskripsi: Logika untuk halaman Pengaturan Aplikasi.
 * Versi: 1.0
*/

document.addEventListener('DOMContentLoaded', () => {
    // Pastikan hanya admin yang bisa mengakses
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'admin') {
        window.location.href = 'login.html';
        return;
    }

    loadKelasSettings();

    const saveBtn = document.getElementById('save-settings-btn');
    if (saveBtn) {
        saveBtn.addEventListener('click', saveKelasSettings);
    }
});

/**
 * Memuat status kelas dari Firestore dan menampilkannya sebagai toggle switch.
 */
async function loadKelasSettings() {
    const container = document.getElementById('kelas-settings-container');
    container.innerHTML = '<p>Memuat pengaturan...</p>';

    try {
        const settingsRef = db.collection('settings').doc('kelas_status');
        const doc = await settingsRef.get();
        const settings = doc.exists ? doc.data() : {};

        // MASTER_KELAS_LIST diambil dari main.js
        const masterList = window.MASTER_KELAS_LIST || []; 
        if(masterList.length === 0) {
             container.innerHTML = '<p>Daftar kelas master tidak ditemukan. Cek main.js</p>';
             return;
        }

        container.innerHTML = ''; // Kosongkan container
        masterList.forEach(kelas => {
            // Jika status tidak ada di settings, anggap aktif (true)
            const isActive = settings[kelas] !== false; 
            
            const item = document.createElement('div');
            item.className = 'setting-item';
            item.innerHTML = `
                <span>${kelas.replace(/_/g, ' ')}</span>
                <label class="toggle-switch">
                    <input type="checkbox" class="kelas-toggle-checkbox" data-kelas="${kelas}" ${isActive ? 'checked' : ''}>
                    <span class="slider"></span>
                </label>
            `;
            container.appendChild(item);
        });

    } catch (error) {
        console.error("Gagal memuat pengaturan:", error);
        container.innerHTML = '<p>Gagal memuat pengaturan. Cek konsol.</p>';
        showToast("Gagal memuat pengaturan.", "error");
    }
}

/**
 * Menyimpan status kelas yang baru ke Firestore.
 */
async function saveKelasSettings() {
    const saveBtn = document.getElementById('save-settings-btn');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Menyimpan...';

    const newSettings = {};
    const toggles = document.querySelectorAll('.kelas-toggle-checkbox');
    toggles.forEach(toggle => {
        const kelas = toggle.dataset.kelas;
        newSettings[kelas] = toggle.checked;
    });

    try {
        const settingsRef = db.collection('settings').doc('kelas_status');
        await settingsRef.set(newSettings);
        
        // Hapus cache di sessionStorage agar halaman lain memuat ulang pengaturan baru
        sessionStorage.removeItem('activeKelasList');

        showToast("Pengaturan berhasil disimpan.", "success");
    } catch (error) {
        console.error("Gagal menyimpan pengaturan:", error);
        showToast("Gagal menyimpan pengaturan.", "error");
    } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Simpan Pengaturan';
    }
}
