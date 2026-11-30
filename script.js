// Import Firebase & Inisialisasi
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getMessaging, getToken } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging.js";
const firebaseConfig = {
  apiKey: "AIzaSyBuGNwUOnxq4S2WUNwXc-ZBhZzjtkMPFy8",
  authDomain: "taskkita-99193.firebaseapp.com",
  projectId: "taskkita-99193",
  storageBucket: "taskkita-99193.firebasestorage.app",
  messagingSenderId: "704969242694",
  appId: "1:704969242694:web:4f65907bad28fc72ab3247",
  measurementId: "G-B24PH87YYY"
};

const app = initializeApp(firebaseConfig);
const messaging = getMessaging(app);

let userFCMToken = "f0JJVNFpYLSmM8quvd3ruC:APA91bG97qaqwrFLt-DQQHm47vxznfZ64NVOZisboJtFLBI2alrHJxzg6vr_ipiId-PLYzd6VwHOpncgeKm1wU2pIT8-Z0K8-b5VxLn1SsJJB1l3F3CL6Vg";

async function requestFirebaseNotification() {
  try {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      const currentToken = await getToken(messaging, { 
        vapidKey: 'BMDWudCjiOuiIIPgqPiRj18I53jWMn3WNuDZktkKlhhd3cxMzq_RCpc7TlL41Irk5i6JLm-lF14MbvexlbG27VI' 
      });
      if (currentToken) {
        userFCMToken = currentToken;
        localStorage.setItem('taskkita_fcm_token', userFCMToken);
      }
    }
  } catch (error) {
    console.error('Error token:', error);
  }
}
window.requestFirebaseNotification = requestFirebaseNotification;

let tasks = [], editingId = null;
let searchQuery = "";
let userProfile = { name: "", email: "" };
let currentCalendarDate = new Date();
let currentView = "dashboard";

const reminderInput = document.getElementById("taskReminder");
const notificationButton = document.getElementById("enableNotifications");

// Audio Alarm Tunggal yang Stabil
let alarmSound = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
alarmSound.preload = 'auto';
alarmSound.loop = true;

if (notificationButton) {
    notificationButton.addEventListener("click", () => {
        try {
            alarmSound.play().then(() => {
                alarmSound.pause();
                alarmSound.currentTime = 0;
            }).catch(() => {});
            
            if ("vibrate" in navigator) {
                navigator.vibrate([200, 100, 200]);
            }
            alert("Sistem Alarm & Getar internal TaskKita berhasil diaktifkan!");
        } catch (e) {
            alert("Alarm internal siap mengingatkan tugasmu.");
        }
    });
}

// Cek Reminder Tugas Berkala
function checkTaskReminders() {
  const now = Date.now();
  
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
          }
        }).catch(err => console.log("SW Notification error:", err));
      }
    
      // Putar Suara & Getar
      alarmSound.currentTime = 0;
      alarmSound.play().catch(err => console.log("Audio play error:", err));

      if ("vibrate" in navigator) {
        navigator.vibrate([500, 250, 500, 250, 500, 250]);
      }

      showSystemNotification(task.title, task.id, task.reminderAt);
      showAlarmModal(task.title);

      task.reminderSent = true;
    }
  });
}

function showAlarmModal(title) {
  const alarmTitleElem = document.getElementById("alarmTaskTitle");
  const alarmModalElem = document.getElementById("alarmModal");
  
  if (alarmTitleElem) alarmTitleElem.textContent = title;
  if (alarmModalElem) alarmModalElem.classList.add("active");
}

function stopAlarmModal() {
  alarmSound.pause();
  alarmSound.currentTime = 0;

  if ("vibrate" in navigator) {
    navigator.vibrate(0);
  }

  const alarmModalElem = document.getElementById("alarmModal");
  if (alarmModalElem) alarmModalElem.classList.remove("active");
}

// Navigasi & Render Dasar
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

  tasks = saved ? JSON.parse(saved) : [
    { id: 1, title: "Evaluasi penambahan user ID", category: "coding", status: "pending", priority: "minor", completed: false, reminderAt: "" },
    { id: 2, title: "Laporan Riset Mooci-Gummy", category: "academic", status: "progress", priority: "normal", completed: false, reminderAt: "" }
  ];

  if (savedProfile) {
    userProfile = JSON.parse(savedProfile);
    document.getElementById("loginOverlay")?.classList.add("hidden");
    applyProfileData();
  } else {
    document.getElementById("loginOverlay")?.classList.remove("hidden");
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
                <div class="task-reminder"><i class="fas fa-bell"></i> ${t.reminderAt ? new Date(t.reminderAt).toLocaleString("id-ID") : "Belum diatur"}</div>
              </div>
          </div>
          <span class="status-badge status-${t.status}">${t.status === "progress" ? "In Progress" : t.status.charAt(0).toUpperCase() + t.status.slice(1)}</span>
          <div class="priority-badge priority-${t.priority}"><i class="fas fa-circle"></i> ${t.priority.charAt(0).toUpperCase() + t.priority.slice(1)}</div>
          <div class="action-btn-group">
              <button class="icon-btn" style="width:32px;height:32px;" onclick="editTask(${t.id})"><i class="fas fa-pen" style="font-size:12px;"></i></button>
              <button class="icon-btn" style="width:32px;height:32px;" onclick="deleteTask(${t.id})"><i class="fas fa-trash" style="font-size:12px; color:#dc2626;"></i></button>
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
                <div class="task-reminder"><i class="fas fa-bell"></i> ${t.reminderAt ? new Date(t.reminderAt).toLocaleString("id-ID") : "Belum diatur"}</div>
              </div>
          </div>
          <span class="status-badge status-completed">Completed</span>
          <div class="priority-badge priority-${t.priority}"><i class="fas fa-circle"></i> ${t.priority.charAt(0).toUpperCase() + t.priority.slice(1)}</div>
          <div class="action-btn-group">
              <button class="icon-btn" style="width:32px;height:32px;" onclick="editTask(${t.id})"><i class="fas fa-pen" style="font-size:12px;"></i></button>
              <button class="icon-btn" style="width:32px;height:32px;" onclick="deleteTask(${t.id})"><i class="fas fa-trash" style="font-size:12px; color:#dc2626;"></i></button>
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

  ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"].forEach(dh => {
    grid.innerHTML += `<div class="day-name">${dh}</div>`;
  });

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  for (let i = 0; i < firstDay; i++) grid.innerHTML += `<div></div>`;

  const today = new Date();
  for (let day = 1; day <= daysInMonth; day++) {
    const isToday = today.getDate() === day && today.getMonth() === month && today.getFullYear() === year;
    const dayTasks = tasks.filter(t => {
      if (!t.reminderAt) return false;
      const d = new Date(t.reminderAt);
      return d.getDate() === day && d.getMonth() === month && d.getFullYear() === year;
    });

    let taskDots = dayTasks.map(t => `<div class="task-dot" title="${t.title}">${t.title}</div>`).join("");
    grid.innerHTML += `<div class="calendar-day ${isToday ? 'today' : ''}"><span>${day}</span><div class="task-dot-container">${taskDots}</div></div>`;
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
  const repeatReminder = document.getElementById("taskRepeatReminder")?.value || "0";

  if (!title) {
    alert("Harap isi judul tugas.");
    return;
  }

  if (reminderAt) {
    const reminderTime = new Date(reminderAt).getTime();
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
    document.getElementById("taskRepeatReminder").value = t.repeatReminder || "0";
    reminderInput.value = t.reminderAt || "";
    openModal();
  }
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => console.log('Pendaftaran SW gagal:', err));
  });
}

loadData();
checkTaskReminders();
setInterval(checkTaskReminders, 5000);

function showToast(message) {
  const toast = document.createElement('div');
  toast.textContent = message;
  toast.style.cssText = `position: fixed; bottom: 20px; right: 20px; background: var(--primary); color: white; padding: 15px 20px; border-radius: 10px; z-index: 9999; font-weight: 600; box-shadow: 0 4px 12px rgba(0,0,0,0.15);`;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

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

function showSystemNotification(taskTitle, taskId) {
  if (Notification.permission !== 'granted') return;
  const options = {
    body: `⏰ Waktunya mengerjakan tugas: ${taskTitle}`,
    tag: `task-${taskId}`,
    requireInteraction: true
  };
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage({
      type: 'SHOW_NOTIFICATION',
      title: `⏰ Reminder - ${taskTitle}`,
      options,
      taskId
    });
  }
}

// Global Export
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