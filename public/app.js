// Global State
let player = null;
let currentLesson = null;
let currentEventIndex = null;
let studentAnswers = {};
let answeredEvents = new Set();
let maxWatchedTime = 0;
let timeTrackerInterval = null;
let isVideoPausedForEvent = false;
let isSeeking = false;
let preventSkipping = true;

// Utility: format seconds to mm:ss
function formatTime(seconds) {
  if (isNaN(seconds) || seconds < 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

// 1. YouTube IFrame API Callback
function onYouTubeIframeAPIReady() {
  initApp();
}

async function initApp() {
  try {
    const res = await fetch('/api/lessons');
    const lessons = await res.json();
    if (lessons && lessons.length > 0) {
      loadLesson(lessons[0]);
    }
  } catch (err) {
    console.error('Failed to load lessons:', err);
  }
}

// 2. Load Lesson Data & Initialize YouTube Player
function loadLesson(lesson) {
  currentLesson = lesson;
  studentAnswers = {};
  answeredEvents = new Set();
  maxWatchedTime = 0;
  isVideoPausedForEvent = false;

  // Set DOM Elements
  document.getElementById('lessonTitle').textContent = lesson.title;
  document.getElementById('lessonDesc').textContent = lesson.description || '';
  document.getElementById('lessonAuthorBadge').innerHTML = `<i class="fa-solid fa-chalkboard-user mr-1 text-slate-500"></i>Teacher: ${lesson.author || 'Instructor'}`;
  
  const questionCount = lesson.events.filter(e => e.type === 'multiple-choice').length;
  document.getElementById('statTotalQuestions').textContent = questionCount;
  document.getElementById('checkpointsCountBadge').textContent = lesson.events.length;
  updateStats();

  // Initialize or update YouTube Player
  if (player && typeof player.loadVideoById === 'function') {
    player.loadVideoById(lesson.videoId);
  } else {
    player = new YT.Player('youtubePlayer', {
      videoId: lesson.videoId,
      playerVars: {
        playsinline: 1,
        controls: 0, // Custom controls for Edpuzzle feel
        disablekb: 1,
        rel: 0,
        modestbranding: 1
      },
      events: {
        onReady: onPlayerReady,
        onStateChange: onPlayerStateChange
      }
    });
  }

  renderTimelineMarkers();
  renderCheckpointsList();
  showIdleCard();
}

function onPlayerReady(event) {
  const duration = player.getDuration() || currentLesson.videoDuration || 610;
  document.getElementById('durationDisplay').textContent = formatTime(duration);
  startTimeTracker();
}

function onPlayerStateChange(event) {
  const playIcon = document.getElementById('playIcon');
  if (event.data === YT.PlayerState.PLAYING) {
    playIcon.className = 'fa-solid fa-pause text-sm';
  } else {
    playIcon.className = 'fa-solid fa-play text-sm ml-0.5';
  }

  if (event.data === YT.PlayerState.ENDED) {
    handleLessonCompleted();
  }
}

// 3. Time Tracker Loop
function startTimeTracker() {
  if (timeTrackerInterval) clearInterval(timeTrackerInterval);

  timeTrackerInterval = setInterval(() => {
    if (!player || typeof player.getCurrentTime !== 'function') return;

    const currentTime = player.getCurrentTime();
    const duration = player.getDuration() || currentLesson.videoDuration || 610;

    document.getElementById('currentTimeDisplay').textContent = formatTime(currentTime);
    document.getElementById('durationDisplay').textContent = formatTime(duration);

    // Prevent skipping ahead
    if (preventSkipping && !isSeeking) {
      if (currentTime > maxWatchedTime + 2.5) {
        player.seekTo(maxWatchedTime, true);
        return;
      }
      if (currentTime > maxWatchedTime) {
        maxWatchedTime = currentTime;
      }
    }

    // Update Scrubber Progress
    const progressPercent = Math.min(100, (currentTime / duration) * 100);
    document.getElementById('timelineProgress').style.width = `${progressPercent}%`;

    // Check for interactive events at current timestamp
    checkInteractiveEvents(currentTime);
    updateNextCheckpointText(currentTime);
  }, 200);
}

// 4. Interactive Event Detection
function checkInteractiveEvents(currentTime) {
  if (!currentLesson || isVideoPausedForEvent) return;

  for (let i = 0; i < currentLesson.events.length; i++) {
    const event = currentLesson.events[i];
    
    // Trigger if within threshold (0.5s) and not yet answered in this session
    if (Math.abs(currentTime - event.time) <= 0.65 && !answeredEvents.has(event.id)) {
      triggerEvent(i);
      break;
    }
  }
}

function triggerEvent(index) {
  currentEventIndex = index;
  const event = currentLesson.events[index];
  isVideoPausedForEvent = true;

  // Pause YouTube Video
  if (player && typeof player.pauseVideo === 'function') {
    player.pauseVideo();
    player.seekTo(event.time, true);
  }

  document.getElementById('videoLockOverlay').classList.remove('hidden');

  // Switch to Interaction Tab
  switchTab('interaction');

  if (event.type === 'multiple-choice') {
    renderQuestionCard(event, index);
  } else if (event.type === 'note') {
    renderNoteCard(event);
  }

  // Highlight active pin on timeline
  highlightActiveMarker(event.id);
}

// 5. Render Question Card
function renderQuestionCard(event, index) {
  hideAllCards();
  const card = document.getElementById('questionStateCard');
  card.classList.remove('hidden');

  // Header badges
  document.getElementById('questionTypeBadge').textContent = event.isMultiSelect ? 'Multi-Select Quiz' : 'Multiple Choice';
  document.getElementById('questionTimeBadge').textContent = formatTime(event.time);
  
  const questionNum = currentLesson.events.slice(0, index + 1).filter(e => e.type === 'multiple-choice').length;
  const totalQuestions = currentLesson.events.filter(e => e.type === 'multiple-choice').length;
  document.getElementById('questionIndexBadge').textContent = `Question ${questionNum} of ${totalQuestions}`;

  document.getElementById('questionText').innerHTML = event.question;

  const multiHelper = document.getElementById('multiSelectHelperText');
  if (event.isMultiSelect) {
    multiHelper.classList.remove('hidden');
  } else {
    multiHelper.classList.add('hidden');
  }

  // Render Choices
  const choicesContainer = document.getElementById('choicesContainer');
  choicesContainer.innerHTML = '';

  event.choices.forEach(choice => {
    const btn = document.createElement('button');
    btn.className = `choice-btn w-full text-left p-3 rounded-xl border border-slate-700 bg-slate-800/60 hover:bg-slate-800 text-xs text-slate-200 flex items-start gap-2.5 transition-all`;
    btn.dataset.choiceId = choice.id;

    const icon = event.isMultiSelect
      ? `<i class="fa-regular fa-square mt-0.5 text-slate-400"></i>`
      : `<i class="fa-regular fa-circle mt-0.5 text-slate-400"></i>`;

    btn.innerHTML = `
      ${icon}
      <span class="flex-1">${choice.text}</span>
    `;

    btn.addEventListener('click', () => handleChoiceClick(choice.id, event.isMultiSelect));
    choicesContainer.appendChild(btn);
  });

  // Reset feedback & buttons
  document.getElementById('feedbackContainer').classList.add('hidden');
  document.getElementById('btnSubmitAnswer').classList.remove('hidden');
  document.getElementById('btnContinueVideo').classList.add('hidden');
}

// 6. Render Note Card
function renderNoteCard(event) {
  hideAllCards();
  const card = document.getElementById('noteStateCard');
  card.classList.remove('hidden');

  document.getElementById('noteTimeBadge').textContent = formatTime(event.time);
  document.getElementById('noteContentText').innerHTML = `
    <div class="font-bold text-sky-300 mb-1">${event.title || 'Important Concept'}</div>
    <div class="text-slate-200">${event.note}</div>
  `;
}

// 7. Handling Choices Selection
let tempSelectedChoices = [];

function handleChoiceClick(choiceId, isMultiSelect) {
  if (isMultiSelect) {
    const idx = tempSelectedChoices.indexOf(choiceId);
    if (idx > -1) {
      tempSelectedChoices.splice(idx, 1);
    } else {
      tempSelectedChoices.push(choiceId);
    }
  } else {
    tempSelectedChoices = [choiceId];
  }

  // Update choice styling
  const buttons = document.querySelectorAll('#choicesContainer .choice-btn');
  buttons.forEach(btn => {
    const id = btn.dataset.choiceId;
    const isSelected = tempSelectedChoices.includes(id);
    const icon = btn.querySelector('i');

    if (isSelected) {
      btn.classList.add('choice-selected');
      if (isMultiSelect) {
        icon.className = 'fa-solid fa-square-check mt-0.5 text-blue-400';
      } else {
        icon.className = 'fa-solid fa-circle-dot mt-0.5 text-blue-400';
      }
    } else {
      btn.classList.remove('choice-selected');
      if (isMultiSelect) {
        icon.className = 'fa-regular fa-square mt-0.5 text-slate-400';
      } else {
        icon.className = 'fa-regular fa-circle mt-0.5 text-slate-400';
      }
    }
  });
}

// 8. Submit Answer & Grade
document.getElementById('btnSubmitAnswer').addEventListener('click', () => {
  if (currentEventIndex === null) return;
  const event = currentLesson.events[currentEventIndex];
  if (!event || event.type !== 'multiple-choice') return;

  if (tempSelectedChoices.length === 0) {
    alert('Please choose an answer option before submitting.');
    return;
  }

  // Record Answer
  const answerValue = event.isMultiSelect ? [...tempSelectedChoices] : tempSelectedChoices[0];
  studentAnswers[event.id] = answerValue;
  answeredEvents.add(event.id);

  // Validate Correctness
  let isCorrect = false;
  if (event.isMultiSelect) {
    const correctIds = event.choices.filter(c => c.isCorrect).map(c => c.id).sort();
    const selectedIds = [...tempSelectedChoices].sort();
    isCorrect = JSON.stringify(correctIds) === JSON.stringify(selectedIds);
  } else {
    const correctChoice = event.choices.find(c => c.isCorrect);
    isCorrect = correctChoice && tempSelectedChoices[0] === correctChoice.id;
  }

  // Show Feedback on Choices
  const buttons = document.querySelectorAll('#choicesContainer .choice-btn');
  buttons.forEach(btn => {
    btn.disabled = true;
    const choiceId = btn.dataset.choiceId;
    const choiceData = event.choices.find(c => c.id === choiceId);
    
    if (choiceData && choiceData.isCorrect) {
      btn.classList.add('choice-correct');
      btn.querySelector('i').className = 'fa-solid fa-check mt-0.5 text-emerald-400';
    } else if (tempSelectedChoices.includes(choiceId)) {
      btn.classList.add('choice-wrong');
      btn.querySelector('i').className = 'fa-solid fa-xmark mt-0.5 text-rose-400';
    }
  });

  // Show Feedback Container
  const feedbackContainer = document.getElementById('feedbackContainer');
  const feedbackTitle = document.getElementById('feedbackTitle');
  const feedbackText = document.getElementById('feedbackText');

  feedbackContainer.classList.remove('hidden');
  if (isCorrect) {
    feedbackContainer.className = 'p-3.5 rounded-xl border text-xs leading-relaxed bg-emerald-950/40 border-emerald-800/60 text-emerald-200';
    feedbackTitle.innerHTML = `<i class="fa-solid fa-circle-check text-emerald-400"></i> Correct! Well done.`;
  } else {
    feedbackContainer.className = 'p-3.5 rounded-xl border text-xs leading-relaxed bg-rose-950/40 border-rose-800/60 text-rose-200';
    feedbackTitle.innerHTML = `<i class="fa-solid fa-circle-xmark text-rose-400"></i> Incorrect`;
  }

  feedbackText.textContent = event.explanation || '';

  // Update Buttons
  document.getElementById('btnSubmitAnswer').classList.add('hidden');
  document.getElementById('btnContinueVideo').classList.remove('hidden');

  updateMarkerStatus(event.id, true);
  updateStats();
  renderCheckpointsList();
});

// 9. Continue Video Flow
document.getElementById('btnContinueVideo').addEventListener('click', continuePlayback);
document.getElementById('btnDismissNote').addEventListener('click', () => {
  if (currentEventIndex !== null) {
    const event = currentLesson.events[currentEventIndex];
    answeredEvents.add(event.id);
    updateMarkerStatus(event.id, true);
    renderCheckpointsList();
  }
  continuePlayback();
});

function continuePlayback() {
  isVideoPausedForEvent = false;
  tempSelectedChoices = [];
  document.getElementById('videoLockOverlay').classList.add('hidden');
  showIdleCard();

  if (player && typeof player.playVideo === 'function') {
    player.playVideo();
  }
}

// 10. Rewind Actions
document.getElementById('btnRewindFromCard').addEventListener('click', rewatchSection);
document.getElementById('btnRewindSection').addEventListener('click', rewatchSection);

function rewatchSection() {
  if (!currentLesson || !player) return;
  const currentTime = player.getCurrentTime();

  // Find previous event timestamp or 0
  let targetTime = 0;
  for (let i = 0; i < currentLesson.events.length; i++) {
    const ev = currentLesson.events[i];
    if (ev.time < currentTime - 1) {
      targetTime = ev.time + 1;
    }
  }

  isVideoPausedForEvent = false;
  document.getElementById('videoLockOverlay').classList.add('hidden');
  showIdleCard();
  player.seekTo(targetTime, true);
  player.playVideo();
}

document.getElementById('btnRewind10').addEventListener('click', () => {
  if (!player) return;
  const currentTime = player.getCurrentTime();
  player.seekTo(Math.max(0, currentTime - 10), true);
});

// Play / Pause Toggle
document.getElementById('btnPlayPause').addEventListener('click', () => {
  if (!player || typeof player.getPlayerState !== 'function') return;
  if (isVideoPausedForEvent) {
    alert('Please complete the active question on the right panel to proceed.');
    return;
  }
  const state = player.getPlayerState();
  if (state === YT.PlayerState.PLAYING) {
    player.pauseVideo();
  } else {
    player.playVideo();
  }
});

// Prevent Skipping Toggle
const preventSkippingToggle = document.getElementById('preventSkippingToggle');
preventSkippingToggle.addEventListener('change', (e) => {
  preventSkipping = e.target.checked;
});

// 11. Timeline Markers Rendering & Click Handling
function renderTimelineMarkers() {
  const container = document.getElementById('timelineMarkersContainer');
  container.innerHTML = '';

  const duration = currentLesson.videoDuration || 610;

  currentLesson.events.forEach((event, idx) => {
    const pin = document.createElement('div');
    const percent = Math.min(100, Math.max(0, (event.time / duration) * 100));
    
    let typeClass = event.type === 'multiple-choice' ? 'marker-question' : 'marker-note';
    pin.className = `timeline-marker ${typeClass}`;
    pin.id = `marker-${event.id}`;
    pin.style.left = `${percent}%`;
    pin.title = `${formatTime(event.time)}: ${event.type === 'multiple-choice' ? 'Question' : 'Note'}`;

    pin.addEventListener('click', (e) => {
      e.stopPropagation();
      // Allow jump if already answered or skipping allowed
      if (!preventSkipping || answeredEvents.has(event.id) || event.time <= maxWatchedTime) {
        player.seekTo(event.time, true);
        triggerEvent(idx);
      } else {
        alert('Skip prevention is active! You must watch up to this timestamp.');
      }
    });

    container.appendChild(pin);
  });
}

function updateMarkerStatus(eventId, isAnswered) {
  const marker = document.getElementById(`marker-${eventId}`);
  if (marker && isAnswered) {
    marker.classList.remove('marker-question', 'marker-active');
    marker.classList.add('marker-answered');
  }
}

function highlightActiveMarker(eventId) {
  document.querySelectorAll('.timeline-marker').forEach(m => m.classList.remove('marker-active'));
  const activeMarker = document.getElementById(`marker-${eventId}`);
  if (activeMarker) {
    activeMarker.classList.add('marker-active');
  }
}

// Timeline scrubber click
document.getElementById('timelineContainer').addEventListener('click', (e) => {
  if (!player) return;
  const rect = e.currentTarget.getBoundingClientRect();
  const clickX = e.clientX - rect.left;
  const clickPercent = clickX / rect.width;
  const duration = player.getDuration() || currentLesson.videoDuration || 610;
  const targetTime = clickPercent * duration;

  if (preventSkipping && targetTime > maxWatchedTime + 3) {
    alert('Skip prevention is active. You cannot jump ahead beyond your current watched progress.');
    return;
  }

  player.seekTo(targetTime, true);
});

// 12. Checkpoints Sidebar List
function renderCheckpointsList() {
  const list = document.getElementById('checkpointsList');
  list.innerHTML = '';

  currentLesson.events.forEach((ev, idx) => {
    const isAnswered = answeredEvents.has(ev.id);
    const item = document.createElement('div');
    item.className = `p-3 rounded-xl border flex items-center justify-between text-xs transition-all cursor-pointer ${
      isAnswered
        ? 'bg-slate-800/40 border-emerald-900/40 text-slate-300'
        : 'bg-slate-800/80 border-slate-700 hover:border-slate-600 text-slate-200'
    }`;

    const icon = ev.type === 'multiple-choice'
      ? (isAnswered ? '<i class="fa-solid fa-circle-check text-emerald-400"></i>' : '<i class="fa-solid fa-circle-question text-amber-400"></i>')
      : '<i class="fa-solid fa-lightbulb text-sky-400"></i>';

    const title = ev.type === 'multiple-choice' ? ev.question.replace(/<[^>]*>?/gm, '') : (ev.title || 'Teacher Note');

    item.innerHTML = `
      <div class="flex items-center gap-2.5 overflow-hidden pr-2">
        <span class="text-sm">${icon}</span>
        <span class="truncate font-medium">${title}</span>
      </div>
      <span class="font-mono text-slate-400 shrink-0">${formatTime(ev.time)}</span>
    `;

    item.addEventListener('click', () => {
      if (!preventSkipping || isAnswered || ev.time <= maxWatchedTime) {
        player.seekTo(ev.time, true);
        triggerEvent(idx);
      } else {
        alert('You have not reached this checkpoint yet.');
      }
    });

    list.appendChild(item);
  });
}

// 13. UI Navigation & Helpers
function hideAllCards() {
  document.getElementById('idleStateCard').classList.add('hidden');
  document.getElementById('questionStateCard').classList.add('hidden');
  document.getElementById('noteStateCard').classList.add('hidden');
  document.getElementById('completedStateCard').classList.add('hidden');
}

function showIdleCard() {
  hideAllCards();
  document.getElementById('idleStateCard').classList.remove('hidden');
}

function updateNextCheckpointText(currentTime) {
  if (!currentLesson) return;
  const nextEvent = currentLesson.events.find(e => e.time > currentTime && !answeredEvents.has(e.id));
  const nextEl = document.getElementById('nextCheckpointTime');
  if (nextEvent) {
    nextEl.textContent = formatTime(nextEvent.time);
  } else {
    nextEl.textContent = 'None (All Completed)';
  }
}

function updateStats() {
  if (!currentLesson) return;
  const questions = currentLesson.events.filter(e => e.type === 'multiple-choice');
  const answeredQuestions = questions.filter(q => answeredEvents.has(q.id));

  // Compute correct count
  let correctCount = 0;
  questions.forEach(q => {
    const studentAns = studentAnswers[q.id];
    if (!studentAns) return;
    if (q.isMultiSelect) {
      const correctIds = q.choices.filter(c => c.isCorrect).map(c => c.id).sort();
      const studentIds = Array.isArray(studentAns) ? [...studentAns].sort() : [];
      if (JSON.stringify(correctIds) === JSON.stringify(studentIds)) correctCount++;
    } else {
      const correctChoice = q.choices.find(c => c.isCorrect);
      if (correctChoice && studentAns === correctChoice.id) correctCount++;
    }
  });

  document.getElementById('statCurrentScore').textContent = `${correctCount} / ${questions.length}`;
  const percent = questions.length > 0 ? Math.round((answeredQuestions.length / questions.length) * 100) : 100;
  document.getElementById('statProgressPercent').textContent = `${percent}%`;
}

// Tabs
const tabInteractionBtn = document.getElementById('tabInteractionBtn');
const tabCheckpointsBtn = document.getElementById('tabCheckpointsBtn');
const activeInteractionContainer = document.getElementById('activeInteractionContainer');
const checkpointsListContainer = document.getElementById('checkpointsListContainer');

tabInteractionBtn.addEventListener('click', () => switchTab('interaction'));
tabCheckpointsBtn.addEventListener('click', () => switchTab('checkpoints'));

function switchTab(tab) {
  if (tab === 'interaction') {
    tabInteractionBtn.className = 'flex-1 py-2 px-3 rounded-lg bg-blue-600 text-white transition-all shadow-sm';
    tabCheckpointsBtn.className = 'flex-1 py-2 px-3 rounded-lg text-slate-400 hover:text-slate-200 transition-colors';
    activeInteractionContainer.classList.remove('hidden');
    checkpointsListContainer.classList.add('hidden');
  } else {
    tabCheckpointsBtn.className = 'flex-1 py-2 px-3 rounded-lg bg-blue-600 text-white transition-all shadow-sm';
    tabInteractionBtn.className = 'flex-1 py-2 px-3 rounded-lg text-slate-400 hover:text-slate-200 transition-colors';
    activeInteractionContainer.classList.add('hidden');
    checkpointsListContainer.classList.remove('hidden');
  }
}

// 14. Lesson Completion & Submission
async function handleLessonCompleted() {
  hideAllCards();
  const card = document.getElementById('completedStateCard');
  card.classList.remove('hidden');
  switchTab('interaction');

  const studentName = document.getElementById('studentNameInput').value || 'Student';
  const duration = player.getDuration() || currentLesson.videoDuration || 610;
  const watchPercentage = Math.round((maxWatchedTime / duration) * 100);

  try {
    const res = await fetch('/api/submissions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lessonId: currentLesson.id,
        studentName,
        answers: studentAnswers,
        watchPercentage
      })
    });
    const sub = await res.json();
    document.getElementById('finalScoreDisplay').textContent = `${sub.scorePercent}%`;
    document.getElementById('finalScoreRatio').textContent = `${sub.correctCount} / ${sub.totalQuestions} Correct Questions`;
  } catch (err) {
    console.error('Failed to submit:', err);
  }
}

document.getElementById('btnRestartLesson').addEventListener('click', () => {
  loadLesson(currentLesson);
  if (player && typeof player.seekTo === 'function') {
    player.seekTo(0, true);
    player.playVideo();
  }
});

document.getElementById('btnViewResults').addEventListener('click', openGradebook);

// 15. Gradebook Modal & Analytics
const gradebookModal = document.getElementById('gradebookModal');
const btnOpenGradebook = document.getElementById('btnOpenGradebook');
const btnCloseGradebook = document.getElementById('btnCloseGradebook');

btnOpenGradebook.addEventListener('click', openGradebook);
btnCloseGradebook.addEventListener('click', () => gradebookModal.classList.add('hidden'));

async function openGradebook() {
  gradebookModal.classList.remove('hidden');
  try {
    const res = await fetch(`/api/submissions?lessonId=${currentLesson.id}`);
    const submissions = await res.json();

    document.getElementById('analyticsSubmissionsCount').textContent = submissions.length;
    
    if (submissions.length > 0) {
      const avg = Math.round(submissions.reduce((a, b) => a + b.scorePercent, 0) / submissions.length);
      const passed = submissions.filter(s => s.scorePercent >= 70).length;
      const passRate = Math.round((passed / submissions.length) * 100);

      document.getElementById('analyticsAvgScore').textContent = `${avg}%`;
      document.getElementById('analyticsPassRate').textContent = `${passRate}%`;
    } else {
      document.getElementById('analyticsAvgScore').textContent = '0%';
      document.getElementById('analyticsPassRate').textContent = '0%';
    }

    const tbody = document.getElementById('gradebookTableBody');
    tbody.innerHTML = '';

    if (submissions.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="py-8 text-center text-slate-500">No submissions recorded yet. Complete the video lesson to see results!</td></tr>`;
      return;
    }

    submissions.forEach(s => {
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-slate-800/40 transition-colors';
      const badgeColor = s.scorePercent >= 70 ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' : 'bg-rose-500/20 text-rose-400 border-rose-500/30';

      tr.innerHTML = `
        <td class="py-3 px-4 font-semibold text-slate-200">${s.studentName}</td>
        <td class="py-3 px-4">
          <span class="px-2 py-0.5 rounded border text-xs font-bold ${badgeColor}">${s.scorePercent}%</span>
        </td>
        <td class="py-3 px-4">${s.correctCount} / ${s.totalQuestions}</td>
        <td class="py-3 px-4">${s.watchPercentage}%</td>
        <td class="py-3 px-4 text-slate-400 font-mono">${new Date(s.submittedAt).toLocaleTimeString()}</td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    console.error('Error loading gradebook:', err);
  }
}

// 16. Creator Studio Modal
const studioModal = document.getElementById('studioModal');
const btnOpenStudio = document.getElementById('btnOpenStudio');
const btnCloseStudio = document.getElementById('btnCloseStudio');
const btnCancelStudio = document.getElementById('btnCancelStudio');
const btnSaveStudio = document.getElementById('btnSaveStudio');

btnOpenStudio.addEventListener('click', () => {
  studioModal.classList.remove('hidden');
  document.getElementById('studioTitle').value = currentLesson.title || '';
  document.getElementById('studioVideoUrl').value = currentLesson.videoId || '';
  document.getElementById('studioAuthor').value = currentLesson.author || '';
  document.getElementById('studioDesc').value = currentLesson.description || '';
});

btnCloseStudio.addEventListener('click', () => studioModal.classList.add('hidden'));
btnCancelStudio.addEventListener('click', () => studioModal.classList.add('hidden'));

btnSaveStudio.addEventListener('click', async () => {
  const title = document.getElementById('studioTitle').value.trim();
  let videoInput = document.getElementById('studioVideoUrl').value.trim();
  const author = document.getElementById('studioAuthor').value.trim();
  const description = document.getElementById('studioDesc').value.trim();

  if (!title || !videoInput) {
    alert('Please enter a lesson title and YouTube video ID or URL.');
    return;
  }

  // Extract YouTube ID if URL is provided
  const ytMatch = videoInput.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
  const videoId = ytMatch ? ytMatch[1] : videoInput;

  const newLesson = {
    ...currentLesson,
    id: currentLesson.id || 'lesson_' + Date.now(),
    title,
    videoId,
    author: author || 'Teacher',
    description
  };

  try {
    const res = await fetch('/api/lessons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newLesson)
    });
    const saved = await res.json();
    studioModal.classList.add('hidden');
    loadLesson(saved);
  } catch (err) {
    alert('Failed to save lesson: ' + err.message);
  }
});
