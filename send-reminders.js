const admin = require('firebase-admin');

// Inisialisasi Firebase Admin menggunakan Secret dari GitHub
const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

// Konversi waktu saat ini ke zona waktu WIB (UTC+7)
const nowUTC = new Date();
const wibOffset = 7 * 60 * 60 * 1000;
const nowWIB = new Date(nowUTC.getTime() + wibOffset);
const currentWIBString = nowWIB.toISOString().slice(0, 16); // Format: "YYYY-MM-DDTHH:MM"

async function checkAndSendReminders() {
  console.log(`Mengecek jadwal pada (WIB): ${currentWIBString}`);

  const snapshot = await db.collection('tasks')
    .where('completed', '==', false)
    .where('reminderSent', '==', false)
    .get();

  if (snapshot.empty) {
    console.log('Tidak ada tugas aktif.');
    return;
  }

  for (const doc of snapshot.docs) {
    const task = doc.data();

    if (task.reminderAt && task.reminderAt <= currentWIBString && task.fcmToken) {
      console.log(`Mengirim notifikasi untuk tugas: ${task.title}`);

      const message = {
        notification: {
          title: `⏰ Reminder - ${task.title}`,
          body: `Waktunya mengerjakan tugas: ${task.title}`
        },
        android: {
          priority: 'high',
          notification: {
            sound: 'default',
            channelId: 'taskkita_alarm',
            priority: 'max'
          }
        },
        token: task.fcmToken
      };

      try {
        await admin.messaging().send(message);
        console.log(`Notifikasi berhasil terkirim untuk: ${task.title}`);

        // Jika fitur pengulangan aktif (atau agar terus mengingatkan tiap 5 menit sampai selesai)
        const repeatMinutes = Number(task.repeatReminder) || 5; // Default ulang tiap 5 menit jika belum selesai
        if (repeatMinutes > 0) {
          const nextTime = new Date(nowWIB.getTime() + repeatMinutes * 60 * 1000);
          const nextWIBString = nextTime.toISOString().slice(0, 16);
          await doc.ref.update({
            reminderAt: nextWIBString,
            reminderSent: false
          });
          console.log(`Dijadwalkan ulang otomatis pada (WIB): ${nextWIBString}`);
        } else {
          await doc.ref.update({ reminderSent: true });
        }
      } catch (err) {
        console.error(`Gagal kirim FCM untuk ${task.title}:`, err.message);
      }
    }
  }
}

checkAndSendReminders()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });