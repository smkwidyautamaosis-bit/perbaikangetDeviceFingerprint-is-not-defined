/**
 * File: pdf-generator.js
 * Deskripsi: Modul untuk mengambil data siswa dan membuat PDF berisi kartu QR.
 */

/**
 * Fungsi utama yang dipanggil oleh tombol di halaman `siswa.html`.
 */
async function downloadAllStudentQRCards() {
    const statusEl = document.getElementById('process-status');
    const downloadBtn = document.getElementById('download-qr-pdf-btn');

    const updateStatus = (msg) => {
        if (statusEl) statusEl.textContent = msg;
    };

    try {
        downloadBtn.disabled = true;
        downloadBtn.textContent = 'Memproses...';
        updateStatus('Mulai mengambil data semua siswa...');

        const allStudents = await fetchAllStudents(updateStatus);
        
        if (allStudents.length === 0) {
            showToast("Tidak ada data siswa untuk diproses.", "warning");
            return;
        }

        updateStatus(`Membuat PDF untuk ${allStudents.length} siswa... Mohon tunggu...`);
        await new Promise(resolve => setTimeout(resolve, 50)); 
        
        await generateStudentCardsPDF(allStudents);
        
        updateStatus('Selesai!');
        setTimeout(() => updateStatus(''), 2000);

    } catch (error) {
        console.error("Gagal membuat PDF kartu QR:", error);
        showToast("Terjadi kesalahan. Lihat konsol untuk detail.", "error");
        updateStatus('Gagal membuat PDF. Cek konsol (F12).');
    } finally {
        downloadBtn.disabled = false;
        downloadBtn.innerHTML = '📥 Download Kartu QR';
    }
}


/**
 * Membuat PDF untuk satu kartu siswa saja.
 * @param {object} student - Objek data siswa tunggal.
 */
async function generateSingleStudentCardPDF(student) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: [54, 85.6] // Ukuran kartu kredit
    });

    let logoBase64 = null;
    try {
        logoBase64 = await imageToBase64('assets/logo.png');
    } catch (e) {
        console.warn("Gagal memuat logo sekolah dari file lokal. Pastikan file ada.");
    }

    const cardWidth = 54;
    const cardHeight = 85.6;

    drawStudentCard(doc, 0, 0, cardWidth, cardHeight, student, logoBase64);

    doc.save(`Kartu_QR_${student.nama.replace(/ /g, '_')}.pdf`);
}


/**
 * Mengambil data semua siswa secara paralel dari semua kelas yang terdaftar di `KELAS_LIST`.
 * @param {Function} updateStatus - Callback untuk memperbarui pesan status di UI.
 * @returns {Promise<Array>} - Promise yang resolve dengan array berisi semua data siswa.
 */
async function fetchAllStudents(updateStatus) {
    updateStatus('Menyiapkan permintaan data paralel...');
    
    const promises = (window.KELAS_LIST || []).map(kelas => 
        db.collection('siswa').doc(kelas).collection('data').get()
    );

    const snapshots = await Promise.all(promises);
    updateStatus('Semua data berhasil diambil, memproses QR...');

    let allStudents = [];
    for (const snapshot of snapshots) {
        if (snapshot.empty) continue;

        for (const doc of snapshot.docs) {
            const siswa = doc.data();
            if (!siswa.qrcodeBase64) {
                try {
                    const qrString = `smkwu_${siswa.kelas}_${siswa.nis}`;
                    siswa.qrcodeBase64 = await generateQrCode(qrString); 
                } catch (qrError) {
                    console.error(`Gagal membuat QR untuk ${siswa.nama}`, qrError);
                    siswa.qrcodeBase64 = null; // Tandai sebagai gagal
                }
            }
            allStudents.push(siswa);
        }
    }
    
    allStudents.sort((a, b) => {
        if (a.kelas < b.kelas) return -1;
        if (a.kelas > b.kelas) return 1;
        return a.nama.localeCompare(b.nama);
    });

    return allStudents;
}

/**
 * Membuat file PDF dari data siswa yang diberikan.
 * @param {Array} students - Array data siswa.
 */
async function generateStudentCardsPDF(students) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
    });

    let logoBase64 = null;
     try {
        logoBase64 = await imageToBase64('assets/logo.png');
    } catch (e) {
        console.warn("Gagal memuat logo sekolah dari file lokal. Pastikan file ada.");
        showToast("Logo tidak ditemukan. PDF akan dibuat tanpa logo.", "warning");
    }

    const cardWidth = 54;
    const cardHeight = 85.6;
    const marginX = 10;
    const marginY = 10;
    const gapX = (doc.internal.pageSize.getWidth() - (2 * marginX) - (3 * cardWidth)) / 2;
    const gapY = 10;
    const cardsPerPage = 9;
    let studentIndex = 0;

    while (studentIndex < students.length) {
        if (studentIndex > 0) {
            doc.addPage();
        }

        for (let i = 0; i < cardsPerPage; i++) {
            if (studentIndex >= students.length) break;

            const student = students[studentIndex];
            const row = Math.floor(i / 3);
            const col = i % 3;

            const x = marginX + (col * (cardWidth + gapX));
            const y = marginY + (row * (cardHeight + gapY));

            drawStudentCard(doc, x, y, cardWidth, cardHeight, student, logoBase64);

            studentIndex++;
        }
    }

    doc.save('Kartu_QR_Siswa_SMK_Widya_Utama.pdf');
}

/**
 * Menggambar satu kartu siswa pada dokumen PDF.
 * @param {jsPDF} doc - Instance jsPDF.
 * @param {number} x - Posisi X kartu.
 * @param {number} y - Posisi Y kartu.
 * @param {number} w - Lebar kartu.
 * @param {number} h - Tinggi kartu.
 * @param {object} student - Data siswa.
 * @param {string|null} logoBase64 - Data base64 logo, bisa null.
 */
function drawStudentCard(doc, x, y, w, h, student, logoBase64) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(200, 200, 200);
    doc.roundedRect(x, y, w, h, 3, 3, 'FD');

    if (logoBase64) {
        try {
            const logoSize = 12;
            doc.addImage(logoBase64, 'PNG', x + (w - logoSize) / 2, y + 5, logoSize, logoSize);
        } catch (logoError) {
             console.error("Gagal menambahkan logo ke PDF:", logoError);
        }
    }
    
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(30, 30, 30);
    doc.text('KARTU ABSENSI SISWA', x + w / 2, y + 22, { align: 'center' });
    doc.setFontSize(6);
    doc.text('SMK WIDYA UTAMA', x + w / 2, y + 25, { align: 'center' });

    // PERBAIKAN: Menambahkan try...catch untuk mencegah error menghentikan seluruh proses
    if (student.qrcodeBase64 && student.qrcodeBase64.startsWith('data:image/png;base64,')) {
        try {
            const qrSize = 38;
            doc.addImage(student.qrcodeBase64, 'PNG', x + (w - qrSize) / 2, y + 29, qrSize, qrSize);
        } catch (imgError) {
             console.error(`Error adding QR for ${student.nama}:`, imgError);
             doc.setFontSize(8);
             doc.setTextColor(255, 0, 0);
             doc.text('QR Error', x + w / 2, y + 48, { align: 'center' });
        }
    } else {
        doc.setFontSize(8);
        doc.setTextColor(255, 0, 0);
        doc.text('QR Gagal Dibuat', x + w / 2, y + 48, { align: 'center' });
    }

    doc.setTextColor(30, 30, 30);
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(truncateText(student.nama, 25), x + w / 2, y + 73, { align: 'center' });
    
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`NIS: ${student.nis}`, x + w / 2, y + 77, { align: 'center' });
    doc.text(`Kelas: ${student.kelas.replace(/_/g, ' ')}`, x + w / 2, y + 81, { align: 'center' });
}

/**
 * Helper untuk mengubah URL gambar menjadi format Base64.
 * @param {string} url - URL gambar.
 * @returns {Promise<string>} - Promise yang resolve dengan data base64.
 */
function imageToBase64(url) {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.onload = function() {
            if (xhr.status === 200) {
                const reader = new FileReader();
                reader.onloadend = function() {
                    resolve(reader.result);
                };
                reader.onerror = reject;
                reader.readAsDataURL(xhr.response);
            } else {
                reject(new Error(`Gagal memuat gambar: Status ${xhr.status}`));
            }
        };
        xhr.onerror = reject;
        xhr.open('GET', url);
        xhr.responseType = 'blob';
        xhr.send();
    });
}

/**
 * Memotong teks jika terlalu panjang.
 * @param {string} text - Teks input.
 * @param {number} maxLength - Panjang maksimum.
 * @returns {string} - Teks yang sudah dipotong.
 */
function truncateText(text, maxLength) {
    if (text.length <= maxLength) return text;
    return text.substr(0, maxLength - 3) + '...';
}

