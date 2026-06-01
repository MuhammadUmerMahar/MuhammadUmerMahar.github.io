/* ============================================================
   CivicVote — app.js
   Secure Online Voting System — Frontend Logic
   ============================================================ */

'use strict';

/* ── MOCK DATA ────────────────────────────────────────────── */
const MOCK_USERS = [
    { id: 'VOT-2024-00001', password: 'demo123', name: 'Jane Doe', email: 'jane@example.com', nid: 'NID-1234567890', registered: '2024-01-15' },
    { id: 'VOT-2024-00002', password: 'pass456', name: 'John Smith', email: 'john@example.com', nid: 'NID-0987654321', registered: '2024-02-20' },
];

const CANDIDATE_COLORS = ['#00e5c0', '#0095ff', '#ff4f6a', '#ffb938', '#a855f7', '#22d3ee'];

const ELECTIONS_DATA = [
    {
        id: 'E001',
        title: 'Presidential Election 2026',
        description: 'Vote for the next President of the Republic. This election determines leadership for the next four years.',
        deadline: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
        status: 'active',
        category: '🏛️ National',
        totalVotes: 4821,
        candidates: [
            { id: 'C1', name: 'Zulfiqar Ali Bhutto', party: 'Progressive Alliance', votes: 2100 },
            { id: 'C2', name: 'Asif Ali Zardari', party: 'Liberal Democrats', votes: 1650 },
            { id: 'C3', name: 'Mohammad Ayub Khan', party: 'National Unity Party', votes: 1071 },
        ]
    },
    {
        id: 'E002',
        title: 'City Mayor Election',
        description: 'Elect the mayor who will lead urban development, infrastructure and public services.',
        deadline: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
        status: 'active',
        category: '🏙️ Municipal',
        totalVotes: 1930,
        candidates: [
            { id: 'C4', name: 'Muhammad Abrar', party: 'City Forward', votes: 980 },
            { id: 'C5', name: 'Muhammad Waseem', party: 'Community First', votes: 950 },
        ]
    },
    {
        id: 'E003',
        title: 'University Student Council',
        description: 'Choose your student council president to represent student interests to administration.',
        deadline: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
        status: 'active',
        category: '🎓 Academic',
        totalVotes: 673,
        candidates: [
            { id: 'C6', name: 'Muhammad Umer', party: 'Student Voice', votes: 310 },
            { id: 'C7', name: 'Nadeem Malik', party: 'Campus United', votes: 220 },
            { id: 'C8', name: 'Abdul Razzaq', party: 'Independent', votes: 143 },
        ]
    },
    {
        id: 'E004',
        title: 'Climate Policy Referendum',
        description: 'Vote on adopting a 30-year net-zero emissions plan for the national energy grid.',
        deadline: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
        status: 'closed',
        category: '🌱 Referendum',
        totalVotes: 8402,
        candidates: [
            { id: 'C9', name: 'In Favour', party: 'Support Net-Zero Plan', votes: 5630 },
            { id: 'C10', name: 'Against', party: 'Oppose Net-Zero Plan', votes: 2772 },
        ]
    },
];

/* ── STATE ────────────────────────────────────────────────── */
const state = {
    currentUser: null,
    votedElections: {},      // { electionId: { candidateId, hash, timestamp } }
    sessionTimeout: null,
    sessionSecondsLeft: 900, // 15 minutes
    captchaAnswer: 0,
    activeSection: 'elections',
};

/* ── UTILITIES ────────────────────────────────────────────── */
const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

function generateHash() {
    const chars = 'ABCDEF0123456789';
    let hash = 'TX-';
    for (let i = 0; i < 16; i++) {
        if (i === 8) hash += '-';
        hash += chars[Math.floor(Math.random() * chars.length)];
    }
    return hash;
}

function formatDate(isoStr) {
    const d = new Date(isoStr);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function timeLeft(isoStr) {
    const diff = new Date(isoStr) - Date.now();
    if (diff <= 0) return 'Closed';
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);
    if (days > 0) return `${days}d ${hours}h left`;
    if (hours > 0) return `${hours}h ${mins}m left`;
    return `${mins}m left`;
}

function saveState() {
    if (!state.currentUser) return;
    try {
        localStorage.setItem(`civicvote_votes_${state.currentUser.id}`, JSON.stringify(state.votedElections));
    } catch (e) { /* ignore */ }
}

function loadState() {
    if (!state.currentUser) return;
    try {
        const saved = localStorage.getItem(`civicvote_votes_${state.currentUser.id}`);
        if (saved) state.votedElections = JSON.parse(saved);
    } catch (e) { state.votedElections = {}; }
}

/* ── LOADING OVERLAY ─────────────────────────────────────── */
function showLoading(text = 'Processing…') {
    const overlay = $('#loadingOverlay');
    $('#loadingText').textContent = text;
    overlay.classList.add('show');
}
function hideLoading() {
    $('#loadingOverlay').classList.remove('show');
}

/* ── TOAST NOTIFICATIONS ─────────────────────────────────── */
let toastTimer;
function showToast(message, type = 'info', duration = 3500) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.className = `toast show ${type}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), duration);
}

function showFloatingMessage(voterId) {
    const floatEl = $('#floatingMessage');
    if (!floatEl) return;
    floatEl.innerHTML = `<p>The voter ID is <strong>${voterId}</strong>. Don't forget it.</p>`;
    floatEl.classList.add('show');
}

/* ── PARTICLE CANVAS ─────────────────────────────────────── */
function initParticles() {
    const canvas = $('#particleCanvas');
    const ctx = canvas.getContext('2d');
    let particles = [];
    let animId;

    function resize() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    }

    function createParticles() {
        particles = [];
        const count = Math.min(90, Math.max(50, Math.floor(window.innerWidth / 16)));
        for (let i = 0; i < count; i++) {
            particles.push({
                x: Math.random() * canvas.width,
                y: Math.random() * canvas.height,
                r: Math.random() * 1.6 + 0.35,
                vx: (Math.random() - 0.5) * 0.8,
                vy: (Math.random() - 0.5) * 0.8,
                alpha: Math.random() * 0.55 + 0.15,
            });
        }
    }

    function draw() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        particles.forEach(p => {
            p.x += p.vx;
            p.y += p.vy;
            if (p.x < 0) p.x = canvas.width;
            if (p.x > canvas.width) p.x = 0;
            if (p.y < 0) p.y = canvas.height;
            if (p.y > canvas.height) p.y = 0;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(0,229,192,${p.alpha})`;
            ctx.fill();
        });
        // Draw connecting lines
        for (let i = 0; i < particles.length; i++) {
            for (let j = i + 1; j < particles.length; j++) {
                const dx = particles[i].x - particles[j].x;
                const dy = particles[i].y - particles[j].y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < 120) {
                    ctx.beginPath();
                    ctx.moveTo(particles[i].x, particles[i].y);
                    ctx.lineTo(particles[j].x, particles[j].y);
                    ctx.strokeStyle = `rgba(0,229,192,${0.08 * (1 - dist / 120)})`;
                    ctx.lineWidth = 0.6;
                    ctx.stroke();
                }
            }
        }
        animId = requestAnimationFrame(draw);
    }

    resize();
    createParticles();
    draw();
    window.addEventListener('resize', () => { resize(); createParticles(); });
}

/* ── COUNTER ANIMATION ───────────────────────────────────── */
function animateCounters() {
    $$('[data-target]').forEach(el => {
        const target = parseInt(el.dataset.target, 10);
        const suffix = el.dataset.target === '99' ? '%' : '';
        let current = 0;
        const step = target / 60;
        const interval = setInterval(() => {
            current = Math.min(current + step, target);
            el.textContent = Math.floor(current).toLocaleString() + suffix;
            if (current >= target) clearInterval(interval);

            // Hide the boot overlay after the CSS boot animation finishes
            // (prevents the overlay from permanently blocking interaction)
            const bootOverlay = $('#bootOverlay');
            if (bootOverlay) {
                // delay slightly longer than the CSS animation duration
                setTimeout(() => {
                    bootOverlay.classList.add('hidden');
                }, 2800);
            }
        }, 25);
    });
}

/* ── CAPTCHA GENERATION ──────────────────────────────────── */
function generateCaptcha() {
    const a = Math.floor(Math.random() * 12) + 1;
    const b = Math.floor(Math.random() * 12) + 1;
    const ops = ['+', '-', '×'];
    const op = ops[Math.floor(Math.random() * ops.length)];
    let ans;
    if (op === '+') ans = a + b;
    else if (op === '-') { ans = Math.abs(a - b); }
    else ans = a * b;
    const big = op === '-' ? Math.max(a, b) : a;
    const small = op === '-' ? Math.min(a, b) : b;
    $('#captchaQuestion').textContent = `${big} ${op} ${small} = ?`;
    state.captchaAnswer = ans;
}

/* ── PASSWORD STRENGTH ───────────────────────────────────── */
function checkPasswordStrength(pass) {
    const hasUpper = /[A-Z]/.test(pass);
    const hasNumber = /[0-9]/.test(pass);
    const hasSpecial = /[#@$*&!%^]/.test(pass);
    const hasLower = /[a-z]/.test(pass);

    // ⚡ Fast-track: 10+ chars AND all conditions met → instant "Very Strong"
    const allConditionsMet = hasUpper && hasNumber && hasSpecial && hasLower;
    if (pass.length >= 10 && allConditionsMet) {
        const fill = $('#strengthFill');
        const label = $('#strengthLabel');
        fill.style.width = '100%';
        fill.style.background = '#070bffff';
        label.textContent = 'Very Strong';
        label.style.color = '#efefefff';
        return;
    }

    // Standard scoring for all other cases
    let score = 0;
    if (pass.length >= 8) score++;
    if (pass.length >= 12) score++;
    if (hasUpper) score++;
    if (hasNumber) score++;
    if (hasSpecial) score++;

    const fill = $('#strengthFill');
    const label = $('#strengthLabel');
    const pct = (score / 5) * 100;
    fill.style.width = pct + '%';

    if (score <= 1) {
        fill.style.background = '#fdfdfdff';
        label.textContent = 'Weak';
        label.style.color = '#ffffffff';
    } else if (score <= 3) {
        fill.style.background = '#ffb938';
        label.textContent = 'Fair';
        label.style.color = '#ffffffff';
    } else if (score === 4) {
        fill.style.background = '#0060d6ff';
        label.textContent = 'Strong';
        label.style.color = '#ffffffff';
    } else {
        fill.style.background = '#070bffff';
        label.textContent = 'Very Strong';
        label.style.color = '#efefefff';
    }
}


/* ── AUTH TABS ───────────────────────────────────────────── */
function initAuthTabs() {
    const tabsRoot = $('#authTabs');
    $$('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const tab = btn.dataset.tab;
            $$('.tab-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            $$('.auth-form').forEach(f => f.classList.remove('active'));
            $(`#${tab}Form`).classList.add('active');
            clearErrors();
            if (tabsRoot) {
                if (tab === 'register') tabsRoot.classList.add('on-register');
                else tabsRoot.classList.remove('on-register');
            }
            if (tab === 'login') generateCaptcha();
        });
    });
}

function clearErrors() {
    $$('.form-error').forEach(el => el.textContent = '');
}

/* ── TOGGLE PASSWORD VISIBILITY ──────────────────────────── */
function initPasswordToggles() {
    $$('.toggle-pass').forEach(btn => {
        btn.addEventListener('click', () => {
            const input = btn.closest('.input-wrap').querySelector('input');
            input.type = input.type === 'password' ? 'text' : 'password';
            btn.textContent = input.type === 'password' ? '👁' : '🙈';
        });
    });
}

/* ── LOGIN ───────────────────────────────────────────────── */
function initLogin() {
    $('#loginForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        clearErrors();
        const id = $('#loginId').value.trim();
        const pass = $('#loginPass').value;
        const ans = parseInt($('#captchaAnswer').value, 10);

        if (!id || !pass) {
            $('#loginError').textContent = 'Please enter your Voter ID and password.';
            return;
        }
        if (ans !== state.captchaAnswer) {
            $('#loginError').textContent = 'Incorrect security answer. Please try again.';
            generateCaptcha();
            $('#captchaAnswer').value = '';
            return;
        }

        showLoading('Authenticating…');
        await sleep(1000);

        const user = MOCK_USERS.find(u => u.id === id && u.password === pass);
        if (!user) {
            hideLoading();
            $('#loginError').textContent = 'Invalid Voter ID or password.';
            generateCaptcha();
            $('#captchaAnswer').value = '';
            return;
        }

        state.currentUser = user;
        loadState();
        hideLoading();
        transitionToDashboard();
    });
}

/* ── REGISTER ────────────────────────────────────────────── */
/* ── PASSWORD ALLOWED CHARS ─────────────────────────────────
   Rules: a-z, A-Z, 0-9, and only these specials: # @ $ * & ! % ^
   Emojis and all other characters are blocked.
   ─────────────────────────────────────────────────────────── */
const PASS_ALLOWED = /^[a-zA-Z0-9#@$*&!%^]+$/;

function initRegister() {
    // ── Real-time: strip any character that isn't in the allowed set ──
    $('#regPass').addEventListener('input', (e) => {
        const raw = e.target.value;
        const clean = raw.replace(/[^a-zA-Z0-9#@$*&!%^]/g, '');
        const errEl = $('#passInlineError');
        if (clean !== raw) {
            // Restore cursor position after stripping
            const cursorPos = e.target.selectionStart - (raw.length - clean.length);
            e.target.value = clean;
            e.target.setSelectionRange(cursorPos, cursorPos);
            if (errEl) {
                errEl.textContent = 'Only letters, numbers and special characters (#,@,$,*,&,!,%,^) are allowed.';
                errEl.classList.add('show');
                clearTimeout(e.target.errTimeout);
                e.target.errTimeout = setTimeout(() => errEl.classList.remove('show'), 4000);
            }
        } else {
            if (errEl) errEl.classList.remove('show');
        }
        checkPasswordStrength(e.target.value);
    });

    $('#registerForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        clearErrors();
        const first = $('#regFirst').value.trim();
        const last = $('#regLast').value.trim();
        const email = $('#regEmail').value.trim();
        const pass = $('#regPass').value;
        const nid = $('#regNid').value.trim();

        if (!first || !last || !email || !pass || !nid) {
            $('#registerError').textContent = 'All fields are required.';
            return;
        }
        if (!/^[a-zA-Z0-9._%+-]+@gmail\.com$/.test(email)) {
            $('#registerError').textContent = 'Please input a valid Email address';
            return;
        }
        if (!/^\d{5}-\d{7}-\d{1}$/.test(nid)) {
            $('#registerError').textContent = 'Please enter a valid CNIC.';
            return;
        }
        if (pass.length < 8) {
            $('#registerError').textContent = 'Password must be at least 8 characters.';
            return;
        }
        if (!PASS_ALLOWED.test(pass)) {
            $('#registerError').textContent = 'Password contains invalid characters. Only letters, numbers, and # @ $ * & ! % ^ are allowed.';
            return;
        }
        if (!/[A-Z]/.test(pass)) {
            $('#registerError').textContent = 'Password must include at least one capital letter (A–Z).';
            return;
        }
        if (!/[#@$*&!%^]/.test(pass)) {
            $('#registerError').textContent = 'Password must include at least one special character: # @ $ * & ! % ^';
            return;
        }

        showLoading('Creating your account…');
        await sleep(1200);

        const newId = `VOT-${new Date().getFullYear()}-${String(MOCK_USERS.length + 1).padStart(5, '0')}`;
        const newUser = { id: newId, password: pass, name: `${first} ${last}`, email, nid, registered: new Date().toISOString().split('T')[0] };
        MOCK_USERS.push(newUser);
        state.currentUser = newUser;
        state.votedElections = {};

        hideLoading();
        showFloatingMessage(newId);
        transitionToDashboard();
    });
}

/* ── SLEEP UTILITY ───────────────────────────────────────── */
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ── SCREEN TRANSITIONS ──────────────────────────────────── */
function transitionToDashboard() {
    $('#landingScreen').classList.remove('active');
    const dash = $('#dashboardScreen');
    dash.classList.add('active');
    populateDashboard();
    startSessionTimer();
}

function logout() {
    saveState();
    state.currentUser = null;
    state.votedElections = {};
    clearInterval(state.sessionTimeout);
    state.sessionSecondsLeft = 900;
    $('#dashboardScreen').classList.remove('active');
    $('#landingScreen').classList.add('active');
    generateCaptcha();
    $('#captchaAnswer').value = '';
    $('#loginId').value = '';
    $('#loginPass').value = '';
    showToast('You have been securely logged out.', 'info');
}

/* ── SESSION TIMER ───────────────────────────────────────── */
function startSessionTimer() {
    state.sessionSecondsLeft = 900;
    clearInterval(state.sessionTimeout);
    state.sessionTimeout = setInterval(() => {
        state.sessionSecondsLeft--;
        const m = Math.floor(state.sessionSecondsLeft / 60);
        const s = String(state.sessionSecondsLeft % 60).padStart(2, '0');
        $('#sessionTime').textContent = `${m}:${s}`;
        if (state.sessionSecondsLeft <= 60) {
            $('#sessionTime').style.color = '#ff4f6a';
        }
        if (state.sessionSecondsLeft <= 0) {
            clearInterval(state.sessionTimeout);
            showToast('⏰ Session expired. Please log in again.', 'error', 5000);
            setTimeout(logout, 2000);
        }
    }, 1000);

    // Reset timer on user activity
    ['click', 'keydown', 'mousemove'].forEach(evt => {
        document.addEventListener(evt, resetSessionTimer, { passive: true });
    });
}

function resetSessionTimer() {
    if (!state.currentUser) return;
    state.sessionSecondsLeft = 900;
    $('#sessionTime').style.color = '';
}

/* ── POPULATE DASHBOARD ──────────────────────────────────── */
function populateDashboard() {
    const u = state.currentUser;
    // Sidebar
    const initials = u.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
    $('#userAvatar').textContent = initials;
    $('#sidebarName').textContent = u.name;
    $('#sidebarId').textContent = u.id;

    renderElections();
    renderResults();
    renderHistory();
    renderProfile();
}

/* ── RENDER ELECTIONS ────────────────────────────────────── */
function renderElections() {
    const grid = $('#electionsGrid');
    grid.innerHTML = '';
    const active = ELECTIONS_DATA.filter(e => e.status === 'active');
    active.forEach((el, i) => {
        const voted = !!state.votedElections[el.id];
        const card = document.createElement('div');
        card.className = `election-card${voted ? ' voted' : ''}`;
        card.setAttribute('data-id', el.id);
        card.style.animationDelay = `${i * 0.08}s`;
        card.innerHTML = `
      <div class="card-tag ${voted ? 'tag-voted' : 'tag-active'}">
        ${voted ? '✅ Voted' : '🟢 Open'}
      </div>
      <h3 class="card-title">${el.title}</h3>
      <p class="card-desc">${el.description}</p>
      <div class="card-meta">
        <span class="meta-item">${el.category}</span>
        <span class="meta-item">⏱ ${timeLeft(el.deadline)}</span>
        <span class="meta-item">👥 ${el.totalVotes.toLocaleString()} votes</span>
      </div>
      <div class="card-footer">
        <span class="candidate-count">${el.candidates.length} candidates</span>
        ${voted
                ? `<span class="voted-badge">✅ Vote recorded</span>`
                : `<button class="vote-btn" data-id="${el.id}">Cast Vote →</button>`}
      </div>`;
        const btn = card.querySelector('.vote-btn');
        if (btn) btn.addEventListener('click', (e) => { e.stopPropagation(); openVotingModal(el.id); });
        grid.appendChild(card);
    });

    if (active.length === 0) {
        grid.innerHTML = `<div class="empty-state"><div class="empty-icon">🗳️</div><h3>No active elections</h3><p>Check back soon for upcoming elections.</p></div>`;
    }
}

/* ── RENDER RESULTS ──────────────────────────────────────── */
function renderResults() {
    const container = $('#resultsContainer');
    container.innerHTML = '';
    ELECTIONS_DATA.forEach((el, i) => {
        const total = el.candidates.reduce((s, c) => s + c.votes, 0);
        const maxVotes = Math.max(...el.candidates.map(c => c.votes));
        const card = document.createElement('div');
        card.className = 'result-card';
        card.style.animationDelay = `${i * 0.1}s`;

        const barsHtml = el.candidates.map((c, ci) => {
            const pct = total > 0 ? ((c.votes / total) * 100).toFixed(1) : 0;
            const isWinner = c.votes === maxVotes && el.status === 'closed';
            return `
        <div class="result-row">
          <div class="result-label">
            <span class="result-name">
              <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${CANDIDATE_COLORS[ci % CANDIDATE_COLORS.length]};margin-right:7px;vertical-align:middle;"></span>
              ${c.name} — <em style="color:var(--text2);font-style:normal;font-size:0.8em">${c.party}</em>
              ${isWinner ? '<span class="winner-badge">🏆 Winner</span>' : ''}
            </span>
            <span class="result-pct">${pct}%</span>
          </div>
          <div class="result-bar-wrap">
            <div class="result-bar ${isWinner ? 'winner' : ''}" 
                 style="background:${CANDIDATE_COLORS[ci % CANDIDATE_COLORS.length]};opacity:0.85"
                 data-width="${pct}"></div>
          </div>
        </div>`;
        }).join('');

        const statusTag = el.status === 'closed'
            ? `<span class="card-tag tag-closed">🔒 Closed — ${formatDate(el.deadline)}</span>`
            : `<span class="card-tag tag-active">🟢 Live — ${timeLeft(el.deadline)}</span>`;

        card.innerHTML = `
      <div class="result-card-header">
        <div class="result-card-title">${el.title} ${statusTag}</div>
        <div class="result-card-sub">${el.category}</div>
      </div>
      ${barsHtml}
      <div class="result-total">Total votes cast: <strong>${total.toLocaleString()}</strong></div>`;

        container.appendChild(card);
    });

    // Animate bars after a tick
    setTimeout(() => {
        $$('.result-bar').forEach(bar => {
            bar.style.width = bar.dataset.width + '%';
        });
    }, 200);
}

/* ── RENDER HISTORY ──────────────────────────────────────── */
function renderHistory() {
    const container = $('#historyContainer');
    const votes = Object.entries(state.votedElections);

    if (votes.length === 0) {
        container.innerHTML = `<div class="empty-state"><div class="empty-icon">🕒</div><h3>No voting history yet</h3><p>Your participation record will appear here after you vote.</p></div>`;
        return;
    }

    const rows = votes.map(([elId, record], i) => {
        const election = ELECTIONS_DATA.find(e => e.id === elId);
        if (!election) return '';
        const candidate = election.candidates.find(c => c.id === record.candidateId);
        return `
      <div class="history-row" style="animation-delay:${i * 0.08}s">
        <span>${election.title}</span>
        <span>${candidate ? candidate.name : 'Unknown'}</span>
        <span class="hash-code">${record.hash}</span>
        <span><span class="status-badge status-confirmed">✅ Confirmed</span></span>
      </div>`;
    }).join('');

    container.innerHTML = `
    <div class="history-table">
      <div class="history-row header">
        <span>Election</span>
        <span>Candidate</span>
        <span>Transaction Hash</span>
        <span>Status</span>
      </div>
      ${rows}
    </div>`;
}

/* ── RENDER PROFILE ──────────────────────────────────────── */
function renderProfile() {
    const u = state.currentUser;
    const container = $('#profileContainer');
    const votesCount = Object.keys(state.votedElections).length;
    const initials = u.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();

    container.innerHTML = `
    <div class="profile-grid">
      <div class="profile-card">
        <div class="profile-card-title">🪪 Voter Information</div>
        <div class="profile-field"><span class="pf-label">Full Name</span><span class="pf-value">${u.name}</span></div>
        <div class="profile-field"><span class="pf-label">Voter ID</span><span class="pf-value" style="font-family:monospace;color:var(--accent)">${u.id}</span></div>
        <div class="profile-field"><span class="pf-label">Email</span><span class="pf-value">${u.email}</span></div>
        <div class="profile-field"><span class="pf-label">National ID</span><span class="pf-value">${u.nid}</span></div>
        <div class="profile-field"><span class="pf-label">Registered</span><span class="pf-value">${formatDate(u.registered)}</span></div>
        <div class="profile-field"><span class="pf-label">Votes Cast</span><span class="pf-value" style="color:var(--accent)">${votesCount}</span></div>
      </div>
      <div class="profile-card">
        <div class="profile-card-title">🛡️ Security Status</div>
        <div class="security-score">
          <div class="score-ring">A+</div>
          <div class="score-label">Security Score</div>
        </div>
        <div class="profile-field"><span class="pf-label">2FA Status</span><span class="pf-value security-status-value">✅ Enabled</span></div>
        <div class="profile-field"><span class="pf-label">Encryption</span><span class="pf-value security-status-value">AES-256</span></div>
        <div class="profile-field"><span class="pf-label">Audit Trail</span><span class="pf-value security-status-value">Active</span></div>
        <div class="profile-field"><span class="pf-label">Last Login</span><span class="pf-value">${new Date().toLocaleDateString()}</span></div>
      </div>
    </div>`;
}

/* ── VOTING MODAL ────────────────────────────────────────── */
let selectedCandidateId = null;
let currentElectionId = null;
let isConfirmStep = false;

function openVotingModal(electionId) {
    const election = ELECTIONS_DATA.find(e => e.id === electionId);
    if (!election) return;
    if (state.votedElections[electionId]) {
        showToast('You have already voted in this election.', 'error');
        return;
    }

    currentElectionId = electionId;
    selectedCandidateId = null;
    isConfirmStep = false;

    $('#modalElectionTitle').textContent = election.title;
    $('#modalElectionDesc').textContent = election.description;
    $('#modalDeadline').textContent = formatDate(election.deadline);

    const list = $('#candidatesContainer');
    list.innerHTML = '';
    election.candidates.forEach((c, i) => {
        const item = document.createElement('div');
        item.className = 'candidate-item';
        item.dataset.id = c.id;
        const color = CANDIDATE_COLORS[i % CANDIDATE_COLORS.length];
        const initials = c.name.split(' ').map(n => n[0]).join('').slice(0, 2);
        item.innerHTML = `
      <div class="candidate-avatar" style="background:${color}">${initials}</div>
      <div class="cand-info">
        <div class="cand-name">${c.name}</div>
        <div class="cand-party">${c.party}</div>
      </div>
      <div class="cand-check">✓</div>`;
        item.addEventListener('click', () => selectCandidate(c.id, c.name, item));
        list.appendChild(item);
    });

    $('#confirmSection').style.display = 'none';
    $('#candidatesContainer').style.display = '';
    $('#proceedVoteBtn .btn-text').textContent = 'Select a Candidate';
    $('#proceedVoteBtn').disabled = true;
    updateModalSteps(1);

    const modal = $('#votingModal');
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
}

function selectCandidate(candidateId, candidateName, itemEl) {
    selectedCandidateId = candidateId;
    $$('.candidate-item').forEach(el => el.classList.remove('selected'));
    itemEl.classList.add('selected');
    $('#proceedVoteBtn').disabled = false;
    $('#proceedVoteBtn .btn-text').textContent = 'Continue ';
    $('#selectedCandidateName').textContent = candidateName;
}

function closeVotingModal() {
    $('#votingModal').classList.remove('open');
    document.body.style.overflow = '';
    selectedCandidateId = null;
    currentElectionId = null;
    isConfirmStep = false;
}

async function handleVoteSubmit() {
    if (!selectedCandidateId) return;

    if (!isConfirmStep) {
        // Move to confirm step
        isConfirmStep = true;
        $('#candidatesContainer').style.display = 'none';
        $('#confirmSection').style.display = '';
        $('#proceedVoteBtn .btn-text').textContent = '🗳️ Submit Vote';
        updateModalSteps(2);
        return;
    }

    // Submit vote
    showLoading('Encrypting & recording your vote…');
    await sleep(1600);

    const election = ELECTIONS_DATA.find(e => e.id === currentElectionId);
    const candidate = election.candidates.find(c => c.id === selectedCandidateId);
    candidate.votes++;
    election.totalVotes++;

    const hash = generateHash();
    state.votedElections[currentElectionId] = {
        candidateId: selectedCandidateId,
        hash,
        timestamp: new Date().toISOString(),
    };

    updateModalSteps(3);
    saveState();
    hideLoading();
    // We stay on the modal briefly to show step 3 before closing
    await sleep(1000);
    closeVotingModal();

    // Re-render affected sections
    renderElections();
    renderResults();
    renderHistory();
    renderProfile();
}

/* ── SIDEBAR NAVIGATION ──────────────────────────────────── */
function initNavigation() {
    $$('.nav-link').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const section = link.dataset.section;
            navigateTo(section);
            closeSidebar();
        });
    });
}

function navigateTo(section) {
    state.activeSection = section;
    $$('.nav-link').forEach(l => l.classList.remove('active'));
    $(`.nav-link[data-section="${section}"]`).classList.add('active');
    $$('.dash-section').forEach(s => s.classList.remove('active'));
    $(`#section-${section}`).classList.add('active');

    const titles = { elections: 'Active Elections', results: 'Election Results', history: 'My Voting History', profile: 'My Profile' };
    $('#topbarTitle').textContent = titles[section] || '';

    // Animate result bars when navigating to results
    if (section === 'results') {
        setTimeout(() => {
            $$('.result-bar').forEach(bar => { bar.style.width = bar.dataset.width + '%'; });
        }, 100);
    }
}

/* ── HAMBURGER / MOBILE SIDEBAR ──────────────────────────── */
function initMobileSidebar() {
    // Create backdrop
    const backdrop = document.createElement('div');
    backdrop.className = 'sidebar-backdrop';
    backdrop.id = 'sidebarBackdrop';
    document.body.appendChild(backdrop);

    $('#hamburger').addEventListener('click', () => {
        $('#sidebar').classList.toggle('open');
        backdrop.classList.toggle('show');
    });
    backdrop.addEventListener('click', closeSidebar);
}

function closeSidebar() {
    $('#sidebar').classList.remove('open');
    $('#sidebarBackdrop').classList.remove('show');
}

/* ── INIT ALL ────────────────────────────────────────────── */
function updateModalSteps(step) {
    for (let i = 1; i <= 3; i++) {
        const el = $(`#mstep${i}`);
        if (!el) continue;
        el.classList.remove('mstep-active', 'mstep-completed');
        if (i < step) el.classList.add('mstep-completed');
        if (i === step) el.classList.add('mstep-active');
    }
}

function init() {
    initParticles();
    animateCounters();
    generateCaptcha();
    initAuthTabs();
    initPasswordToggles();
    initLogin();
    initRegister();
    initNavigation();
    initMobileSidebar();

    // Logout
    $('#logoutBtn').addEventListener('click', () => {
        if (confirm('Are you sure you want to log out?')) logout();
    });

    // Captcha refresh button
    $('#refreshCaptcha').addEventListener('click', (e) => {
        e.preventDefault();
        const btn = $('#refreshCaptcha');
        btn.classList.add('spinning');
        generateCaptcha();
        $('#captchaAnswer').value = '';
        setTimeout(() => btn.classList.remove('spinning'), 600);
    });

    // Modal controls
    $('#modalClose').addEventListener('click', closeVotingModal);
    $('#cancelVoteBtn').addEventListener('click', closeVotingModal);
    $('#proceedVoteBtn').addEventListener('click', handleVoteSubmit);

    // Close modal on backdrop click
    $('#votingModal').addEventListener('click', (e) => {
        if (e.target === $('#votingModal')) closeVotingModal();
    });

    // Keyboard accessibility
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if ($('#votingModal').classList.contains('open')) closeVotingModal();
            if ($('#sidebar').classList.contains('open')) closeSidebar();
        }
    });

    // Stagger election cards animation
    const style = document.createElement('style');
    style.textContent = `.election-card:nth-child(1){animation-delay:0s}
    .election-card:nth-child(2){animation-delay:.1s}
    .election-card:nth-child(3){animation-delay:.2s}
    .election-card:nth-child(4){animation-delay:.3s}`;
    document.head.appendChild(style);
}

// Boot
document.addEventListener('DOMContentLoaded', init);