// Import SDK Firebase
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getMessaging, getToken } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging.js";
import { 
  getFirestore, 
  collection, 
  addDoc, 
  getDocs, 
  doc, 
  updateDoc, 
  deleteDoc, 
  setDoc, 
  query, 
  where,
  arrayUnion
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// Konfigurasi Firebase
const firebaseConfig = {
  apiKey: "AIzaSyBuGNwUOnxq4S2WUNwXc-ZBhZzjtkMPFy8",
  authDomain: "taskkita-99193.firebaseapp.com",
  projectId: "taskkita-99193",
  storageBucket: "taskkita-99193.firebasestorage.app",
  messagingSenderId: "704969242694",
  appId: "1:704969242694:web:4f65907bad28fc72ab3247",
  measurementId: "G-B24PH87YYY"
};

// Inisialisasi Firebase, Messaging & Firestore Database
const app = initializeApp(firebaseConfig);
const messaging = getMessaging(app);
const db = getFirestore(app);

// State Global
let userFCMToken = localStorage.getItem('taskkita_fcm_token') || "";
let tasks = [];
let editingId = null;
let searchQuery = "";
let userProfile = { name: "", email: "" };
let currentCalendarDate = new Date();
let currentView = "dashboard";
let alarmInterval = null;
let wakeLock = null;
let keepAliveCtx = null;
let keepAliveOsc = null;

// Elemen DOM & Audio
const reminderInput = document.getElementById("taskReminder");
const notificationButton = document.getElementById("enableNotifications");
const alarmSound = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
alarmSound.preload = 'auto';

// ==========================================
// 1. AUTO-UNLOCK AUDIO, WAKE LOCK & KEEP-ALIVE
// ==========================================
let audioUnlocked = false;
function unlockAudioOnFirstTouch() {
  if (!audioUnlocked) {
    alarmSound.muted = true;
    alarmSound.play().then(() => {
      alarmSound.pause();
      alarmSound.currentTime = 0;
      alarmSound.muted = false;
      audioUnlocked = true;
    }).catch(() => {});
  }
  requestWakeLock();
  keepBackgroundAlive();
}
document.addEventListener('touchstart', unlockAudioOnFirstTouch, { passive: true });
document.addEventListener('click', unlockAudioOnFirstTouch);

async function requestWakeLock() {
  try {
    if ('wakeLock' in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => {
        wakeLock = null;
      });
    }
  } catch (err) {}
}

function keepBackgroundAlive() {
  const hasActiveReminder = tasks.some(t => !t.completed && t.reminderAt && !t.reminderSent);

  if (hasActiveReminder) {
    if (!keepAliveCtx) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        keepAliveCtx = new AudioContext();
        keepAliveOsc = keepAliveCtx.createOscillator();
        const gainNode = keepAliveCtx.createGain();
        keepAliveOsc.frequency.value = 10;
        gainNode.gain.value = 0.0001;
        keepAliveOsc.connect(gainNode);
        gainNode.connect(keepAliveCtx.destination);
        keepAliveOsc.start();
      } catch (e) {}
    } else if (keepAliveCtx.state === "suspended") {
      keepAliveCtx.resume().catch(() => {});
    }
  } else if (keepAliveCtx) {
    keepAliveCtx.close().catch(() => {});
    keepAliveCtx = null;
    keepAliveOsc = null;
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    checkTaskReminders();
    requestWakeLock();
    keepBackgroundAlive();
  }
});

// ==========================================
// 2. SINKRONISASI CLOUD FIRESTORE DATABASE
// ==========================================
async function syncUserToFirestore() {
  if (!userProfile.email) return;
  try {
    const userRef = doc(db, "users", userProfile.email);
    const dataToSave = {
      name: userProfile.name,
      email: userProfile.email,
      darkMode: document.body.classList.contains("dark-mode"),
      updatedAt: new Date().toISOString()
    };

    // Jika token tersedia, masukkan ke dalam array fcmTokens tanpa menimpa token perangkat lain
    if (userFCMToken) {
      dataToSave.fcmTokens = arrayUnion(userFCMToken);
    }

    await setDoc(userRef, dataToSave, { merge: true });
  } catch (err) {
    console.error("Gagal sinkronisasi profil ke Firestore:", err);
  }
}

async function loadTasksFromFirestore() {
  if (!userProfile.email) return;
  try {
    const q = query(collection(db, "tasks"), where("userEmail", "==", userProfile.email));
    const snapshot = await getDocs(q);
    
    if (!snapshot.empty) {
      tasks = snapshot.docs.map(docSnap => ({
        firestoreId: docSnap.id,
        ...docSnap.data()
      }));
      localStorage.setItem("taskkita_data_v2", JSON.stringify(tasks));
      renderTasks(false);
    }
  } catch (err) {
    console.error("Gagal memuat tugas dari Firestore:", err);
  }
}

async function addTaskToFirestore(newTask) {
  if (!userProfile.email) return;
  try {
    const docRef = await addDoc(collection(db, "tasks"), {
      ...newTask,
      userEmail: userProfile.email,
      fcmToken: userFCMToken || "",
      createdAt: new Date().toISOString()
    });
    newTask.firestoreId = docRef.id;
    saveData();
  } catch (err) {
    console.error("Gagal menambah tugas ke Firestore:", err);
  }
}

async function updateTaskInFirestore(task) {
  if (!task || !task.firestoreId) return;
  try {
    const taskRef = doc(db, "tasks", task.firestoreId);
    const { firestoreId, ...cleanData } = task;
    await updateDoc(taskRef, {
      ...cleanData,
      fcmToken: userFCMToken || task.fcmToken || ""
    });
  } catch (err) {
    console.error("Gagal memperbarui tugas di Firestore:", err);
  }
}

async function deleteTaskFromFirestore(firestoreId) {
  if (!firestoreId) return;
  try {
    await deleteDoc(doc(db, "tasks", firestoreId));
  } catch (err) {
    console.error("Gagal menghapus tugas di Firestore:", err);
  }
}

// ==========================================
// 3. SERVICE WORKER & FIREBASE CLOUD MESSAGING
// ==========================================
if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      const swUrl = new URL('./firebase-messaging-sw.js', window.location.href).href;
      await navigator.serviceWorker.register(swUrl);
    } catch (err) {
      console.error('Pendaftaran SW gagal:', err);
    }
  });

  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data?.type === 'NOTIFICATION_ACTION') {
      const { taskId, action } = event.data;
      if (action === 'complete') {
        const task = tasks.find(t => t.id === taskId);
        if (task) {
          task.completed = true;
          task.status = 'completed';
          updateTaskInFirestore(task);
          saveData();
          renderTasks();
          stopAlarmModal();
          showToast(`✓ Tugas "${task.title}" ditandai selesai!`);
        }
      }
    } else if (event.data?.type === 'SHOW_ALARM_MODAL') {
      showAlarmModal(event.data.title || "Tenggat Waktu Tugas Tiba!");
    }
  });
}

async function requestFirebaseNotification() {
  try {
    if (!("Notification" in window)) {
      alert("Browser ini tidak mendukung notifikasi.");
      return;
    }

    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      const swUrl = new URL('./firebase-messaging-sw.js', window.location.href).href;
      const registration = await navigator.serviceWorker.register(swUrl);
      await navigator.serviceWorker.ready;

      const currentToken = await getToken(messaging, { 
        vapidKey: 'BMDWudCjiOuiIIPgqPiRj18I53jWMn3WNuDZktkKlhhd3cxMzq_RCpc7TlL41Irk5i6JLm-lF14MbvexlbG27VI',
        serviceWorkerRegistration: registration
      });
      
      if (currentToken) {
        userFCMToken = currentToken;
        localStorage.setItem('taskkita_fcm_token', userFCMToken);
        await syncUserToFirestore();
        showToast("☁️ Cloud Notifikasi & Database Terhubung!");
      } else {
        alert('Token tidak tersedia. Pastikan izin notifikasi diizinkan.');
      }
    } else {
      alert('Izin notifikasi ditolak di pengaturan browser/HP.');
    }
  } catch (error) {
    console.error('Error FCM:', error);
    alert('Gagal mengaktifkan Cloud Notifikasi: ' + error.message);
  }
}

// ==========================================
// 4. PARSING WAKTU, ALARM, GETARAN & NOTIFIKASI
// ==========================================
function parseLocalDateTime(dateTimeStr) {
  if (!dateTimeStr) return NaN;
  const [datePart, timePart] = dateTimeStr.split("T");
  if (!datePart || !timePart) return new Date(dateTimeStr).getTime();
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour, minute] = timePart.split(":").map(Number);
  return new Date(year, month - 1, day, hour, minute, 0, 0).getTime();
}

if (notificationButton) {
  notificationButton.addEventListener("click", () => {
    alarmSound.loop = false;
    alarmSound.pause();
    alarmSound.currentTime = 0;
    alarmSound.play().catch(() => {});
    
    if ("vibrate" in navigator) {
      navigator.vibrate([200, 100, 200]);
    }

    if ("Notification" in window && Notification.permission !== "granted") {
      Notification.requestPermission();
    }
    
    notificationButton.title = "Notifikasi & Getaran Aktif";
    showToast("🔔 Sistem Alarm & Getar aktif!");
  });
}

function checkTaskReminders() {
  const now = Date.now();
  let changed = false;

  tasks.forEach((task) => {
    if (!task.reminderAt || task.completed || task.reminderSent) return;

    const reminderTime = parseLocalDateTime(task.reminderAt);
    
    if (Number.isFinite(reminderTime) && now >= reminderTime) {
      showAlarmModal(task.title);

      alarmSound.loop = true;
      alarmSound.currentTime = 0;
      alarmSound.play().catch(() => {});

      if ("vibrate" in navigator) {
        navigator.vibrate([800, 300, 800, 300, 800]);
      }

      showSystemNotification(task.title, task.id);

      if (alarmInterval) clearInterval(alarmInterval);
      alarmInterval = setInterval(() => {
        showSystemNotification(task.title, task.id);
      }, 5000);

      task.reminderSent = true;
      changed = true;
    }
  });

  if (changed) {
    saveData();
  }
}

async function showSystemNotification(taskTitle, taskId) {
  if (!("Notification" in window) || Notification.permission !== 'granted') return;

  const notificationOptions = {
    body: `⏰ Waktunya mengerjakan tugas: ${taskTitle}`,
    icon: 'https://cdn-icons-png.flaticon.com/512/3233/3233483.png',
    badge: 'https://cdn-icons-png.flaticon.com/512/3233/3233483.png',
    tag: `task-${taskId}`,
    renotify: true,
    vibrate: [800, 300, 800, 300, 800],
    silent: false,
    requireInteraction: true,
    data: { taskId: taskId }
  };

  try {
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      const registration = await navigator.serviceWorker.ready;
      await registration.showNotification(`⏰ Reminder - ${taskTitle}`, notificationOptions);
    } else {
      new Notification(`⏰ Reminder - ${taskTitle}`, notificationOptions);
    }
  } catch (err) {
    try {
      new Notification(`⏰ Reminder - ${taskTitle}`, notificationOptions);
    } catch (e) {}
  }
}

function showAlarmModal(title) {
  const alarmTitleElem = document.getElementById("alarmTaskTitle");
  const alarmModalElem = document.getElementById("alarmModal");
  
  if (alarmTitleElem) alarmTitleElem.textContent = title;
  if (alarmModalElem) alarmModalElem.classList.add("active");
}

function stopAlarmModal() {
  if (alarmInterval) {
    clearInterval(alarmInterval);
    alarmInterval = null;
  }

  alarmSound.loop = false;
  alarmSound.pause();
  alarmSound.currentTime = 0;

  if ("vibrate" in navigator) {
    navigator.vibrate(0);
  }

  const alarmModalElem = document.getElementById("alarmModal");
  if (alarmModalElem) alarmModalElem.classList.remove("active");
  keepBackgroundAlive();
}

// ==========================================
// 5. TAMPILAN, TEMA & NAVIGASI
// ==========================================
function toggleMobileView() {
  switchView(currentView === "dashboard" ? "calendar" : "dashboard");
}

function switchView(viewName) {
  currentView = viewName;
  const listView = document.getElementById("listViewArea");
  const calendarView = document.getElementById("calendarViewArea");
  const navDashboard = document.getElementById("navDashboard");
  const navCalendar = document.getElementById("navCalendar");
  const viewToggleIcon = document.getElementById("viewToggleIcon");

  if (viewName === 'calendar') {
    listView.style.display = 'none';
    calendarView.classList.add('active');
    if (navDashboard) navDashboard.classList.remove('active');
    if (navCalendar) navCalendar.classList.add('active');
    if (viewToggleIcon) viewToggleIcon.className = "fas fa-list-ul";
    renderCalendar();
  } else {
    calendarView.classList.remove('active');
    listView.style.display = 'block';
    if (navCalendar) navCalendar.classList.remove('active');
    if (navDashboard) navDashboard.classList.add('active');
    if (viewToggleIcon) viewToggleIcon.className = "fas fa-calendar-alt";
  }
}

function toggleDarkMode() {
  document.body.classList.toggle("dark-mode");
  const isDark = document.body.classList.contains("dark-mode");
  localStorage.setItem("taskkita_darkmode", isDark ? "true" : "false");
  
  const icon = document.getElementById("darkModeIcon");
  if (icon) icon.className = isDark ? "fas fa-sun" : "fas fa-moon";
  syncUserToFirestore();
}

function loadDarkModePreference() {
  const isDark = localStorage.getItem("taskkita_darkmode") === "true";
  const icon = document.getElementById("darkModeIcon");
  if (isDark) {
    document.body.classList.add("dark-mode");
    if (icon) icon.className = "fas fa-sun";
  }
}

function showToast(message) {
  const toast = document.createElement('div');
  toast.textContent = message;
  toast.style.cssText = `
    position: fixed;
    bottom: 20px;
    right: 20px;
    background: var(--primary, #8b5cf6);
    color: white;
    padding: 15px 20px;
    border-radius: 10px;
    z-index: 9999;
    font-weight: 600;
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
  `;
  document.body.appendChild(toast);

  setTimeout(() => toast.remove(), 3000);
}

// ==========================================
// 6. DATA PENGGUNA, LOGIN & PROFIL
// ==========================================
async function loadData() {
  loadDarkModePreference();
  const saved = localStorage.getItem("taskkita_data_v2");
  const savedProfile = localStorage.getItem("taskkita_profile");

  if (saved) {
    tasks = JSON.parse(saved);
  } else {
    tasks = [
      { id: 1, title: "Evaluasi penambahan user ID", category: "coding", status: "pending", priority: "minor", completed: false, reminderAt: "" },
      { id: 2, title: "Laporan Riset Mooci-Gummy", category: "academic", status: "progress", priority: "normal", completed: false, reminderAt: "" }
    ];
  }

  const loginOverlay = document.getElementById("loginOverlay");
  if (savedProfile) {
    userProfile = JSON.parse(savedProfile);
    if (loginOverlay) loginOverlay.classList.add("hidden");
    applyProfileData();
    updateGreeting();
    renderTasks(false);
    await loadTasksFromFirestore();
  } else {
    if (loginOverlay) loginOverlay.classList.remove("hidden");
    updateGreeting();
    renderTasks(false);
  }
}

function saveData() {
  localStorage.setItem("taskkita_data_v2", JSON.stringify(tasks));
  localStorage.setItem("taskkita_profile", JSON.stringify(userProfile));
  keepBackgroundAlive();
}

async function handleLogin(e) {
  e.preventDefault();
  const name = document.getElementById("loginNameInput").value.trim();
  const email = document.getElementById("loginEmailInput").value.trim();

  if (!name || !email) return;

  userProfile = { name, email };
  localStorage.setItem("taskkita_profile", JSON.stringify(userProfile));

  document.getElementById("loginOverlay").classList.add("hidden");
  applyProfileData();
  updateGreeting();
  
  await syncUserToFirestore();
  await loadTasksFromFirestore();
  renderTasks();
  showToast(`Selamat datang, ${name}!`);
}

function handleLogout() {
  if (confirm("Apakah Anda yakin ingin keluar dari akun ini?")) {
    localStorage.removeItem("taskkita_profile");
    userProfile = { name: "", email: "" };
    closeProfileModal();
    document.getElementById("loginOverlay").classList.remove("hidden");
    document.getElementById("loginForm").reset();
  }
}

function applyProfileData() {
  document.getElementById("profileNameInput").value = userProfile.name;
  document.getElementById("profileEmailInput").value = userProfile.email;
  document.getElementById("displayUserName").textContent = userProfile.name;
  
  const initials = userProfile.name.split(" ").map(n => n[0]).join("").toUpperCase().substring(0, 2);
  document.getElementById("profileAvatarText").textContent = initials || "US";
}

function updateGreeting() {
  const hour = new Date().getHours();
  let greet = "Selamat Pagi";
  if (hour >= 12 && hour < 15) greet = "Selamat Siang";
  else if (hour >= 15 && hour < 18) greet = "Selamat Sore";
  else if (hour >= 18) greet = "Selamat Malam";
  
  const firstName = userProfile.name ? userProfile.name.split(" ")[0] : "Sobat";
  const greetingElem = document.getElementById("greeting");
  if (greetingElem) greetingElem.textContent = `${greet}, ${firstName}`;
}

function openProfileModal() { document.getElementById("profileModal").classList.add("active"); }
function closeProfileModal() { document.getElementById("profileModal").classList.remove("active"); }

async function saveProfile(e) {
  e.preventDefault();
  const name = document.getElementById("profileNameInput").value.trim();
  const email = document.getElementById("profileEmailInput").value.trim();

  if (!name || !email) return;

  userProfile.name = name;
  userProfile.email = email;
  applyProfileData();
  updateGreeting();
  saveData();
  await syncUserToFirestore();
  closeProfileModal();
  showToast("Profil berhasil diperbarui & tersimpan ke cloud!");
}

// ==========================================
// 7. MANAJEMEN TUGAS & KALENDER
// ==========================================
function handleSearch(val) {
  searchQuery = val.toLowerCase().trim();
  renderTasks(false);
}

function getCategoryBadge(cat) {
  switch(cat) {
    case 'academic': return `<span class="category-tag cat-academic"><i class="fas fa-graduation-cap"></i> Akademik</span>`;
    case 'coding': return `<span class="category-tag cat-coding"><i class="fas fa-code"></i> Coding</span>`;
    case 'personal': return `<span class="category-tag cat-personal"><i class="fas fa-user"></i> Pribadi</span>`;
    default: return `<span class="category-tag cat-other"><i class="fas fa-bookmark"></i> Lainnya</span>`;
  }
}

function renderTasks(shouldSave = true) {
  const filtered = tasks.filter(t => t.title.toLowerCase().includes(searchQuery));
  const onHold = filtered.filter((t) => !t.completed);
  const completed = filtered.filter((t) => t.completed);

  document.getElementById("onHoldTasks").innerHTML = onHold.length
    ? onHold.map((t) => `
      <div class="task-item">
          <div class="task-checkbox" onclick="toggleTask(${t.id})"></div>
          <div class="task-content">
              <div class="task-title">${t.title}</div>
              <div class="task-meta">
                ${getCategoryBadge(t.category || 'other')}
                <div class="task-reminder">
                  <i class="fas fa-bell"></i> ${t.reminderAt ? new Date(parseLocalDateTime(t.reminderAt)).toLocaleString("id-ID") : "Belum diatur"}
                </div>
              </div>
          </div>
          <span class="status-badge status-${t.status}">
              ${t.status === "progress" ? "In Progress" : t.status.charAt(0).toUpperCase() + t.status.slice(1)}
          </span>
          <div class="priority-badge priority-${t.priority}">
              <i class="fas fa-circle"></i> ${t.priority.charAt(0).toUpperCase() + t.priority.slice(1)}
          </div>
          <div class="action-btn-group">
              <button class="icon-btn" style="width:32px;height:32px;" onclick="editTask(${t.id})" title="Edit">
                  <i class="fas fa-pen" style="font-size:12px;"></i>
              </button>
              <button class="icon-btn" style="width:32px;height:32px;" onclick="deleteTask(${t.id})" title="Hapus">
                  <i class="fas fa-trash" style="font-size:12px; color:#dc2626;"></i>
              </button>
          </div>
      </div>
    `).join("")
    : '<p style="color:var(--text-muted);padding:15px;text-align:center;">Tidak ada tugas ditemukan</p>';

  document.getElementById("completedTasks").innerHTML = completed.length
    ? completed.map((t) => `
      <div class="task-item">
          <div class="task-checkbox completed" onclick="toggleTask(${t.id})"></div>
          <div class="task-content">
              <div class="task-title completed">${t.title}</div>
              <div class="task-meta">
                ${getCategoryBadge(t.category || 'other')}
                <div class="task-reminder">
                  <i class="fas fa-bell"></i> ${t.reminderAt ? new Date(parseLocalDateTime(t.reminderAt)).toLocaleString("id-ID") : "Belum diatur"}
                </div>
              </div>
          </div>
          <span class="status-badge status-completed">Completed</span>
          <div class="priority-badge priority-${t.priority}">
              <i class="fas fa-circle"></i> ${t.priority.charAt(0).toUpperCase() + t.priority.slice(1)}
          </div>
          <div class="action-btn-group">
              <button class="icon-btn" style="width:32px;height:32px;" onclick="editTask(${t.id})" title="Edit">
                  <i class="fas fa-pen" style="font-size:12px;"></i>
              </button>
              <button class="icon-btn" style="width:32px;height:32px;" onclick="deleteTask(${t.id})" title="Hapus">
                  <i class="fas fa-trash" style="font-size:12px; color:#dc2626;"></i>
              </button>
          </div>
      </div>
    `).join("")
    : '<p style="color:var(--text-muted);padding:15px;text-align:center;">Belum ada tugas selesai</p>';

  const total = tasks.length;
  const completedCount = tasks.filter((t) => t.completed).length;
  const pending = total - completedCount;
  const criticalCount = tasks.filter((t) => t.priority === 'critical' && !t.completed).length;
  const rate = total ? Math.round((completedCount / total) * 100) : 0;

  document.getElementById("dashPending").textContent = pending;
  document.getElementById("dashCompleted").textContent = completedCount;
  document.getElementById("dashTotal").textContent = total;

  document.getElementById("taskCount").textContent = pending;
  document.getElementById("totalTasks").textContent = total;
  document.getElementById("criticalCount").textContent = criticalCount;
  document.getElementById("completionRateValue").textContent = rate + "%";
  document.getElementById("completionProgress").style.width = rate + "%";

  document.getElementById("profileCompletedCount").textContent = completedCount;
  document.getElementById("profileTotalCount").textContent = total;

  if (shouldSave) {
    saveData();
  }
}

function renderCalendar() {
  const grid = document.getElementById("calendarGrid");
  if (!grid) return;
  grid.innerHTML = "";

  const year = currentCalendarDate.getFullYear();
  const month = currentCalendarDate.getMonth();

  const monthNames = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  document.getElementById("calendarMonthYear").textContent = `${monthNames[month]} ${year}`;

  const dayHeaders = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
  dayHeaders.forEach(dh => {
    grid.innerHTML += `<div class="day-name">${dh}</div>`;
  });

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  for (let i = 0; i < firstDay; i++) {
    grid.innerHTML += `<div></div>`;
  }

  const today = new Date();

  for (let day = 1; day <= daysInMonth; day++) {
    const isToday = today.getDate() === day && today.getMonth() === month && today.getFullYear() === year;
    
    const dayTasks = tasks.filter(t => {
      if (!t.reminderAt) return false;
      const d = new Date(parseLocalDateTime(t.reminderAt));
      return d.getDate() === day && d.getMonth() === month && d.getFullYear() === year;
    });

    let taskDots = dayTasks.map(t => `<div class="task-dot" title="${t.title}">${t.title}</div>`).join("");

   grid.innerHTML += `
      <div class="calendar-day ${isToday ? 'today' : ''}" 
           style="cursor: pointer;" 
           onclick="openDayDetailModal(${year}, ${month}, ${day})">
        <span>${day}</span>
        <div class="task-dot-container">${taskDots}</div>
      </div>
    `;
  }
}

function changeMonth(delta) {
  currentCalendarDate.setMonth(currentCalendarDate.getMonth() + delta);
  renderCalendar();
}

async function toggleTask(id) {
  const t = tasks.find((t) => t.id === id);
  if (t) {
    t.completed = !t.completed;
    t.status = t.completed ? "completed" : "pending";
    renderTasks();
    await updateTaskInFirestore(t);
  }
}

async function deleteTask(id) {
  if (confirm("Yakin ingin menghapus tugas ini?")) {
    const target = tasks.find((t) => t.id === id);
    tasks = tasks.filter((t) => t.id !== id);
    renderTasks();
    if (target && target.firestoreId) {
      await deleteTaskFromFirestore(target.firestoreId);
    }
  }
}

function openModal() { document.getElementById("taskModal").classList.add("active"); }
function closeModal() {
  document.getElementById("taskModal").classList.remove("active");
  document.getElementById("taskForm").reset();
  reminderInput.value = "";
  editingId = null;
}

document.getElementById("taskForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const title = document.getElementById("taskTitle").value.trim();
  const description = document.getElementById("taskDescription").value.trim();
  const category = document.getElementById("taskCategory").value;
  const status = document.getElementById("taskStatus").value;
  const priority = document.getElementById("taskPriority").value;
  const reminderAt = reminderInput.value;
  const repeatReminder = document.getElementById("taskRepeatReminder")?.value || "0";

  if (!title) {
    alert("Harap isi judul tugas.");
    return;
  }

  if (reminderAt) {
    const reminderTime = parseLocalDateTime(reminderAt);
    if (!Number.isFinite(reminderTime) || reminderTime <= Date.now()) {
      alert("Pilih waktu reminder yang akan datang.");
      return;
    }
  }

  if (editingId !== null) {
    const task = tasks.find((item) => item.id === editingId);
    if (task) {
      const reminderChanged = task.reminderAt !== reminderAt || task.title !== title;
      task.title = title;
      task.description = description;
      task.category = category;
      task.status = status;
      task.priority = priority;
      task.completed = status === "completed";
      task.reminderAt = reminderAt;
      task.repeatReminder = parseInt(repeatReminder);
      if (reminderChanged) task.reminderSent = false;
      
      renderTasks();
      closeModal();
      await updateTaskInFirestore(task);
    }
  } else {
    const newTask = {
      id: Date.now(),
      title,
      description,
      category,
      status,
      priority,
      completed: status === "completed",
      reminderAt,
      reminderSent: false,
      repeatReminder: parseInt(repeatReminder)
    };
    tasks.push(newTask);
    renderTasks();
    closeModal();
    await addTaskToFirestore(newTask);
  }
});

function editTask(id) {
  editingId = id;
  const t = tasks.find((t) => t.id === id);
  if (t) {
    document.getElementById("taskTitle").value = t.title;
    document.getElementById("taskDescription").value = t.description || "";
    document.getElementById("taskCategory").value = t.category || "other";
    document.getElementById("taskStatus").value = t.status;
    document.getElementById("taskPriority").value = t.priority;
    
    const repeatElem = document.getElementById("taskRepeatReminder");
    if (repeatElem) repeatElem.value = t.repeatReminder || "0";
    
    reminderInput.value = t.reminderAt || "";
    openModal();
  }
}

//Modal Detail Tugas Harian pada Kalender
function openDayDetailModal(year, month, day) {
  const monthNames = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  document.getElementById("dayDetailTitle").textContent = `Tugas - ${day} ${monthNames[month]} ${year}`;

  const dayTasks = tasks.filter(t => {
    if (!t.reminderAt) return false;
    const d = new Date(parseLocalDateTime(t.reminderAt));
    return d.getDate() === day && d.getMonth() === month && d.getFullYear() === year;
  });

  const listElem = document.getElementById("dayDetailList");
  if (dayTasks.length === 0) {
    listElem.innerHTML = `<p style="color: var(--text-muted); text-align: center;">Tidak ada tugas pada tanggal ini.</p>`;
  } else {
    listElem.innerHTML = dayTasks.map(t => `
      <div style="background: var(--surface); padding: 12px; border-radius: 10px; border-left: 4px solid var(--primary); text-align: left;">
        <div style="font-weight: 700; font-size: 14px; color: var(--text-main);">${t.title}</div>
        <div style="font-size: 12px; color: var(--text-muted); margin-top: 4px;">
          ${t.description ? t.description : "<i>Tidak ada deskripsi tambahan.</i>"}
        </div>
        <div style="font-size: 11px; color: var(--primary); margin-top: 6px;">
          <i class="fas fa-clock"></i> ${new Date(parseLocalDateTime(t.reminderAt)).toLocaleTimeString("id-ID", { hour: '2-digit', minute: '2-digit' })} WIB
        </div>
      </div>
    `).join("");
  }

  document.getElementById("dayDetailModal").classList.add("active");
}

function closeDayDetailModal() {
  document.getElementById("dayDetailModal").classList.remove("active");
}

// ==========================================
// 8. EKSPOS FUNGSI KE GLOBAL WINDOW & INIT
// ==========================================
window.requestFirebaseNotification = requestFirebaseNotification;
window.openModal = openModal;
window.closeModal = closeModal;
window.toggleDarkMode = toggleDarkMode;
window.toggleMobileView = toggleMobileView;
window.switchView = switchView;
window.openProfileModal = openProfileModal;
window.closeProfileModal = closeProfileModal;
window.saveProfile = saveProfile;
window.handleLogin = handleLogin;
window.handleLogout = handleLogout;
window.handleSearch = handleSearch;
window.toggleTask = toggleTask;
window.editTask = editTask;
window.deleteTask = deleteTask;
window.changeMonth = changeMonth;
window.stopAlarmModal = stopAlarmModal;
window.openDayDetailModal = openDayDetailModal;
window.closeDayDetailModal = closeDayDetailModal;

// Jalankan Aplikasi
loadData();
checkTaskReminders();
setInterval(checkTaskReminders, 2000);