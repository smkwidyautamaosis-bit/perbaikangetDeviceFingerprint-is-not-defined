/**
 * File: login.js
 * Deskripsi: Logika untuk halaman login, termasuk penguncian perangkat.
 * Versi: 3.0 (Perbaikan showToast & Stabilitas)
 */

// --- FUNGSI UTILITAS LOKAL ---
// Fungsi ini ditambahkan di sini agar halaman login mandiri
function showToast(message, type = 'success') {
    const toastElement = document.getElementById('toast');
    if (!toastElement) {
        console.error("Toast Error:", message);
        alert(message); // Fallback jika elemen toast tidak ada
        return;
    }
    toastElement.textContent = message;
    toastElement.className = `toast show ${type}`;
    setTimeout(() => { toastElement.className = toastElement.className.replace('show', '') }, 4000);
}


// --- EVENT LISTENER UTAMA ---
document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('login-form');
    const loader = document.getElementById('loader-container');
    const formContainer = document.getElementById('form-container');

    // Tampilkan loader saat memeriksa sesi
    if (loader) loader.style.display = 'flex';
    if (formContainer) formContainer.style.display = 'none';

    // Listener status otentikasi
    const unsubscribe = auth.onAuthStateChanged(user => {
        unsubscribe(); // Hentikan listener setelah pengecekan awal
        if (user) {
            console.log("Pengguna sudah login, mengambil data...");
            fetchUserDataAndRedirect(user.uid);
        } else {
            // Jika tidak ada pengguna, sembunyikan loader dan tampilkan form
            if (loader) loader.style.display = 'none';
            if (formContainer) formContainer.style.display = 'block';
        }
    });

    if (loginForm) {
        loginForm.addEventListener('submit', handleLogin);
    }
});


// --- FUNGSI-FUNGSI LOGIKA ---

async function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('email-input').value;
    const password = document.getElementById('password-input').value;

    try {
        const userCredential = await auth.signInWithEmailAndPassword(email, password);
        await fetchUserDataAndRedirect(userCredential.user.uid);
    } catch (error) {
        console.error("Error saat login:", error);
        let errorMessage = "Email atau password salah. Coba lagi.";
        if (error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password') {
            errorMessage = "Email atau password yang Anda masukkan salah.";
        } else if (error.code === 'auth/too-many-requests') {
            errorMessage = "Terlalu banyak percobaan gagal. Coba lagi nanti.";
        }
        showToast(errorMessage, 'error');
    }
}

async function fetchUserDataAndRedirect(uid) {
    try {
        const userDocRef = db.collection('users').doc(uid);
        const userDoc = await userDocRef.get();

        if (!userDoc.exists) {
            throw new Error("Data pengguna tidak ditemukan di database.");
        }

        const userData = userDoc.data();
        if (!userData.role) {
            throw new Error("Peran pengguna tidak ditemukan di database.");
        }
        
        // --- LOGIKA KUNCI PERANGKAT ---
        if (userData.role === 'siswa') {
            const currentDeviceId = await getDeviceFingerprint();

            if (!userData.registeredDeviceId) {
                // Perangkat belum terdaftar, daftarkan sekarang
                await userDocRef.update({ registeredDeviceId: currentDeviceId });
                userData.registeredDeviceId = currentDeviceId; // Update data lokal
            } else if (userData.registeredDeviceId !== currentDeviceId) {
                // Perangkat tidak cocok
                throw new Error("Akun ini sudah terikat pada perangkat lain. Hubungi admin untuk reset.");
            }
        }
        // --- AKHIR LOGIKA KUNCI PERANGKAT ---


        sessionStorage.setItem('loggedInUser', JSON.stringify(userData));
        
        // Arahkan berdasarkan peran
        let destination = 'login.html'; // Default fallback
        if (userData.role === 'admin' || userData.role === 'guru_piket' || userData.role === 'osis') {
            destination = 'admin.html';
        } else if (userData.role === 'wali_kelas') {
            destination = 'walikelas.html';
        } else if (userData.role === 'siswa') {
            destination = 'scan-siswa.html';
        } else {
            throw new Error("Peran pengguna tidak dikenali.");
        }

        showToast("Login berhasil!", "success");
        setTimeout(() => {
            window.location.href = destination;
        }, 1000);

    } catch (error) {
        console.error("Gagal memproses data pengguna:", error);
        showToast(error.message, 'error');
        // Logout paksa jika terjadi error pengambilan data
        await auth.signOut();
        // Tampilkan kembali form login
        const loader = document.getElementById('loader-container');
        const formContainer = document.getElementById('form-container');
        if (loader) loader.style.display = 'none';
        if (formContainer) formContainer.style.display = 'block';
    }
}

