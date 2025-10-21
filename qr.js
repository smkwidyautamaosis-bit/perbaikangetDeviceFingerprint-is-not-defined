/**
 * Fungsi untuk membuat QR code dari sebuah string.
 * Menggunakan library davidshimjs-qrcodejs yang dimuat di HTML.
 * VERSI BARU: Menggunakan requestAnimationFrame untuk polling yang lebih andal, 
 * menghindari race condition dari setTimeout.
 * @param {string} text - Teks yang akan diubah menjadi QR code.
 * @returns {Promise<string>} - Promise yang resolve dengan base64 string dari gambar QR code.
 */
function generateQrCode(text) {
    return new Promise((resolve, reject) => {
        try {
            // 1. Buat elemen div sementara yang tidak terlihat.
            const tempDiv = document.createElement('div');
            tempDiv.style.position = 'absolute';
            tempDiv.style.top = '-9999px';
            tempDiv.style.left = '-9999px';
            document.body.appendChild(tempDiv);

            // 2. Gunakan library untuk mulai membuat QR code di dalam div tersebut.
            new QRCode(tempDiv, {
                text: text,
                width: 256,
                height: 256,
                colorDark: "#000000",
                colorLight: "#ffffff",
                correctLevel: QRCode.CorrectLevel.H
            });

            // 3. Polling untuk menunggu <canvas> muncul, ini lebih andal daripada setTimeout.
            let attempts = 0;
            const maxAttempts = 50; // Tunggu maksimal sekitar 1 detik

            function findCanvas() {
                const canvas = tempDiv.querySelector('canvas');
                if (canvas) {
                    // Canvas ditemukan, dapatkan datanya
                    const dataUrl = canvas.toDataURL('image/png');
                    document.body.removeChild(tempDiv); // Bersihkan
                    if (dataUrl && dataUrl.length > 'data:image/png;base64,'.length) {
                         resolve(dataUrl);
                    } else {
                         reject(new Error('Canvas menghasilkan data URL yang kosong atau tidak valid.'));
                    }
                } else if (attempts < maxAttempts) {
                    // Coba lagi di frame berikutnya
                    attempts++;
                    requestAnimationFrame(findCanvas);
                } else {
                    // Gagal menemukan canvas setelah waktu yang ditentukan
                    document.body.removeChild(tempDiv); // Bersihkan
                    reject(new Error('Gagal menemukan elemen canvas setelah render QR code.'));
                }
            }
            
            // Mulai polling
            requestAnimationFrame(findCanvas);

        } catch (error) {
            console.error('Terjadi kesalahan saat memulai pembuatan QR code:', error);
            reject(error);
        }
    });
}
