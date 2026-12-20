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

    if (task.reminderAt && task.reminderAt <= currentWIBString && task.userEmail) {
      // Ambil semua token perangkat dari dokumen user di koleksi 'users'
      const userSnap = await db.collection('users').doc(task.userEmail).get();
      if (!userSnap.exists) continue;

      const userData = userSnap.data();
      const tokens = Array.isArray(userData.fcmTokens) && userData.fcmTokens.length > 0
        ? userData.fcmTokens
        : (userData.fcmToken ? [userData.fcmToken] : []);

      if (tokens.length === 0) {
        console.log(`Tidak ada token FCM untuk user: ${task.userEmail}`);
        continue;
      }

      console.log(`Mengirim notifikasi untuk tugas: ${task.title} ke ${tokens.length} perangkat`);

      const message = {
        tokens: tokens,
        notification: {
          title: `⏰ Reminder - ${task.title}`,
          body: task.description ? task.description : `Waktunya mengerjakan tugas: ${task.title}`
        },
        android: {
          priority: 'high',
          notification: {
            sound: 'default',
            channelId: 'taskkita_alarm',
            priority: 'max'
          }
        },
        data: {
          taskId: String(task.id),
          title: task.title
        }
      };

      try {
        const response = await admin.messaging().sendEachForMulticast(message);
        console.log(`Terkirim ke ${response.successCount} perangkat, gagal: ${response.failureCount} untuk: ${task.title}`);

        // Jika fitur pengulangan aktif (atau default ulang tiap 5 menit sampai selesai)
        const repeatMinutes = Number(task.repeatReminder) || 5;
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