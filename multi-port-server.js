const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const DATA_DIR = path.join(__dirname, 'data');
const LESSONS_FILE = path.join(DATA_DIR, 'lessons.json');
const SUBMISSIONS_FILE = path.join(DATA_DIR, 'submissions.json');

const RESERVED_PORTS = [3009]; // 3009 is HRIS Next.js server
const AVAILABLE_PORTS = [3005, 3006, 3007, 3008, 3010, 3011, 3012, 3013, 3014, 3015, 3016, 3017, 3018, 3019, 3020];

const activeServers = new Map(); // lessonId -> { port, server }

function readJsonFile(filePath, defaultValue = []) {
  try {
    if (!fs.existsSync(filePath)) return defaultValue;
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
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-cache'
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

function generateLessonHTML(lesson, port) {
  const qs = (lesson.events || []).filter(e => e.type === 'multiple-choice');
  const notes = (lesson.events || []).filter(e => e.type === 'note');
  const qCount = qs.length;
  const totalEvents = (lesson.events || []).length;
  const firstEv = (lesson.events || [])[0];
  const firstTimeSec = firstEv ? firstEv.time : 0;
  const m = Math.floor(firstTimeSec / 60);
  const s = Math.floor(firstTimeSec % 60);
  const firstTimeStr = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  const videoId = lesson.videoId || 'wufKqXpEI7k';
  const duration = lesson.videoDuration || 300;

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHTML(lesson.title)} - POTENSI CREATIVE LMS</title>
  
  <script src="https://cdn.tailwindcss.com"></script>
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
  
  <style>
    body { font-family: 'Plus Jakarta Sans', sans-serif; background-color: #0b1120; color: #f8fafc; }
    .video-responsive { position: relative; padding-bottom: 56.25%; height: 0; overflow: hidden; }
    .video-responsive iframe { position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: 0; }
    .custom-scrollbar::-webkit-scrollbar { width: 6px; height: 6px; }
    .custom-scrollbar::-webkit-scrollbar-track { background: #0f172a; }
    .custom-scrollbar::-webkit-scrollbar-thumb { background: #334155; border-radius: 4px; }
    .timeline-marker { position: absolute; top: 50%; transform: translate(-50%, -50%); width: 14px; height: 14px; border-radius: 50%; cursor: pointer; z-index: 10; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); box-shadow: 0 0 10px rgba(0,0,0,0.5); }
    .timeline-marker:hover { transform: translate(-50%, -50%) scale(1.4); z-index: 20; }
    .marker-question { background-color: #f59e0b; border: 2px solid #ffffff; }
    .marker-note { background-color: #38bdf8; border: 2px solid #ffffff; }
    .marker-answered { background-color: #10b981; border: 2px solid #ffffff; }
    .marker-active { transform: translate(-50%, -50%) scale(1.5); animation: pulse-ring 1.5s cubic-bezier(0.215, 0.61, 0.355, 1) infinite; }
    @keyframes pulse-ring { 0% { box-shadow: 0 0 0 0 rgba(59, 130, 246, 0.7); } 70% { box-shadow: 0 0 0 10px rgba(59, 130, 246, 0); } 100% { box-shadow: 0 0 0 0 rgba(59, 130, 246, 0); } }
    .choice-selected { border-color: #3b82f6 !important; background-color: rgba(59, 130, 246, 0.15) !important; }
    @keyframes fadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
    .animate-fade-in { animation: fadeIn 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
  </style>
</head>
<body class="min-h-screen flex flex-col antialiased selection:bg-blue-600 selection:text-white">

  <!-- NAVBAR -->
  <header class="bg-slate-900/90 backdrop-blur-md border-b border-slate-800 sticky top-0 z-50">
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
      <div class="flex items-center gap-3">
        <div class="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center text-white shadow-md shadow-blue-500/30">
          <i class="fa-solid fa-bolt text-sm"></i>
        </div>
        <div class="flex flex-col">
          <div class="flex items-center gap-2">
            <span class="text-sm font-black tracking-tight text-white leading-tight">POTENSI CREATIVE</span>
            <span class="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold uppercase tracking-wider">Port ${port}</span>
          </div>
          <span class="text-[10px] text-blue-400 font-semibold tracking-wider uppercase">Dedicated LMS Player</span>
        </div>
      </div>

      <div class="flex items-center gap-3">
        <div class="hidden sm:flex items-center gap-2 bg-slate-800/90 px-3 py-1.5 rounded-lg border border-slate-700">
          <i class="fa-solid fa-user-graduate text-blue-400 text-sm"></i>
          <span class="text-xs text-slate-400 font-semibold">Learner:</span>
          <input id="studentNameInput" type="text" value="Learner" placeholder="Nama Learner" 
                 class="bg-transparent text-sm text-slate-200 font-medium outline-none w-28 focus:w-36 transition-all">
        </div>

        <div class="flex items-center gap-1.5 bg-slate-800/90 px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-semibold text-slate-300">
          <i class="fa-solid fa-stopwatch text-amber-400"></i>
          <span class="hidden md:inline">Timer:</span>
          <select id="timerDurationSelect" class="bg-slate-900 text-amber-300 text-xs rounded px-1.5 py-0.5 outline-none border border-slate-700 cursor-pointer">
            <option value="30">30s</option>
            <option value="45" selected>45s</option>
            <option value="60">60s</option>
            <option value="0">Bebas</option>
          </select>
        </div>

        <button id="btnOpenAnswerKey" class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 text-xs font-semibold transition cursor-pointer">
          <i class="fa-solid fa-key text-xs"></i>
          <span class="hidden sm:inline">Kunci</span>
        </button>

        <button id="btnOpenGradebook" class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 border border-blue-500/30 text-xs font-semibold transition cursor-pointer">
          <i class="fa-solid fa-chart-simple text-xs"></i>
          <span class="hidden sm:inline">Gradebook ↗</span>
        </button>
      </div>
    </div>
  </header>

  <!-- MAIN CONTAINER -->
  <main class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-1 flex flex-col gap-6 w-full">
    
    <!-- LESSON INFO HEADER -->
    <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-gradient-to-r from-blue-950 via-slate-900 to-indigo-950 p-6 sm:p-7 rounded-3xl border border-slate-800 shadow-xl">
      <div>
        <div class="flex items-center gap-2 mb-1.5">
          <span class="text-xs font-semibold uppercase tracking-wider text-emerald-400 bg-emerald-500/15 px-2.5 py-0.5 rounded-full border border-emerald-500/30">Materi Aktif</span>
          <span id="lessonAuthorBadge" class="text-xs text-slate-400"><i class="fa-solid fa-chalkboard-user mr-1 text-slate-500"></i>Teacher: ${escapeHTML(lesson.author || 'Instructor')}</span>
        </div>
        <h1 id="lessonTitle" class="text-xl sm:text-2xl font-black text-white tracking-tight">${escapeHTML(lesson.title)}</h1>
        <p id="lessonDesc" class="text-sm text-slate-300 mt-1 max-w-3xl">${escapeHTML(lesson.description || 'Materi video pembelajaran interaktif.')}</p>
      </div>

      <!-- Quick Metrics -->
      <div class="flex items-center gap-3 self-start lg:self-center">
        <div class="text-center px-4 py-2 bg-slate-800/80 rounded-xl border border-slate-700">
          <span class="block text-xs text-slate-400 font-medium">Total Soal</span>
          <span id="statTotalQuestions" class="text-lg font-bold text-amber-400">${qCount}</span>
        </div>
        <div class="text-center px-4 py-2 bg-slate-800/80 rounded-xl border border-slate-700">
          <span class="block text-xs text-slate-400 font-medium">Status Pengerjaan</span>
          <span id="statCurrentScore" class="text-lg font-bold text-blue-400">0 / ${qCount} Terjawab</span>
        </div>
        <div class="text-center px-4 py-2 bg-slate-800/80 rounded-xl border border-slate-700">
          <span class="block text-xs text-slate-400 font-medium">Progress</span>
          <span id="statProgressPercent" class="text-lg font-bold text-emerald-400">0%</span>
        </div>
      </div>
    </div>

    <!-- MAIN INTERACTIVE GRID -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1">
      
      <!-- LEFT: VIDEO PLAYER (8 cols) -->
      <div class="lg:col-span-7 xl:col-span-8 flex flex-col gap-4">
        
        <div class="relative bg-black rounded-2xl overflow-hidden shadow-2xl border border-slate-800 group select-none">
          <div class="video-responsive" id="playerWrapper">
            <iframe id="youtubePlayer" 
                    src="https://www.youtube-nocookie.com/embed/${videoId}?enablejsapi=1&controls=0&disablekb=1&rel=0&modestbranding=1&fs=0&iv_load_policy=3" 
                    title="${escapeHTML(lesson.title)}" 
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" 
                    class="w-full h-full absolute inset-0"></iframe>
          </div>

          <div id="videoLockOverlay" class="hidden absolute inset-0 bg-slate-950/85 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center z-20 pointer-events-auto">
            <div class="w-14 h-14 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-2xl mb-3 animate-bounce border border-blue-500/30">
              <i class="fa-solid fa-lock"></i>
            </div>
            <h3 class="text-base sm:text-lg font-bold text-white mb-1">Checkpoint Kuis Terkunci!</h3>
            <p class="text-xs text-slate-300 max-w-sm">Video dijeda secara otomatis. Silakan jawab pertanyaan pada panel kanan untuk melanjutkan tontonan.</p>
          </div>

          <div id="skipWarningToast" class="hidden absolute top-4 left-1/2 -translate-x-1/2 bg-rose-600/95 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-2xl border border-rose-400/40 z-30 flex items-center gap-2 animate-bounce transition-all">
            <i class="fa-solid fa-triangle-exclamation"></i>
            <span id="skipWarningText">⛔ Dilarang melewati video! Tonton video secara berurutan.</span>
          </div>
        </div>

        <div class="flex items-center justify-between px-2 text-xs text-slate-400">
          <div class="flex items-center gap-2">
            <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>Video ID: <strong id="videoIdDisplayText" class="text-slate-200 font-mono">${videoId}</strong></span>
          </div>
          <div class="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-500/10 border border-blue-500/20 text-[11px] font-semibold text-blue-400">
            <i class="fa-solid fa-shield-halved text-xs"></i>
            <span>Potensi Creative: Prevent Skipping ON</span>
          </div>
        </div>

        <!-- Custom Timeline -->
        <div class="bg-slate-900 p-4 rounded-xl border border-slate-800 flex flex-col gap-3">
          <div class="flex items-center justify-between text-xs text-slate-400 font-medium">
            <div class="flex items-center gap-2">
              <span id="currentTimeDisplay" class="font-mono text-slate-200 font-bold">00:00</span>
              <span>/</span>
              <span id="durationDisplay" class="font-mono">${formatTime(duration)}</span>
            </div>
            <div class="flex items-center gap-4">
              <span class="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                <i class="fa-solid fa-unlock-keyhole text-[10px]"></i>
                Unlocked: <span id="unlockedTimeDisplay" class="font-mono font-bold">00:00</span>
              </span>
              <div class="flex items-center gap-2 text-xs">
                <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-amber-500"></span> Soal</span>
                <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Selesai</span>
              </div>
            </div>
          </div>

          <div class="relative h-3 bg-slate-950 rounded-full cursor-pointer select-none border border-slate-800" id="timelineContainer">
            <div id="timelineWatchedLimit" class="absolute top-0 left-0 h-full bg-slate-700/60 rounded-full transition-all duration-100" style="width: 0%;"></div>
            <div id="timelineProgress" class="absolute top-0 left-0 h-full bg-gradient-to-r from-blue-600 to-indigo-500 rounded-full transition-all duration-75 relative" style="width: 0%;">
              <div class="absolute right-0 top-1/2 -translate-y-1/2 w-3.5 h-3.5 bg-white rounded-full shadow-md"></div>
            </div>
            <div id="timelineMarkersContainer" class="absolute inset-0 pointer-events-none"></div>
          </div>

          <div class="flex items-center justify-between pt-1">
            <div class="flex items-center gap-2">
              <button id="btnPlayPause" class="w-9 h-9 rounded-xl bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center transition cursor-pointer shadow-md shadow-blue-500/20">
                <i id="playIcon" class="fa-solid fa-play text-sm ml-0.5"></i>
              </button>
              <button id="btnRewind10" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition border border-slate-700 cursor-pointer flex items-center gap-1.5" title="Mundur 10 detik">
                <i class="fa-solid fa-rotate-left text-xs"></i> 10s
              </button>
              <button id="btnRewindSection" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition border border-slate-700 cursor-pointer flex items-center gap-1.5" title="Putar ulang materi segmen ini">
                <i class="fa-solid fa-backward-step text-xs"></i> Rewind Segmen
              </button>
            </div>
            <div class="text-xs text-slate-400">
              ${escapeHTML(lesson.title)}
            </div>
          </div>
        </div>

      </div>

      <!-- RIGHT: INTERACTIVE PANEL (4-5 cols) -->
      <div class="lg:col-span-5 xl:col-span-4 flex flex-col gap-4">
        
        <div class="bg-slate-900 p-1.5 rounded-xl border border-slate-800 flex items-center gap-1 text-xs font-bold">
          <button id="tabInteractionBtn" class="flex-1 py-2 px-2.5 rounded-lg bg-blue-600 text-white transition-all shadow-sm text-center cursor-pointer">
            <i class="fa-solid fa-circle-question mr-1"></i> Soal Aktif
          </button>
          <button id="tabAllQuestionsBtn" class="flex-1 py-2 px-2.5 rounded-lg text-slate-400 hover:text-slate-200 transition-colors text-center cursor-pointer">
            <i class="fa-solid fa-list-ol mr-1"></i> Daftar Soal (<span id="allQuestionsCountBadge">${totalEvents}</span>)
          </button>
          <button id="tabCheckpointsBtn" class="flex-1 py-2 px-2.5 rounded-lg text-slate-400 hover:text-slate-200 transition-colors text-center cursor-pointer">
            <i class="fa-solid fa-clock-rotate-left mr-1"></i> Roadmap
          </button>
        </div>

        <div id="activeInteractionContainer" class="flex-1 flex flex-col">
          
          <!-- IDLE CARD -->
          <div id="idleStateCard" class="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col items-center justify-center text-center gap-4 flex-1 shadow-xl">
            <div class="w-16 h-16 rounded-2xl bg-blue-600/10 border border-blue-500/20 text-blue-400 flex items-center justify-center text-2xl animate-pulse">
              <i class="fa-solid fa-clapperboard"></i>
            </div>
            <div>
              <h2 class="text-base font-bold text-white mb-1">Materi Video Sedang Berputar</h2>
              <p class="text-xs text-slate-400 max-w-xs leading-relaxed">
                Tonton materi video secara berurutan. Video akan otomatis terjeda saat mencapai checkpoint soal.
              </p>
            </div>

            <div class="w-full bg-slate-950/70 p-4 rounded-xl border border-slate-800 text-left space-y-2">
              <div class="flex items-center justify-between text-xs">
                <span class="text-slate-400 font-medium">Soal Berikutnya:</span>
                <span id="nextQuestionCountdownText" class="font-mono font-bold text-amber-400">${firstTimeStr}</span>
              </div>
              <div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div id="nextQuestionCountdownBar" class="h-full bg-amber-500 transition-all duration-300" style="width: 0%;"></div>
              </div>
              <div class="flex justify-between text-[10px] text-slate-500 font-mono">
                <span id="idleCurrentTime">00:00</span>
                <span id="idleTargetTime">${firstTimeStr}</span>
              </div>
            </div>

            <div class="flex flex-col sm:flex-row items-center gap-2.5 w-full">
              <button id="btnJumpFirstQuestion" class="flex-1 w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white shadow-lg shadow-blue-600/30 flex items-center justify-center gap-2 transition-all cursor-pointer">
                <i class="fa-solid fa-play"></i> Buka Soal 1 (${firstTimeStr})
              </button>
              <button id="btnViewAllQuestionsDirect" class="w-full sm:w-auto py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 border border-slate-700 flex items-center justify-center gap-2 transition-all cursor-pointer">
                Lihat Semua
              </button>
            </div>

            <div id="idleSummaryCountsText" class="text-[11px] text-slate-500">
              <i class="fa-solid fa-list-check mr-1"></i>Total ${qCount} Pertanyaan Kuis${notes.length > 0 ? ` & ${notes.length} Catatan Guru` : ''}
            </div>
          </div>

          <!-- QUESTION CARD -->
          <div id="questionStateCard" class="hidden bg-slate-900 border border-slate-800 rounded-2xl p-6 flex-col gap-5 flex-1 shadow-2xl animate-fade-in">
            <div class="flex items-center justify-between border-b border-slate-800 pb-3">
              <div class="flex items-center gap-2">
                <span id="questionNumberBadge" class="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 font-bold text-xs border border-amber-500/30 font-mono">
                  Soal #1 (${firstTimeStr})
                </span>
                <span id="questionTypeBadge" class="text-[11px] text-slate-400 font-medium">
                  Pilihan Ganda
                </span>
              </div>
              <div id="questionTimerBadge" class="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 font-mono text-xs font-bold border border-emerald-500/30 shadow-sm transition-all">
                <i class="fa-solid fa-stopwatch animate-spin"></i>
                <span id="questionCountdownSec">45s</span>
              </div>
            </div>

            <div class="w-full h-1 bg-slate-800 rounded-full overflow-hidden -mt-2">
              <div id="questionTimerProgressBar" class="h-full bg-gradient-to-r from-emerald-500 via-amber-500 to-rose-500 transition-all duration-1000" style="width: 100%;"></div>
            </div>

            <div class="text-sm font-bold text-white leading-relaxed" id="questionTextPrompt">
              ${escapeHTML(firstEv ? (firstEv.question || firstEv.note || '') : '')}
            </div>

            <div id="choicesContainer" class="flex flex-col gap-2.5 flex-1"></div>

            <div id="feedbackContainer" class="hidden p-4 rounded-xl border flex flex-col gap-2 text-xs animate-fade-in">
              <div class="flex items-center gap-2 font-bold" id="feedbackTitle">
                <i id="feedbackIcon" class="text-base"></i>
                <span id="feedbackHeadline"></span>
              </div>
              <p id="feedbackExplanation" class="text-slate-300 leading-relaxed"></p>
            </div>

            <div class="flex items-center justify-between gap-3 pt-3 border-t border-slate-800">
              <button id="btnRewindFromCard" class="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition border border-slate-700 cursor-pointer flex items-center gap-1.5">
                <i class="fa-solid fa-rotate-left text-xs"></i> Rewind
              </button>
              <button id="btnSubmitAnswer" class="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition shadow-lg shadow-blue-600/30 cursor-pointer flex items-center justify-center gap-2">
                <span>Kirim Jawaban</span>
                <i class="fa-solid fa-paper-plane text-xs"></i>
              </button>
              <button id="btnContinueVideo" class="hidden flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-lg shadow-emerald-600/30 cursor-pointer flex items-center justify-center gap-2">
                <span>Lanjutkan Video</span>
                <i class="fa-solid fa-forward text-xs"></i>
              </button>
            </div>
          </div>

          <!-- COMPLETED CARD -->
          <div id="completedStateCard" class="hidden bg-slate-900 border border-slate-800 rounded-2xl p-6 flex-col items-center justify-center text-center gap-5 flex-1 shadow-2xl animate-fade-in">
            <div class="w-20 h-20 rounded-3xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center text-3xl shadow-lg shadow-emerald-500/20">
              <i class="fa-solid fa-trophy"></i>
            </div>
            <div>
              <h2 class="text-lg font-bold text-white mb-1">Materi Selesai Dikerjakan!</h2>
              <p class="text-xs text-slate-400 max-w-xs leading-relaxed">
                Selamat! Anda telah menyelesaikan seluruh video dan soal interaktif materi ini.
              </p>
            </div>

            <div class="w-full bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-3">
              <div class="flex items-center justify-between text-xs">
                <span class="text-slate-400">Nama Peserta:</span>
                <span id="completedStudentName" class="text-slate-200 font-bold">Learner</span>
              </div>
              <div class="flex items-center justify-between text-xs">
                <span class="text-slate-400">Total Soal Dijawab:</span>
                <span id="completedQuestionsSummary" class="text-blue-400 font-bold font-mono">${totalEvents} Soal</span>
              </div>
              <div class="flex items-center justify-between text-xs border-t border-slate-800/80 pt-2">
                <span class="text-slate-400">Status Kelulusan:</span>
                <span class="text-emerald-400 font-black">LULUS (100%)</span>
              </div>
            </div>

            <div class="flex items-center gap-3 w-full">
              <button id="btnRestartLesson" class="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition cursor-pointer">
                <i class="fa-solid fa-rotate-right mr-1"></i> Ulangi Materi
              </button>
              <button id="btnViewResults" class="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition shadow-lg shadow-blue-600/30 cursor-pointer">
                <i class="fa-solid fa-chart-line mr-1"></i> Gradebook ↗
              </button>
            </div>
          </div>

        </div>

        <div id="allQuestionsListContainer" class="hidden flex-1 flex-col bg-slate-900 border border-slate-800 rounded-2xl p-4 overflow-y-auto max-h-[600px] custom-scrollbar space-y-3 shadow-xl">
          <div class="flex items-center justify-between border-b border-slate-800 pb-2">
            <span class="text-xs font-bold text-white uppercase tracking-wider">Bank Soal Materi Ini</span>
            <span class="text-[11px] text-slate-400 font-mono">Total: ${totalEvents} Soal</span>
          </div>
          <div id="allQuestionsFullList" class="space-y-2.5"></div>
        </div>

        <div id="checkpointsListContainer" class="hidden flex-1 flex-col bg-slate-900 border border-slate-800 rounded-2xl p-4 overflow-y-auto max-h-[600px] custom-scrollbar space-y-3 shadow-xl">
          <div class="flex items-center justify-between border-b border-slate-800 pb-2">
            <span class="text-xs font-bold text-white uppercase tracking-wider">Titik Checkpoint Video</span>
            <span class="text-[11px] text-slate-400 font-mono">Urut Waktu</span>
          </div>
          <div id="checkpointsFullList" class="space-y-2"></div>
        </div>

      </div>

    </div>
  </main>

  <!-- SUPER ADMIN MODALS -->
  <div id="superAdminAuthModal" class="hidden fixed inset-0 bg-slate-950/80 backdrop-blur-xs z-50 flex items-center justify-center p-4">
    <div class="bg-slate-900 border border-slate-800 rounded-2xl max-w-sm w-full p-6 shadow-2xl flex flex-col gap-4 animate-fade-in">
      <div class="flex items-center justify-between border-b border-slate-800 pb-3">
        <div class="flex items-center gap-2 text-amber-400 font-bold text-sm">
          <i class="fa-solid fa-shield-halved"></i>
          <span>Autentikasi Super Admin</span>
        </div>
        <button id="btnCloseSuperAdminAuth" class="text-slate-400 hover:text-white text-sm cursor-pointer"><i class="fa-solid fa-xmark"></i></button>
      </div>
      <p class="text-xs text-slate-300">Masukkan kata sandi Super Admin untuk membuka kunci jawaban.</p>
      <form id="superAdminAuthForm" class="flex flex-col gap-3">
        <input id="superAdminPasswordInput" type="password" placeholder="Password Super Admin" 
               class="bg-slate-950 border border-slate-700 text-xs text-slate-200 rounded-xl p-3 outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition">
        <div id="superAdminAuthError" class="hidden text-rose-400 text-xs flex items-center gap-1.5">
          <i class="fa-solid fa-triangle-exclamation"></i>
          <span>Password salah!</span>
        </div>
        <div class="flex items-center justify-end gap-2 pt-2">
          <button type="button" id="btnCancelSuperAdminAuth" class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 transition cursor-pointer">Batal</button>
          <button type="submit" class="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950 transition shadow-md shadow-amber-500/20 cursor-pointer">Buka Akses</button>
        </div>
      </form>
    </div>
  </div>

  <div id="answerKeyModal" class="hidden fixed inset-0 bg-slate-950/80 backdrop-blur-xs z-50 flex items-center justify-center p-4">
    <div class="bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full p-6 max-h-[85vh] flex flex-col gap-4 shadow-2xl animate-fade-in">
      <div class="flex items-center justify-between border-b border-slate-800 pb-3">
        <div class="flex items-center gap-2 text-emerald-400 font-bold text-sm">
          <i class="fa-solid fa-key"></i>
          <span>Kunci Jawaban Resmi - ${escapeHTML(lesson.title)}</span>
        </div>
        <button id="btnCloseAnswerKey" class="text-slate-400 hover:text-white text-sm cursor-pointer"><i class="fa-solid fa-xmark"></i></button>
      </div>
      <div id="answerKeyList" class="overflow-y-auto custom-scrollbar flex-1 space-y-3 pr-1"></div>
      <div class="flex justify-between items-center pt-3 border-t border-slate-800">
        <button id="btnLogoutSuperAdmin" class="text-xs text-rose-400 hover:underline cursor-pointer">Kunci Kembali Akses</button>
        <button onclick="document.getElementById('answerKeyModal').classList.add('hidden')" class="px-4 py-2 rounded-xl bg-slate-800 text-xs font-semibold text-slate-200 cursor-pointer">Tutup</button>
      </div>
    </div>
  </div>

  <script src="https://www.youtube.com/iframe_api"></script>
  <script>
    const INITIAL_LESSON = ${JSON.stringify(lesson)};
    let player = null;
    let currentLesson = INITIAL_LESSON;
    let currentEventIndex = null;
    let studentAnswers = {};
    let answeredEvents = new Set();
    let maxWatchedTime = 0;
    let timeTrackerInterval = null;
    let isVideoPausedForEvent = false;
    let isSeeking = false;
    let preventSkipping = true;
    let tempSelectedChoices = [];

    const SUPER_ADMIN_PASSWORDS = ['admin123', 'superadmin', 'potensi2026', 'admin', 'chandra'];
    let isSuperAdminAuthenticated = sessionStorage.getItem('potensi_superadmin_auth') === 'true';

    function formatTime(sec) {
      if (isNaN(sec) || sec < 0) return '00:00';
      const m = Math.floor(sec / 60);
      const s = Math.floor(sec % 60);
      return \`\${m.toString().padStart(2, '0')}:\${s.toString().padStart(2, '0')}\`;
    }

    function onYouTubeIframeAPIReady() {
      player = new YT.Player('youtubePlayer', {
        events: {
          onReady: () => {
            const dur = player.getDuration() || currentLesson.videoDuration || 300;
            document.getElementById('durationDisplay').textContent = formatTime(dur);
            startTimeTracker();
          },
          onStateChange: (e) => {
            const icon = document.getElementById('playIcon');
            if (e.data === YT.PlayerState.PLAYING) {
              icon.className = 'fa-solid fa-pause text-sm';
            } else {
              icon.className = 'fa-solid fa-play text-sm ml-0.5';
            }
            if (e.data === YT.PlayerState.ENDED) handleLessonCompleted();
          }
        }
      });
    }

    function renderTimelineMarkers() {
      const container = document.getElementById('timelineMarkersContainer');
      container.innerHTML = '';
      const dur = currentLesson.videoDuration || 300;

      currentLesson.events.forEach((ev, idx) => {
        const pin = document.createElement('div');
        const pct = Math.min(100, Math.max(0, (ev.time / dur) * 100));
        pin.className = \`timeline-marker \${ev.type === 'multiple-choice' ? 'marker-question' : 'marker-note'}\`;
        pin.id = \`marker-\${ev.id}\`;
        pin.style.left = \`\${pct}%\`;
        pin.title = \`\${formatTime(ev.time)}: \${ev.question || 'Kuis'}\`;
        pin.addEventListener('click', (e) => {
          e.stopPropagation();
          if (answeredEvents.has(ev.id) || ev.time <= maxWatchedTime + 0.5) {
            if (player && typeof player.seekTo === 'function') player.seekTo(ev.time, true);
            triggerEvent(idx);
          } else {
            showToast(\`🔒 Checkpoint #\${idx + 1} (\${formatTime(ev.time)}) terkunci! Tonton video sampai detik ini.\`);
          }
        });
        container.appendChild(pin);
      });
    }

    function startTimeTracker() {
      if (timeTrackerInterval) clearInterval(timeTrackerInterval);
      timeTrackerInterval = setInterval(() => {
        if (!player || typeof player.getCurrentTime !== 'function') return;
        const cur = player.getCurrentTime();
        const dur = player.getDuration() || currentLesson.videoDuration || 300;

        document.getElementById('currentTimeDisplay').textContent = formatTime(cur);
        document.getElementById('durationDisplay').textContent = formatTime(dur);
        document.getElementById('unlockedTimeDisplay').textContent = formatTime(maxWatchedTime);

        const curPct = Math.min(100, (cur / dur) * 100);
        const unlockedPct = Math.min(100, (maxWatchedTime / dur) * 100);
        document.getElementById('timelineProgress').style.width = \`\${curPct}%\`;
        const limitBar = document.getElementById('timelineWatchedLimit');
        if (limitBar) limitBar.style.width = \`\${unlockedPct}%\`;

        if (preventSkipping && !isSeeking) {
          if (isVideoPausedForEvent && currentEventIndex !== null) {
            const evTarget = currentLesson.events[currentEventIndex].time;
            if (cur > evTarget + 0.1) {
              player.pauseVideo();
              player.seekTo(evTarget, true);
              return;
            }
          }
          if (cur > maxWatchedTime + 0.9) {
            player.seekTo(maxWatchedTime, true);
            showToast('🔒 Video terkunci! Dilarang melompat maju atau men-drag timeline.');
            return;
          }
          if (cur > maxWatchedTime) {
            maxWatchedTime = cur;
          }
        }

        checkInteractiveEvents(cur);
        updateNextCheckpointText(cur);
      }, 100);
    }

    function checkInteractiveEvents(cur) {
      if (!currentLesson || isVideoPausedForEvent) return;
      for (let i = 0; i < currentLesson.events.length; i++) {
        const ev = currentLesson.events[i];
        if (cur >= (ev.time - 0.25) && cur <= (ev.time + 0.9) && !answeredEvents.has(ev.id)) {
          triggerEvent(i);
          break;
        }
      }
    }

    function triggerEvent(index) {
      currentEventIndex = index;
      const ev = currentLesson.events[index];
      isVideoPausedForEvent = true;

      if (maxWatchedTime < ev.time) maxWatchedTime = ev.time;

      if (player && typeof player.pauseVideo === 'function') {
        player.pauseVideo();
        player.seekTo(ev.time, true);
      }
      document.getElementById('videoLockOverlay').classList.remove('hidden');
      switchTab('interaction');
      renderQuestionCard(ev, index);
      highlightActiveMarker(ev.id);
    }

    let questionTimerDuration = 45;
    let questionTimerInterval = null;
    let questionSecondsLeft = 45;

    function startQuestionTimer() {
      if (questionTimerInterval) clearInterval(questionTimerInterval);
      const timerBadge = document.getElementById('questionTimerBadge');
      const timerText = document.getElementById('questionCountdownSec');
      const progressBar = document.getElementById('questionTimerProgressBar');

      if (questionTimerDuration <= 0) {
        if (timerBadge) timerBadge.className = 'flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 text-slate-400 font-mono text-xs border border-slate-700 shadow-sm';
        if (timerText) timerText.textContent = '∞ Bebas';
        if (progressBar) progressBar.style.width = '100%';
        return;
      }

      questionSecondsLeft = questionTimerDuration;
      if (timerBadge) timerBadge.className = 'flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 font-mono text-xs font-bold border border-emerald-500/30 shadow-sm transition-all';
      if (timerText) timerText.textContent = \`\${questionSecondsLeft}s\`;
      if (progressBar) progressBar.style.width = '100%';

      questionTimerInterval = setInterval(() => {
        questionSecondsLeft--;
        const pct = Math.max(0, (questionSecondsLeft / questionTimerDuration) * 100);
        if (progressBar) progressBar.style.width = \`\${pct}%\`;
        if (timerText) timerText.textContent = \`\${questionSecondsLeft}s\`;

        if (questionSecondsLeft <= 10 && questionSecondsLeft > 0) {
          if (timerBadge) timerBadge.className = 'flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/25 text-rose-300 font-mono text-xs font-bold border border-rose-500/50 shadow-sm animate-pulse transition-all';
        }

        if (questionSecondsLeft <= 0) {
          clearInterval(questionTimerInterval);
          if (timerBadge) timerBadge.className = 'flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-600 text-white font-mono text-xs font-bold border border-rose-400 shadow-sm';
          if (timerText) timerText.textContent = 'WAKTU HABIS!';
          submitAnswer(true);
        }
      }, 1000);
    }

    function renderQuestionCard(event, index) {
      hideAllCards();
      const card = document.getElementById('questionStateCard');
      if (card) {
        card.classList.remove('hidden');
        card.classList.add('flex');
      }

      document.getElementById('questionNumberBadge').textContent = \`Soal #\${index + 1} (\${formatTime(event.time)})\`;
      document.getElementById('questionTypeBadge').textContent = event.isMultiSelect ? 'Multi-Select (Pilih Semua yang Benar)' : 'Pilihan Ganda (1 Jawaban Benar)';
      document.getElementById('questionTextPrompt').textContent = event.question;

      const container = document.getElementById('choicesContainer');
      container.innerHTML = '';
      tempSelectedChoices = [];

      (event.choices || []).forEach(c => {
        const btn = document.createElement('button');
        btn.className = \`choice-btn w-full text-left p-3.5 rounded-xl border border-slate-700 bg-slate-800/60 hover:bg-slate-800 text-xs text-slate-200 flex items-start gap-2.5 transition-all cursor-pointer\`;
        btn.dataset.choiceId = c.id;
        btn.innerHTML = \`<i class="fa-regular \${event.isMultiSelect ? 'fa-square' : 'fa-circle'} mt-0.5 text-slate-400"></i><span class="flex-1">\${c.text}</span>\`;
        btn.addEventListener('click', () => handleChoiceClick(c.id, event.isMultiSelect));
        container.appendChild(btn);
      });

      document.getElementById('feedbackContainer').classList.add('hidden');
      document.getElementById('btnSubmitAnswer').classList.remove('hidden');
      document.getElementById('btnContinueVideo').classList.add('hidden');

      startQuestionTimer();
    }

    function handleChoiceClick(choiceId, isMultiSelect) {
      if (isMultiSelect) {
        const idx = tempSelectedChoices.indexOf(choiceId);
        if (idx > -1) tempSelectedChoices.splice(idx, 1);
        else tempSelectedChoices.push(choiceId);
      } else {
        tempSelectedChoices = [choiceId];
      }

      document.querySelectorAll('#choicesContainer .choice-btn').forEach(btn => {
        const id = btn.dataset.choiceId;
        const isSel = tempSelectedChoices.includes(id);
        const icon = btn.querySelector('i');
        if (isSel) {
          btn.classList.add('choice-selected');
          icon.className = isMultiSelect ? 'fa-solid fa-square-check mt-0.5 text-blue-400' : 'fa-solid fa-circle-dot mt-0.5 text-blue-400';
        } else {
          btn.classList.remove('choice-selected');
          icon.className = isMultiSelect ? 'fa-regular fa-square mt-0.5 text-slate-400' : 'fa-regular fa-circle mt-0.5 text-slate-400';
        }
      });
    }

    function submitAnswer(isTimeout = false) {
      if (questionTimerInterval) clearInterval(questionTimerInterval);
      if (currentEventIndex === null) return;
      const ev = currentLesson.events[currentEventIndex];

      if (!isTimeout && tempSelectedChoices.length === 0) {
        showToast('⚠️ Silakan pilih jawaban terlebih dahulu!');
        return;
      }

      studentAnswers[ev.id] = ev.isMultiSelect ? [...tempSelectedChoices] : (tempSelectedChoices[0] || null);
      answeredEvents.add(ev.id);

      updateMarkerStatus(ev.id, true);
      updateStats();

      const fbContainer = document.getElementById('feedbackContainer');
      fbContainer.className = 'p-4 rounded-xl border flex flex-col gap-2 text-xs animate-fade-in bg-blue-950/40 border-blue-800/50 text-blue-200';
      document.getElementById('feedbackIcon').className = 'fa-solid fa-circle-check text-blue-400';
      document.getElementById('feedbackHeadline').textContent = isTimeout ? 'Waktu Pengerjaan Habis' : 'Jawaban Anda Berhasil Direkam!';
      document.getElementById('feedbackExplanation').textContent = 'Jawaban Anda telah tersimpan di sistem LMS Potensi Creative. Silakan lanjutkan menonton video.';
      fbContainer.classList.remove('hidden');

      document.getElementById('btnSubmitAnswer').classList.add('hidden');
      document.getElementById('btnContinueVideo').classList.remove('hidden');

      fetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lessonId: currentLesson.id,
          studentName: document.getElementById('studentNameInput').value || 'Learner',
          answers: studentAnswers,
          watchPercentage: 100
        })
      }).catch(() => {});
    }

    document.getElementById('btnSubmitAnswer').addEventListener('click', () => submitAnswer(false));
    document.getElementById('btnContinueVideo').addEventListener('click', () => {
      isVideoPausedForEvent = false;
      document.getElementById('videoLockOverlay').classList.add('hidden');
      showIdleCard();
      if (player && typeof player.playVideo === 'function') player.playVideo();
    });

    function highlightActiveMarker(eventId) {
      document.querySelectorAll('.timeline-marker').forEach(m => m.classList.remove('marker-active'));
      const active = document.getElementById(\`marker-\${eventId}\`);
      if (active) active.classList.add('marker-active');
    }

    function updateMarkerStatus(eventId, isAnswered) {
      const m = document.getElementById(\`marker-\${eventId}\`);
      if (m && isAnswered) {
        m.classList.remove('marker-question', 'marker-active');
        m.classList.add('marker-answered');
      }
    }

    function hideAllCards() {
      ['idleStateCard', 'questionStateCard', 'completedStateCard'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
          el.classList.add('hidden');
          el.classList.remove('flex');
        }
      });
    }

    function showIdleCard() {
      hideAllCards();
      const el = document.getElementById('idleStateCard');
      if (el) {
        el.classList.remove('hidden');
        el.classList.add('flex');
      }
    }

    function updateStats() {
      const qs = currentLesson.events.filter(e => e.type === 'multiple-choice');
      const answered = qs.filter(q => answeredEvents.has(q.id));
      document.getElementById('statCurrentScore').textContent = \`\${answered.length} / \${qs.length} Terjawab\`;
      document.getElementById('statProgressPercent').textContent = \`\${qs.length > 0 ? Math.round((answered.length / qs.length) * 100) : 100}%\`;
    }

    function updateNextCheckpointText(cur) {
      const next = currentLesson.events.find(e => e.time > cur && !answeredEvents.has(e.id));
      const countdownText = document.getElementById('nextQuestionCountdownText');
      const countdownBar = document.getElementById('nextQuestionCountdownBar');
      const idleCur = document.getElementById('idleCurrentTime');
      const idleTarget = document.getElementById('idleTargetTime');

      if (idleCur) idleCur.textContent = formatTime(cur);

      if (next) {
        if (countdownText) countdownText.textContent = formatTime(next.time);
        if (idleTarget) idleTarget.textContent = formatTime(next.time);
        const segmentProgress = Math.min(100, Math.max(0, (cur / next.time) * 100));
        if (countdownBar) countdownBar.style.width = \`\${segmentProgress}%\`;
      } else {
        if (countdownText) countdownText.textContent = 'Semua Soal Selesai ✓';
        if (idleTarget) idleTarget.textContent = formatTime(currentLesson.videoDuration || 300);
        if (countdownBar) countdownBar.style.width = '100%';
      }
    }

    function handleLessonCompleted() {
      hideAllCards();
      const card = document.getElementById('completedStateCard');
      if (card) {
        card.classList.remove('hidden');
        card.classList.add('flex');
      }
      switchTab('interaction');
      document.getElementById('completedStudentName').textContent = document.getElementById('studentNameInput').value || 'Learner';
      document.getElementById('completedQuestionsSummary').textContent = \`\${answeredEvents.size} / \${currentLesson.events.length} Soal\`;
    }

    function switchTab(tab) {
      const btnInteraction = document.getElementById('tabInteractionBtn');
      const btnAllQ = document.getElementById('tabAllQuestionsBtn');
      const btnCheckpoints = document.getElementById('tabCheckpointsBtn');
      const containerInteraction = document.getElementById('activeInteractionContainer');
      const containerAllQ = document.getElementById('allQuestionsListContainer');
      const containerCheckpoints = document.getElementById('checkpointsListContainer');

      [btnInteraction, btnAllQ, btnCheckpoints].forEach(b => {
        b.className = 'flex-1 py-2 px-2.5 rounded-lg text-slate-400 hover:text-slate-200 transition-colors text-center cursor-pointer';
      });
      [containerInteraction, containerAllQ, containerCheckpoints].forEach(c => {
        c.classList.add('hidden');
        c.classList.remove('flex');
      });

      if (tab === 'interaction') {
        btnInteraction.className = 'flex-1 py-2 px-2.5 rounded-lg bg-blue-600 text-white transition-all shadow-sm text-center cursor-pointer';
        containerInteraction.classList.remove('hidden');
        containerInteraction.classList.add('flex');
      } else if (tab === 'all') {
        btnAllQ.className = 'flex-1 py-2 px-2.5 rounded-lg bg-blue-600 text-white transition-all shadow-sm text-center cursor-pointer';
        containerAllQ.classList.remove('hidden');
        containerAllQ.classList.add('flex');
        renderAllQuestionsTab();
      } else if (tab === 'checkpoints') {
        btnCheckpoints.className = 'flex-1 py-2 px-2.5 rounded-lg bg-blue-600 text-white transition-all shadow-sm text-center cursor-pointer';
        containerCheckpoints.classList.remove('hidden');
        containerCheckpoints.classList.add('flex');
        renderCheckpointsList();
      }
    }

    document.getElementById('tabInteractionBtn').addEventListener('click', () => switchTab('interaction'));
    document.getElementById('tabAllQuestionsBtn').addEventListener('click', () => switchTab('all'));
    document.getElementById('tabCheckpointsBtn').addEventListener('click', () => switchTab('checkpoints'));

    document.getElementById('btnJumpFirstQuestion').addEventListener('click', () => {
      if (currentLesson && currentLesson.events.length > 0) {
        if (player && typeof player.seekTo === 'function') player.seekTo(currentLesson.events[0].time, true);
        triggerEvent(0);
      }
    });
    document.getElementById('btnViewAllQuestionsDirect').addEventListener('click', () => switchTab('all'));

    function renderAllQuestionsTab() {
      const container = document.getElementById('allQuestionsFullList');
      container.innerHTML = '';

      currentLesson.events.forEach((ev, idx) => {
        const isAnswered = answeredEvents.has(ev.id);
        const card = document.createElement('div');
        card.className = \`p-4 rounded-xl border flex flex-col gap-2 transition-all \${
          isAnswered ? 'bg-slate-800/40 border-emerald-800/50' : 'bg-slate-800/90 border-slate-700 hover:border-blue-500/70'
        }\`;

        card.innerHTML = \`
          <div class="flex items-center justify-between">
            <span class="px-2 py-0.5 rounded text-[11px] font-bold \${isAnswered ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}">Soal #\${idx + 1} (\${formatTime(ev.time)})</span>
            <span class="text-xs font-mono text-slate-400">\${isAnswered ? '<i class="fa-solid fa-circle-check text-emerald-400 mr-1"></i>Selesai' : '<i class="fa-regular fa-circle text-slate-500 mr-1"></i>Belum'}</span>
          </div>
          <div class="text-sm font-semibold text-white leading-snug">\${ev.question || ev.note || 'Catatan'}</div>
          <div class="text-xs text-slate-400 mt-1">\${(ev.choices || []).length} Pilihan Jawaban</div>
          <div class="flex justify-end pt-1">
            <button class="px-3 py-1 rounded-lg bg-blue-600/80 hover:bg-blue-600 text-xs font-semibold text-white transition-colors cursor-pointer">
              \${isAnswered ? 'Buka & Tinjau' : 'Jawab Soal Ini'} <i class="fa-solid fa-arrow-right ml-1"></i>
            </button>
          </div>
        \`;

        card.querySelector('button').addEventListener('click', () => {
          if (player && typeof player.seekTo === 'function') player.seekTo(ev.time, true);
          triggerEvent(idx);
        });

        container.appendChild(card);
      });
    }

    function renderCheckpointsList() {
      const list = document.getElementById('checkpointsFullList');
      list.innerHTML = '';

      currentLesson.events.forEach((ev, idx) => {
        const isAnswered = answeredEvents.has(ev.id);
        const item = document.createElement('div');
        item.className = \`p-3 rounded-xl border flex items-center justify-between text-xs transition-all cursor-pointer \${
          isAnswered ? 'bg-emerald-950/20 border-emerald-800/40 text-slate-300' : 'bg-slate-800/80 border-slate-700/80 text-slate-400 hover:border-slate-600'
        }\`;
        item.innerHTML = \`
          <div class="flex items-center gap-2.5">
            <span class="w-6 h-6 rounded-lg \${isAnswered ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'} flex items-center justify-center font-mono font-bold text-[10px]">#\${idx + 1}</span>
            <div>
              <div class="font-bold text-slate-200">\${formatTime(ev.time)}</div>
              <div class="text-[10px] text-slate-400 truncate max-w-[180px]">\${ev.question || ev.note || ''}</div>
            </div>
          </div>
          <span class="text-[10px] font-bold \${isAnswered ? 'text-emerald-400' : 'text-slate-500'}">\${isAnswered ? 'Terjawab ✓' : 'Terkunci 🔒'}</span>
        \`;
        item.addEventListener('click', () => {
          if (answeredEvents.has(ev.id) || ev.time <= maxWatchedTime + 0.5) {
            if (player && typeof player.seekTo === 'function') player.seekTo(ev.time, true);
            triggerEvent(idx);
          } else {
            showToast(\`🔒 Checkpoint #\${idx + 1} (\${formatTime(ev.time)}) belum tercapai.\`);
          }
        });
        list.appendChild(item);
      });
    }

    function rewatchSection() {
      if (!player) return;
      const cur = player.getCurrentTime();
      let target = 0;
      for (let ev of currentLesson.events) {
        if (ev.time < cur - 1) target = ev.time + 1;
      }
      isVideoPausedForEvent = false;
      document.getElementById('videoLockOverlay').classList.add('hidden');
      showIdleCard();
      player.seekTo(target, true);
      player.playVideo();
    }

    document.getElementById('btnRewindFromCard').addEventListener('click', rewatchSection);
    document.getElementById('btnRewindSection').addEventListener('click', rewatchSection);
    document.getElementById('btnRewind10').addEventListener('click', () => {
      if (!player) return;
      player.seekTo(Math.max(0, player.getCurrentTime() - 10), true);
    });

    document.getElementById('btnPlayPause').addEventListener('click', () => {
      if (!player || typeof player.getPlayerState !== 'function') return;
      if (isVideoPausedForEvent) {
        showToast('🔒 Silakan selesaikan soal aktif di panel kanan terlebih dahulu.');
        return;
      }
      if (player.getPlayerState() === YT.PlayerState.PLAYING) player.pauseVideo();
      else player.playVideo();
    });

    let toastTimeout = null;
    function showToast(msg) {
      const toast = document.getElementById('skipWarningToast');
      const text = document.getElementById('skipWarningText');
      if (!toast || !text) return;
      text.textContent = msg;
      toast.classList.remove('hidden');
      if (toastTimeout) clearTimeout(toastTimeout);
      toastTimeout = setTimeout(() => { toast.classList.add('hidden'); }, 3500);
    }

    const superAdminAuthModal = document.getElementById('superAdminAuthModal');
    const answerKeyModal = document.getElementById('answerKeyModal');

    document.getElementById('btnOpenAnswerKey').addEventListener('click', () => {
      if (isSuperAdminAuthenticated) renderAnswerKeyModal();
      else superAdminAuthModal.classList.remove('hidden');
    });

    document.getElementById('btnCloseSuperAdminAuth').addEventListener('click', () => superAdminAuthModal.classList.add('hidden'));
    document.getElementById('btnCancelSuperAdminAuth').addEventListener('click', () => superAdminAuthModal.classList.add('hidden'));

    document.getElementById('superAdminAuthForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const entered = document.getElementById('superAdminPasswordInput').value.trim();
      if (SUPER_ADMIN_PASSWORDS.includes(entered)) {
        isSuperAdminAuthenticated = true;
        sessionStorage.setItem('potensi_superadmin_auth', 'true');
        superAdminAuthModal.classList.add('hidden');
        renderAnswerKeyModal();
      } else {
        document.getElementById('superAdminAuthError').classList.remove('hidden');
      }
    });

    function renderAnswerKeyModal() {
      answerKeyModal.classList.remove('hidden');
      const list = document.getElementById('answerKeyList');
      list.innerHTML = '';
      currentLesson.events.forEach((ev, idx) => {
        const item = document.createElement('div');
        item.className = 'p-4 rounded-xl bg-slate-800/80 border border-slate-700/80 flex flex-col gap-2 text-xs';
        const correctChoice = (ev.choices || []).find(c => c.isCorrect);
        item.innerHTML = \`
          <div class="flex items-center justify-between">
            <span class="font-bold text-white">Soal #\${idx + 1} (\${formatTime(ev.time)})</span>
            <span class="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">Kunci: \${correctChoice ? correctChoice.text : '—'}</span>
          </div>
          <div class="text-slate-300">\${ev.question || ev.note || ''}</div>
          <div class="text-slate-400 bg-slate-950/60 p-2 rounded border border-slate-800">💡 <strong>Pembahasan:</strong> \${ev.explanation || '—'}</div>
        \`;
        list.appendChild(item);
      });
    }

    document.getElementById('btnLogoutSuperAdmin').addEventListener('click', () => {
      isSuperAdminAuthenticated = false;
      sessionStorage.removeItem('potensi_superadmin_auth');
      answerKeyModal.classList.add('hidden');
      showToast('🔒 Akses Super Admin berhasil dikunci kembali.');
    });

    document.getElementById('btnCloseAnswerKey').addEventListener('click', () => answerKeyModal.classList.add('hidden'));

    document.getElementById('btnRestartLesson').addEventListener('click', () => {
      studentAnswers = {};
      answeredEvents = new Set();
      maxWatchedTime = 0;
      isVideoPausedForEvent = false;
      renderTimelineMarkers();
      renderCheckpointsList();
      showIdleCard();
      updateStats();
      if (player && typeof player.seekTo === 'function') {
        player.seekTo(0, true);
        player.playVideo();
      }
    });

    document.getElementById('btnViewResults').addEventListener('click', openGradebook);
    document.getElementById('btnOpenGradebook').addEventListener('click', openGradebook);

    function openGradebook() { window.open('/gradebook', '_blank'); }

    renderTimelineMarkers();
    renderCheckpointsList();
    renderAllQuestionsTab();
    updateStats();
  </script>
</body>
</html>`;
}

function escapeHTML(str) {
  if (!str) return '';
  return str.replace(/[&<>'"]/g, 
    tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
  );
}

function formatTime(sec) {
  if (isNaN(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

function createLessonServer(lesson, port) {
  const server = http.createServer(async (req, res) => {
    const parsedUrl = url.parse(req.url, true);
    const pathname = parsedUrl.pathname;
    const method = req.method;

    if (method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
      });
      return res.end();
    }

    // Always fetch latest copy of this lesson from lessons.json
    const allLessons = readJsonFile(LESSONS_FILE, []);
    const currentLesson = allLessons.find(l => l.id === lesson.id) || lesson;

    if (method === 'GET' && (pathname === '/api/lesson' || pathname === '/api/lessons')) {
      return sendJSON(res, 200, currentLesson);
    }

    if (method === 'POST' && pathname === '/api/submissions') {
      try {
        const { studentName, answers, watchPercentage } = await parseBody(req);
        const questions = currentLesson.events.filter(e => e.type === 'multiple-choice');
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
          lessonId: currentLesson.id,
          lessonTitle: currentLesson.title,
          studentName: (studentName || 'Learner').trim(),
          submittedAt: new Date().toISOString(),
          totalQuestions,
          correctCount,
          scorePercent,
          watchPercentage: watchPercentage || 100,
          detailedResults
        };

        const submissions = readJsonFile(SUBMISSIONS_FILE, []);
        submissions.unshift(submission);
        writeJsonFile(SUBMISSIONS_FILE, submissions);

        return sendJSON(res, 201, { success: true, submission });
      } catch (err) {
        console.error('Error handling submission:', err);
        return sendJSON(res, 500, { error: 'Internal Server Error' });
      }
    }

    if (method === 'GET' && pathname === '/api/submissions') {
      const submissions = readJsonFile(SUBMISSIONS_FILE, []);
      return sendJSON(res, 200, submissions.filter(s => s.lessonId === currentLesson.id));
    }

    if (pathname === '/gradebook' || pathname === '/gradebook.html') {
      const submissions = readJsonFile(SUBMISSIONS_FILE, []).filter(s => s.lessonId === currentLesson.id);
      const totalSub = submissions.length;
      const avgScore = totalSub > 0 ? Math.round(submissions.reduce((acc, s) => acc + s.scorePercent, 0) / totalSub) : 100;

      const rows = submissions.map((s, idx) => `
        <tr class="border-b border-slate-800 hover:bg-slate-800/40 transition">
          <td class="p-3 text-slate-400 font-mono text-xs">#${idx + 1}</td>
          <td class="p-3 font-bold text-slate-200 text-xs">${s.studentName}</td>
          <td class="p-3 text-xs text-slate-400 font-mono">${new Date(s.submittedAt).toLocaleString('id-ID')}</td>
          <td class="p-3 text-xs font-mono text-blue-400 font-bold">${s.correctCount} / ${s.totalQuestions}</td>
          <td class="p-3"><span class="px-2.5 py-1 rounded-full text-xs font-bold ${s.scorePercent >= 70 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}">${s.scorePercent}%</span></td>
        </tr>
      `).join('');

      const gradebookHTML = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <title>Gradebook ${escapeHTML(currentLesson.title)} - Port ${port}</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap" rel="stylesheet">
  <style>body { font-family: 'Plus Jakarta Sans', sans-serif; background: #0b1120; color: #f8fafc; }</style>
</head>
<body class="min-h-screen p-6 max-w-6xl mx-auto space-y-6">
  <header class="flex items-center justify-between pb-4 border-b border-slate-800">
    <div class="flex items-center gap-3">
      <div class="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white font-bold"><i class="fa-solid fa-chart-line"></i></div>
      <div>
        <h1 class="text-lg font-bold text-white">Gradebook: ${escapeHTML(currentLesson.title)}</h1>
        <span class="text-xs text-emerald-400 font-mono">Dedicated Server Port ${port} | Teacher: ${escapeHTML(currentLesson.author || 'Instructor')}</span>
      </div>
    </div>
    <a href="/" class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 transition">← Kembali ke Pemutar</a>
  </header>

  <div class="grid grid-cols-3 gap-4">
    <div class="p-5 rounded-2xl bg-slate-900 border border-slate-800">
      <span class="text-xs text-slate-400">Total Submission</span>
      <div class="text-2xl font-black text-white mt-1">${totalSub} Siswa</div>
    </div>
    <div class="p-5 rounded-2xl bg-slate-900 border border-slate-800">
      <span class="text-xs text-slate-400">Rata-Rata Nilai</span>
      <div class="text-2xl font-black text-emerald-400 mt-1">${avgScore}%</div>
    </div>
    <div class="p-5 rounded-2xl bg-slate-900 border border-slate-800">
      <span class="text-xs text-slate-400">Status Server</span>
      <div class="text-2xl font-black text-blue-400 mt-1">Online (${port})</div>
    </div>
  </div>

  <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5 overflow-x-auto shadow-xl">
    <table class="w-full text-left">
      <thead class="bg-slate-950/60 border-b border-slate-800 text-slate-400 text-xs uppercase">
        <tr>
          <th class="p-3">No.</th>
          <th class="p-3">Nama Learner</th>
          <th class="p-3">Waktu Submit</th>
          <th class="p-3">Benar</th>
          <th class="p-3">Skor</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-800/60">${rows || '<tr><td colspan="5" class="p-6 text-center text-slate-500 text-xs">Belum ada data pengerjaan.</td></tr>'}</tbody>
    </table>
  </div>
</body>
</html>`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(gradebookHTML);
    }

    // Serve custom dynamic LMS index page
    const html = generateLessonHTML(currentLesson, port);
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0'
    });
    res.end(html);
  });

  server.listen(port, '0.0.0.0', () => {
    console.log(`🚀 [Port ${port}] Online for Lesson "${lesson.title}" (ID: ${lesson.id}, Video: ${lesson.videoId})`);
  });

  return server;
}

function getDeterministicPort(lessonId, allLessons) {
  if (lessonId === '6a78ed5862681401e1f384be') return 3005;
  if (lessonId === 'lesson_1787303310193') return 3006;
  const available = [3007, 3008, 3010, 3011, 3012, 3013, 3014, 3015, 3016, 3017, 3018, 3019, 3020];
  const otherLessons = allLessons.filter(
    l => l.id !== '6a78ed5862681401e1f384be' && l.id !== 'lesson_1787303310193'
  );
  const idx = otherLessons.findIndex(l => l.id === lessonId);
  if (idx >= 0 && idx < available.length) return available[idx];
  return 3005;
}

function syncAllServers() {
  const lessons = readJsonFile(LESSONS_FILE, []);
  if (!Array.isArray(lessons)) return;

  const currentLessonIds = new Set(lessons.map(l => l.id));

  // Remove servers for deleted lessons or mismatched ports
  for (const [id, entry] of activeServers.entries()) {
    const expectedPort = getDeterministicPort(id, lessons);
    if (!currentLessonIds.has(id) || entry.port !== expectedPort) {
      console.log(`🛑 Stopping server on Port ${entry.port} for lesson ${id}`);
      try { entry.server.close(); } catch (e) {}
      activeServers.delete(id);
    }
  }

  // Create servers for unassigned lessons
  lessons.forEach((lesson) => {
    if (!activeServers.has(lesson.id)) {
      const targetPort = getDeterministicPort(lesson.id, lessons);
      const server = createLessonServer(lesson, targetPort);
      activeServers.set(lesson.id, { port: targetPort, server });
    }
  });

  console.log(`\n📡 Active Multi-Port LMS Servers (${activeServers.size} total):`);
  for (const [id, entry] of activeServers.entries()) {
    const l = lessons.find(item => item.id === id);
    console.log(`   • http://localhost:${entry.port} ➔ "${l ? l.title : id}" (Video: ${l ? l.videoId : '—'})`);
  }
}

// Initial boot
console.log('=======================================================');
console.log('🌟 Starting Potensi Creative Multi-Port LMS Manager...');
console.log('=======================================================');
syncAllServers();

// Watch lessons.json for automatic provisioning
let debounceTimer = null;
fs.watch(DATA_DIR, (eventType, filename) => {
  if (filename === 'lessons.json') {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      console.log('\n🔄 Detected changes in lessons.json. Synchronizing dedicated ports...');
      syncAllServers();
    }, 500);
  }
});
