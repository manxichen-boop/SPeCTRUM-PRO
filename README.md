# SPeCTRUM PRO™ — All-in-One UM Academic Companion

**English** · [简体中文](README.zh-CN.md)

SPeCTRUM Pro is an all-in-one academic companion and productivity workstation built specifically for students and faculty of **Universiti Malaya (UM)** using the SPeCTRUM learning management system (`spectrum.um.edu.my`).

Tired of navigating nested folders and disjointed course pages? SPeCTRUM Pro unifies your courses, schedules, deadlines, attendance check-ins, and study materials into a single, cohesive academic hub.

---

## 🌟 Core Architecture & Features

### 🔹 Tab 1: Activities Hub (Default View)
- **Dual Perspective (Calendar View & Course View)**:
  - 📅 **Calendar & Monthly Grid**: Visual agenda and calendar day cells showing announcements, assignments, and attendance sessions.
  - 📚 **Group by Course**: Organized course cards with collapsible sections.
- **Three Core Streams**:
  1. 📢 **Announcements**: Course announcements and lecturer notices aggregated into a single feed with an instant modal reader.
  2. 📝 **Assignments**: Track upcoming deadlines, active countdowns, and submission statuses (Submitted, Due Soon, Overdue).
  3. 📅 **Attendance Monitoring**: Real-time session detection with 1-click check-in and automatic PIN input support.
- **100% Offline Cached**: Instantly renders cached schedules and activities from local storage upon opening.

---

### 🔹 Tab 2: Weekly Timetable Visualizer
- **Interactive Weekly Schedule**: Automatically parsed from your enrolled course schedule and tutorial OCC groups.
- **Detailed Class Cards**: Displays class start/end times, durations, course codes, and classroom/lab locations for every day of the week.
- **Visual Export**: Export your timetable as a clean high-resolution image (PNG) or calendar event format.

---

### 🔹 Tab 3: Course Materials (Batch Downloader)
- **1-Click Batch Downloader**: Download lecture notes, slides, and lab sheets across your enrolled courses in one click.
- **Automatic Folder Organization**: Files are structured cleanly by course code, name, and semester week:
  ```text
  [Course Code] Course Name/
  └── Week 01 - Introduction/
      └── Lecture_01_Slides.pdf
  ```
- **Selective Downloads**: Search and filter by course or section; check only the specific files you need.

---

### 🔹 Tab 4: Preferences & Automation
- **⚡ Occurrence (OCC) Auto-Detection**:
  - Automatically identifies your specific tutorial, lab, and lecture OCC numbers directly from your SPeCTRUM course enrollment.
  - One-click **Auto-Detect** and **Reset All** controls.
  - Per-course OCC override controls to customize individual classes.
- **Attendance Background Automation**:
  - Optional periodic background checking (10m, 15m, 30m, 60m).
  - Desktop notifications when an active class attendance check-in window opens.
- **Academic Week Calibration**: Calibrate the Semester 1 and Semester 2 Week 1 start dates and mid-semester breaks for accurate week numbering across timelines and timetables.
- **System Course Exclusions**: Cleanly hide non-academic portal courses (e.g., LEAP, Turnitin, Co-curriculum).
- **Multilingual Support**: Instant live interface translation across **English**, **Bahasa Melayu (BM)**, and **Chinese (中文)**.
- **Theme Engine**: Toggle between **Light**, **Dark**, and **Cyberpunk** themes.

---

### 🆕 What's New (December 2026)

#### 🗂️ "This Week" Home Grid
- The right half of the Activities tab is now a **weekly home grid** with a large **Week N** header (the mini-calendar on the left is unchanged).
- Tiles: **Assignments** due this week and later, **Announcements**, **Save this week's materials**, **AI Tutor**, **Next class** (1-click attendance), **Tests & exams**, plus shortcuts to Timetable, Materials, the activity feed and Full Screen.
- **Drag to reorder**: every tile has a six-dot grip; your order is remembered.
- Picking a day, filter or course on the left switches back to the classic card stream; a **← This week** pill returns to the grid.

#### 📣 Whole-Page Announcement Scan
- Lecturers post notices in different places, so each course page is scanned in full: **every forum** (not only "Announcements"), text and pages in the **current week's section**, and notice-like text elsewhere on the page (keyword match, collapsed by default).
- Results are cached, refreshed automatically every 4 hours, and can be rescanned by hand.

#### ⚠️ 3-Day Quiz / Presentation Banner
- A scrolling banner appears at the top when a **quiz, test or presentation** is due in the next 3 days, from assignments/quizzes and from announcements. Click it to open the announcements view.
- Understands written dates ("7 Dec", "12/12") and **relative dates** counted from the post date: "next Tuesday", "this Friday", "Selasa minggu depan", "Khamis ini", "下周二", "本周五", tomorrow / esok / 明天.
- ⚠️ **Disclaimer**: items are auto-detected and **not 100% accurate**. Always confirm with the original notice yourself.

#### 📥 Save This Week's Materials
- **This Week** button in Materials (and a home-grid tile) finds the current week's slides and tutorials across all courses and saves them into a folder you choose: `Course / Week NN / file`.
- Choose the save folder in **Preferences**, and whether to keep **PDF**, **PPTX** or **both** when a file exists in both formats (PDF by default).
- **Skips files you already have**: before downloading it searches the save folder, every subfolder in it (any depth, any layout such as `Semester / Course / slides /`) and the Material status folders. Files found there show **Have** with their path and start unticked; tick one to download it again. Names match loosely: `Lecture 3.pptx.pdf`, `Lecture 3 (1).pdf`, `Lecture_3 - Copy.pdf` and `Lecture 3（副本）.pdf` all count as `Lecture 3`. A PPTX on disk counts for a PDF on Moodle, unless you keep **both** formats. The one-click weekly routine skips them too.

#### ✨ AI Tutor (bring your own API key)
- **Assignment tutoring**: reads the task page and its attachments, then guides you step by step (it coaches, it does not hand out answers). Chat, study-notes and mind-map modes.
- **Slides → Obsidian notes**: turns lecture slides into Markdown study notes and saves them into a folder you pick (e.g. your Obsidian vault).
- Set the provider and API key in **Preferences** (Claude by default; OpenAI-compatible endpoints supported).

#### ⚡ One-Click Weekly Routine
- **⚡ Save + notes in one go** on the materials tile: saves this week's files (PDF preferred), then turns the week's slides into Obsidian notes. Slides that already have a note are skipped, so running it twice never pays twice.

#### 🧪 Tests Hub & AI Review
- The **Tests** tile merges every assessment into one list: Moodle quizzes, tests found in **announcements**, and ones you **add by hand** (e.g. announced by email). Same course + same day + similar name = one entry, with **Moodle / Notice / Mine** source badges that open the original.
- Announcements that mention a test get a **📝 Mentions a test** tag that jumps to the matching entry. The 3-day banner uses the same merged list, so nothing is announced twice.
- **AI review** on every test: reads the scope ("Chapter 1-4", "Week 3-6", "第1-3章") from the quiz page and announcements, lets you edit it, picks the matching slides, then runs a guided revision: key points, practice questions one at a time with feedback, and a summary sheet on request.

#### ⏰ Overdue Assignments: Can I Still Submit?
- An **Overdue** tile on the home grid lists every past-due assignment you have not submitted (hidden ones are left out), sorted into **Can submit late**, **Can no longer submit** and **Unknown**.
- For each one the extension opens the Moodle assignment page and reads the **cut-off date**, the "not accepting submissions" notice and whether the **Add / Edit submission** button is still there (English, Malay and Chinese Moodle). Late-allowed items show **how long until the cut-off**; every row opens the assignment in Moodle.
- Results are cached for a few hours (closed ones for a week); **Re-check** refreshes them. It reads the page for you, so still check before relying on it.

#### 💻 Online Classes This Week
- An **Online classes** tile lists this week's timetable by day with an **Online / In-person** badge. A class is **in person unless the lecturer says otherwise**.
- It reads announcements, forum posts (their full text) and course-page labels of each course for **online, Zoom, Google Meet, Teams, Webex, 线上, 网课, dalam talian, kelas maya** and meeting links, and works out which classes they mean: written dates, weekdays ("this Friday", "Selasa minggu depan", "下周二"), "Week 10", "this week", "until further notice", and lecture / tutorial / lab. A later "back to face-to-face" notice switches it back.
- Each online class shows the **sentence from the notice**, a link to it and the **meeting link** when one was posted. Click a badge to set a class yourself (auto → online → in-person → auto).

#### ⏰ Deadline Reminders
- Chrome system notifications **24 h and 3 h** (optionally 1 h) before assignments and tests are due, even when the extension is closed. Submitted work is skipped. On/off, lead times and a test button in **Preferences**.

#### 📅 Week Calibration
- Set **Semester 2 Week 1** and **mid-semester breaks** in Preferences. Break weeks show as "Break" and are not counted, so Week N after the break stays right everywhere (header, home grid, downloader).

#### 📁 Your Own Subject Folders
- Already have folders like `WIA2001` or `Database`? Downloads and notes go into the **matching existing folder** (by course code or name) instead of a new one. Every course → folder match can be changed in **Preferences → Course folders**.

#### 📊 Material Status
- **Status** (Materials toolbar / home tile) shows every course file as **Downloaded / Not downloaded** and **Note / No note**, grouped by course and week, even when your files are **spread over several folders**: add as many folders to check as you like (Downloads, course folders, your Obsidian vault). Names are compared loosely (PDF vs PPTX, "(2)" copies, punctuation).
- Bulk actions: **download the missing ones** and **make notes for the missing ones**.

#### 💰 AI Usage Ring
- A ring in the AI dialog header with **"Used this month"** tokens against a budget you set (daily / weekly / monthly). Click it for an estimated cost, this window's usage and the last call.

#### 🧩 Layout
- Double-click a tile's grip to switch it between **wide and narrow**; **⋯ More → Restore default layout** resets order and widths.

#### 🧰 Cleaner Toolbar
- Less-used header controls (language, theme, glass tuner, AI, diagnostics, About) moved into one **⋯ More** menu. Sync, Pin, Full Screen and the attendance monitor stay visible.

---

## 🖥️ Workspace Display Modes

- **Compact Popup (520px × 600px)**:
  - Designed for fast glances and instant actions: check today's tasks, take attendance with 1 click, or preview unread announcements.
- **Full-Screen Workstation**:
  - Click **"Full Screen"** in the top bar to expand into an immersive, wide-screen dashboard layout.
  - Updates in real-time via `chrome.storage.onChanged` as background syncs complete.
- **Floating Pinned Companion (`Alt+S`)**:
  - Toggle a non-intrusive floating panel right inside your current browsing tab without switching contexts.

---

## 🔒 Privacy & Security First

- **Local-Only Sandbox**: Zero remote servers, zero external analytics, and zero telemetry.
- **No Account Creation**: SPeCTRUM Pro functions exclusively through your existing browser session. Your student credentials/passwords are never requested, stored, or processed.
- **Direct Connection**: All network calls connect exclusively to `spectrum.um.edu.my` and Microsoft SSO endpoints.
- **AI features are opt-in**: only if you add your own API key, the content you choose to send (task text, attachments, slides) goes directly from your browser to the AI provider you configured. The key is stored locally in `chrome.storage.local`.
- Read our full [Privacy Policy](PRIVACY.md).

---

## 🛠️ Contributing

Read [AGENTS.md](AGENTS.md) before changing code, and give it to your AI assistant if it doesn't
pick it up on its own. Run `npm install` once (turns on the pre-commit check), then `npm run check`
before every commit.

---

## 🚀 How to Load & Test Locally

### In Google Chrome / Microsoft Edge
1. Open your browser's extension manager:
   - Chrome: `chrome://extensions`
   - Edge: `edge://extensions`
2. Enable **Developer mode** (toggle in top-right for Chrome, left sidebar for Edge).
3. Click **"Load unpacked"** and select:
   ```text
   c:\Users\jonat\Projects\Spectrum PRO\spectrum_extension
   ```
4. Navigate to [SPeCTRUM](https://spectrum.um.edu.my) and click the SPeCTRUM Pro toolbar icon.

---

## 📦 Production Package

The latest production-ready extension package (v1.0.5) is generated at:
```text
c:\Users\jonat\Projects\Spectrum PRO\spectrum_extension.zip
```

---

## 📄 License & Trademarks

The source code of this project is licensed under the [MIT License](LICENSE). The brand identity, product name, and logo are protected under our [Trademark Policy](TRADEMARK.md).
