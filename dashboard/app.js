// ============================================
// AI Meeting Bot — Dashboard Application Logic
// ============================================

const API_BASE = 'http://localhost:3001';

// ============================================
// PAGE NAVIGATION
// ============================================

function showPage(pageName) {
  // Hide all pages
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  // Show selected page
  const page = document.getElementById(`page-${pageName}`);
  if (page) page.classList.add('active');

  // Highlight nav item
  const navItem = document.querySelector(`.nav-item[data-page="${pageName}"]`);
  if (navItem) navItem.classList.add('active');

  // Update topbar
  const titles = {
    dashboard: ['Dashboard', 'Overview of your meeting bot activity'],
    schedule: ['Send Bot', 'Send AI bot to join a meeting'],
    meetings: ['Meetings', 'All recorded meetings and their details'],
    active: ['Active Bots', 'Currently active bot sessions'],
    'meeting-detail': ['Meeting Details', 'View recording, transcript, summary, and more'],
  };

  const [title, subtitle] = titles[pageName] || ['', ''];
  document.getElementById('pageTitle').textContent = title;
  document.getElementById('pageSubtitle').textContent = subtitle;

  // Load data for the page
  if (pageName === 'dashboard') loadDashboard();
  if (pageName === 'meetings') loadMeetings();
  if (pageName === 'active') loadActiveSessions();
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
}

// ============================================
// TAB NAVIGATION
// ============================================

function switchTab(tabName) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

  const tab = document.querySelector(`.tab[data-tab="${tabName}"]`);
  if (tab) tab.classList.add('active');

  const content = document.getElementById(`tab-${tabName}`);
  if (content) content.classList.add('active');
}

// ============================================
// API CALLS
// ============================================

async function apiCall(endpoint, method = 'GET', body = null) {
  try {
    const options = {
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (body) options.body = JSON.stringify(body);

    const response = await fetch(`${API_BASE}${endpoint}`, options);
    const data = await response.json();
    return data;
  } catch (error) {
    console.error(`API error: ${endpoint}`, error);
    return null;
  }
}

// ============================================
// SERVER STATUS CHECK
// ============================================

async function checkServerStatus() {
  try {
    const res = await fetch(`${API_BASE}/api/health`, { signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      document.getElementById('serverStatus').innerHTML = `
        <span class="status-dot online"></span>
        <span>Server Online</span>
      `;
      return true;
    }
  } catch {}

  document.getElementById('serverStatus').innerHTML = `
    <span class="status-dot offline"></span>
    <span>Server Offline</span>
  `;
  return false;
}

// ============================================
// DASHBOARD
// ============================================

async function loadDashboard() {
  const online = await checkServerStatus();
  if (!online) return;

  const data = await apiCall('/api/meetings');
  if (!data || !data.meetings) return;

  const meetings = data.meetings;
  const completed = meetings.filter(m => m.status === 'completed').length;
  const activeSessions = meetings.filter(m => ['joining', 'recording', 'processing', 'transcribing', 'summarizing'].includes(m.status)).length;

  document.getElementById('totalMeetings').textContent = meetings.length;
  document.getElementById('completedMeetings').textContent = completed;
  document.getElementById('activeBots').textContent = activeSessions;

  // Update active badge
  const badge = document.getElementById('activeBadge');
  if (activeSessions > 0) {
    badge.style.display = 'inline';
    badge.textContent = activeSessions;
  } else {
    badge.style.display = 'none';
  }

  // Count total action items from completed meetings
  let totalTasks = 0;
  for (const meeting of meetings.filter(m => m.status === 'completed').slice(0, 5)) {
    const detail = await apiCall(`/api/meetings/${meeting.id}`);
    if (detail && detail.action_items) {
      totalTasks += detail.action_items.length;
    }
  }
  document.getElementById('totalTasks').textContent = totalTasks;

  // Recent meetings
  renderMeetingList(meetings.slice(0, 5), 'recentMeetings');
}

// ============================================
// MEETINGS LIST
// ============================================

async function loadMeetings() {
  const container = document.getElementById('meetingsList');
  container.innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><p>Loading meetings...</p></div>`;

  const online = await checkServerStatus();
  if (!online) {
    container.innerHTML = `<div class="empty-state"><i class="fas fa-wifi-slash"></i><h3>Server is offline</h3><p>Start the backend server first: npm run dev</p></div>`;
    return;
  }

  const data = await apiCall('/api/meetings');
  if (!data || !data.meetings || data.meetings.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <i class="fas fa-video-slash"></i>
        <h3>No meetings yet</h3>
        <p>Send your AI bot to a meeting to get started</p>
        <button class="btn btn-primary" onclick="showPage('schedule')">
          <i class="fas fa-paper-plane"></i> Send Bot
        </button>
      </div>`;
    return;
  }

  renderMeetingList(data.meetings, 'meetingsList');
}

function renderMeetingList(meetings, containerId) {
  const container = document.getElementById(containerId);

  if (!meetings || meetings.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <i class="fas fa-video-slash"></i>
        <h3>No meetings yet</h3>
        <p>Send your AI bot to a meeting to get started!</p>
        <button class="btn btn-primary" onclick="showPage('schedule')">
          <i class="fas fa-paper-plane"></i> Send Bot
        </button>
      </div>`;
    return;
  }

  container.innerHTML = meetings.map(m => {
    const iconClass = m.platform === 'zoom' ? 'zoom' : m.platform === 'google-meet' ? 'google-meet' : 'unknown';
    const iconIcon = m.platform === 'zoom' ? 'fa-video' : m.platform === 'google-meet' ? 'fa-users' : 'fa-video';
    const date = new Date(m.created_at).toLocaleString();
    const duration = m.duration_seconds ? formatDuration(m.duration_seconds) : '-';

    return `
      <div class="meeting-item" onclick="loadMeetingDetail('${m.id}')">
        <div class="meeting-icon ${iconClass}">
          <i class="fas ${iconIcon}"></i>
        </div>
        <div class="meeting-info">
          <div class="meeting-title">${escapeHtml(m.title)}</div>
          <div class="meeting-date">${date}</div>
        </div>
        <span class="status-badge ${m.status}">${m.status}</span>
        <div class="meeting-duration">${duration}</div>
      </div>
    `;
  }).join('');
}

// ============================================
// MEETING DETAIL
// ============================================

async function loadMeetingDetail(meetingId) {
  showPage('meeting-detail');

  // Show loading
  document.getElementById('detailTitle').textContent = 'Loading...';
  document.getElementById('detailStatus').textContent = '';
  document.getElementById('detailStatus').className = 'status-badge';

  const data = await apiCall(`/api/meetings/${meetingId}`);
  if (!data || !data.meeting) {
    document.getElementById('detailTitle').textContent = 'Meeting not found';
    return;
  }

  const meeting = data.meeting;

  // Header
  document.getElementById('detailTitle').textContent = meeting.title;
  document.getElementById('detailStatus').textContent = meeting.status;
  document.getElementById('detailStatus').className = `status-badge ${meeting.status}`;

  // Meta
  const date = new Date(meeting.created_at).toLocaleString();
  const duration = meeting.duration_seconds ? formatDuration(meeting.duration_seconds) : 'N/A';
  document.getElementById('detailMeta').innerHTML = `
    <span><i class="fas fa-calendar"></i> ${date}</span>
    <span><i class="fas fa-clock"></i> ${duration}</span>
    <span><i class="fas fa-display"></i> ${meeting.platform}</span>
    <span><i class="fas fa-robot"></i> ${escapeHtml(meeting.bot_name)}</span>
  `;

  // Recording tab
  if (data.recordings && data.recordings.length > 0) {
    const rec = data.recordings[0];
    const fileType = rec.file_type || 'video';
    document.getElementById('recordingContent').innerHTML = `
      <div class="recording-player">
        ${fileType === 'video'
          ? `<video controls src="${rec.storage_url}"></video>`
          : `<audio controls src="${rec.storage_url}"></audio>`
        }
        <p style="margin-top:12px; color: var(--text-muted); font-size:13px;">
          <i class="fas fa-file"></i> ${rec.file_name} • ${formatFileSize(rec.file_size)}
        </p>
      </div>
    `;
  } else {
    document.getElementById('recordingContent').innerHTML = `
      <div class="empty-state">
        <i class="fas fa-film"></i>
        <h3>No recording available</h3>
        <p>${meeting.status === 'recording' ? 'Recording in progress...' : 'Recording will appear after the meeting ends'}</p>
      </div>
    `;
  }

  // Transcript tab
  if (data.transcription && data.transcription.full_text) {
    let transcriptHTML = '';

    if (data.segments && data.segments.length > 0) {
      transcriptHTML = data.segments.map(seg => `
        <div class="transcript-segment">
          <div class="transcript-speaker">
            ${escapeHtml(seg.speaker_label || seg.speaker_name || 'Speaker')}
            <span class="transcript-time">${formatTime(seg.start_time_ms)}</span>
          </div>
          <div class="transcript-text">${escapeHtml(seg.text)}</div>
        </div>
      `).join('');
    } else {
      transcriptHTML = `<div class="transcript-text">${escapeHtml(data.transcription.full_text)}</div>`;
    }

    document.getElementById('transcriptContent').innerHTML = transcriptHTML;
  }

  // Summary tab
  if (data.summary) {
    const summary = data.summary;
    const keyPoints = typeof summary.key_points === 'string'
      ? JSON.parse(summary.key_points)
      : summary.key_points || [];
    const decisions = typeof summary.decisions === 'string'
      ? JSON.parse(summary.decisions)
      : summary.decisions || [];

    document.getElementById('summaryContent').innerHTML = `
      <div class="summary-section">
        <h3><i class="fas fa-lightbulb"></i> Key Discussion Points</h3>
        <ul>
          ${keyPoints.map(p => `<li>${escapeHtml(p)}</li>`).join('')}
        </ul>
      </div>

      ${decisions.length > 0 ? `
        <div class="summary-section">
          <h3><i class="fas fa-gavel"></i> Decisions Made</h3>
          <ul>
            ${decisions.map(d => `<li>${escapeHtml(d)}</li>`).join('')}
          </ul>
        </div>
      ` : ''}

      <div class="summary-section">
        <h3><i class="fas fa-align-left"></i> Overall Summary</h3>
        <div class="summary-overall">${escapeHtml(summary.overall_summary)}</div>
      </div>
    `;
  }

  // Tasks tab
  if (data.action_items && data.action_items.length > 0) {
    document.getElementById('tasksContent').innerHTML = data.action_items.map(task => `
      <div class="task-item">
        <div class="task-priority ${task.priority}"></div>
        <div class="task-info">
          <div class="task-description">${escapeHtml(task.task_description)}</div>
          <div class="task-meta">
            <span><i class="fas fa-user"></i> ${escapeHtml(task.assigned_to || 'Unassigned')}</span>
            <span><i class="fas fa-flag"></i> ${task.priority}</span>
            ${task.due_date ? `<span><i class="fas fa-calendar"></i> ${task.due_date}</span>` : ''}
            <span><i class="fas fa-circle"></i> ${task.status}</span>
          </div>
        </div>
      </div>
    `).join('');
  }

  // MOM tab
  if (data.mom && data.mom.content) {
    document.getElementById('momContent').innerHTML = `
      <div class="mom-document">${markdownToHtml(data.mom.content)}</div>
    `;
  }

  // Switch to first available tab
  switchTab('recording');
}

// ============================================
// ACTIVE SESSIONS
// ============================================

async function loadActiveSessions() {
  const container = document.getElementById('activeSessionsList');

  const data = await apiCall('/api/bot/active');
  if (!data || !data.meeting_ids || data.meeting_ids.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <i class="fas fa-robot"></i>
        <h3>No active bots</h3>
        <p>Send a bot to a meeting to see it here</p>
        <button class="btn btn-primary" onclick="showPage('schedule')">
          <i class="fas fa-paper-plane"></i> Send Bot
        </button>
      </div>
    `;
    return;
  }

  let html = '';
  for (const meetingId of data.meeting_ids) {
    const status = await apiCall(`/api/bot/status/${meetingId}`);
    html += `
      <div class="meeting-item">
        <div class="meeting-icon" style="background: linear-gradient(135deg, #ef4444, #f87171);">
          <i class="fas fa-circle-dot" style="animation: pulse 1s ease infinite;"></i>
        </div>
        <div class="meeting-info">
          <div class="meeting-title">Meeting ${meetingId.substring(0, 8)}...</div>
          <div class="meeting-date">Status: ${status?.status || 'unknown'}</div>
        </div>
        <button class="btn btn-danger" onclick="handleLeaveMeeting('${meetingId}')">
          <i class="fas fa-stop"></i> Stop
        </button>
      </div>
    `;
  }

  container.innerHTML = html;
}

// ============================================
// JOIN MEETING
// ============================================

async function handleJoinMeeting(event) {
  event.preventDefault();

  const url = document.getElementById('meetingUrl').value.trim();
  const title = document.getElementById('meetingTitle').value.trim();
  const botName = document.getElementById('botName').value.trim();

  if (!url) return;

  const joinBtn = document.getElementById('joinBtn');
  joinBtn.disabled = true;
  joinBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Sending Bot...';

  const result = await apiCall('/api/bot/join', 'POST', {
    meeting_url: url,
    title: title || undefined,
    bot_name: botName || undefined,
  });

  joinBtn.disabled = false;
  joinBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Send Bot to Meeting';

  const resultDiv = document.getElementById('joinResult');

  if (result && result.success) {
    resultDiv.style.display = 'block';
    document.getElementById('joinResultMessage').textContent =
      `Meeting ID: ${result.meeting_id}. The bot will join, record, and process the meeting automatically.`;

    // Clear form
    document.getElementById('meetingUrl').value = '';
    document.getElementById('meetingTitle').value = '';
    document.getElementById('botName').value = '';
  } else {
    resultDiv.style.display = 'block';
    resultDiv.innerHTML = `
      <div style="color: var(--error); text-align: center; padding: 20px;">
        <i class="fas fa-exclamation-circle" style="font-size: 40px; margin-bottom: 12px;"></i>
        <h3>Failed to send bot</h3>
        <p>${result?.error || 'Server may be offline. Start the backend with: npm run dev'}</p>
      </div>
    `;
  }
}

// Platform detection on URL input
document.getElementById('meetingUrl')?.addEventListener('input', (e) => {
  const url = e.target.value;
  const detectDiv = document.getElementById('platformDetect');
  const badgeIcon = document.querySelector('#platformBadge i');
  const platformName = document.getElementById('platformName');

  if (url.includes('zoom')) {
    detectDiv.style.display = 'block';
    badgeIcon.className = 'fas fa-video';
    platformName.textContent = 'Zoom Meeting Detected';
  } else if (url.includes('meet.google')) {
    detectDiv.style.display = 'block';
    badgeIcon.className = 'fas fa-users';
    platformName.textContent = 'Google Meet Detected';
  } else {
    detectDiv.style.display = 'none';
  }
});

// ============================================
// LEAVE MEETING
// ============================================

async function handleLeaveMeeting(meetingId) {
  if (!confirm('Stop the bot and process the recording?')) return;

  await apiCall(`/api/bot/leave/${meetingId}`, 'POST');
  loadActiveSessions();
}

// ============================================
// UTILITY FUNCTIONS
// ============================================

function formatDuration(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function formatTime(ms) {
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatFileSize(bytes) {
  if (!bytes) return '-';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let size = bytes;
  while (size >= 1024 && i < units.length - 1) {
    size /= 1024;
    i++;
  }
  return `${size.toFixed(1)} ${units[i]}`;
}

function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function markdownToHtml(md) {
  if (!md) return '';
  // Simple markdown to HTML conversion
  return md
    .replace(/### (.+)/g, '<h3>$1</h3>')
    .replace(/## (.+)/g, '<h2>$1</h2>')
    .replace(/# (.+)/g, '<h1>$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/^\- (.+)/gm, '<li>$1</li>')
    .replace(/^\d+\. (.+)/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>')
    .replace(/\n\n/g, '<br><br>')
    .replace(/\n/g, '<br>')
    .replace(/\|(.+)\|/g, (match) => {
      const cells = match.split('|').filter(c => c.trim());
      return '<tr>' + cells.map(c => `<td>${c.trim()}</td>`).join('') + '</tr>';
    });
}

// ============================================
// INITIALIZATION
// ============================================

// Check server status periodically
setInterval(checkServerStatus, 15000);

// Initial load
document.addEventListener('DOMContentLoaded', () => {
  checkServerStatus();
  loadDashboard();
});
