const admin = require("firebase-admin");

// Ambil kunci rahasia dari GitHub Secrets
const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();

// Konversi format "YYYY-MM-DDTHH:MM" (WIB / UTC+7) ke timestamp milidetik
function parseWIBDateTime(dateTimeStr) {
  if (!dateTimeStr) return NaN;
  return new Date(`${dateTimeStr}:00+07:00`).getTime();
}

async function run() {
  const now = Date.now();
  console.log("Mengecek jadwal pada:", new Date(now).toISOString());

  const snapshot = await db
    .collection("tasks")
    .where("completed", "==", false)
    .where("reminderSent", "==", false)
    .get();

  if (snapshot.empty) {
    console.log("Tidak ada tugas aktif.");
    return;
  }

  for (const docSnap of snapshot.docs) {
    const task = docSnap.data();
    if (!task.reminderAt || !task.fcmToken) continue;

    const reminderTime = parseWIBDateTime(task.reminderAt);

    if (Number.isFinite(reminderTime) && now >= reminderTime) {
      console.log(`Mengirim notifikasi untuk tugas: ${task.title}`);

      const message = {
        token: task.fcmToken,
        notification: {
          title: `⏰ Reminder - ${task.title}`,
          body: `Waktunya mengerjakan tugas: ${task.title}`,
        },
        data: {
          taskId: String(task.id || docSnap.id),
          title: task.title,
        },
        android: {
          priority: "high",
        },
      };

      try {
        await admin.messaging().send(message);
        await docSnap.ref.update({ reminderSent: true });
        console.log("Notifikasi berhasil terkirim!");
      } catch (err) {
        console.error("Gagal kirim FCM:", err);
      }
    }
  }
}

run().catch(console.error);