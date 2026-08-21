const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const PORT = process.env.PORT || 3005;


const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const LESSONS_FILE = path.join(DATA_DIR, 'lessons.json');
const SUBMISSIONS_FILE = path.join(DATA_DIR, 'submissions.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function readJsonFile(filePath, defaultValue = []) {
  try {
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, JSON.stringify(defaultValue, null, 2), 'utf-8');
      return defaultValue;
    }
    const data = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(data || '[]');
  } catch (err) {
    console.error(`Error reading ${filePath}:`, err);
    return defaultValue;
  }
}

function writeJsonFile(filePath, data) {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
    return true;
  } catch (err) {
    console.error(`Error writing ${filePath}:`, err);
    return false;
  }
}

function sendJSON(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(JSON.stringify(data));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', err => reject(err));
  });
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;
  const method = req.method;

  // CORS preflight
  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return res.end();
  }

  // --- API Endpoints ---
  // 1. GET /api/lessons
  if (method === 'GET' && pathname === '/api/lessons') {
    const lessons = readJsonFile(LESSONS_FILE, []);
    return sendJSON(res, 200, lessons);
  }

  // 2. GET /api/lessons/:id
  if (method === 'GET' && pathname.startsWith('/api/lessons/')) {
    const id = pathname.replace('/api/lessons/', '');
    const lessons = readJsonFile(LESSONS_FILE, []);
    const lesson = lessons.find(l => l.id === id);
    if (!lesson) return sendJSON(res, 404, { error: 'Lesson not found' });
    return sendJSON(res, 200, lesson);
  }

  // 3. POST /api/lessons
  if (method === 'POST' && pathname === '/api/lessons') {
    try {
      const newLesson = await parseBody(req);
      if (!newLesson.title || !newLesson.videoId) {
        return sendJSON(res, 400, { error: 'Title and videoId are required' });
      }
      const lessons = readJsonFile(LESSONS_FILE, []);
      if (!newLesson.id) newLesson.id = 'lesson_' + Date.now();

      const index = lessons.findIndex(l => l.id === newLesson.id);
      if (index >= 0) {
        lessons[index] = { ...lessons[index], ...newLesson, updatedAt: new Date().toISOString() };
      } else {
        newLesson.createdAt = new Date().toISOString();
        lessons.push(newLesson);
      }
      writeJsonFile(LESSONS_FILE, lessons);
      return sendJSON(res, 201, newLesson);
    } catch (err) {
      return sendJSON(res, 400, { error: 'Invalid JSON payload' });
    }
  }

  // 4. POST /api/submissions
  if (method === 'POST' && pathname === '/api/submissions') {
    try {
      const { lessonId, studentName, answers, watchPercentage } = await parseBody(req);
      if (!lessonId || !studentName) {
        return sendJSON(res, 400, { error: 'Lesson ID and Student Name are required' });
      }

      const lessons = readJsonFile(LESSONS_FILE, []);
      const lesson = lessons.find(l => l.id === lessonId);
      if (!lesson) return sendJSON(res, 404, { error: 'Lesson not found' });

      const questions = lesson.events.filter(e => e.type === 'multiple-choice');
      let correctCount = 0;
      const detailedResults = [];

      questions.forEach(q => {
        const studentAnswer = answers ? answers[q.id] : null;
        let isCorrect = false;

        if (q.isMultiSelect) {
          const correctChoiceIds = q.choices.filter(c => c.isCorrect).map(c => c.id).sort();
          const studentChoiceIds = Array.isArray(studentAnswer) ? [...studentAnswer].sort() : [];
          isCorrect = JSON.stringify(correctChoiceIds) === JSON.stringify(studentChoiceIds);
        } else {
          const correctChoice = q.choices.find(c => c.isCorrect);
          isCorrect = correctChoice && studentAnswer === correctChoice.id;
        }

        if (isCorrect) correctCount++;

        detailedResults.push({
          questionId: q.id,
          question: q.question,
          studentAnswer,
          isCorrect,
          explanation: q.explanation || ''
        });
      });

      const totalQuestions = questions.length;
      const scorePercent = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 100;

      const submission = {
        id: 'sub_' + Date.now(),
        lessonId,
        lessonTitle: lesson.title,
        studentName: studentName.trim(),
        submittedAt: new Date().toISOString(),
        totalQuestions,
        correctCount,
        scorePercent,
        watchPercentage: Math.min(100, Math.round(watchPercentage || 100)),
        detailedResults
      };

      const submissions = readJsonFile(SUBMISSIONS_FILE, []);
      submissions.unshift(submission);
      writeJsonFile(SUBMISSIONS_FILE, submissions);

      return sendJSON(res, 201, submission);
    } catch (err) {
      return sendJSON(res, 400, { error: 'Invalid submission data' });
    }
  }

  // 5. GET /api/submissions
  if (method === 'GET' && pathname === '/api/submissions') {
    const lessonId = parsedUrl.query.lessonId;
    const submissions = readJsonFile(SUBMISSIONS_FILE, []);
    if (lessonId) {
      return sendJSON(res, 200, submissions.filter(s => s.lessonId === lessonId));
    }
    return sendJSON(res, 200, submissions);
  }

  // 6. GET /gradebook (Full Page Gradebook in New Tab)
  if (pathname === '/gradebook' || pathname === '/gradebook.html') {
    const gradebookHTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Gradebook & Analytics - POTENSI CREATIVE LMS</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
  <style>
    body { font-family: 'Plus Jakarta Sans', sans-serif; background-color: #0b1120; color: #f8fafc; }
    ::-webkit-scrollbar { width: 6px; height: 6px; }
    ::-webkit-scrollbar-track { background: #0f172a; }
    ::-webkit-scrollbar-thumb { background: #334155; border-radius: 4px; }
  </style>
</head>
<body class="min-h-screen flex flex-col antialiased selection:bg-blue-600 selection:text-white">
  <header class="bg-slate-900/90 backdrop-blur-md border-b border-slate-800 sticky top-0 z-50">
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
      <a href="/" class="flex items-center gap-3 group">
        <div class="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center text-white shadow-md shadow-blue-500/30 group-hover:scale-105 transition-transform">
          <i class="fa-solid fa-bolt text-sm"></i>
        </div>
        <div class="flex flex-col">
          <div class="flex items-center gap-2">
            <span class="text-sm font-black tracking-tight text-white leading-tight">POTENSI CREATIVE</span>
            <span class="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 font-bold uppercase tracking-wider">Gradebook</span>
          </div>
          <span class="text-[10px] text-blue-400 font-semibold tracking-wider uppercase">Live Agency Analytics Hub</span>
        </div>
      </a>
      <div class="flex items-center gap-3">
        <a href="/" class="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors">
          <i class="fa-solid fa-arrow-left text-blue-400"></i>
          <span>Kembali ke Video</span>
        </a>
        <a href="http://localhost:3009/dashboard" target="_blank" class="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-xs font-bold text-white shadow-md shadow-blue-600/30 transition-all">
          <i class="fa-solid fa-chart-pie"></i>
          <span>Buka HRIS Dashboard</span>
          <i class="fa-solid fa-arrow-up-right-from-square text-[10px]"></i>
        </a>
      </div>
    </div>
  </header>

  <main class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 flex flex-col gap-6 w-full">
    <div class="bg-gradient-to-r from-blue-950 via-slate-900 to-indigo-950 p-6 sm:p-8 rounded-3xl border border-slate-800 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-6">
      <div>
        <div class="flex items-center gap-2 mb-2">
          <span class="bg-blue-500/20 text-blue-300 border border-blue-400/30 text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">Super Admin Portal</span>
          <span class="text-xs text-slate-400">#ThinkTwice - Your Digital Footprint Matters</span>
        </div>
        <h1 class="text-2xl sm:text-3xl font-black tracking-tight text-white">Classroom Gradebook & Analytics 📊</h1>
        <p class="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">Rekapitulasi otomatis nilai learner, persentase tontonan video, dan riwayat jawaban secara real-time.</p>
      </div>
      <div class="flex items-center gap-3">
        <button id="btnExportCSV" class="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors flex items-center gap-2 shadow-sm">
          <i class="fa-solid fa-file-csv text-emerald-400 text-sm"></i>
          <span>Export CSV</span>
        </button>
        <button id="btnRefreshData" class="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white shadow-lg shadow-blue-600/30 transition-all flex items-center gap-2">
          <i class="fa-solid fa-rotate text-sm" id="refreshIcon"></i>
          <span>Refresh Data</span>
        </button>
      </div>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="bg-slate-900/90 p-5 rounded-2xl border border-slate-800 shadow-lg flex items-center justify-between">
        <div>
          <span class="text-xs text-slate-400 font-semibold uppercase tracking-wider block">Total Pengumpulan</span>
          <div id="metricTotalSubmissions" class="text-3xl font-black text-white mt-1">0</div>
          <span class="text-[11px] text-slate-500 mt-0.5 block">Learner telah mengerjakan</span>
        </div>
        <div class="w-12 h-12 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 text-xl">
          <i class="fa-solid fa-users"></i>
        </div>
      </div>
      <div class="bg-slate-900/90 p-5 rounded-2xl border border-slate-800 shadow-lg flex items-center justify-between">
        <div>
          <span class="text-xs text-slate-400 font-semibold uppercase tracking-wider block">Rata-Rata Kelas</span>
          <div id="metricAvgScore" class="text-3xl font-black text-emerald-400 mt-1">0%</div>
          <span class="text-[11px] text-emerald-500/80 mt-0.5 block">Skor kumulatif learner</span>
        </div>
        <div class="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 text-xl">
          <i class="fa-solid fa-chart-line"></i>
        </div>
      </div>
      <div class="bg-slate-900/90 p-5 rounded-2xl border border-slate-800 shadow-lg flex items-center justify-between">
        <div>
          <span class="text-xs text-slate-400 font-semibold uppercase tracking-wider block">Tingkat Kelulusan</span>
          <div id="metricPassRate" class="text-3xl font-black text-indigo-400 mt-1">0%</div>
          <span class="text-[11px] text-slate-500 mt-0.5 block">Nilai &ge; 70%</span>
        </div>
        <div class="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 text-xl">
          <i class="fa-solid fa-graduation-cap"></i>
        </div>
      </div>
      <div class="bg-slate-900/90 p-5 rounded-2xl border border-slate-800 shadow-lg flex items-center justify-between">
        <div>
          <span class="text-xs text-slate-400 font-semibold uppercase tracking-wider block">Nilai Sempurna (100%)</span>
          <div id="metricPerfectCount" class="text-3xl font-black text-amber-400 mt-1">0</div>
          <span class="text-[11px] text-amber-500/80 mt-0.5 block">13/13 Benar</span>
        </div>
        <div class="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 text-xl">
          <i class="fa-solid fa-award"></i>
        </div>
      </div>
    </div>

    <div class="bg-slate-900 rounded-2xl border border-slate-800 shadow-xl overflow-hidden flex flex-col">
      <div class="p-4 sm:p-5 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-950/40">
        <div class="flex items-center gap-3">
          <h2 class="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <i class="fa-solid fa-list-check text-blue-400"></i>
            Daftar Nilai Learner
          </h2>
          <span id="tableRecordCountBadge" class="text-xs px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-400 font-mono">0 Baris</span>
        </div>
        <div class="flex items-center gap-3">
          <div class="relative">
            <i class="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-xs"></i>
            <input id="searchInput" type="text" placeholder="Cari nama learner..." class="bg-slate-800/90 border border-slate-700 text-slate-200 text-xs rounded-xl pl-8 pr-3 py-2 outline-none focus:border-blue-500 w-48 sm:w-64 transition-all">
          </div>
          <button id="btnClearHistory" class="px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold transition-colors flex items-center gap-1.5">
            <i class="fa-solid fa-trash-can text-xs"></i>
            <span class="hidden sm:inline">Reset Riwayat</span>
          </button>
        </div>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full text-left text-xs text-slate-300">
          <thead class="bg-slate-950/70 text-slate-400 uppercase font-bold text-[11px] tracking-wider border-b border-slate-800">
            <tr>
              <th class="py-3.5 px-5">No</th>
              <th class="py-3.5 px-5">Nama Learner</th>
              <th class="py-3.5 px-5">Skor Akhir</th>
              <th class="py-3.5 px-5">Benar / Total</th>
              <th class="py-3.5 px-5">Watch %</th>
              <th class="py-3.5 px-5">Status</th>
              <th class="py-3.5 px-5">Waktu Submit</th>
            </tr>
          </thead>
          <tbody id="gradebookTableBody" class="divide-y divide-slate-800/80"></tbody>
        </table>
      </div>

      <div id="emptyState" class="hidden p-12 text-center flex flex-col items-center justify-center">
        <div class="w-14 h-14 rounded-full bg-slate-800 border border-slate-700 text-slate-500 flex items-center justify-center text-2xl mb-3">
          <i class="fa-solid fa-inbox"></i>
        </div>
        <h3 class="text-sm font-bold text-slate-300 mb-1">Belum Ada Pengumpulan Nilai</h3>
        <p class="text-xs text-slate-500 max-w-sm">Nilai learner akan otomatis tercatat di sini setelah mereka menyelesaikan seluruh soal dalam video pembelajaran.</p>
      </div>
    </div>
  </main>

  <script>
    let allSubmissions = [];

    async function fetchSubmissions() {
      const refreshIcon = document.getElementById('refreshIcon');
      if (refreshIcon) refreshIcon.classList.add('animate-spin');

      let combined = [];
      const localData = JSON.parse(localStorage.getItem('edpuzzle_submissions') || '[]');
      combined.push(...localData);

      try {
        const res = await fetch('/api/submissions');
        if (res.ok) {
          const apiData = await res.json();
          if (Array.isArray(apiData)) {
            apiData.forEach(item => {
              const exists = combined.some(c => c.studentName === item.studentName && c.submittedAt === item.submittedAt);
              if (!exists) combined.push(item);
            });
          }
        }
      } catch (err) {}

      combined.sort((a, b) => new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0));
      allSubmissions = combined;

      renderMetrics();
      renderTable();

      setTimeout(() => {
        if (refreshIcon) refreshIcon.classList.remove('animate-spin');
      }, 400);
    }

    function renderMetrics() {
      const total = allSubmissions.length;
      document.getElementById('metricTotalSubmissions').textContent = total;
      if (total > 0) {
        const avg = Math.round(allSubmissions.reduce((acc, s) => acc + (s.scorePercent || 0), 0) / total);
        const pass = Math.round((allSubmissions.filter(s => (s.scorePercent || 0) >= 70).length / total) * 100);
        const perfect = allSubmissions.filter(s => (s.scorePercent || 0) === 100).length;
        document.getElementById('metricAvgScore').textContent = avg + '%';
        document.getElementById('metricPassRate').textContent = pass + '%';
        document.getElementById('metricPerfectCount').textContent = perfect;
      } else {
        document.getElementById('metricAvgScore').textContent = '0%';
        document.getElementById('metricPassRate').textContent = '0%';
        document.getElementById('metricPerfectCount').textContent = '0';
      }
    }

    function renderTable() {
      const tbody = document.getElementById('gradebookTableBody');
      const emptyState = document.getElementById('emptyState');
      const query = (document.getElementById('searchInput').value || '').toLowerCase().trim();
      tbody.innerHTML = '';

      const filtered = allSubmissions.filter(s => (s.studentName || 'Learner').toLowerCase().includes(query));
      document.getElementById('tableRecordCountBadge').textContent = filtered.length + ' Baris';

      if (filtered.length === 0) {
        emptyState.classList.remove('hidden');
        return;
      }
      emptyState.classList.add('hidden');

      filtered.forEach((sub, idx) => {
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-800/50 transition-colors';
        const score = sub.scorePercent || 0;
        const isPassed = score >= 70;
        const badgeClass = isPassed ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' : 'bg-rose-500/20 text-rose-300 border-rose-500/30';
        const badgeText = isPassed ? '✓ Lulus' : '✕ Mengulang';
        const dateStr = sub.submittedAt ? new Date(sub.submittedAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : 'Baru saja';

        tr.innerHTML = \`
          <td class="py-3.5 px-5 font-mono text-slate-500">\${idx + 1}</td>
          <td class="py-3.5 px-5">
            <div class="flex items-center gap-2.5">
              <div class="w-7 h-7 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-bold text-slate-300 uppercase">
                \${(sub.studentName || 'L').charAt(0)}
              </div>
              <span class="font-bold text-white">\${sub.studentName || 'Learner'}</span>
            </div>
          </td>
          <td class="py-3.5 px-5 font-bold font-mono \${isPassed ? 'text-emerald-400' : 'text-rose-400'} text-sm">\${score}%</td>
          <td class="py-3.5 px-5 font-mono text-slate-300">\${sub.correctCount || 0} / \${sub.totalQuestions || 13}</td>
          <td class="py-3.5 px-5 font-mono text-blue-400 font-semibold">\${sub.watchPercentage || 100}%</td>
          <td class="py-3.5 px-5"><span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full border \${badgeClass}">\${badgeText}</span></td>
          <td class="py-3.5 px-5 text-slate-400 font-mono text-[11px]">\${dateStr}</td>
        \`;
        tbody.appendChild(tr);
      });
    }

    document.getElementById('searchInput').addEventListener('input', renderTable);
    document.getElementById('btnRefreshData').addEventListener('click', fetchSubmissions);
    document.getElementById('btnClearHistory').addEventListener('click', () => {
      if (confirm('Apakah Anda yakin ingin menghapus seluruh riwayat pengumpulan nilai learner?')) {
        localStorage.removeItem('edpuzzle_submissions');
        fetchSubmissions();
      }
    });

    document.getElementById('btnExportCSV').addEventListener('click', () => {
      if (allSubmissions.length === 0) { alert('Belum ada data nilai untuk diekspor.'); return; }
      let csv = 'No,Nama Learner,Skor %,Benar,Total Soal,Watch %,Status,Waktu Submit\\n';
      allSubmissions.forEach((s, idx) => {
        const isPassed = (s.scorePercent || 0) >= 70 ? 'Lulus' : 'Mengulang';
        csv += \`"\${idx + 1}","\${s.studentName || 'Learner'}","\${s.scorePercent || 0}%","\${s.correctCount || 0}","\${s.totalQuestions || 13}","\${s.watchPercentage || 100}%","\${isPassed}","\${s.submittedAt || ''}"\\n\`;
      });
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = \`Gradebook_Potensi_Creative_\${new Date().toISOString().slice(0, 10)}.csv\`;
      a.click();
      URL.revokeObjectURL(url);
    });


    fetchSubmissions();
  </script>
</body>
</html>`;
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(gradebookHTML);
  }

  // --- Static Files & Dynamic Index Serving ---
  if (pathname === '/' || pathname === '/index.html') {
    const indexPath = path.join(PUBLIC_DIR, 'index.html');
    if (fs.existsSync(indexPath)) {
      try {
        let html = fs.readFileSync(indexPath, 'utf-8');
        const lessons = readJsonFile(LESSONS_FILE, []);
        const targetId = parsedUrl.query.lessonId;
        const targetLesson = targetId ? lessons.find(l => l.id === targetId) : lessons[0];

        const ssrScript = `<script id="__SSR_DATA__">window.__INITIAL_LESSONS__ = ${JSON.stringify(lessons)}; window.__TARGET_LESSON_ID__ = ${JSON.stringify(targetLesson ? targetLesson.id : '')};</script>`;
        html = html.replace('</head>', `${ssrScript}\n</head>`);

        if (targetLesson) {
          const qs = (targetLesson.events || []).filter(e => e.type === 'multiple-choice');
          const notes = (targetLesson.events || []).filter(e => e.type === 'note');
          const qCount = qs.length;
          const totalEvents = (targetLesson.events || []).length;
          const firstEv = (targetLesson.events || [])[0];
          const firstTimeSec = firstEv ? firstEv.time : 0;
          const m = Math.floor(firstTimeSec / 60);
          const s = Math.floor(firstTimeSec % 60);
          const firstTimeStr = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;

          html = html.replace(/<title>.*?<\/title>/i, `<title>${targetLesson.title} - POTENSI CREATIVE LMS</title>`);
          html = html.replace(/<h1 id="lessonTitle"[^>]*>[\s\S]*?<\/h1>/i, `<h1 id="lessonTitle" class="text-xl sm:text-2xl font-black text-white tracking-tight">${targetLesson.title}</h1>`);
          html = html.replace(/<p id="lessonDesc"[^>]*>[\s\S]*?<\/p>/i, `<p id="lessonDesc" class="text-sm text-slate-300 mt-1 max-w-3xl">${targetLesson.description || ''}</p>`);
          html = html.replace(/<span id="lessonAuthorBadge"[^>]*>[\s\S]*?<\/span>/i, `<span id="lessonAuthorBadge" class="text-xs text-slate-400"><i class="fa-solid fa-chalkboard-user mr-1 text-slate-500"></i>Teacher: ${targetLesson.author || 'Instructor'}</span>`);
          html = html.replace(/<iframe id="youtubePlayer"[^>]*src="[^"]*"[^>]*>/i, `<iframe id="youtubePlayer" src="https://www.youtube-nocookie.com/embed/${targetLesson.videoId}?enablejsapi=1&controls=0&disablekb=1&rel=0&modestbranding=1&fs=0&iv_load_policy=3" title="${targetLesson.title}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" class="w-full h-full absolute inset-0">`);

          html = html.replace(/<span id="statTotalQuestions"[^>]*>[\s\S]*?<\/span>/i, `<span id="statTotalQuestions" class="text-lg font-bold text-amber-400">${qCount}</span>`);
          html = html.replace(/<span id="statCurrentScore"[^>]*>[\s\S]*?<\/span>/i, `<span id="statCurrentScore" class="text-lg font-bold text-blue-400">0 / ${qCount} Terjawab</span>`);
          html = html.replace(/<span id="allQuestionsCountBadge"[^>]*>[\s\S]*?<\/span>/i, `<span id="allQuestionsCountBadge">${totalEvents}</span>`);
          html = html.replace(/<button id="btnJumpFirstQuestion"[^>]*>[\s\S]*?<\/button>/i, `<button id="btnJumpFirstQuestion" class="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white shadow-lg shadow-blue-600/30 flex items-center justify-center gap-2 transition-all cursor-pointer"><i class="fa-solid fa-play"></i> Buka Soal 1 (${firstTimeStr})</button>`);
          html = html.replace(/<span id="nextQuestionCountdownText"[^>]*>[\s\S]*?<\/span>/i, `<span id="nextQuestionCountdownText" class="font-mono font-bold text-amber-300">${firstTimeStr}</span>`);
          html = html.replace(/<strong id="idleTargetTime"[^>]*>[\s\S]*?<\/strong>/i, `<strong id="idleTargetTime" class="text-amber-300">${firstTimeStr}</strong>`);
          html = html.replace(/<div id="idleSummaryCountsText"[^>]*>[\s\S]*?<\/div>/i, `<div id="idleSummaryCountsText" class="mt-4 text-[11px] text-slate-500"><i class="fa-solid fa-list-check mr-1"></i>Total ${qCount} Pertanyaan Kuis${notes.length > 0 ? ` & ${notes.length} Catatan Guru` : ''}</div>`);
        }

        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0'
        });
        return res.end(html);

      } catch (err) {
        console.error('Error rendering index.html:', err);
      }
    }
  }

  let safePath = pathname.replace(/^\/+/, '');
  let resolvedPublic = path.resolve(PUBLIC_DIR);
  let filePath = path.resolve(resolvedPublic, safePath);

  // Prevent directory traversal
  if (!filePath.startsWith(resolvedPublic)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Access denied');
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache'
    });

    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  });

});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`=======================================================`);
  console.log(`🚀 Interactive Video LMS running on http://localhost:${PORT}`);
  console.log(`🎯 Preloaded Lesson: #ThinkTwice - Your Digital Footprint Matters`);
  console.log(`🔗 Original Edpuzzle ID: 6a78ed5862681401e1f384be`);
  console.log(`=======================================================`);
});




