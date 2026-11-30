 // Import the functions you need from the SDKs you need
  import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getMessaging, getToken } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging.js";
  // TODO: Add SDKs for Firebase products that you want to use
  // https://firebase.google.com/docs/web/setup#available-libraries

  // Your web app's Firebase configuration
  // For Firebase JS SDK v7.20.0 and later, measurementId is optional
  const firebaseConfig = {
    apiKey: "AIzaSyBuGNwUOnxq4S2WUNwXc-ZBhZzjtkMPFy8",
    authDomain: "taskkita-99193.firebaseapp.com",
    projectId: "taskkita-99193",
    storageBucket: "taskkita-99193.firebasestorage.app",
    messagingSenderId: "704969242694",
    appId: "1:704969242694:web:4f65907bad28fc72ab3247",
    measurementId: "G-B24PH87YYY"
  };

  // Inisialisasi Firebase Messaging
const app = initializeApp(firebaseConfig);
const messaging = getMessaging(app);

// Buat variabel global di luar fungsi agar bisa disimpan
let userFCMToken = "f0JJVNFpYLSmM8quvd3ruC:APA91bG97qaqwrFLt-DQQHm47vxznfZ64NVOZisboJtFLBI2alrHJxzg6vr_ipiId-PLYzd6VwHOpncgeKm1wU2pIT8-Z0K8-b5VxLn1SsJJB1l3F3CL6Vg";

async function requestFirebaseNotification() {
  try {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      const currentToken = await getToken(messaging, { 
        vapidKey: 'BMDWudCjiOuiIIPgqPiRj18I53jWMn3WNuDZktkKlhhd3cxMzq_RCpc7TlL41Irk5i6JLm-lF14MbvexlbG27VI' 
      });
      
      if (currentToken) {
        // SIMPAN TOKEN KE DALAM VARIABEL GLOBAL
        userFCMToken = currentToken;
        console.log('FCM Token Berhasil Didapat dan Disimpan:', userFCMToken);
        
        // (Opsional) Bisa juga disimpan ke localStorage agar tidak hilang saat di-refresh
        localStorage.setItem('taskkita_fcm_token', userFCMToken);
      } else {
        console.log('Tidak ada token registrasi yang tersedia.');
      }
    } else {
      console.log('Izin notifikasi ditolak oleh pengguna.');
    }
  } catch (error) {
    console.error('Terjadi kesalahan saat mengambil token:', error);
  }
}
window.requestFirebaseNotification = requestFirebaseNotification;

// Panggil fungsinya saat aplikasi dimuat atau lewat tombol
// requestFirebaseNotification();

let tasks = [], editingId = null;
let searchQuery = "";
let userProfile = { name: "", email: "" };
let currentCalendarDate = new Date();
let currentView = "dashboard"; // Menyimpan state tampilan aktif ('dashboard' atau 'calendar')

const reminderInput = document.getElementById("taskReminder");
const notificationButton = document.getElementById("enableNotifications");

// Audio Alarm untuk Reminder
const alarmSound = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
alarmSound.preload = 'auto';

// Minta Izin Notifikasi Browser
if (notificationButton) {
    notificationButton.addEventListener("click", () => {
        try {
            alarmSound.play().catch(() => {});
            
            if ("vibrate" in navigator) {
                navigator.vibrate([200, 100, 200]);
            }
            
            notificationButton.title = "Notifikasi & Getaran Aktif";
            alert("Sistem Alarm & Getar internal TaskKita berhasil diaktifkan!");
        } catch (e) {
            alert("Alarm internal siap mengingatkan tugasmu.");
        }
    });
}

// Cek Reminder Tugas Berkala sesuai Waktu Tenggat
function checkTaskReminders() {
  const now = Date.now();
  let changed = false;

  tasks.forEach((task) => {
    if (!task.reminderAt || task.completed || task.reminderSent) return;

    const reminderTime = new Date(task.reminderAt).getTime();
    
    if (Number.isFinite(reminderTime) && now >= reminderTime) {
      if ("Notification" in window && Notification.permission === "granted" && "serviceWorker" in navigator) {
        navigator.serviceWorker.ready.then((registration) => {
          if (registration && registration.showNotification) {
            registration.showNotification("⏰ Tenggat Waktu Tugas Tiba!", {
              body: "Waktunya mengerjakan: " + task.title,
              tag: "task-" + task.id,
              icon: "https://cdn-icons-png.flaticon.com/512/3233/3233483.png",
              vibrate: [600, 200, 600]
            });
            // Contoh di dalam fungsi pengecek tenggat waktu tugas Anda:
// ... kode yang memunculkan pop-up alarmModal ...

let currentAlarmAudio = null;

function playAlarmSound() {
  if (currentAlarmAudio) {
    currentAlarmAudio.pause();
    currentAlarmAudio.currentTime = 0;
  }
  
  // Menggunakan link audio publik yang stabil
  currentAlarmAudio = new Audio('https://actions.google.com/sounds/v1/alarms/digital_watch_alarm_long.ogg');
  currentAlarmAudio.loop = true;
  
  const playPromise = currentAlarmAudio.play();
  if (playPromise !== undefined) {
    playPromise.catch(error => {
      console.log("Audio diblokir browser, menunggu interaksi:", error);
    });
  }
}
playAlarmSound(); // <-- Tambahkan baris ini!

if ("vibrate" in navigator) {
  navigator.vibrate([500, 200, 500, 200, 500]); // Sekalian memicu getaran
}
          }
        }).catch(err => console.log("SW Notification error:", err));
      }
    
      // 1. PICU SUARA ALARM BERULANG
      alarmSound.loop = true;
      alarmSound.play().catch(err => console.log("Audio play error:", err));

      // 2. PICU GETARAN HP AKTIF BERSAMAAN DENGAN SUARA
      if ("vibrate" in navigator) {
        // Pola getar berulang/panjang agar terasa seirama dengan alarm
        navigator.vibrate([500, 250, 500, 250, 500, 250]);
      }
// 3. TAMBAHKAN PEMANGGILAN NOTIFIKASI SISTEM (AGAR MUNCUL DI LUAR WEB & ADA TOMBOL SNOOZE)
      showSystemNotification(task.title, task.id, task.reminderAt);

      showAlarmModal(task.title);

      task.reminderSent = true;
      changed = true;
    }

  });
}
// FUNGSI KONTROL POP-UP ALARM INTERNAL
function showAlarmModal(title) {
  const alarmTitleElem = document.getElementById("alarmTaskTitle");
  const alarmModalElem = document.getElementById("alarmModal");
  
  if (alarmTitleElem) alarmTitleElem.textContent = title;
  if (alarmModalElem) alarmModalElem.classList.add("active");
}

function stopAlarmModal() {
  // Matikan Suara Alarm
  alarmSound.pause();
  alarmSound.currentTime = 0;

  // MATIKAN GETARAN HP SAAT TOMBOL DIMATIKAN
  if ("vibrate" in navigator) {
    navigator.vibrate(0);
  }

  const alarmModalElem = document.getElementById("alarmModal");
  if (alarmModalElem) alarmModalElem.classList.remove("active");
}

// Beralih Tampilan khusus Pengguna HP (via Tombol Header Atas)
function toggleMobileView() {
  if (currentView === "dashboard") {
    switchView("calendar");
  } else {
    switchView("dashboard");
  }
}

// Berpindah Tampilan (Dashboard vs Kalender)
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

// Dark Mode Toggle
function toggleDarkMode() {
  document.body.classList.toggle("dark-mode");
  const isDark = document.body.classList.contains("dark-mode");
  localStorage.setItem("taskkita_darkmode", isDark ? "true" : "false");
  
  const icon = document.getElementById("darkModeIcon");
  if (icon) icon.className = isDark ? "fas fa-sun" : "fas fa-moon";
}

function loadDarkModePreference() {
  const isDark = localStorage.getItem("taskkita_darkmode") === "true";
  const icon = document.getElementById("darkModeIcon");
  if (isDark) {
    document.body.classList.add("dark-mode");
    if (icon) icon.className = "fas fa-sun";
  }
}

function loadData() {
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

  if (savedProfile) {
    userProfile = JSON.parse(savedProfile);
    const loginOverlay = document.getElementById("loginOverlay");
    if (loginOverlay) loginOverlay.classList.add("hidden");
    applyProfileData();
  } else {
    const loginOverlay = document.getElementById("loginOverlay");
    if (loginOverlay) loginOverlay.classList.remove("hidden");
  }

  updateGreeting();
  renderTasks();
}

function handleLogin(e) {
  e.preventDefault();
  const name = document.getElementById("loginNameInput").value.trim();
  const email = document.getElementById("loginEmailInput").value.trim();

  if (!name || !email) return;

  userProfile = { name, email };
  localStorage.setItem("taskkita_profile", JSON.stringify(userProfile));

  document.getElementById("loginOverlay").classList.add("hidden");
  applyProfileData();
  updateGreeting();
  renderTasks();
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

function saveData() {
  localStorage.setItem("taskkita_data_v2", JSON.stringify(tasks));
  localStorage.setItem("taskkita_profile", JSON.stringify(userProfile));
}

function handleSearch(val) {
  searchQuery = val.toLowerCase().trim();
  renderTasks();
}

function getCategoryBadge(cat) {
  switch(cat) {
    case 'academic': return `<span class="category-tag cat-academic"><i class="fas fa-graduation-cap"></i> Akademik</span>`;
    case 'coding': return `<span class="category-tag cat-coding"><i class="fas fa-code"></i> Coding</span>`;
    case 'personal': return `<span class="category-tag cat-personal"><i class="fas fa-user"></i> Pribadi</span>`;
    default: return `<span class="category-tag cat-other"><i class="fas fa-bookmark"></i> Lainnya</span>`;
  }
}

function renderTasks() {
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
                  <i class="fas fa-bell"></i> ${t.reminderAt ? new Date(t.reminderAt).toLocaleString("id-ID") : "Belum diatur"}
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
                  <i class="fas fa-bell"></i> ${t.reminderAt ? new Date(t.reminderAt).toLocaleString("id-ID") : "Belum diatur"}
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

  saveData();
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
      const d = new Date(t.reminderAt);
      return d.getDate() === day && d.getMonth() === month && d.getFullYear() === year;
    });

    let taskDots = dayTasks.map(t => `<div class="task-dot" title="${t.title}">${t.title}</div>`).join("");

    grid.innerHTML += `
      <div class="calendar-day ${isToday ? 'today' : ''}">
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

function toggleTask(id) {
  const t = tasks.find((t) => t.id === id);
  if (t) {
    t.completed = !t.completed;
    t.status = t.completed ? "completed" : "pending";
    renderTasks();
  }
}

function deleteTask(id) {
  if (confirm("Yakin ingin menghapus tugas ini?")) {
    tasks = tasks.filter((t) => t.id !== id);
    renderTasks();
  }
}

function openModal() { document.getElementById("taskModal").classList.add("active"); }
function closeModal() {
  document.getElementById("taskModal").classList.remove("active");
  document.getElementById("taskForm").reset();
  reminderInput.value = "";
  editingId = null;
}

function openProfileModal() { document.getElementById("profileModal").classList.add("active"); }
function closeProfileModal() { document.getElementById("profileModal").classList.remove("active"); }

function saveProfile(e) {
  e.preventDefault();
  const name = document.getElementById("profileNameInput").value.trim();
  const email = document.getElementById("profileEmailInput").value.trim();

  if (!name || !email) return;

  userProfile.name = name;
  userProfile.email = email;
  applyProfileData();
  updateGreeting();
  saveData();
  closeProfileModal();
  alert("Profil berhasil diperbarui!");
}

document.getElementById("taskForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const title = document.getElementById("taskTitle").value.trim();
  const category = document.getElementById("taskCategory").value;
  const status = document.getElementById("taskStatus").value;
  const priority = document.getElementById("taskPriority").value;
  const reminderAt = reminderInput.value;
  
  // TAMBAHAN: Ambil nilai opsi repeat reminder dari HTML
  const repeatReminder = document.getElementById("taskRepeatReminder")?.value || "0";

  if (!title) {
    alert("Harap isi judul tugas.");
    return;
  }

  let reminderTime = null;
  if (reminderAt) {
    reminderTime = new Date(reminderAt).getTime();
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
      task.category = category;
      task.status = status;
      task.priority = priority;
      task.completed = status === "completed";
      task.reminderAt = reminderAt;
      
      // TAMBAHAN: Simpan repeatReminder saat edit
      task.repeatReminder = parseInt(repeatReminder);
      
      if (reminderChanged) task.reminderSent = false;
    }
  } else {
    tasks.push({
      id: Date.now(),
      title,
      category,
      status,
      priority,
      completed: status === "completed",
      reminderAt,
      reminderSent: false,
      
      // TAMBAHAN: Simpan repeatReminder saat task baru dibuat
      repeatReminder: parseInt(repeatReminder)
    });
  }

  renderTasks();
  closeModal();
});

function editTask(id) {
  editingId = id;
  const t = tasks.find((t) => t.id === id);
  if (t) {
    document.getElementById("taskTitle").value = t.title;
    document.getElementById("taskCategory").value = t.category || "other";
    document.getElementById("taskStatus").value = t.status;
    document.getElementById("taskPriority").value = t.priority;
    
    // TAMBAHAN: Masukkan nilai repeat reminder ke elemen HTML modal
    document.getElementById("taskRepeatReminder").value = t.repeatReminder || "0";
    
    reminderInput.value = t.reminderAt || "";
    openModal();
  }
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js')
      .then((reg) => console.log('Service Worker aktif!'))
      .catch((err) => console.log('Pendaftaran SW gagal:', err));
  });
}

// Inisialisasi awal saat halaman dimuat
loadData();
checkTaskReminders();
setInterval(checkTaskReminders, 5000);

// ===== TOAST NOTIFICATION (Feedback visual sederhana) =====
function showToast(message) {
  const toast = document.createElement('div');
  toast.textContent = message;
  toast.style.cssText = `
    position: fixed;
    bottom: 20px;
    right: 20px;
    background: var(--primary);
    color: white;
    padding: 15px 20px;
    border-radius: 10px;
    z-index: 9999;
    font-weight: 600;
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
  `;
  document.body.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 3000);
}

// Menangkap aksi dari notifikasi Service Worker (Hanya tersisa aksi 'complete')
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data.type === 'NOTIFICATION_ACTION') {
      const { taskId, action } = event.data;
      if (action === 'complete') {
        const task = tasks.find(t => t.id === taskId);
        if (task) {
          task.completed = true;
          task.status = 'completed';
          saveData();
          renderTasks();
          showToast(`✓ Tugas "${task.title}" ditandai selesai!`);
        }
      }
    }
  });
}
function showSystemNotification(taskTitle, taskId, reminderAt) {
  if (Notification.permission !== 'granted') return;

  const notificationOptions = {
    body: `⏰ Waktunya mengerjakan tugas: ${taskTitle}`,
    icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192"><rect fill="%238b5cf6" width="192" height="192"/><text x="96" y="120" font-size="100" font-weight="bold" fill="white" text-anchor="middle">✓</text></svg>',
    tag: `task-${taskId}`,
    requireInteraction: true,
    silent: false
    // Bagian 'actions' (tunda 5/15 menit) sudah dihapus dari sini
  };

  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage({
      type: 'SHOW_NOTIFICATION',
      title: `⏰ Reminder - ${taskTitle}`,
      options: notificationOptions,
      taskId: taskId
    });
  }
}
// Daftarkan fungsi ke global window agar tetap terbaca oleh atribut onclick di HTML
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

let currentAlarmAudio = null;

function playAlarmSound() {
  // Hentikan audio sebelumnya jika masih menyala
  if (currentAlarmAudio) {
    currentAlarmAudio.pause();
    currentAlarmAudio.currentTime = 0;
  }

  currentAlarmAudio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
  currentAlarmAudio.loop = true;
  currentAlarmAudio.play().catch(error => {
    console.log("Autoplay diblokir browser, butuh interaksi pengguna:", error);
  });
}