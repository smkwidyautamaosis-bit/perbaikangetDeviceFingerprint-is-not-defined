/**
 * File: profil.js
 * Deskripsi: Logika untuk halaman detail profil absensi siswa, termasuk fitur reset perangkat.
 * Versi: 2.0
 */

// Variabel global
let currentNis = null;
let currentUid = null; // Menyimpan UID siswa
let studentData = null;
let attendanceData = {};
let currentDisplayDate = new Date();

document.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    currentNis = urlParams.get('nis');

    if (!currentNis) {
        document.body.innerHTML = "<h1>NIS Siswa tidak ditemukan di URL.</h1>";
        return;
    }

    loadAllData();

    document.getElementById('prev-month-btn').addEventListener('click', () => changeMonth(-1));
    document.getElementById('next-month-btn').addEventListener('click', () => changeMonth(1));
});


async function loadAllData() {
    try {
        // Cari UID siswa berdasarkan NIS
        const userSnapshot = await db.collection('users').where('nis', '==', currentNis).limit(1).get();
        if (userSnapshot.empty) {
            throw new Error("Tidak dapat menemukan data pengguna (akun) untuk NIS ini.");
        }
        
        currentUid = userSnapshot.docs[0].id; // Dapatkan UID
        studentData = userSnapshot.docs[0].data(); // Dapatkan data pengguna (termasuk deviceId)
        
        displayStudentInfo();
        checkAdminAndShowResetButton(); // Tampilkan tombol reset jika admin

        const attendanceSnapshot = await db.collectionGroup('data').where('nis', '==', currentNis).get();
        attendanceSnapshot.forEach(doc => {
            const data = doc.data();
            if (data.timestamp && data.timestamp.toDate) {
                const dateKey = formatDateToYYYYMMDD(data.timestamp.toDate());
                if(dateKey) {
                    attendanceData[dateKey] = data.status;
                }
            }
        });

        renderCalendar();
        calculateMonthlyStats();

    } catch (error) {
        console.error("Gagal memuat data profil:", error);
        showToast(error.message, "error");
    }
}

// --- FUNGSI BARU UNTUK ADMIN ---
function checkAdminAndShowResetButton() {
    const loggedInUser = JSON.parse(sessionStorage.getItem('loggedInUser'));
    const resetButtonContainer = document.getElementById('admin-actions-container');

    if (loggedInUser && loggedInUser.role === 'admin' && resetButtonContainer) {
        resetButtonContainer.style.display = 'block';
        
        const resetButton = document.getElementById('reset-device-btn');
        resetButton.addEventListener('click', handleResetDevice);
    }
}

async function handleResetDevice() {
    if (!currentUid) {
        showToast("UID siswa tidak ditemukan.", "error");
        return;
    }

    if (!confirm(`Anda yakin ingin mereset perangkat terdaftar untuk siswa ${studentData.name}? Siswa akan diminta mendaftarkan perangkatnya lagi saat login berikutnya.`)) {
        return;
    }

    const resetButton = document.getElementById('reset-device-btn');
    resetButton.disabled = true;
    resetButton.textContent = 'Mereset...';

    try {
        const userRef = db.collection('users').doc(currentUid);
        // Gunakan FieldValue.delete() untuk menghapus field
        await userRef.update({
            registeredDeviceId: firebase.firestore.FieldValue.delete()
        });
        showToast("Perangkat berhasil direset.", "success");
        // Perbarui tampilan info perangkat
        document.getElementById('device-id-info').textContent = 'Belum ada perangkat terdaftar.';
    } catch (error) {
        console.error("Gagal mereset perangkat:", error);
        showToast("Gagal mereset perangkat. Cek konsol.", "error");
    } finally {
        resetButton.disabled = false;
        resetButton.textContent = 'Reset Perangkat Terdaftar';
    }
}


function displayStudentInfo() {
    if (!studentData) return;
    document.getElementById('nama-siswa-header').textContent = studentData.name;
    document.getElementById('kelas-siswa-header').textContent = `${studentData.kelas.replace(/_/g, ' ')} - ${studentData.nis}`;
    
    // Tampilkan info perangkat terdaftar
    const deviceInfoEl = document.getElementById('device-id-info');
    if (deviceInfoEl) {
        deviceInfoEl.textContent = studentData.registeredDeviceId || 'Belum ada perangkat terdaftar.';
    }
}

// ... Sisa fungsi (renderCalendar, calculateMonthlyStats, dll. tetap sama) ...
function renderCalendar() {
    const calendarContainer = document.getElementById('calendar-container');
    calendarContainer.innerHTML = '';
    const year = currentDisplayDate.getFullYear();
    const month = currentDisplayDate.getMonth();
    document.getElementById('calendar-month-year').textContent = `${currentDisplayDate.toLocaleString('id-ID', { month: 'long', year: 'numeric' })}`;
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const days = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    days.forEach(day => {
        const headerEl = document.createElement('div');
        headerEl.className = 'calendar-header';
        headerEl.textContent = day;
        calendarContainer.appendChild(headerEl);
    });
    for (let i = 0; i < firstDay; i++) {
        const emptyCell = document.createElement('div');
        emptyCell.className = 'calendar-day empty';
        calendarContainer.appendChild(emptyCell);
    }
    for (let i = 1; i <= daysInMonth; i++) {
        const dayCell = document.createElement('div');
        dayCell.className = 'calendar-day';
        dayCell.textContent = i;
        const dateKey = formatDateToYYYYMMDD(new Date(year, month, i));
        const status = attendanceData[dateKey];
        if (status) {
            const dot = document.createElement('div');
            dot.className = 'status-dot';
            if (status === 'Hadir') dot.classList.add('dot-hadir');
            else if (status === 'Hadir (Telat)') dot.classList.add('dot-telat');
            else if (status === 'Alpha') dot.classList.add('dot-alpha');
            else if (status === 'Sakit' || status === 'Izin') dot.classList.add('dot-izin');
            dayCell.appendChild(dot);
        }
        calendarContainer.appendChild(dayCell);
    }
}
function calculateMonthlyStats() {
    let hadir = 0, telat = 0, izin = 0, alpha = 0;
    const year = currentDisplayDate.getFullYear();
    const month = currentDisplayDate.getMonth();
    for (const dateKey in attendanceData) {
        const dateParts = dateKey.split('-').map(Number);
        const date = new Date(dateParts[0], dateParts[1] - 1, dateParts[2]);
        if (date.getFullYear() === year && date.getMonth() === month) {
            const status = attendanceData[dateKey];
            if (status === 'Hadir') {
                hadir++;
            } else if (status === 'Hadir (Telat)') {
                hadir++;
                telat++;
            } else if (status === 'Sakit' || status === 'Izin') {
                izin++;
            } else if (status === 'Alpha') {
                alpha++;
            }
        }
    }
    document.getElementById('total-hadir').textContent = hadir;
    document.getElementById('total-telat').textContent = telat;
    document.getElementById('total-izin').textContent = izin;
    document.getElementById('total-alpha').textContent = alpha;
}
function changeMonth(direction) {
    currentDisplayDate.setMonth(currentDisplayDate.getMonth() + direction);
    renderCalendar();
    calculateMonthlyStats();
}
function formatDateToYYYYMMDD(date) {
    if (!date || typeof date.getFullYear !== 'function') return null;
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}
