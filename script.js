const API_KEY = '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';

// 가중치 설정 (기본값: 공성전 25%, 길드전 35%, 총력전 25%, 강림 원정대 15%)
// 기존 시트를 회차 구조로 마이그레이션
function migrateToRoundStructure(sheet) {
    // 이미 rounds가 있으면 마이그레이션 완료
    if(sheet.rounds) return sheet;
    
    const initialRound = {
        id: 1,
        name: '1회차',
        date: new Date().toISOString().split('T')[0],
        note: ''
    };
    
    if(sheet.type === 'siege') {
        sheet.rounds = [initialRound];
        sheet.currentRound = 1;
        const oldData = sheet.data || [];
        sheet.data = oldData.map(member => ({
            name: member.name,
            history: {
                1: { scores: member.scores || [0,0,0,0,0,0,0] }
            }
        }));
    } else if(sheet.type === 'guildwar') {
        sheet.rounds = [initialRound];
        sheet.currentRound = 1;
        const oldData = sheet.data || [];
        sheet.data = oldData.map(member => ({
            name: member.name,
            history: {
                1: { 
                    outer: member.outer || 0, 
                    inner: member.inner || 0, 
                    main: member.main || 0 
                }
            }
        }));
    } else if(sheet.type === 'totalwar') {
        sheet.rounds = [initialRound];
        sheet.currentRound = 1;
        const oldData = sheet.data || [];
        sheet.data = oldData.map(member => ({
            name: member.name,
            history: {
                1: { rank: member.rank || 100 }
            }
        }));
    } else if(sheet.type === 'expedition') {
        sheet.rounds = [initialRound];
        sheet.currentRound = 1;
        const oldData = sheet.data || [];
        sheet.data = oldData.map(member => ({
            name: member.name,
            history: {
                1: { total: member.total || 0 }
            }
        }));
    } else if(sheet.type === 'general') {
        // 일반 시트도 회차 지원
        sheet.rounds = [initialRound];
        sheet.currentRound = 1;
        const oldData = sheet.data || [];
        sheet.data = oldData.map(row => ({
            history: {
                1: { values: row.values || [] }
            }
        }));
    }
    
    return sheet;
}

// 모든 시트 마이그레이션 실행
function migrateAllSheets() {
    let migrated = false;
    allSheets = allSheets.map(sheet => {
        if(!sheet.rounds && (sheet.type === 'siege' || sheet.type === 'guildwar' || sheet.type === 'totalwar' || sheet.type === 'expedition' || sheet.type === 'general')) {
            migrated = true;
            return migrateToRoundStructure(sheet);
        }
        return sheet;
    });
    
    if(migrated) {
        console.log('[Migration] 시트를 회차 구조로 마이그레이션했습니다.');
        save();
    }
}

window.scoreWeights = JSON.parse(localStorage.getItem('score_weights')) || {
    siege: 25,
    guildwar: 35,
    totalwar: 25,
    expedition: 15
};

// 총력전 커트라인 (기본값: 상위 10%)
window.totalwarCutoff = parseFloat(localStorage.getItem('totalwar_cutoff')) || 10;

// 멀티 길드 관리 (window 객체에도 할당하여 supabase-auth.js에서 접근 가능)
// 초기값은 빈 상태로 시작 - 로그인 시 Supabase에서 불러옴
window.guilds = [
    { id: 'guild-1', name: '기본 길드', createdAt: new Date().toISOString() }
];
window.currentGuildId = 'guild-1';

// 현재 길드 데이터
window.guildData = {};

// 현재 길드의 시트와 멤버 (로그인 후 Supabase에서 불러옴)
window.allSheets = [];
window.guildMembers = [];

window.currentSheetId = null;
window.aiRequestCount = 0;
const storedSheetLayout = localStorage.getItem('sheet_layout');
window.sheetLayout = storedSheetLayout === 'free' || storedSheetLayout === 'list' ? storedSheetLayout : 'list';
const storedFreeLayout = JSON.parse(localStorage.getItem('sheet_free_layout') || '{}');
window.sheetFreeLayout = {
    scale: typeof storedFreeLayout.scale === 'number' ? storedFreeLayout.scale : 1,
    offsetX: typeof storedFreeLayout.offsetX === 'number' ? storedFreeLayout.offsetX : 0,
    offsetY: typeof storedFreeLayout.offsetY === 'number' ? storedFreeLayout.offsetY : 0
};
let analyticsChart = null;
let dmChannel = null;
let dmTargetUser = null;
let dmSearchTimer = null;
let dmConversationsChannel = null;
let dmRequestChannel = null;
let pendingDmRequest = null;
let dmSystemReady = false;
let dmPollingTimer = null;
const DM_SHARE_PREFIX = 'SHEET_SHARE:';

// 편의를 위한 지역 별칭
let guilds = window.guilds;
let currentGuildId = window.currentGuildId;
let guildData = window.guildData;
let allSheets = window.allSheets;
let guildMembers = window.guildMembers;
let currentSheetId = window.currentSheetId;
let aiRequestCount = window.aiRequestCount;
let sheetLayout = window.sheetLayout;

// Supabase에서 데이터를 불러올 때 지역 변수 동기화
window.syncFromWindow = function() {
    console.log('[Script] syncFromWindow 호출됨 - window 객체에서 지역 변수로 동기화');
    guilds = window.guilds;
    currentGuildId = window.currentGuildId;
    guildData = window.guildData;
    allSheets = window.allSheets;
    guildMembers = window.guildMembers;
    currentSheetId = window.currentSheetId;
    aiRequestCount = window.aiRequestCount;
    
    console.log('[Script] 동기화 완료:', {
        guilds: guilds.length,
        sheets: allSheets.length,
        members: guildMembers.length
    });
};

// 수동 저장 함수 (버튼 애니메이션 + 메시지)
async function manualSave() {
    const btn = document.getElementById('manual-save-btn');
    
    if (!window.currentUser) {
        showSaveMessage('로그인이 필요합니다', 'error');
        return;
    }
    
    // 버튼 비활성화 및 로딩 상태
    btn.disabled = true;
    btn.innerHTML = '<i class="ri-loader-4-line animate-spin"></i> 저장 중...';
    
    try {
        // save() 함수 호출 (LocalStorage)
        save();
        
        // Supabase 저장 대기
        console.log('[Manual Save] Supabase 저장 대기 중...');
        const saveResult = await window.saveUserData();
        
        if (saveResult === false) {
            // Supabase 저장 실패
            showSaveMessage('클라우드 저장 실패 (브라우저에는 저장됨)', 'error');
            btn.innerHTML = '<i class="ri-alert-line"></i> 부분 저장';
            btn.classList.remove('bg-green-600', 'hover:bg-green-700');
            btn.classList.add('bg-orange-500');
            
            setTimeout(() => {
                btn.innerHTML = '<i class="ri-cloud-line"></i> 저장';
                btn.classList.remove('bg-orange-500');
                btn.classList.add('bg-green-600', 'hover:bg-green-700');
                btn.disabled = false;
            }, 2000);
            return;
        }
        
        // 성공 메시지
        showSaveMessage('클라우드에 저장되었습니다!', 'success');
        
        // 버튼 성공 상태
        btn.innerHTML = '<i class="ri-check-line"></i> 완료';
        btn.classList.remove('bg-green-600', 'hover:bg-green-700');
        btn.classList.add('bg-blue-600');
        
        // 1초 후 원래 상태로 복귀
        setTimeout(() => {
            btn.innerHTML = '<i class="ri-cloud-line"></i> 저장';
            btn.classList.remove('bg-blue-600');
            btn.classList.add('bg-green-600', 'hover:bg-green-700');
            btn.disabled = false;
        }, 1000);
        
    } catch (error) {
        console.error('[Manual Save] 저장 오류:', error);
        showSaveMessage('저장 실패: ' + error.message, 'error');
        
        // 버튼 원래 상태로
        btn.innerHTML = '<i class="ri-cloud-line"></i> 저장';
        btn.disabled = false;
    }
}

// 저장 메시지 표시 함수
function showSaveMessage(message, type = 'success') {
    const messageDiv = document.createElement('div');
    messageDiv.className = `fixed top-8 right-8 z-[10000] px-6 py-4 rounded-2xl font-bold shadow-2xl transform transition-all duration-300 ${
        type === 'success' 
            ? 'bg-green-500 text-white' 
            : 'bg-red-500 text-white'
    }`;
    messageDiv.style.transform = 'translateY(-20px)';
    messageDiv.style.opacity = '0';
    
    messageDiv.innerHTML = `
        <div class="flex items-center gap-3">
            <i class="ri-${type === 'success' ? 'check-line' : 'error-warning-line'} text-2xl"></i>
            <span>${message}</span>
        </div>
    `;
    
    document.body.appendChild(messageDiv);
    
    // 애니메이션 시작
    setTimeout(() => {
        messageDiv.style.transform = 'translateY(0)';
        messageDiv.style.opacity = '1';
    }, 10);
    
    // 2초 후 사라짐
    setTimeout(() => {
        messageDiv.style.transform = 'translateY(-20px)';
        messageDiv.style.opacity = '0';
        
        setTimeout(() => {
            document.body.removeChild(messageDiv);
        }, 300);
    }, 2000);
}

function save() {
    console.log('[Save] save() 함수 호출됨');
    
    // 지역 변수를 window 객체에 동기화
    window.guilds = guilds;
    window.currentGuildId = currentGuildId;
    window.guildData = guildData;
    window.allSheets = allSheets;
    window.guildMembers = guildMembers;
    window.aiRequestCount = aiRequestCount;
    
    console.log('[Save] 현재 데이터:', {
        guilds: guilds.length,
        sheets: allSheets.length,
        members: guildMembers.length
    });
    
    // 현재 길드 데이터 저장
    guildData[currentGuildId] = {
        sheets: allSheets,
        members: guildMembers
    };
    window.guildData[currentGuildId] = guildData[currentGuildId];
    
    localStorage.setItem('guild_data_v2', JSON.stringify(guildData));
    localStorage.setItem('guilds_v2', JSON.stringify(guilds));
    localStorage.setItem('current_guild_id', currentGuildId);
    localStorage.setItem('ai_request_count', aiRequestCount);
    
    console.log('[Save] LocalStorage 저장 완료');
    
    // Supabase 저장 (로그인되어 있으면)
    if (typeof window.saveUserData === 'function') {
        console.log('[Save] Supabase 저장 시작');
        window.saveUserData();
    } else {
        console.warn('[Save] window.saveUserData 함수가 없습니다 (로그인 안 됨)');
    }
    
    updateDashboard();
    renderSheets();
    renderGuildSelector();
}

function updateDashboard() {
    renderRankingDashboard();
}

function getScoreContributionColumnConfig(sheet, columnName) {
    if(!sheet.scoreContribution) sheet.scoreContribution = { columns: {} };
    if(!sheet.scoreContribution.columns) sheet.scoreContribution.columns = {};
    if(!sheet.scoreContribution.columns[columnName]) {
        sheet.scoreContribution.columns[columnName] = {
            enabled: false,
            mode: 'high_positive',
            weight: 1
        };
    }
    return sheet.scoreContribution.columns[columnName];
}

function calculateCustomScoreContributions() {
    const contributions = {};
    guildMembers.forEach(name => {
        contributions[name] = 0;
    });
    
    const targetSheets = allSheets.filter(sheet => sheet.type === 'general' && sheet.useGuildMembers);
    targetSheets.forEach(sheet => {
        if(!sheet.scoreContribution || !sheet.scoreContribution.columns) return;
        const currentRound = sheet.currentRound || 1;
        
        const rowMap = new Map();
        sheet.data.forEach(row => {
            const values = getGeneralRowValues(sheet, row, currentRound);
            if(!values || values.length === 0) return;
            const memberName = String(values[0] || '').trim();
            if(!memberName) return;
            rowMap.set(memberName, values);
        });
        if(rowMap.size === 0) return;
        
        sheet.columns.forEach((colName, colIdx) => {
            if(sheet.columnTypes[colIdx] !== 'number') return;
            const config = sheet.scoreContribution.columns[colName];
            if(!config || !config.enabled) return;
            const weight = Number(config.weight);
            if(!weight) return;
            
            let min = Infinity;
            let max = -Infinity;
            rowMap.forEach(values => {
                const val = Number(values[colIdx]);
                if(Number.isNaN(val)) return;
                if(val < min) min = val;
                if(val > max) max = val;
            });
            if(min === Infinity || max === -Infinity) return;
            
            const range = max - min;
            const useHalf = range === 0;
            
            rowMap.forEach((values, memberName) => {
                const val = Number(values[colIdx]);
                if(Number.isNaN(val)) return;
                const normalized = useHalf ? 0.5 : (val - min) / range;
                let scoreDelta = 0;
                switch(config.mode) {
                    case 'high_negative':
                        scoreDelta = -weight * normalized;
                        break;
                    case 'low_positive':
                        scoreDelta = weight * (1 - normalized);
                        break;
                    case 'low_negative':
                        scoreDelta = -weight * (1 - normalized);
                        break;
                    case 'high_positive':
                    default:
                        scoreDelta = weight * normalized;
                        break;
                }
                contributions[memberName] = (contributions[memberName] || 0) + scoreDelta;
            });
        });
    });
    
    return contributions;
}

function renderRankingDashboard() {
    const container = document.getElementById('dashboard-ranking');
    if(!container) return;
    
    // 가중치 가져오기
    const weights = window.scoreWeights;
    const customContributions = calculateCustomScoreContributions();
    
    // 각 멤버의 종합 점수 계산
    const memberScores = guildMembers.map(memberName => {
        let siegeScore = 0;
        let guildwarScore = 0;
        let totalwarRank = 100;
        let expeditionTotal = 0;
        let expeditionAvg = 0;
        
        // 공성전 점수 (현재 회차)
        const siegeSheet = allSheets.find(s => s.type === 'siege');
        if(siegeSheet) {
            const member = siegeSheet.data.find(m => m.name === memberName);
            if(member) {
                if(siegeSheet.rounds) {
                    // 회차 구조
                    const currentRound = siegeSheet.currentRound || 1;
                    const roundData = member.history?.[currentRound] || { scores: [0,0,0,0,0,0,0] };
                    const scores = roundData.scores || [0,0,0,0,0,0,0];
                    siegeScore = scores.reduce((a,b) => a+b, 0) / 7;
                } else {
                    // 기존 구조
                    siegeScore = member.scores.reduce((a,b) => a+b, 0) / 7;
                }
            }
        }
        
        // 길드전 점수 (현재 회차)
        const guildwarSheet = allSheets.find(s => s.type === 'guildwar');
        if(guildwarSheet) {
            const member = guildwarSheet.data.find(m => m.name === memberName);
            if(member) {
                const weights = guildwarSheet.weights || { outer: 20, inner: 35, main: 50 };
                const dashboardMode = guildwarSheet.dashboardMetric || 'score';
                const matchesPerRound = getGuildwarMatchesPerRound();
                if(guildwarSheet.rounds) {
                    // 회차 구조
                    const currentRound = guildwarSheet.currentRound || 1;
                    const roundData = member.history?.[currentRound] || { outer: 0, inner: 0, main: 0 };
                    if(dashboardMode === 'winrate') {
                        const wins = (roundData.outer || 0) + (roundData.inner || 0) + (roundData.main || 0);
                        const total = Math.max(1, matchesPerRound);
                        guildwarScore = Math.min(100, Math.round((wins / total) * 100));
                    } else {
                        guildwarScore = roundData.outer * weights.outer + roundData.inner * weights.inner + roundData.main * weights.main;
                    }
                } else {
                    // 기존 구조
                    if(dashboardMode === 'winrate') {
                        const wins = (member.outer || 0) + (member.inner || 0) + (member.main || 0);
                        const total = Math.max(1, matchesPerRound);
                        guildwarScore = Math.min(100, Math.round((wins / total) * 100));
                    } else {
                        guildwarScore = member.outer * weights.outer + member.inner * weights.inner + member.main * weights.main;
                    }
                }
            }
        }
        
        // 총력전 순위 (현재 회차)
        const totalwarSheet = allSheets.find(s => s.type === 'totalwar');
        if(totalwarSheet) {
            const member = totalwarSheet.data.find(m => m.name === memberName);
            if(member) {
                if(totalwarSheet.rounds) {
                    // 회차 구조
                    const currentRound = totalwarSheet.currentRound || 1;
                    const roundData = member.history?.[currentRound] || { rank: 100 };
                    totalwarRank = roundData.rank;
                } else {
                    // 기존 구조
                    totalwarRank = member.rank;
                }
            }
        }
        
        // 강림 원정대 총점/평균 (현재 회차)
        const expeditionSheet = allSheets.find(s => s.type === 'expedition');
        if(expeditionSheet) {
            const member = expeditionSheet.data.find(m => m.name === memberName);
            if(member) {
                if(expeditionSheet.rounds) {
                    const currentRound = expeditionSheet.currentRound || 1;
                    const roundData = member.history?.[currentRound] || { total: 0 };
                    expeditionTotal = Number(roundData.total) || 0;
                } else {
                    expeditionTotal = Number(member.total) || 0;
                }
                const divisor = expeditionSheet.divisor || 3;
                expeditionAvg = divisor > 0 ? expeditionTotal / divisor : 0;
            }
        }
        
        // 가중치 적용한 종합 점수 계산
        // 공성전: 정규화 (0-100) * 가중치
        // 길드전: 정규화 (0-100) * 가중치  
        // 총력전: (100 - rank) * 가중치 (낮을수록 좋음)
        const normalizedSiege = (siegeScore / 100) * weights.siege;
        const guildwarSheetForMode = allSheets.find(s => s.type === 'guildwar');
        const guildwarMode = guildwarSheetForMode?.dashboardMetric || 'score';
        const normalizedGuildwar = guildwarMode === 'winrate'
            ? (guildwarScore / 100) * weights.guildwar
            : (guildwarScore / 1000) * weights.guildwar; // 길드전 최대 약 1000점
        const normalizedTotalwar = (100 - totalwarRank) * (weights.totalwar / 100);
        const normalizedExpedition = (expeditionAvg / 100) * (weights.expedition || 0);
        
        const customScore = customContributions[memberName] || 0;
        const totalScore = normalizedSiege + normalizedGuildwar + normalizedTotalwar + normalizedExpedition + customScore;
        
        return {
            name: memberName,
            siege: Math.round(siegeScore),
            guildwar: guildwarScore,
            totalwar: totalwarRank,
            expedition: Math.round(expeditionAvg),
            score: parseFloat(totalScore.toFixed(2))
        };
    });
    
    const sorted = memberScores.sort((a,b) => b.score - a.score);
    
    const escapeHtml = (value) => String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    
    container.innerHTML = `
        <div class="apple-card overflow-hidden">
            <table class="w-full">
                <thead class="bg-gray-50">
                    <tr>
                        <th class="px-8 py-5 text-left text-xs font-bold text-gray-400">순위</th>
                        <th class="px-8 py-5 text-left text-xs font-bold text-gray-400">길드원</th>
                        <th class="px-8 py-5 text-left text-xs font-bold text-gray-400">공성전</th>
                        <th class="px-8 py-5 text-left text-xs font-bold text-gray-400">길드전</th>
                        <th class="px-8 py-5 text-left text-xs font-bold text-gray-400">총력전 %</th>
                        <th class="px-8 py-5 text-left text-xs font-bold text-gray-400">강림 평균</th>
                        <th class="px-8 py-5 text-left text-xs font-bold text-gray-400">종합점수</th>
                    </tr>
                </thead>
                <tbody>
                    ${sorted.length > 0 ? sorted.map((member, idx) => {
                        const safeName = escapeHtml(member.name);
                        return `
                        <tr class="border-t border-gray-100 hover:bg-gray-50">
                            <td class="px-8 py-4 font-bold text-gray-400">${idx + 1}</td>
                            <td class="px-8 py-4">
                                <div class="flex items-center justify-between">
                                    <button data-action="analysis" data-member-name="${safeName}" class="font-bold text-blue-600 hover:text-blue-700 hover:underline">
                                        ${safeName}
                                    </button>
                                    <div class="flex items-center gap-2">
                                        <button data-action="rename" data-member-name="${safeName}" class="text-gray-500 hover:text-gray-700" title="이름 변경">
                                            <i class="ri-edit-line text-sm"></i>
                                        </button>
                                        <button data-action="delete" data-member-name="${safeName}" class="text-red-500 hover:text-red-600" title="삭제">
                                            <i class="ri-delete-bin-line text-sm"></i>
                                        </button>
                                    </div>
                                </div>
                            </td>
                            <td class="px-8 py-4 font-semibold text-purple-600">${member.siege.toLocaleString()}</td>
                            <td class="px-8 py-4 font-semibold text-red-600">${member.guildwar.toLocaleString()}</td>
                            <td class="px-8 py-4 font-semibold text-amber-600">${member.totalwar}%</td>
                            <td class="px-8 py-4 font-semibold text-rose-600">${member.expedition.toLocaleString()}</td>
                            <td class="px-8 py-4 font-black text-blue-600 text-lg">${member.score}</td>
                        </tr>
                    `}).join('') : `
                        <tr>
                            <td colspan="7" class="px-8 py-16 text-center text-gray-400">
                                <div class="mb-4">
                                    <i class="ri-team-line text-5xl text-gray-300"></i>
                                </div>
                                <p class="text-lg font-bold mb-2">길드원을 추가해주세요</p>
                                <p class="text-sm">아래 입력창에 이름을 입력하고 추가 버튼을 클릭하세요</p>
                            </td>
                        </tr>
                    `}
                </tbody>
            </table>
        </div>
    `;
    
    container.onclick = (event) => {
        const button = event.target.closest('button[data-action]');
        if(!button || !container.contains(button)) return;
        const action = button.dataset.action;
        const memberName = button.dataset.memberName;
        if(!memberName) return;
        
        if(action === 'analysis') {
            showMemberAnalysis(memberName);
        } else if(action === 'rename') {
            promptRenameMember(memberName);
        } else if(action === 'delete') {
            deleteMember(memberName);
        }
    };
}

function switchTab(tabName, element) {
    document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
    document.getElementById(`tab-${tabName}`).classList.add('active');
    document.querySelectorAll('.nav-item, .mobile-nav-item').forEach(n => n.classList.remove('active'));
    document.querySelectorAll(`[data-tab="${tabName}"]`).forEach(n => n.classList.add('active'));
    if(element) element.classList.add('active');
    if(document.body.classList.contains('mobile-mode')) toggleMobileDrawer(false);
    
    if(tabName === 'data') renderAnalytics();
    if(tabName === 'settings') loadWeightSettings();
    if(tabName === 'collaboration' && typeof updateRoomUI === 'function') {
        updateRoomUI();
    }
}

function updateMobileModeButtons() {
    const enabled = document.body.classList.contains('mobile-mode');
    const label = enabled ? '데스크탑 UI' : '모바일 UI';
    const icon = enabled ? 'ri-computer-line' : 'ri-smartphone-line';
    document.querySelectorAll('[data-mobile-toggle]').forEach((btn) => {
        btn.innerHTML = `<i class="${icon}"></i> ${label}`;
    });
}

function toggleMobileMode(force) {
    const body = document.body;
    const enable = typeof force === 'boolean' ? force : !body.classList.contains('mobile-mode');
    body.classList.toggle('mobile-mode', enable);
    localStorage.setItem('mobile_mode_enabled', enable ? '1' : '0');
    if(!enable) toggleMobileDrawer(false);
    updateMobileModeButtons();
}

function initMobileMode() {
    const saved = localStorage.getItem('mobile_mode_enabled');
    const autoEnable = saved === null && window.matchMedia('(max-width: 768px)').matches;
    if(saved === '1' || autoEnable) {
        document.body.classList.add('mobile-mode');
    }
    updateMobileModeButtons();
}

function toggleMobileDrawer(force) {
    if(!document.body.classList.contains('mobile-mode')) return;
    const sidebar = document.querySelector('.sidebar');
    const backdrop = document.getElementById('mobile-drawer-backdrop');
    if(!sidebar || !backdrop) return;
    const open = typeof force === 'boolean' ? force : !sidebar.classList.contains('mobile-drawer-open');
    sidebar.classList.toggle('mobile-drawer-open', open);
    backdrop.classList.toggle('active', open);
}

// 길드 관리 함수들
function renderGuildSelector() {
    const container = document.getElementById('guild-selector');
    if(!container) return;
    
    const currentGuild = guilds.find(g => g.id === currentGuildId);
    
    container.innerHTML = `
        <div class="flex items-center gap-2 mb-4">
            <select id="guild-select" onchange="switchGuild(this.value)" class="flex-1 !bg-white">
                ${guilds.map(g => `
                    <option value="${g.id}" ${g.id === currentGuildId ? 'selected' : ''}>
                        ${g.name}
                    </option>
                `).join('')}
            </select>
            <button onclick="renameCurrentGuild()" class="bg-gray-100 text-gray-600 px-3 py-2 rounded-lg font-bold hover:bg-gray-200" title="길드 이름 변경">
                <i class="ri-edit-line"></i>
            </button>
            <button onclick="showAddGuildDialog()" class="bg-blue-600 text-white px-4 py-2 rounded-lg font-bold">
                <i class="ri-add-line"></i>
            </button>
        </div>
        ${guilds.length > 1 ? `
            <button onclick="deleteCurrentGuild()" class="w-full text-red-500 text-xs hover:text-red-600">
                현재 길드 삭제
            </button>
        ` : ''}
    `;
}

function switchGuild(guildId) {
    // 현재 길드 데이터 저장
    guildData[currentGuildId] = {
        sheets: allSheets,
        members: guildMembers
    };
    
    // 새 길드로 전환
    currentGuildId = guildId;
    allSheets = guildData[guildId]?.sheets || [];
    guildMembers = guildData[guildId]?.members || [];
    
    save();
    addChatMessage(`✅ "${guilds.find(g => g.id === guildId).name}" 길드로 전환했습니다.`, 'ai');
}

function showAddGuildDialog() {
    const name = prompt('새 길드 이름을 입력하세요:');
    if(!name) return;
    
    const newGuildId = `guild-${Date.now()}`;
    guilds.push({
        id: newGuildId,
        name: name,
        createdAt: new Date().toISOString()
    });
    
    guildData[newGuildId] = {
        sheets: [],
        members: []
    };
    
    currentGuildId = newGuildId;
    allSheets = [];
    guildMembers = [];
    
    save();
    addChatMessage(`✅ "${name}" 길드를 생성했습니다!`, 'ai');
}

function renameCurrentGuild() {
    const currentGuild = guilds.find(g => g.id === currentGuildId);
    if(!currentGuild) return;
    
    const newNameInput = prompt('새 길드 이름을 입력하세요:', currentGuild.name);
    if(newNameInput === null) return;
    const newName = newNameInput.trim();
    if(!newName) {
        alert('길드 이름을 입력해주세요.');
        return;
    }
    const oldName = currentGuild.name;
    if(oldName === newName) return;
    
    currentGuild.name = newName;
    
    // 시트의 길드 이름도 함께 갱신 (기존 길드명과 동일한 경우만)
    allSheets.forEach(sheet => {
        if(typeof sheet.guildName === 'string' && (sheet.guildName === '' || sheet.guildName === oldName)) {
            sheet.guildName = newName;
        }
    });
    
    save();
    addChatMessage(`✅ 길드 이름을 "${oldName}" → "${newName}"로 변경했습니다.`, 'ai');
}

function deleteCurrentGuild() {
    if(guilds.length === 1) {
        alert('마지막 길드는 삭제할 수 없습니다.');
        return;
    }
    
    const currentGuild = guilds.find(g => g.id === currentGuildId);
    if(!confirm(`"${currentGuild.name}" 길드를 삭제하시겠습니까?\n모든 시트와 길드원 데이터가 삭제됩니다.`)) return;
    
    // 길드 삭제
    guilds = guilds.filter(g => g.id !== currentGuildId);
    delete guildData[currentGuildId];
    
    // 첫 번째 길드로 전환
    currentGuildId = guilds[0].id;
    allSheets = guildData[currentGuildId]?.sheets || [];
    guildMembers = guildData[currentGuildId]?.members || [];
    
    save();
    addChatMessage(`✅ 길드를 삭제했습니다.`, 'ai');
}

function toggleChat() {
    const chatContainer = document.querySelector('.chat-container');
    const chatToggle = document.querySelector('.chat-toggle');
    
    if(chatContainer.classList.contains('active')) {
        chatContainer.classList.remove('active');
        chatToggle.classList.remove('chat-open');
    } else {
        chatContainer.classList.add('active');
        chatToggle.classList.add('chat-open');
        if(document.getElementById('chat-messages').children.length === 0) {
            addChatMessage('안녕하세요! AI 어시스턴트입니다. 무엇을 도와드릴까요?', 'ai');
            addChatMessage('예시: "공성전 점수 관리하는 시트 만들어줘"', 'ai');
        }
    }
}

function addChatMessage(text, type) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${type}`;
    messageDiv.textContent = text;
    document.getElementById('chat-messages').appendChild(messageDiv);
    document.getElementById('chat-messages').scrollTop = document.getElementById('chat-messages').scrollHeight;
}

function addMember() {
    const input = document.getElementById('new-member-name');
    const name = input.value.trim();
    if(!name) return;
    
    if(guildMembers.includes(name)) {
        alert('이미 존재하는 길드원입니다.');
        return;
    }
    
    addMemberByName(name);
    input.value = '';
    
    save();
    addChatMessage(`✅ "${name}" 길드원을 추가했습니다!`, 'ai');
}

function toggleDirectChat() {
    const popup = document.getElementById('dm-popup');
    if(!popup) return;
    const isHidden = popup.classList.contains('hidden');
    if(isHidden) {
        popup.classList.remove('hidden');
        requestAnimationFrame(() => popup.classList.add('active'));
        loadDirectConversations();
        initDirectMessageSearch();
        startDmPolling();
    } else {
        popup.classList.remove('active');
        stopDmPolling();
        setTimeout(() => popup.classList.add('hidden'), 200);
    }
}

function initDirectMessagingSystem() {
    if(dmSystemReady) return;
    if(window.currentUser && window.supabaseClient) {
        subscribeDirectConversations();
        subscribeDirectRequests();
        dmSystemReady = true;
    }
}

function startDmPolling() {
    if(dmPollingTimer) return;
    dmPollingTimer = setInterval(() => {
        if(dmTargetUser) loadDirectMessages();
        loadDirectConversations();
    }, 4000);
}

function stopDmPolling() {
    if(dmPollingTimer) {
        clearInterval(dmPollingTimer);
        dmPollingTimer = null;
    }
}

function initDirectMessageSearch() {
    const input = document.getElementById('dm-target-username');
    if(!input) return;
    input.addEventListener('input', () => {
        clearTimeout(dmSearchTimer);
        const query = input.value.trim();
        if(query.length < 2) {
            renderDmSearchResults([]);
            return;
        }
        dmSearchTimer = setTimeout(() => searchUsers(query), 200);
    });
}

async function searchUsers(query) {
    if(!window.supabaseClient) return;
    const { data, error } = await window.supabaseClient
        .from('custom_users')
        .select('id, username, nickname')
        .or(`username.ilike.%${query}%,nickname.ilike.%${query}%`)
        .limit(8);
    
    if(error) {
        console.error('[DM] search error', error);
        return;
    }
    renderDmSearchResults(data || []);
}

function renderDmSearchResults(users) {
    const container = document.getElementById('dm-search-results');
    if(!container) return;
    if(!users || users.length === 0) {
        container.classList.add('hidden');
        container.innerHTML = '';
        return;
    }
    
    container.classList.remove('hidden');
    container.innerHTML = users.map(user => `
        <button class="w-full text-left px-3 py-2 rounded-lg hover:bg-gray-50 flex items-center justify-between"
                onclick="openDirectChatByUsername('${user.username}')">
            <span class="font-semibold text-gray-700">${user.nickname}</span>
            <span class="text-xs text-gray-400">@${user.username}</span>
        </button>
    `).join('');
}

function getHiddenDmUsers() {
    if(!window.currentUser) return [];
    try {
        const raw = localStorage.getItem(`dm_hidden_users_${window.currentUser.id}`);
        return raw ? JSON.parse(raw) : [];
    } catch {
        return [];
    }
}

function saveHiddenDmUsers(list) {
    if(!window.currentUser) return;
    localStorage.setItem(`dm_hidden_users_${window.currentUser.id}`, JSON.stringify(list));
}

function openDirectChatByUsername(username) {
    const input = document.getElementById('dm-target-username');
    if(input) input.value = username;
    renderDmSearchResults([]);
    openDirectChat();
}

async function openDirectChat() {
    const input = document.getElementById('dm-target-username');
    const statusEl = document.getElementById('dm-status');
    if(!input || !statusEl) return;
    
    const username = input.value.trim();
    if(!username) {
        alert('상대방 아이디를 입력해주세요.');
        return;
    }
    if(!window.currentUser || !window.supabaseClient) {
        alert('로그인 후 사용 가능합니다.');
        return;
    }
    if(username === window.currentUser.username) {
        alert('자기 자신과는 채팅할 수 없습니다.');
        return;
    }
    
    const { data, error } = await window.supabaseClient
        .from('custom_users')
        .select('id, username, nickname')
        .eq('username', username)
        .single();
    
    if(error || !data) {
        alert('해당 아이디를 찾을 수 없습니다.');
        return;
    }
    
    dmTargetUser = data;
    statusEl.textContent = `대화 상대: ${data.nickname} (${data.username})`;
    await sendDirectChatRequest();
    await loadDirectMessages();
    subscribeDirectMessages();
}

async function loadDirectMessages() {
    const container = document.getElementById('dm-messages');
    if(!container) return;
    if(!dmTargetUser || !window.currentUser || !window.supabaseClient) return;
    
    const me = window.currentUser.id;
    const other = dmTargetUser.id;
    
    const { data, error } = await window.supabaseClient
        .from('direct_messages')
        .select('*')
        .or(`and(sender_id.eq.${me},receiver_id.eq.${other}),and(sender_id.eq.${other},receiver_id.eq.${me})`)
        .order('created_at', { ascending: true })
        .limit(100);
    
    if(error) {
        console.error('[DM] load error', error);
        container.innerHTML = '<div class="text-sm text-gray-500">메시지를 불러오지 못했습니다.</div>';
        return;
    }
    
    container.innerHTML = data.map(renderDirectMessage).join('');
    container.scrollTop = container.scrollHeight;
    await markDirectMessagesRead();
}

function renderDirectMessage(message) {
    const isMe = window.currentUser && message.sender_id === window.currentUser.id;
    const name = isMe ? '나' : (dmTargetUser?.nickname || message.sender_username || '상대');
    const time = new Date(message.created_at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
    const readState = isMe ? (message.read_at ? '읽음' : '전송됨') : '';
    if(message.content && message.content.startsWith(DM_SHARE_PREFIX)) {
        const payload = parseSharePayload(message.content);
        if(payload) {
            return `
                <div class="mb-2 ${isMe ? 'text-right' : 'text-left'}">
                    <div class="text-xs text-gray-400 mb-1">${name} · ${time}${readState ? ` · ${readState}` : ''}</div>
                    <div class="dm-share-card ${isMe ? 'bg-emerald-50' : ''}">
                        <div class="text-sm font-bold text-gray-800">${payload.name}</div>
                        <div class="text-xs text-gray-500">시트 공유</div>
                        <button onclick="importSharedSheet('${payload.code}')" class="px-3 py-2 rounded-lg bg-emerald-600 text-white font-bold">
                            시트 공유받기
                        </button>
                    </div>
                </div>
            `;
        }
    }
    return `
        <div class="mb-2 ${isMe ? 'text-right' : 'text-left'}">
            <div class="text-xs text-gray-400 mb-1">${name} · ${time}${readState ? ` · ${readState}` : ''}</div>
            <div class="inline-block px-3 py-2 rounded-xl ${isMe ? 'bg-blue-600 text-white' : 'bg-white text-gray-800 border'}">
                ${message.content}
            </div>
        </div>
    `;
}

function subscribeDirectMessages() {
    if(!window.supabaseClient || !dmTargetUser || !window.currentUser) return;
    
    if(dmChannel) {
        window.supabaseClient.removeChannel(dmChannel);
        dmChannel = null;
    }
    
    dmChannel = window.supabaseClient.channel(`dm:${window.currentUser.id}:${dmTargetUser.id}`);
    dmChannel.on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'direct_messages' },
        payload => {
            const msg = payload.new;
            const me = window.currentUser.id;
            const other = dmTargetUser.id;
            const isRelevant = (msg.sender_id === me && msg.receiver_id === other) ||
                               (msg.sender_id === other && msg.receiver_id === me);
            if(!isRelevant) return;
            
            const container = document.getElementById('dm-messages');
            if(!container) return;
            container.insertAdjacentHTML('beforeend', renderDirectMessage(msg));
            container.scrollTop = container.scrollHeight;
            if(msg.receiver_id === window.currentUser.id) {
                markDirectMessagesRead();
            }
        }
    ).subscribe();
}

async function sendDirectMessage() {
    const input = document.getElementById('dm-input');
    if(!input) return;
    const content = input.value.trim();
    if(!content) return;
    if(!dmTargetUser) {
        alert('먼저 상대방 아이디로 연결해주세요.');
        return;
    }
    if(!window.currentUser || !window.supabaseClient) {
        alert('로그인 후 사용 가능합니다.');
        return;
    }
    
    const payload = {
        sender_id: window.currentUser.id,
        receiver_id: dmTargetUser.id,
        sender_username: window.currentUser.username,
        receiver_username: dmTargetUser.username,
        content: content
    };
    
    const { error } = await window.supabaseClient
        .from('direct_messages')
        .insert(payload);
    
    if(error) {
        console.error('[DM] send error', error);
        alert('메시지 전송에 실패했습니다.');
        return;
    }
    
    input.value = '';
}

function showSheetShareDialog() {
    if(!dmTargetUser) {
        alert('먼저 상대방과 연결해주세요.');
        return;
    }
    if(!allSheets || allSheets.length === 0) {
        alert('공유할 시트가 없습니다.');
        return;
    }
    
    const modal = document.createElement('div');
    modal.className = 'dm-modal';
    modal.innerHTML = `
        <div class="dm-modal-card">
            <div class="flex items-center justify-between mb-4">
                <div class="text-sm font-bold text-gray-800">시트 공유</div>
                <button class="text-gray-400 hover:text-gray-600" onclick="this.closest('.dm-modal').remove()">
                    <i class="ri-close-line text-xl"></i>
                </button>
            </div>
            <label class="text-xs text-gray-500 mb-2 block">공유할 시트 선택</label>
            <select id="dm-share-sheet-select" class="w-full !bg-white mb-4">
                ${allSheets.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}
            </select>
            <div class="flex gap-2">
                <button class="flex-1 py-2 rounded-lg bg-gray-100 font-bold text-sm" onclick="this.closest('.dm-modal').remove()">취소</button>
                <button class="flex-1 py-2 rounded-lg bg-emerald-600 text-white font-bold text-sm" onclick="sendSheetShare()">채팅으로 공유</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

function buildPresetCodeForSheet(sheetId) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return null;
    
    const presetData = {
        version: '1.0',
        name: sheet.name,
        type: sheet.type,
        guildName: sheet.guildName || '',
        createdAt: new Date().toISOString()
    };
    
    if(sheet.type === 'siege') {
        presetData.cutoff = sheet.cutoff || 0;
    } else if(sheet.type === 'expedition') {
        presetData.cutoff = sheet.cutoff || 0;
        presetData.divisor = sheet.divisor || 3;
    } else if(sheet.type === 'guildwar') {
        presetData.weights = sheet.weights || { outer: 20, inner: 35, main: 50 };
    } else if(sheet.type === 'general') {
        presetData.columns = sheet.columns;
        presetData.columnTypes = sheet.columnTypes;
        presetData.buttonOptions = sheet.buttonOptions || {};
        presetData.useGuildMembers = sheet.useGuildMembers || false;
        presetData.scoreContribution = sheet.scoreContribution || { columns: {} };
        presetData.calculation = sheet.calculation || { type: 'none' };
    }
    
    const jsonString = JSON.stringify(presetData);
    const base64Code = btoa(unescape(encodeURIComponent(jsonString)));
    return base64Code.match(/.{1,4}/g).join('-');
}

async function sendSheetShare() {
    const select = document.getElementById('dm-share-sheet-select');
    if(!select) return;
    const sheetId = select.value;
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    
    const code = buildPresetCodeForSheet(sheetId);
    if(!code) {
        alert('시트 공유 코드를 만들 수 없습니다.');
        return;
    }
    const payload = JSON.stringify({ name: sheet.name, code });
    const content = `${DM_SHARE_PREFIX}${payload}`;
    if(content.length > 950) {
        alert('시트 공유 코드가 너무 길어요. 프리셋 코드로 공유해주세요.');
        return;
    }
    
    const { error } = await window.supabaseClient
        .from('direct_messages')
        .insert({
            sender_id: window.currentUser.id,
            receiver_id: dmTargetUser.id,
            sender_username: window.currentUser.username,
            receiver_username: dmTargetUser.username,
            content
        });
    
    if(error) {
        console.error('[DM] share send error', error);
        alert('시트 공유 전송에 실패했습니다.');
        return;
    }
    
    const modal = document.querySelector('.dm-modal');
    if(modal) modal.remove();
}

function parseSharePayload(content) {
    try {
        const json = content.replace(DM_SHARE_PREFIX, '');
        const payload = JSON.parse(json);
        if(payload && payload.code) return payload;
    } catch(error) {
        return null;
    }
    return null;
}

function importSharedSheet(code) {
    if(typeof importSheetFromPreset !== 'function') {
        alert('시트 가져오기 기능을 불러올 수 없습니다.');
        return;
    }
    if(importSheetFromPreset(code)) {
        showSaveMessage('시트를 가져왔습니다!', 'success');
    }
}

async function sendDirectChatRequest() {
    if(!window.supabaseClient || !window.currentUser || !dmTargetUser) return;
    const { error } = await window.supabaseClient
        .from('direct_chat_requests')
        .insert({
            requester_id: window.currentUser.id,
            requester_username: window.currentUser.username,
            target_id: dmTargetUser.id,
            target_username: dmTargetUser.username,
            status: 'pending'
        });
    if(error) {
        console.warn('[DM] request insert error', error.message);
    }
}

async function markDirectMessagesRead() {
    if(!window.supabaseClient || !dmTargetUser || !window.currentUser) return;
    const me = window.currentUser.id;
    const other = dmTargetUser.id;
    
    await window.supabaseClient
        .from('direct_messages')
        .update({ read_at: new Date().toISOString() })
        .eq('receiver_id', me)
        .eq('sender_id', other)
        .is('read_at', null);
}

async function loadDirectConversations() {
    const container = document.getElementById('dm-conversations');
    if(!container) return;
    if(!window.currentUser || !window.supabaseClient) return;
    
    const me = window.currentUser.id;
    const { data, error } = await window.supabaseClient
        .from('direct_messages')
        .select('*')
        .or(`sender_id.eq.${me},receiver_id.eq.${me}`)
        .order('created_at', { ascending: false })
        .limit(200);
    
    if(error) {
        console.error('[DM] conversation error', error);
        container.textContent = '대화를 불러오지 못했습니다';
        return;
    }
    
    const latestByUser = new Map();
    (data || []).forEach(msg => {
        const otherId = msg.sender_id === me ? msg.receiver_id : msg.sender_id;
        if(!latestByUser.has(otherId)) {
            latestByUser.set(otherId, msg);
        }
    });
    
    const rows = Array.from(latestByUser.values());
    const hiddenUsers = getHiddenDmUsers();
    const filteredRows = rows.filter(msg => {
        const otherUsername = msg.sender_id === me ? msg.receiver_username : msg.sender_username;
        return !hiddenUsers.includes(otherUsername);
    });
    if(filteredRows.length === 0) {
        container.textContent = '최근 대화가 없습니다';
        return;
    }
    
    const usernames = Array.from(new Set(filteredRows.map(msg => msg.sender_id === me ? msg.receiver_username : msg.sender_username)));
    let nicknameMap = {};
    if(usernames.length > 0) {
        const { data: users } = await window.supabaseClient
            .from('custom_users')
            .select('username, nickname')
            .in('username', usernames);
        nicknameMap = (users || []).reduce((acc, user) => {
            acc[user.username] = user.nickname;
            return acc;
        }, {});
    }
    
    container.innerHTML = filteredRows.map(msg => {
        const isMe = msg.sender_id === me;
        const otherUsername = isMe ? msg.receiver_username : msg.sender_username;
        const nickname = nicknameMap[otherUsername];
        const preview = msg.content.length > 30 ? msg.content.slice(0, 30) + '…' : msg.content;
        return `
            <div class="dm-conversation-item px-3 py-2 rounded-lg bg-white border hover:bg-gray-50">
                <button class="flex-1 text-left" onclick="openDirectChatByUsername('${otherUsername}')">
                    <div class="dm-conversation-meta">
                        <span class="font-semibold text-gray-700">${nickname ? `${nickname} (@${otherUsername})` : `@${otherUsername}`}</span>
                        <span class="text-xs text-gray-500">${preview}</span>
                    </div>
                </button>
                <div class="flex flex-col items-end gap-1">
                    <span class="text-xs text-gray-400">${new Date(msg.created_at).toLocaleDateString('ko-KR')}</span>
                    <button class="dm-conversation-delete" onclick="hideDirectConversation('${otherUsername}')">삭제</button>
                </div>
            </div>
        `;
    }).join('');
}

function hideDirectConversation(username) {
    const hidden = getHiddenDmUsers();
    if(!hidden.includes(username)) {
        hidden.push(username);
        saveHiddenDmUsers(hidden);
    }
    loadDirectConversations();
}

function subscribeDirectConversations() {
    if(!window.supabaseClient || !window.currentUser) return;
    if(dmConversationsChannel) {
        window.supabaseClient.removeChannel(dmConversationsChannel);
        dmConversationsChannel = null;
    }
    dmConversationsChannel = window.supabaseClient
        .channel(`dm-list:${window.currentUser.id}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'direct_messages' }, payload => {
            const msg = payload.new;
            if(msg.sender_id === window.currentUser.id || msg.receiver_id === window.currentUser.id) {
                loadDirectConversations();
            }
        })
        .subscribe();
}

function subscribeDirectRequests() {
    if(!window.supabaseClient || !window.currentUser) return;
    if(dmRequestChannel) {
        window.supabaseClient.removeChannel(dmRequestChannel);
        dmRequestChannel = null;
    }
    dmRequestChannel = window.supabaseClient
        .channel(`dm-requests:${window.currentUser.id}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'direct_chat_requests' }, payload => {
            const req = payload.new;
            if(req.target_id !== window.currentUser.id || req.status !== 'pending') return;
            pendingDmRequest = req;
            showDmRequestModal(req);
        })
        .subscribe();
}

function showDmRequestModal(req) {
    const modal = document.getElementById('dm-request-modal');
    const text = document.getElementById('dm-request-text');
    if(!modal || !text) return;
    fetchNicknameByUsername(req.requester_username).then(nickname => {
        text.textContent = nickname ? `${nickname} (@${req.requester_username})님이 채팅을 요청했습니다.` : `${req.requester_username}님이 채팅을 요청했습니다.`;
    });
    modal.classList.remove('hidden');
}

async function fetchNicknameByUsername(username) {
    if(!window.supabaseClient) return null;
    const { data } = await window.supabaseClient
        .from('custom_users')
        .select('nickname')
        .eq('username', username)
        .single();
    return data?.nickname || null;
}

async function respondToDmRequest(accepted) {
    if(!pendingDmRequest || !window.supabaseClient) return;
    const modal = document.getElementById('dm-request-modal');
    if(modal) modal.classList.add('hidden');
    
    const status = accepted ? 'accepted' : 'declined';
    await window.supabaseClient
        .from('direct_chat_requests')
        .update({ status })
        .eq('id', pendingDmRequest.id);
    
    if(accepted) {
        const { data } = await window.supabaseClient
            .from('custom_users')
            .select('id, username, nickname')
            .eq('id', pendingDmRequest.requester_id)
            .single();
        if(data) {
            dmTargetUser = data;
            const statusEl = document.getElementById('dm-status');
            if(statusEl) statusEl.textContent = `대화 상대: ${data.nickname} (${data.username})`;
            toggleDirectChat();
            await loadDirectMessages();
            subscribeDirectMessages();
        }
    }
    
    pendingDmRequest = null;
}

function addMemberByName(name) {
    if(!name) return false;
    if(guildMembers.includes(name)) return false;
    
    guildMembers.push(name);
    
    // 모든 시트에 자동으로 멤버 추가
    allSheets.forEach(sheet => {
        if(sheet.type === 'siege') {
            if(sheet.rounds) {
                // 회차 구조
                const history = {};
                sheet.rounds.forEach(round => {
                    history[round.id] = { scores: [0,0,0,0,0,0,0] };
                });
                sheet.data.push({ name: name, history: history });
            } else {
                // 기존 구조
                sheet.data.push({ name: name, scores: [0,0,0,0,0,0,0] });
            }
        } else if(sheet.type === 'guildwar') {
            if(sheet.rounds) {
                // 회차 구조
                const history = {};
                sheet.rounds.forEach(round => {
                    history[round.id] = { outer: 0, inner: 0, main: 0 };
                });
                sheet.data.push({ name: name, history: history });
            } else {
                // 기존 구조
                sheet.data.push({ name: name, outer: 0, inner: 0, main: 0 });
            }
        } else if(sheet.type === 'totalwar') {
            if(sheet.rounds) {
                // 회차 구조
                const history = {};
                sheet.rounds.forEach(round => {
                    history[round.id] = { rank: 100 };
                });
                sheet.data.push({ name: name, history: history });
            } else {
                // 기존 구조
                sheet.data.push({ name: name, rank: 100 });
            }
        } else if(sheet.type === 'expedition') {
            if(sheet.rounds) {
                const history = {};
                sheet.rounds.forEach(round => {
                    history[round.id] = { total: 0 };
                });
                sheet.data.push({ name: name, history: history });
            } else {
                sheet.data.push({ name: name, total: 0 });
            }
        } else if(sheet.type === 'ranking') {
            sheet.data.push({ name: name, siege: 0, guildwar: 0, totalwar: 0, score: 0 });
        } else if(sheet.type === 'general' && sheet.useGuildMembers) {
            // general 타입이면서 길드원 연동 시트인 경우
            const defaultValues = sheet.columnTypes.map((type, idx) => {
                if(idx === 0) return name; // 첫 컬럼에 길드원 이름
                if(type === 'button') {
                    const colName = sheet.columns[idx];
                    const options = sheet.buttonOptions?.[colName] || ['옵션1', '옵션2'];
                    return options[0];
                } else if(type === 'checkbox') {
                    return 'false';
                } else if(type === 'number') {
                    return 0;
                } else {
                    return '';
                }
            });
            if(sheet.rounds) {
                const history = {};
                sheet.rounds.forEach(round => {
                    history[round.id] = { values: [...defaultValues] };
                });
                sheet.data.push({ history: history });
            } else {
                sheet.data.push({ values: defaultValues });
            }
        }
    });
    
    return true;
}

function deleteMember(memberName) {
    if(!confirm(`"${memberName}" 길드원을 삭제하시겠습니까? 모든 시트에서 제거됩니다.`)) return;
    
    guildMembers = guildMembers.filter(m => m !== memberName);
    
    // 모든 시트에서 제거
    allSheets.forEach(sheet => {
        if(sheet.type === 'general' && sheet.useGuildMembers) {
            // general 타입이면서 길드원 연동 시트는 첫 컬럼 값으로 비교
            const targetRound = sheet.currentRound || sheet.rounds?.[0]?.id || 1;
            sheet.data = sheet.data.filter(row => {
                const values = sheet.rounds ? ensureGeneralRowValuesForRound(row, targetRound) : (row.values || []);
                return values[0] !== memberName;
            });
        } else {
            // 기존 시트는 name 필드로 비교
            sheet.data = sheet.data.filter(m => m.name !== memberName);
        }
    });
    
    save();
    addChatMessage(`✅ "${memberName}" 길드원을 삭제했습니다.`, 'ai');
}

function promptRenameMember(oldName) {
    const newName = prompt(`"${oldName}" 길드원 이름을 무엇으로 변경할까요?`, oldName);
    if(newName === null) return;
    renameMember(oldName, newName);
}

function renameMember(oldName, newNameInput) {
    const newName = newNameInput.trim();
    if(!newName) {
        alert('새 이름을 입력해주세요.');
        return;
    }
    if(oldName === newName) return;
    if(guildMembers.includes(newName)) {
        alert('이미 존재하는 길드원입니다.');
        return;
    }
    
    const memberIdx = guildMembers.indexOf(oldName);
    if(memberIdx === -1) {
        alert('길드원을 찾을 수 없습니다.');
        return;
    }
    
    guildMembers[memberIdx] = newName;
    
    // 모든 시트에서 이름 변경
    allSheets.forEach(sheet => {
        if(sheet.type === 'general' && sheet.useGuildMembers) {
            sheet.data.forEach(row => {
                if(sheet.rounds) {
                    sheet.rounds.forEach(round => {
                        const values = ensureGeneralRowValuesForRound(row, round.id);
                        if(values[0] === oldName) {
                            values[0] = newName;
                        }
                    });
                    return;
                }
                if(row.values && row.values[0] === oldName) {
                    row.values[0] = newName;
                }
            });
        } else {
            sheet.data.forEach(member => {
                if(member.name === oldName) {
                    member.name = newName;
                }
            });
        }
    });
    
    save();
    addChatMessage(`✅ "${oldName}" → "${newName}" 이름을 변경했습니다.`, 'ai');
}

// 모든 길드원 삭제
function deleteAllMembers() {
    if(guildMembers.length === 0) {
        alert('삭제할 길드원이 없습니다.');
        return;
    }
    
    const memberCount = guildMembers.length;
    const confirmMessage = `정말로 모든 길드원 ${memberCount}명을 삭제하시겠습니까?\n\n모든 시트의 데이터가 삭제되며, 이 작업은 되돌릴 수 없습니다.`;
    
    if(!confirm(confirmMessage)) return;
    
    // 한 번 더 확인
    if(!confirm('⚠️ 마지막 확인: 정말 삭제하시겠습니까?')) return;
    
    // 길드원 목록 초기화
    guildMembers = [];
    
    // 모든 시트의 데이터 초기화
    allSheets.forEach(sheet => {
        if(sheet.type === 'siege' || sheet.type === 'guildwar' || 
           sheet.type === 'totalwar' || sheet.type === 'expedition' || sheet.type === 'ranking') {
            sheet.data = [];
        } else if(sheet.type === 'general' && sheet.useGuildMembers) {
            sheet.data = [];
        }
    });
    
    save();
    
    showSaveMessage(`${memberCount}명의 길드원을 모두 삭제했습니다`, 'success');
    addChatMessage(`✅ 모든 길드원 ${memberCount}명을 삭제했습니다.`, 'ai');
}

async function sendAIMessage() {
    const input = document.getElementById('chat-input');
    const message = input.value.trim();
    if(!message) return;
    
    addChatMessage(message, 'user');
    input.value = '';
    
    const lowerMsg = message.toLowerCase();
    
    if(lowerMsg.includes('삭제') || lowerMsg.includes('지워')) {
        handleDeleteCommand(message);
        return;
    }
    
    if(lowerMsg.includes('이름 바꿔') || lowerMsg.includes('이름 변경')) {
        handleRenameCommand(message);
        return;
    }

    if(lowerMsg.includes('강림') || lowerMsg.includes('원정대') || lowerMsg.includes('파괴신')) {
        const config = {
            type: 'expedition',
            sheetName: '강림 원정대 파괴신',
            description: '총점을 입력하면 1판 평균(총점 ÷ 3)이 자동 계산되고 커트라인 미달자는 표시됩니다'
        };
        createAdvancedSheet(config);
        addChatMessage(`✅ "${config.sheetName}" 시트를 생성했습니다!`, 'ai');
        addChatMessage(config.description, 'ai');
        aiRequestCount++;
        save();
        return;
    }
    
    if(lowerMsg.includes('분석') || lowerMsg.includes('통계') || lowerMsg.includes('차트')) {
        handleAnalysisCommand(message);
        return;
    }
    
    addChatMessage('🤖 AI가 생각 중입니다...', 'ai');
    
    try {
        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${API_KEY}`
            },
            body: JSON.stringify({
                model: 'llama-3.3-70b-versatile',
                messages: [{
                    role: 'system',
                    content: `당신은 게임 길드 관리 시스템 전문가입니다.

사용자의 요청을 분석하여 적절한 시트를 만들어주세요.

시트 타입별 설명:
1. "siege" (공성전): 
   - 키워드: 공성, 공성전, siege
   - 7일(월~일) 일일 점수 입력
   - 자동 평균 계산, 커트라인 설정 가능

2. "guildwar" (길드전):
   - 키워드: 길드전, 길전, guildwar, 외성, 내성, 본성
   - 외성/내성/본성 점수 입력
   - 자동 총점 계산 (외성*20 + 내성*35 + 본성*50)

3. "totalwar" (총력전):
   - 키워드: 총력전, 총력, totalwar, 퍼센트, 상위
   - 상위 % 입력
   - 자동 평균 % 계산

4. "expedition" (강림 원정대):
   - 키워드: 강림, 원정대, 파괴신, 강림 원정대
   - 총점 입력
   - 1판 평균 자동 계산 (총점 ÷ 3), 커트라인 미달 표시

5. "ranking" (종합 랭킹):
   - 키워드: 랭킹, 순위, 종합, 전체, ranking
   - 공성전/길드전/총력전 종합 점수
   - 자동 순위 정렬

6. "general" (일반):
   - 위 키워드에 해당하지 않는 경우
   - 사용자가 요청한 컬럼 구조로 생성

응답 형식 (JSON만):
{
  "type": "siege|guildwar|guildwar_winrate|totalwar|expedition|ranking|general",
  "sheetName": "시트 이름",
  "description": "무엇을 하는 시트인지 설명",
  "columns": ["컬럼1", "컬럼2"] (general 타입일 때만),
  "columnTypes": ["text", "number", "button", "checkbox"] (general 타입일 때만),
  "buttonOptions": {"컬럼명": ["옵션1", "옵션2"]} (button 타입 컬럼일 때만),
  "useGuildMembers": true|false (general 타입일 때만, 길드원 목록을 행으로 사용할지 여부),
  "calculationType": "average|sum|max|min|none" (general 타입일 때만)
}

컬럼 타입 설명:
- "text": 텍스트 입력
- "number": 숫자 입력
- "button": 토글 버튼 (예: 보유/미보유, 참석/불참)
- "checkbox": 체크박스 (예: 완료 여부)

useGuildMembers 사용 기준:
- true: "길드원별", "멤버별", "출석", "보유 현황" 등 길드원 단위 관리
- false: "매출", "비용", "일반 데이터" 등 자유 입력

예시:
- "공성전 관리 시트" → {"type": "siege", "sheetName": "공성전 관리", "description": "7일간 공성전 점수를 입력하고 평균을 계산합니다"}
- "길드전 점수 기록" → {"type": "guildwar", "sheetName": "길드전 점수", "description": "외성, 내성, 본성 점수를 입력하고 총점을 계산합니다"}
- "총력전 상위 퍼센트" → {"type": "totalwar", "sheetName": "총력전 기록", "description": "총력전 상위 %를 입력합니다"}
- "강림 원정대 파괴신" → {"type": "expedition", "sheetName": "강림 원정대 파괴신", "description": "총점을 입력하면 1판 평균(총점 ÷ 3)이 자동 계산되고 커트라인 미달자는 표시됩니다"}
- "매출과 비용 계산" → {"type": "general", "sheetName": "매출 관리", "columns": ["항목", "매출", "비용"], "columnTypes": ["text", "number", "number"], "useGuildMembers": false, "calculationType": "sum", "description": "매출과 비용을 입력하고 합계를 계산합니다"}
- "길드원별 캐릭터 보유 현황" → {"type": "general", "sheetName": "캐릭터 보유", "columns": ["길드원", "캐릭터1", "캐릭터2"], "columnTypes": ["text", "button", "button"], "buttonOptions": {"캐릭터1": ["보유", "미보유"], "캐릭터2": ["보유", "미보유"]}, "useGuildMembers": true, "calculationType": "none", "description": "길드원별 캐릭터 보유 여부를 관리합니다"}
- "길드원 출석 체크" → {"type": "general", "sheetName": "출석 체크", "columns": ["이름", "출석"], "columnTypes": ["text", "checkbox"], "useGuildMembers": true, "calculationType": "none", "description": "길드원 출석 체크"}`
                }, {
                    role: 'user',
                    content: message
                }],
                temperature: 0.3,
                max_tokens: 800
            })
        });
        
        const data = await response.json();
        
        if(!response.ok) {
            document.getElementById('chat-messages').lastChild.remove();
            addChatMessage(`❌ API 오류: ${data.error?.message}`, 'ai');
            return;
        }
        
        const aiResponse = data.choices[0].message.content;
        console.log('AI 응답:', aiResponse);
        
        const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
        
        if(jsonMatch) {
            const config = JSON.parse(jsonMatch[0]);
            console.log('파싱된 설정:', config);
            createAdvancedSheet(config);
            document.getElementById('chat-messages').lastChild.remove();
            addChatMessage(`✅ "${config.sheetName}" 시트를 생성했습니다!`, 'ai');
            addChatMessage(config.description, 'ai');
            aiRequestCount++;
            save();
        } else {
            document.getElementById('chat-messages').lastChild.remove();
            addChatMessage('❌ AI 응답을 이해할 수 없습니다. 다시 시도해주세요.', 'ai');
            console.error('JSON 찾을 수 없음:', aiResponse);
        }
        
    } catch(error) {
        document.getElementById('chat-messages').lastChild.remove();
        addChatMessage(`❌ 오류: ${error.message}`, 'ai');
        console.error('에러:', error);
    }
}

function createNewSheet() {
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[2000]';
    modal.innerHTML = `
        <div class="apple-card p-8 max-w-lg w-full mx-4" onclick="event.stopPropagation()">
            <div class="flex justify-between items-center mb-6">
                <h2 class="text-2xl font-bold">새 시트 만들기</h2>
                <button onclick="this.closest('.fixed').remove()" class="text-gray-400 hover:text-black">
                    <i class="ri-close-line text-2xl"></i>
                </button>
            </div>
            <div class="space-y-4">
                <div>
                    <label class="block text-sm font-bold mb-2">시트 타입</label>
                    <select id="new-sheet-type" class="w-full !bg-gray-50">
                        <option value="siege">공성전</option>
                        <option value="guildwar">길드전</option>
                        <option value="guildwar_winrate">길드전 승률</option>
                        <option value="guildwar_winrate">길드전 승률</option>
                        <option value="totalwar">총력전</option>
                        <option value="expedition">강림 원정대</option>
                        <option value="ranking">종합 랭킹</option>
                        <option value="general" selected>일반</option>
                    </select>
                </div>
                <div>
                    <label class="block text-sm font-bold mb-2">시트 이름</label>
                    <input type="text" id="new-sheet-name" placeholder="예: 출석 체크" class="w-full !bg-gray-50">
                </div>
                <div id="new-sheet-general-options" class="space-y-2">
                    <label class="inline-flex items-center gap-2 text-sm font-semibold text-gray-600">
                        <input type="checkbox" id="new-sheet-use-members" class="accent-blue-600">
                        길드원 연동 (첫 컬럼에 길드원 이름 고정)
                    </label>
                </div>
            </div>
            <div class="mt-6 flex gap-2">
                <button onclick="this.closest('.fixed').remove()" class="flex-1 py-3 bg-gray-200 rounded-xl font-bold">
                    취소
                </button>
                <button id="new-sheet-confirm" class="flex-1 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700">
                    생성
                </button>
            </div>
        </div>
    `;
    
    modal.addEventListener('click', () => modal.remove());
    document.body.appendChild(modal);
    
    const typeSelect = modal.querySelector('#new-sheet-type');
    const nameInput = modal.querySelector('#new-sheet-name');
    const generalOptions = modal.querySelector('#new-sheet-general-options');
    const useMembersInput = modal.querySelector('#new-sheet-use-members');
    
    const typeLabels = {
        siege: '공성전',
        guildwar: '길드전',
        guildwar_winrate: '길드전 승률',
        totalwar: '총력전',
        expedition: '강림 원정대',
        ranking: '종합 랭킹',
        general: '일반'
    };
    
    const updateOptions = () => {
        const isGeneral = typeSelect.value === 'general';
        generalOptions.style.display = isGeneral ? 'block' : 'none';
    };
    updateOptions();
    typeSelect.addEventListener('change', updateOptions);
    
    modal.querySelector('#new-sheet-confirm').addEventListener('click', () => {
        const type = typeSelect.value;
        const name = nameInput.value.trim() || `${typeLabels[type]} 시트`;
        const config = {
            type: type,
            sheetName: name,
            description: ''
        };
        
        if(type === 'general') {
            config.columns = ['항목', '값'];
            config.columnTypes = ['text', 'number'];
            config.useGuildMembers = !!useMembersInput.checked;
            config.calculationType = 'none';
        }
        
        createAdvancedSheet(config);
        modal.remove();
    });
}

function createAdvancedSheet(config) {
    const sheetId = `sheet-${Date.now()}`;
    let newSheet;
    
    console.log('시트 생성 중...', config);
    
    const currentGuild = guilds.find(g => g.id === currentGuildId);
    
    // 회차 초기 설정
    const initialRound = {
        id: 1,
        name: '1회차',
        date: new Date().toISOString().split('T')[0],
        note: ''
    };
    
    switch(config.type) {
        case 'siege':
            newSheet = {
                id: sheetId,
                name: config.sheetName,
                type: 'siege',
                guildName: currentGuild.name,
                rounds: [initialRound],
                currentRound: 1,
                data: guildMembers.map(name => ({ 
                    name: name, 
                    history: {
                        1: { scores: [0,0,0,0,0,0,0] }
                    }
                })),
                cutoff: 0,
                createdAt: new Date().toISOString()
            };
            break;
            
        case 'guildwar':
            newSheet = {
                id: sheetId,
                name: config.sheetName,
                type: 'guildwar',
                guildName: currentGuild.name,
                rounds: [initialRound],
                currentRound: 1,
                data: guildMembers.map(name => ({ 
                    name: name, 
                    history: {
                        1: { outer: 0, inner: 0, main: 0 }
                    }
                })),
                createdAt: new Date().toISOString()
            };
            break;
            
        case 'guildwar_winrate':
            newSheet = {
                id: sheetId,
                name: config.sheetName,
                type: 'guildwar_winrate',
                guildName: currentGuild.name,
                matchesPerRound: 5,
                createdAt: new Date().toISOString()
            };
            break;
            
        case 'totalwar':
            newSheet = {
                id: sheetId,
                name: config.sheetName,
                type: 'totalwar',
                guildName: currentGuild.name,
                rounds: [initialRound],
                currentRound: 1,
                data: guildMembers.map(name => ({ 
                    name: name, 
                    history: {
                        1: { rank: 100 }
                    }
                })),
                createdAt: new Date().toISOString()
            };
            break;
            
        case 'expedition':
            newSheet = {
                id: sheetId,
                name: config.sheetName,
                type: 'expedition',
                guildName: currentGuild.name,
                rounds: [initialRound],
                currentRound: 1,
                divisor: 3,
                cutoff: 0,
                data: guildMembers.map(name => ({
                    name: name,
                    history: {
                        1: { total: 0 }
                    }
                })),
                createdAt: new Date().toISOString()
            };
            break;
            
        case 'ranking':
            newSheet = {
                id: sheetId,
                name: config.sheetName,
                type: 'ranking',
                guildName: currentGuild.name,
                data: guildMembers.map(name => ({ name: name, siege: 0, guildwar: 0, totalwar: 0, score: 0 })),
                createdAt: new Date().toISOString()
            };
            break;
            
        case 'general':
            const useMembers = config.useGuildMembers === true;
            const initialData = useMembers ? guildMembers.map(memberName => {
                const defaultValues = (config.columnTypes || ['text']).map((type, idx) => {
                    if(idx === 0) return memberName;
                    if(type === 'button') {
                        const colName = config.columns[idx];
                        const options = config.buttonOptions?.[colName] || ['옵션1', '옵션2'];
                        return options[0];
                    } else if(type === 'checkbox') {
                        return 'false';
                    } else if(type === 'number') {
                        return 0;
                    } else {
                        return '';
                    }
                });
                return { 
                    history: {
                        1: { values: defaultValues }
                    }
                };
            }) : [];
            
            newSheet = {
                id: sheetId,
                name: config.sheetName,
                type: 'general',
                guildName: currentGuild.name,
                columns: config.columns || ['항목', '값'],
                columnTypes: config.columnTypes || (config.columns || ['항목', '값']).map((_, idx) => idx === 0 ? 'text' : 'number'),
                buttonOptions: config.buttonOptions || {},
                useGuildMembers: useMembers,
                scoreContribution: config.scoreContribution || { columns: {} },
                calculation: { 
                    type: config.calculationType || 'none',
                    targetColumns: config.columns ? config.columns.slice(1).map((_, idx) => idx + 1) : [1],
                    resultColumn: '결과'
                },
                rounds: [{
                    id: 1,
                    name: '1회차',
                    date: new Date().toISOString().split('T')[0],
                    note: ''
                }],
                currentRound: 1,
                data: initialData,
                createdAt: new Date().toISOString()
            };
            break;
            
        default:
            console.warn('알 수 없는 타입:', config.type);
            newSheet = {
                id: sheetId,
                name: config.sheetName,
                type: 'general',
                guildName: currentGuild.name,
                columns: ['항목', '값'],
                columnTypes: ['text', 'number'],
                calculation: { type: 'none' },
                data: [],
                createdAt: new Date().toISOString()
            };
    }
    
    allSheets.push(newSheet);
    currentSheetId = sheetId;
    console.log('시트 생성 완료:', newSheet);
    save();
    
    const sheetsTab = document.querySelectorAll('.nav-item')[1];
    switchTab('sheets', sheetsTab);
}

let freeLayoutHandlersBound = false;
let freeLayoutDragState = null;
let freeLayoutPanState = null;
let freeLayoutDragSuppressClick = false;
let freeLayoutDragFrame = null;

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

function normalizeFreeLayoutState() {
    const state = window.sheetFreeLayout || { scale: 1, offsetX: 0, offsetY: 0 };
    state.scale = clamp(state.scale || 1, 0.3, 2);
    state.offsetX = Number.isFinite(state.offsetX) ? state.offsetX : 0;
    state.offsetY = Number.isFinite(state.offsetY) ? state.offsetY : 0;
    window.sheetFreeLayout = state;
    return state;
}

function saveFreeLayoutState() {
    const state = normalizeFreeLayoutState();
    localStorage.setItem('sheet_free_layout', JSON.stringify(state));
}

function updateSheetLayoutControls() {
    const buttons = document.querySelectorAll('[data-sheet-layout]');
    buttons.forEach(btn => {
        const active = btn.getAttribute('data-sheet-layout') === sheetLayout;
        btn.classList.toggle('sheet-layout-active', active);
    });
}

function getSheetLayoutContainer() {
    if(sheetLayout === 'free') {
        return document.getElementById('sheets-free-stage');
    }
    return document.getElementById('sheets-container');
}

function ensureSheetPosition(sheet, index) {
    if(sheet.position && Number.isFinite(sheet.position.x) && Number.isFinite(sheet.position.y)) {
        return false;
    }
    const rootStyles = getComputedStyle(document.documentElement);
    const maxWidth = parseInt(rootStyles.getPropertyValue('--sheet-max-width')) || 1200;
    const baseX = 40;
    const baseY = 40;
    const gap = 80;
    const colWidth = Math.min(maxWidth, 1200) + gap;
    const rowHeight = 520;
    const colCount = 2;
    const col = index % colCount;
    const row = Math.floor(index / colCount);
    sheet.position = {
        x: baseX + col * colWidth,
        y: baseY + row * rowHeight
    };
    return true;
}

function updateFreeLayoutTransform() {
    const stage = document.getElementById('sheets-free-stage');
    if(!stage) return;
    const state = normalizeFreeLayoutState();
    stage.style.transform = `translate(${state.offsetX}px, ${state.offsetY}px) scale(${state.scale})`;
}

function bindFreeLayoutHandlers() {
    if(freeLayoutHandlersBound) return;
    const viewport = document.getElementById('sheets-free-viewport');
    if(!viewport) return;
    freeLayoutHandlersBound = true;

    viewport.addEventListener('wheel', (event) => {
        if(sheetLayout !== 'free') return;
        event.preventDefault();
        const state = normalizeFreeLayoutState();
        const rect = viewport.getBoundingClientRect();
        const mouseX = event.clientX - rect.left;
        const mouseY = event.clientY - rect.top;
        const delta = event.deltaY > 0 ? -0.08 : 0.08;
        const nextScale = clamp(state.scale + delta, 0.3, 2);
        const worldX = (mouseX - state.offsetX) / state.scale;
        const worldY = (mouseY - state.offsetY) / state.scale;
        state.scale = nextScale;
        state.offsetX = mouseX - worldX * state.scale;
        state.offsetY = mouseY - worldY * state.scale;
        updateFreeLayoutTransform();
        saveFreeLayoutState();
    }, { passive: false });

    viewport.addEventListener('pointerdown', (event) => {
        if(sheetLayout !== 'free') return;
        if(event.button === 1) {
            event.preventDefault();
            freeLayoutPanState = {
                startX: event.clientX,
                startY: event.clientY,
                startOffsetX: normalizeFreeLayoutState().offsetX,
                startOffsetY: normalizeFreeLayoutState().offsetY
            };
            viewport.classList.add('sheet-free-panning');
            viewport.setPointerCapture(event.pointerId);
            return;
        }
        if(event.button !== 0) return;
        const target = event.target;
        if(target.closest('input, textarea, select, button, a, [contenteditable="true"]')) return;
        const card = target.closest('.sheet-card');
        if(!card || !viewport.contains(card)) return;
        const sheetId = card.dataset.sheetId;
        if(!sheetId) return;
        const state = normalizeFreeLayoutState();
        const rect = viewport.getBoundingClientRect();
        const pointerX = event.clientX - rect.left;
        const pointerY = event.clientY - rect.top;
        const worldX = (pointerX - state.offsetX) / state.scale;
        const worldY = (pointerY - state.offsetY) / state.scale;
        const sheetX = parseFloat(card.dataset.sheetX) || 0;
        const sheetY = parseFloat(card.dataset.sheetY) || 0;
        freeLayoutDragState = {
            sheetId,
            card,
            offsetX: worldX - sheetX,
            offsetY: worldY - sheetY,
            startX: sheetX,
            startY: sheetY,
            startPointerX: event.clientX,
            startPointerY: event.clientY,
            moved: false,
            pointerId: event.pointerId,
            captured: false,
            nextX: sheetX,
            nextY: sheetY
        };
        card.classList.add('sheet-dragging');
    });

    viewport.addEventListener('click', (event) => {
        if(sheetLayout !== 'free') return;
        if(!freeLayoutDragSuppressClick) return;
        event.preventDefault();
        event.stopPropagation();
        freeLayoutDragSuppressClick = false;
    }, true);

    window.addEventListener('pointermove', (event) => {
        if(sheetLayout !== 'free') return;
        const viewport = document.getElementById('sheets-free-viewport');
        if(!viewport) return;
        if(freeLayoutPanState) {
            const state = normalizeFreeLayoutState();
            state.offsetX = freeLayoutPanState.startOffsetX + (event.clientX - freeLayoutPanState.startX);
            state.offsetY = freeLayoutPanState.startOffsetY + (event.clientY - freeLayoutPanState.startY);
            updateFreeLayoutTransform();
            return;
        }
        if(!freeLayoutDragState) return;
        const state = normalizeFreeLayoutState();
        const rect = viewport.getBoundingClientRect();
        const pointerX = event.clientX - rect.left;
        const pointerY = event.clientY - rect.top;
        const worldX = (pointerX - state.offsetX) / state.scale;
        const worldY = (pointerY - state.offsetY) / state.scale;
        const nextX = worldX - freeLayoutDragState.offsetX;
        const nextY = worldY - freeLayoutDragState.offsetY;
        const movedX = Math.abs(event.clientX - freeLayoutDragState.startPointerX);
        const movedY = Math.abs(event.clientY - freeLayoutDragState.startPointerY);
        if(movedX + movedY > 3) {
            freeLayoutDragState.moved = true;
            if(!freeLayoutDragState.captured) {
                freeLayoutDragState.captured = true;
                try { viewport.setPointerCapture(freeLayoutDragState.pointerId); } catch (err) {}
            }
        }
        freeLayoutDragState.nextX = nextX;
        freeLayoutDragState.nextY = nextY;
        if(!freeLayoutDragFrame) {
            freeLayoutDragFrame = requestAnimationFrame(() => {
                freeLayoutDragFrame = null;
                if(!freeLayoutDragState) return;
                const { card, nextX, nextY } = freeLayoutDragState;
                card.style.transform = `translate3d(${nextX}px, ${nextY}px, 0)`;
                card.dataset.sheetX = nextX;
                card.dataset.sheetY = nextY;
            });
        }
    });

    window.addEventListener('pointerup', (event) => {
        if(freeLayoutPanState) {
            freeLayoutPanState = null;
            const viewport = document.getElementById('sheets-free-viewport');
            if(viewport) viewport.classList.remove('sheet-free-panning');
            saveFreeLayoutState();
            if(viewport) {
                try { viewport.releasePointerCapture(event.pointerId); } catch (err) {}
            }
            return;
        }
        if(!freeLayoutDragState) return;
        const { sheetId, card, startX, startY, moved, pointerId, captured } = freeLayoutDragState;
        const nextX = parseFloat(card.dataset.sheetX) || 0;
        const nextY = parseFloat(card.dataset.sheetY) || 0;
        card.classList.remove('sheet-dragging');
        freeLayoutDragState = null;
        const viewport = document.getElementById('sheets-free-viewport');
        if(viewport && captured) {
            try { viewport.releasePointerCapture(pointerId); } catch (err) {}
        }
        if(moved) {
            freeLayoutDragSuppressClick = true;
            setTimeout(() => {
                freeLayoutDragSuppressClick = false;
            }, 0);
        }
        if(nextX === startX && nextY === startY) return;
        const sheet = allSheets.find(s => s.id === sheetId);
        if(!sheet) return;
        sheet.position = { x: nextX, y: nextY };
        save();
    });
}

function renderSheets() {
    // 회차 구조로 마이그레이션 (최초 1회만 실행)
    migrateAllSheets();
    
    const container = getSheetLayoutContainer();
    if(!container) return;
    const listContainer = document.getElementById('sheets-container');
    const freeStage = document.getElementById('sheets-free-stage');
    if(sheetLayout === 'free') {
        if(listContainer) listContainer.innerHTML = '';
    } else if(freeStage) {
        freeStage.innerHTML = '';
    }
    
    container.innerHTML = allSheets.map(sheet => {
        switch(sheet.type) {
            case 'siege':
                return renderSiegeSheet(sheet);
            case 'guildwar':
                return renderGuildWarSheet(sheet);
            case 'totalwar':
                return renderTotalWarSheet(sheet);
            case 'expedition':
                return renderExpeditionSheet(sheet);
            case 'ranking':
                return renderRankingSheet(sheet);
            case 'guildwar_winrate':
                return renderGuildwarWinrateSheet(sheet);
            default:
                return renderGeneralSheet(sheet);
        }
    }).join('');
    
    applySheetLayout();
}

function setSheetLayout(layout) {
    sheetLayout = layout;
    window.sheetLayout = layout;
    localStorage.setItem('sheet_layout', layout);
    updateSheetLayoutControls();
    renderSheets();
}

function applySheetLayout() {
    const container = document.getElementById('sheets-container');
    const freeViewport = document.getElementById('sheets-free-viewport');
    const freeStage = document.getElementById('sheets-free-stage');
    const sheetsTab = document.getElementById('tab-sheets');
    if(container) container.className = 'space-y-4';
    if(sheetLayout === 'free') {
        if(container) container.style.display = 'none';
        if(freeViewport) freeViewport.classList.remove('hidden');
        if(sheetsTab) sheetsTab.classList.add('sheet-free-mode');
        updateFreeLayoutTransform();
        bindFreeLayoutHandlers();
        updateSheetLayoutControls();
        if(freeStage) {
            let dirty = false;
            const cards = freeStage.querySelectorAll('.sheet-card');
            cards.forEach((card, index) => {
                const sheetId = card.dataset.sheetId;
                const sheet = allSheets.find(s => s.id === sheetId);
                if(!sheet) return;
                if(ensureSheetPosition(sheet, index)) dirty = true;
                const pos = sheet.position || { x: 0, y: 0 };
        card.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`;
        card.dataset.sheetX = pos.x;
        card.dataset.sheetY = pos.y;
            });
            if(dirty) save();
        }
        return;
    }
    if(container) container.style.display = '';
    if(freeViewport) freeViewport.classList.add('hidden');
    if(sheetsTab) sheetsTab.classList.remove('sheet-free-mode');
    updateSheetLayoutControls();
}

function renderSiegeSheet(sheet) {
    // 회차 구조 확인
    if(!sheet.rounds) sheet = migrateToRoundStructure(sheet);
    
    const currentRound = sheet.currentRound || 1;
    const roundInfo = sheet.rounds.find(r => r.id === currentRound) || sheet.rounds[0];
    
    return `
        <div class="apple-card p-6 sheet-card ${sheet.collapsed ? 'sheet-collapsed' : ''}" data-sheet-id="${sheet.id}">
            <div class="sheet-header flex justify-between items-start mb-6" onclick="toggleSheetCollapse('${sheet.id}')">
                <div class="flex-1">
                    <div class="flex items-center gap-3 mb-2">
                        <i class="ri-arrow-down-s-line text-2xl text-gray-400 collapse-icon"></i>
                        <i class="ri-castle-line text-2xl text-purple-600"></i>
                        <input type="text" value="${sheet.name}" 
                               onchange="updateSheetName('${sheet.id}', this.value)"
                               onclick="event.stopPropagation()"
                               class="text-xl font-bold text-purple-600 !bg-transparent border-0 !p-0 focus:!bg-purple-50"
                               style="width: auto; min-width: 200px;">
                    </div>
                    <div class="flex items-center gap-3 mb-1">
                        <input type="text" value="${sheet.guildName || ''}" 
                               onchange="updateSheetGuildName('${sheet.id}', this.value)"
                               onclick="event.stopPropagation()"
                               placeholder="길드 이름 입력" 
                               class="text-sm font-semibold !bg-purple-50 text-purple-700 w-48">
                    </div>
                    <p class="text-xs text-gray-400">${new Date(sheet.createdAt).toLocaleDateString('ko-KR')}</p>
                </div>
                <div class="flex items-center gap-3" onclick="event.stopPropagation()">
                    <button onclick="exportSheetToPreset('${sheet.id}')" class="text-purple-500 hover:text-purple-700" title="프리셋 내보내기">
                        <i class="ri-share-line text-xl"></i>
                    </button>
                    <button onclick="showEditSheetDialog('${sheet.id}')" class="text-gray-500 hover:text-purple-600" title="시트 편집">
                        <i class="ri-edit-line text-xl"></i>
                    </button>
                    <input type="number" value="${sheet.cutoff || 0}" 
                           onchange="updateSiegeCutoff('${sheet.id}', this.value)"
                           placeholder="커트라인" 
                           class="w-32 text-center font-bold text-purple-600 !bg-purple-50">
                    <button onclick="deleteSheet('${sheet.id}')" class="delete-btn">
                        <i class="ri-delete-bin-line text-xl"></i>
                    </button>
                </div>
            </div>
            
            <!-- 회차 선택 UI -->
            <div class="mb-6 p-4 bg-purple-50 rounded-xl sheet-content">
                <div class="flex items-center gap-4 justify-between">
                    <div class="flex items-center gap-3 flex-1">
                        <i class="ri-history-line text-purple-600"></i>
                        <select onchange="changeRound('${sheet.id}', this.value)" 
                                class="!bg-white font-bold text-purple-600">
                            ${sheet.rounds.map(r => `
                                <option value="${r.id}" ${r.id === currentRound ? 'selected' : ''}>
                                    ${r.name} (${r.date})
                                </option>
                            `).join('')}
                        </select>
                        <button onclick="showRoundHistory('${sheet.id}')" 
                                class="text-purple-600 hover:text-purple-700 text-sm font-bold flex items-center gap-1">
                            <i class="ri-line-chart-line"></i> 성장 그래프
                        </button>
                    </div>
                    <div class="flex gap-2">
                        <button onclick="addNewRound('${sheet.id}')" 
                                class="bg-purple-600 text-white px-4 py-2 rounded-lg font-bold text-sm hover:bg-purple-700">
                            <i class="ri-add-line"></i> 회차 추가
                        </button>
                        ${sheet.rounds.length > 1 ? `
                        <button onclick="deleteRound('${sheet.id}', ${currentRound})" 
                                class="bg-red-500 text-white px-4 py-2 rounded-lg font-bold text-sm hover:bg-red-600">
                            <i class="ri-delete-bin-line"></i> 삭제
                        </button>
                        ` : ''}
                    </div>
                </div>
            </div>
            
            <div class="space-y-3 sheet-content">
                ${sheet.data.length > 0 ? `
                    <!-- 요일 헤더 -->
                    <div class="apple-card !bg-purple-100 p-4 flex items-center gap-4">
                        <div class="w-32 font-bold text-purple-700">길드원</div>
                        <div class="flex gap-2 flex-1">
                            ${['월','화','수','목','금','토','일'].map(day => `
                                <div class="w-24 text-center font-bold text-purple-700 text-sm">${day}</div>
                            `).join('')}
                        </div>
                        <div class="w-32 text-center font-bold text-purple-700">평균</div>
                    </div>
                ` : ''}
                ${sheet.data.length > 0 ? sheet.data.map((member, idx) => {
                    const roundData = member.history?.[currentRound] || { scores: [0,0,0,0,0,0,0] };
                    const scores = roundData.scores || [0,0,0,0,0,0,0];
                    const avg = scores.reduce((a,b) => a+b, 0) / 7;
                    
                    // 요일별 커트라인 체크
                    const underDays = [];
                    if(sheet.cutoff > 0) {
                        scores.forEach((score, day) => {
                            if(score < sheet.cutoff) {
                                underDays.push(['월','화','수','목','금','토','일'][day]);
                            }
                        });
                    }
                    const hasUnderDays = underDays.length > 0;
                    
                    return `
                        <div class="apple-card !bg-gray-50 p-4 flex items-center gap-4 ${hasUnderDays ? 'border-2 border-red-300' : ''}">
                            <div class="w-32">
                                <div class="font-bold ${hasUnderDays ? 'text-red-500' : ''}">${member.name}</div>
                                ${hasUnderDays ? `
                                    <div class="text-xs text-red-500 mt-1">${underDays.join(', ')}</div>
                                ` : ''}
                            </div>
                            <div class="flex gap-2 flex-1">
                                ${scores.map((score, day) => {
                                    const isDayUnder = sheet.cutoff > 0 && score < sheet.cutoff;
                                    return `
                                        <input type="number" value="${score}" 
                                               onchange="updateSiegeScore('${sheet.id}', ${idx}, ${day}, this.value)"
                                               class="w-24 text-center font-bold !bg-white ${isDayUnder ? 'border-2 border-red-400 !bg-red-50' : ''}"
                                               placeholder="${['월','화','수','목','금','토','일'][day]}">
                                    `;
                                }).join('')}
                            </div>
                            <div class="w-32 text-right">
                                <span class="text-lg font-black ${hasUnderDays ? 'text-red-500' : 'text-purple-600'}">${Math.round(avg).toLocaleString()}</span>
                                <div class="text-xs text-gray-400">평균</div>
                            </div>
                        </div>
                    `;
                }).join('') : '<div class="text-center py-8 text-gray-400">대시보드에서 길드원을 추가하세요</div>'}
            </div>
            
            ${sheet.data.length > 0 ? `
                <div class="mt-6 p-4 bg-purple-50 rounded-xl sheet-content">
                    <div class="flex justify-between items-center">
                        <span class="text-sm font-bold text-gray-600">길드 평균 점수 (${roundInfo.name})</span>
                        <span class="text-2xl font-black text-purple-600">${calculateSiegeAverageForRound(sheet, currentRound).toLocaleString()}</span>
                    </div>
                </div>
            ` : ''}
        </div>
    `;
}

function renderGuildWarSheet(sheet) {
    // 회차 구조 확인
    if(!sheet.rounds) sheet = migrateToRoundStructure(sheet);
    
    const currentRound = sheet.currentRound || 1;
    const roundInfo = sheet.rounds.find(r => r.id === currentRound) || sheet.rounds[0];
    
    return `
        <div class="apple-card p-6 sheet-card ${sheet.collapsed ? 'sheet-collapsed' : ''}" data-sheet-id="${sheet.id}">
            <div class="sheet-header flex justify-between items-start mb-6" onclick="toggleSheetCollapse('${sheet.id}')">
                <div class="flex-1">
                    <div class="flex items-center gap-3 mb-2">
                        <i class="ri-arrow-down-s-line text-2xl text-gray-400 collapse-icon"></i>
                        <i class="ri-sword-line text-2xl text-red-600"></i>
                        <input type="text" value="${sheet.name}" 
                               onchange="updateSheetName('${sheet.id}', this.value)"
                               onclick="event.stopPropagation()"
                               class="text-xl font-bold text-red-600 !bg-transparent border-0 !p-0 focus:!bg-red-50"
                               style="width: auto; min-width: 200px;">
                    </div>
                    <div class="flex items-center gap-3 mb-1">
                        <input type="text" value="${sheet.guildName || ''}" 
                               onchange="updateSheetGuildName('${sheet.id}', this.value)"
                               onclick="event.stopPropagation()"
                               placeholder="길드 이름 입력" 
                               class="text-sm font-semibold !bg-red-50 text-red-700 w-48">
                    </div>
                    <p class="text-xs text-gray-400">${new Date(sheet.createdAt).toLocaleDateString('ko-KR')}</p>
                </div>
                <div class="flex gap-2" onclick="event.stopPropagation()">
                    <button onclick="exportSheetToPreset('${sheet.id}')" class="text-red-500 hover:text-red-700" title="프리셋 내보내기">
                        <i class="ri-share-line text-xl"></i>
                    </button>
                    <button onclick="showEditSheetDialog('${sheet.id}')" class="text-gray-500 hover:text-red-600" title="시트 편집">
                        <i class="ri-edit-line text-xl"></i>
                    </button>
                    <button onclick="triggerGuildwarOcr('${sheet.id}')" class="text-red-500 hover:text-red-700" title="이미지로 자동 입력">
                        <i class="ri-image-add-line text-xl"></i>
                    </button>
                    <button onclick="deleteSheet('${sheet.id}')" class="delete-btn">
                        <i class="ri-delete-bin-line text-xl"></i>
                    </button>
                </div>
            </div>
            
            <!-- 회차 선택 UI -->
            <div class="mb-6 p-4 bg-red-50 rounded-xl sheet-content">
                <div class="flex items-center gap-4 justify-between">
                    <div class="flex items-center gap-3 flex-1">
                        <i class="ri-history-line text-red-600"></i>
                        <select onchange="changeRound('${sheet.id}', this.value)" 
                                class="!bg-white font-bold text-red-600">
                            ${sheet.rounds.map(r => `
                                <option value="${r.id}" ${r.id === currentRound ? 'selected' : ''}>
                                    ${r.name} (${r.date})
                                </option>
                            `).join('')}
                        </select>
                        <button onclick="showRoundHistory('${sheet.id}')" 
                                class="text-red-600 hover:text-red-700 text-sm font-bold flex items-center gap-1">
                            <i class="ri-line-chart-line"></i> 성장 그래프
                        </button>
                    </div>
                    <div class="flex gap-2">
                        <button onclick="addNewRound('${sheet.id}')" 
                                class="bg-red-600 text-white px-4 py-2 rounded-lg font-bold text-sm hover:bg-red-700">
                            <i class="ri-add-line"></i> 회차 추가
                        </button>
                        ${sheet.rounds.length > 1 ? `
                        <button onclick="deleteRound('${sheet.id}', ${currentRound})" 
                                class="bg-red-500 text-white px-4 py-2 rounded-lg font-bold text-sm hover:bg-red-600">
                            <i class="ri-delete-bin-line"></i> 삭제
                        </button>
                        ` : ''}
                    </div>
                </div>
            </div>
            
            <div class="space-y-3 sheet-content">
                ${sheet.data.length > 0 ? sheet.data.map((member, idx) => {
                    const roundData = member.history?.[currentRound] || { outer: 0, inner: 0, main: 0 };
                    const weights = sheet.weights || { outer: 20, inner: 35, main: 50 };
                    const total = roundData.outer * weights.outer + roundData.inner * weights.inner + roundData.main * weights.main;
                    return `
                        <div class="apple-card !bg-gray-50 p-4 flex items-center gap-4">
                            <div class="w-32 font-bold">${member.name}</div>
                            <div class="flex gap-3 flex-1">
                                <div>
                                    <label class="text-xs text-gray-500 block mb-1">외성 (×${weights.outer})</label>
                                    <input type="number" value="${roundData.outer}" 
                                           onchange="updateGuildWar('${sheet.id}', ${idx}, 'outer', this.value)"
                                           class="w-20 text-center font-bold !bg-white">
                                </div>
                                <div>
                                    <label class="text-xs text-gray-500 block mb-1">내성 (×${weights.inner})</label>
                                    <input type="number" value="${roundData.inner}" 
                                           onchange="updateGuildWar('${sheet.id}', ${idx}, 'inner', this.value)"
                                           class="w-20 text-center font-bold !bg-white">
                                </div>
                                <div>
                                    <label class="text-xs text-gray-500 block mb-1">본성 (×${weights.main})</label>
                                    <input type="number" value="${roundData.main}" 
                                           onchange="updateGuildWar('${sheet.id}', ${idx}, 'main', this.value)"
                                           class="w-20 text-center font-bold !bg-white">
                                </div>
                            </div>
                            <div class="w-40 text-right">
                                <label class="text-xs text-gray-500 block mb-1">총점</label>
                                <input type="number" value="${total}" 
                                       onchange="updateGuildWarTotal('${sheet.id}', ${idx}, this.value)"
                                       class="w-28 text-center font-black text-red-600 !bg-white">
                                <div class="text-xs text-gray-400">5회 내 자동 분배</div>
                            </div>
                        </div>
                    `;
                }).join('') : '<div class="text-center py-8 text-gray-400">대시보드에서 길드원을 추가하세요</div>'}
            </div>
            
            ${sheet.data.length > 0 ? `
                <div class="mt-6 p-4 bg-red-50 rounded-xl sheet-content">
                    <div class="flex justify-between items-center">
                        <span class="text-sm font-bold text-gray-600">길드 총점 (${roundInfo.name})</span>
                        <span class="text-2xl font-black text-red-600">${calculateGuildWarTotal(sheet).toLocaleString()}</span>
                    </div>
                </div>
            ` : ''}
            <input type="file" id="guildwar-ocr-${sheet.id}" class="hidden" accept="image/*" onchange="handleGuildwarOcr('${sheet.id}', event)">
        </div>
    `;
}

function renderTotalWarSheet(sheet) {
    // 회차 구조 확인
    if(!sheet.rounds) sheet = migrateToRoundStructure(sheet);
    
    const currentRound = sheet.currentRound || 1;
    const roundInfo = sheet.rounds.find(r => r.id === currentRound) || sheet.rounds[0];
    
    return `
        <div class="apple-card p-6 sheet-card ${sheet.collapsed ? 'sheet-collapsed' : ''}" data-sheet-id="${sheet.id}">
            <div class="sheet-header flex justify-between items-start mb-6" onclick="toggleSheetCollapse('${sheet.id}')">
                <div class="flex-1">
                    <div class="flex items-center gap-3 mb-2">
                        <i class="ri-arrow-down-s-line text-2xl text-gray-400 collapse-icon"></i>
                        <i class="ri-trophy-line text-2xl text-amber-600"></i>
                        <input type="text" value="${sheet.name}" 
                               onchange="updateSheetName('${sheet.id}', this.value)"
                               onclick="event.stopPropagation()"
                               class="text-xl font-bold text-amber-600 !bg-transparent border-0 !p-0 focus:!bg-amber-50"
                               style="width: auto; min-width: 200px;">
                    </div>
                    <div class="flex items-center gap-3 mb-1">
                        <input type="text" value="${sheet.guildName || ''}" 
                               onchange="updateSheetGuildName('${sheet.id}', this.value)"
                               onclick="event.stopPropagation()"
                               placeholder="길드 이름 입력" 
                               class="text-sm font-semibold !bg-amber-50 text-amber-700 w-48">
                    </div>
                    <p class="text-xs text-gray-400">${new Date(sheet.createdAt).toLocaleDateString('ko-KR')}</p>
                </div>
                <div class="flex gap-2" onclick="event.stopPropagation()">
                    <button onclick="exportSheetToPreset('${sheet.id}')" class="text-amber-500 hover:text-amber-700" title="프리셋 내보내기">
                        <i class="ri-share-line text-xl"></i>
                    </button>
                    <button onclick="showEditSheetDialog('${sheet.id}')" class="text-gray-500 hover:text-amber-600" title="시트 편집">
                        <i class="ri-edit-line text-xl"></i>
                    </button>
                    <button onclick="deleteSheet('${sheet.id}')" class="delete-btn">
                        <i class="ri-delete-bin-line text-xl"></i>
                    </button>
                </div>
            </div>
            
            <!-- 회차 선택 UI -->
            <div class="mb-6 p-4 bg-amber-50 rounded-xl sheet-content">
                <div class="flex items-center gap-4 justify-between">
                    <div class="flex items-center gap-3 flex-1">
                        <i class="ri-history-line text-amber-600"></i>
                        <select onchange="changeRound('${sheet.id}', this.value)" 
                                class="!bg-white font-bold text-amber-600">
                            ${sheet.rounds.map(r => `
                                <option value="${r.id}" ${r.id === currentRound ? 'selected' : ''}>
                                    ${r.name} (${r.date})
                                </option>
                            `).join('')}
                        </select>
                        <button onclick="showRoundHistory('${sheet.id}')" 
                                class="text-amber-600 hover:text-amber-700 text-sm font-bold flex items-center gap-1">
                            <i class="ri-line-chart-line"></i> 성장 그래프
                        </button>
                    </div>
                    <div class="flex gap-2">
                        <button onclick="addNewRound('${sheet.id}')" 
                                class="bg-amber-600 text-white px-4 py-2 rounded-lg font-bold text-sm hover:bg-amber-700">
                            <i class="ri-add-line"></i> 회차 추가
                        </button>
                        ${sheet.rounds.length > 1 ? `
                        <button onclick="deleteRound('${sheet.id}', ${currentRound})" 
                                class="bg-red-500 text-white px-4 py-2 rounded-lg font-bold text-sm hover:bg-red-600">
                            <i class="ri-delete-bin-line"></i> 삭제
                        </button>
                        ` : ''}
                    </div>
                </div>
            </div>
            
            <div class="grid grid-cols-2 gap-3 sheet-content">
                ${sheet.data.length > 0 ? sheet.data.map((member, idx) => {
                    const roundData = member.history?.[currentRound] || { rank: 100 };
                    return `
                    <div class="apple-card !bg-gray-50 p-4 flex justify-between items-center">
                        <span class="font-bold">${member.name}</span>
                        <div class="flex items-center gap-2">
                            <input type="number" value="${roundData.rank}" 
                                   onchange="updateTotalWar('${sheet.id}', ${idx}, this.value)"
                                   class="w-16 text-center font-bold text-amber-600 !bg-white">
                            <span class="text-sm text-gray-500">%</span>
                        </div>
                    </div>
                `}).join('') : '<div class="col-span-2 text-center py-8 text-gray-400">대시보드에서 길드원을 추가하세요</div>'}
            </div>
            
            ${sheet.data.length > 0 ? `
                <div class="mt-6 p-4 bg-amber-50 rounded-xl sheet-content">
                    <div class="flex justify-between items-center">
                        <span class="text-sm font-bold text-gray-600">길드 평균 상위 % (${roundInfo.name})</span>
                        <span class="text-2xl font-black text-amber-600">${calculateTotalWarAverage(sheet)}%</span>
                    </div>
                </div>
            ` : ''}
        </div>
    `;
}

function triggerGuildwarOcr(sheetId) {
    const input = document.getElementById(`guildwar-ocr-${sheetId}`);
    if(input) input.click();
}

async function handleGuildwarOcr(sheetId, event) {
    const file = event.target.files[0];
    event.target.value = '';
    if(!file) return;
    
    if(typeof Tesseract === 'undefined') {
        alert('OCR 라이브러리를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.');
        return;
    }
    showGuildwarOcrModal(sheetId, file);
}

function showGuildwarOcrModal(sheetId, file) {
    const modal = document.createElement('div');
    modal.className = 'ocr-modal';
    modal.innerHTML = `
        <div class="ocr-card">
            <div class="flex items-center justify-between mb-4">
                <div>
                    <h3 class="text-lg font-bold">길드전 OCR 매칭</h3>
                    <p class="text-xs text-gray-500">세로 바(Bar)를 이동/조절해 필요한 영역만 인식합니다</p>
                </div>
                <button class="text-gray-400 hover:text-gray-600" onclick="this.closest('.ocr-modal').remove()">
                    <i class="ri-close-line text-xl"></i>
                </button>
            </div>
            <div class="ocr-preview">
                <img id="ocr-image" alt="OCR 미리보기" />
                <div id="ocr-bar" class="ocr-bar">
                    <div class="ocr-handle left"></div>
                    <div class="ocr-handle right"></div>
                </div>
            </div>
            <div class="flex items-center justify-between mt-4">
                <div class="text-xs text-gray-500">Bar를 드래그하거나 양끝을 늘려서 영역을 맞추세요</div>
                <div class="flex gap-2">
                    <button class="px-4 py-2 rounded-lg bg-gray-100 font-bold text-sm" onclick="this.closest('.ocr-modal').remove()">취소</button>
                    <button class="px-4 py-2 rounded-lg bg-blue-600 text-white font-bold text-sm" onclick="runGuildwarOcrFromModal('${sheetId}')">분석 & 적용</button>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    
    const img = modal.querySelector('#ocr-image');
    const bar = modal.querySelector('#ocr-bar');
    const reader = new FileReader();
    reader.onload = () => {
        img.src = reader.result;
    };
    reader.readAsDataURL(file);
    
    img.onload = () => {
        const preview = modal.querySelector('.ocr-preview');
        const rect = preview.getBoundingClientRect();
        const defaultWidth = Math.max(120, rect.width * 0.35);
        const defaultLeft = (rect.width - defaultWidth) / 2;
        bar.style.width = `${defaultWidth}px`;
        bar.style.left = `${defaultLeft}px`;
        bar.style.top = '0px';
        bar.style.height = `${rect.height}px`;
    };
    // 이미지 로딩 전에도 바가 보이도록 기본 크기 설정
    requestAnimationFrame(() => {
        const preview = modal.querySelector('.ocr-preview');
        const rect = preview.getBoundingClientRect();
        if(rect.height > 0 && !bar.style.width) {
            const defaultWidth = Math.max(120, rect.width * 0.35);
            const defaultLeft = (rect.width - defaultWidth) / 2;
            bar.style.width = `${defaultWidth}px`;
            bar.style.left = `${defaultLeft}px`;
            bar.style.top = '0px';
            bar.style.height = `${rect.height}px`;
        }
    });
    
    window.guildwarOcrState = {
        sheetId,
        modal,
        img,
        bar
    };
    initOcrBarDrag();
}

function initOcrBarDrag() {
    const state = window.guildwarOcrState;
    if(!state) return;
    const { bar, img } = state;
    let mode = null;
    let startX = 0;
    let startLeft = 0;
    let startWidth = 0;
    
    const onMove = (event) => {
        const clientX = event.touches ? event.touches[0].clientX : event.clientX;
        const preview = img.parentElement.getBoundingClientRect();
        const maxWidth = preview.width;
        const dx = clientX - startX;
        
        if(mode === 'move') {
            let nextLeft = startLeft + dx;
            nextLeft = Math.max(0, Math.min(maxWidth - startWidth, nextLeft));
            bar.style.left = `${nextLeft}px`;
        } else if(mode === 'resize-left') {
            let nextLeft = startLeft + dx;
            let nextWidth = startWidth - dx;
            if(nextLeft < 0) {
                nextWidth += nextLeft;
                nextLeft = 0;
            }
            if(nextWidth < 60) {
                nextWidth = 60;
                nextLeft = startLeft + (startWidth - nextWidth);
            }
            bar.style.left = `${nextLeft}px`;
            bar.style.width = `${nextWidth}px`;
        } else if(mode === 'resize-right') {
            let nextWidth = startWidth + dx;
            if(startLeft + nextWidth > maxWidth) {
                nextWidth = maxWidth - startLeft;
            }
            if(nextWidth < 60) nextWidth = 60;
            bar.style.width = `${nextWidth}px`;
        }
    };
    
    const onUp = () => {
        mode = null;
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        document.removeEventListener('touchmove', onMove);
        document.removeEventListener('touchend', onUp);
    };
    
    bar.addEventListener('mousedown', (event) => {
        if(event.target.classList.contains('ocr-handle')) return;
        mode = 'move';
        startX = event.clientX;
        startLeft = parseFloat(bar.style.left || '0');
        startWidth = parseFloat(bar.style.width || '0');
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
    });
    
    bar.addEventListener('touchstart', (event) => {
        if(event.target.classList.contains('ocr-handle')) return;
        mode = 'move';
        startX = event.touches[0].clientX;
        startLeft = parseFloat(bar.style.left || '0');
        startWidth = parseFloat(bar.style.width || '0');
        document.addEventListener('touchmove', onMove, { passive: false });
        document.addEventListener('touchend', onUp);
    });
    
    bar.querySelector('.ocr-handle.left').addEventListener('mousedown', (event) => {
        event.stopPropagation();
        mode = 'resize-left';
        startX = event.clientX;
        startLeft = parseFloat(bar.style.left || '0');
        startWidth = parseFloat(bar.style.width || '0');
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
    });
    
    bar.querySelector('.ocr-handle.right').addEventListener('mousedown', (event) => {
        event.stopPropagation();
        mode = 'resize-right';
        startX = event.clientX;
        startLeft = parseFloat(bar.style.left || '0');
        startWidth = parseFloat(bar.style.width || '0');
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
    });
}

async function runGuildwarOcrFromModal(sheetId) {
    const state = window.guildwarOcrState;
    if(!state || state.sheetId !== sheetId) return;
    
    const { img, bar, modal } = state;
    const preview = img.parentElement.getBoundingClientRect();
    const barLeft = parseFloat(bar.style.left || '0');
    const barWidth = parseFloat(bar.style.width || preview.width);
    
    const scaleX = img.naturalWidth / preview.width;
    const scaleY = img.naturalHeight / preview.height;
    
    const sx = Math.round(barLeft * scaleX);
    const sw = Math.round(barWidth * scaleX);
    const sy = 0;
    const sh = Math.round(preview.height * scaleY);
    
    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    
    showSaveMessage('📷 OCR 분석 중...', 'success');
    try {
        const ocrCanvas = preprocessOcrCanvas(canvas);
        const { data } = await Tesseract.recognize(ocrCanvas, 'kor+eng', {
            tessedit_pageseg_mode: '6',
            preserve_interword_spaces: '1'
        });
        const text = data?.text || '';
        const result = parseGuildwarOcrText(sheetId, text);
        
        if(result.matched.length === 0) {
            alert('인식된 길드원이 없습니다. Bar 위치를 조정하거나 이미지 품질을 확인해주세요.');
            return;
        }
        
        applyGuildwarOcrResult(sheetId, result);
        
        let summary = `✅ OCR 완료: ${result.matched.length}명 반영`;
        if(result.unresolved.length > 0) {
            summary += `\n⚠️ 미매칭 ${result.unresolved.length}건`;
        }
        showSaveMessage(summary, 'success');
        modal.remove();
    } catch(error) {
        console.error('[OCR] Error:', error);
        alert('OCR 처리 중 오류가 발생했습니다.');
    }
}

function preprocessOcrCanvas(sourceCanvas) {
    // Upscale + grayscale + contrast + threshold to improve Hangul OCR
    const scale = 2;
    const scaled = document.createElement('canvas');
    scaled.width = sourceCanvas.width * scale;
    scaled.height = sourceCanvas.height * scale;
    const sctx = scaled.getContext('2d');
    sctx.imageSmoothingEnabled = false;
    sctx.drawImage(sourceCanvas, 0, 0, scaled.width, scaled.height);
    
    const imageData = sctx.getImageData(0, 0, scaled.width, scaled.height);
    const data = imageData.data;
    const contrast = 1.25;
    const threshold = 165;
    
    for(let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        let gray = (r * 0.299 + g * 0.587 + b * 0.114);
        gray = Math.min(255, Math.max(0, (gray - 128) * contrast + 128));
        const bw = gray > threshold ? 255 : 0;
        data[i] = bw;
        data[i + 1] = bw;
        data[i + 2] = bw;
    }
    sctx.putImageData(imageData, 0, 0);
    
    return scaled;
}

function parseGuildwarOcrText(sheetId, text) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return { matched: [], unresolved: [] };
    
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    const memberNames = sheet.data.map(m => m.name);
    const weights = sheet.weights || { outer: 20, inner: 35, main: 50 };
    const matched = [];
    const unresolved = [];
    
    lines.forEach(line => {
        const scoreMatch = line.match(/(\d{2,4})\s*점?/g);
        if(!scoreMatch) return;
        const scoreText = scoreMatch[scoreMatch.length - 1];
        const score = parseInt(scoreText.replace(/\D/g, ''), 10);
        if(!score && score !== 0) return;
        
        const name = findBestMemberName(line, memberNames);
        if(!name) {
            unresolved.push({ line, score });
            return;
        }
        
        const combo = deriveGuildwarCounts(score, weights, 5);
        if(!combo) {
            unresolved.push({ line, name, score });
            return;
        }
        
        matched.push({
            name,
            score,
            outer: combo.outer,
            inner: combo.inner,
            main: combo.main,
            wins: combo.totalWins,
            ambiguous: combo.ambiguous
        });
    });
    
    return { matched, unresolved };
}

function findBestMemberName(line, names) {
    const normalizedLine = normalizeOcrText(line);
    let best = null;
    let bestScore = 0;
    
    for(const name of names) {
        const normalizedName = normalizeOcrText(name);
        if(!normalizedName) continue;
        if(normalizedLine.includes(normalizedName)) {
            return name;
        }
        const score = similarity(normalizedLine, normalizedName);
        if(score > bestScore) {
            bestScore = score;
            best = name;
        }
    }
    
    return bestScore >= 0.6 ? best : null;
}

function normalizeOcrText(value) {
    return String(value)
        .toLowerCase()
        .replace(/[^a-z0-9가-힣]/g, '');
}

function similarity(a, b) {
    if(!a || !b) return 0;
    const distance = levenshtein(a, b);
    return 1 - distance / Math.max(a.length, b.length);
}

function levenshtein(a, b) {
    const matrix = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
    for(let i = 0; i <= a.length; i++) matrix[i][0] = i;
    for(let j = 0; j <= b.length; j++) matrix[0][j] = j;
    for(let i = 1; i <= a.length; i++) {
        for(let j = 1; j <= b.length; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            matrix[i][j] = Math.min(
                matrix[i - 1][j] + 1,
                matrix[i][j - 1] + 1,
                matrix[i - 1][j - 1] + cost
            );
        }
    }
    return matrix[a.length][b.length];
}

function deriveGuildwarCounts(score, weights, maxBattles) {
    if(score === 0) return { outer: 0, inner: 0, main: 0, totalWins: 0, ambiguous: false };
    
    const combos = [];
    for(let outer = 0; outer <= maxBattles; outer++) {
        for(let inner = 0; inner <= maxBattles; inner++) {
            for(let main = 0; main <= maxBattles; main++) {
                const totalWins = outer + inner + main;
                if(totalWins > maxBattles) continue;
                const total = outer * weights.outer + inner * weights.inner + main * weights.main;
                if(total === score) {
                    combos.push({ outer, inner, main, totalWins });
                }
            }
        }
    }
    
    if(combos.length === 0) return null;
    
    combos.sort((a, b) => {
        if(b.totalWins !== a.totalWins) return b.totalWins - a.totalWins;
        if(b.main !== a.main) return b.main - a.main;
        if(b.inner !== a.inner) return b.inner - a.inner;
        return b.outer - a.outer;
    });
    
    const chosen = combos[0];
    return { ...chosen, ambiguous: combos.length > 1 };
}

function applyGuildwarOcrResult(sheetId, result) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    
    const currentRound = sheet.currentRound || 1;
    
    result.matched.forEach(entry => {
        const member = sheet.data.find(m => m.name === entry.name);
        if(!member) return;
        if(sheet.rounds) {
            if(!member.history) member.history = {};
            if(!member.history[currentRound]) {
                member.history[currentRound] = { outer: 0, inner: 0, main: 0 };
            }
            member.history[currentRound].outer = entry.outer;
            member.history[currentRound].inner = entry.inner;
            member.history[currentRound].main = entry.main;
        } else {
            member.outer = entry.outer;
            member.inner = entry.inner;
            member.main = entry.main;
        }
    });
    
    save();
}

function renderExpeditionSheet(sheet) {
    // 회차 구조 확인
    if(!sheet.rounds) sheet = migrateToRoundStructure(sheet);
    
    const currentRound = sheet.currentRound || 1;
    const roundInfo = sheet.rounds.find(r => r.id === currentRound) || sheet.rounds[0];
    const divisor = sheet.divisor || 3;
    
    return `
        <div class="apple-card p-6 sheet-card ${sheet.collapsed ? 'sheet-collapsed' : ''}" data-sheet-id="${sheet.id}">
            <div class="sheet-header flex justify-between items-start mb-6" onclick="toggleSheetCollapse('${sheet.id}')">
                <div class="flex-1">
                    <div class="flex items-center gap-3 mb-2">
                        <i class="ri-arrow-down-s-line text-2xl text-gray-400 collapse-icon"></i>
                        <i class="ri-fire-line text-2xl text-rose-600"></i>
                        <input type="text" value="${sheet.name}" 
                               onchange="updateSheetName('${sheet.id}', this.value)"
                               onclick="event.stopPropagation()"
                               class="text-xl font-bold text-rose-600 !bg-transparent border-0 !p-0 focus:!bg-rose-50"
                               style="width: auto; min-width: 200px;">
                    </div>
                    <div class="flex items-center gap-3 mb-1">
                        <input type="text" value="${sheet.guildName || ''}" 
                               onchange="updateSheetGuildName('${sheet.id}', this.value)"
                               onclick="event.stopPropagation()"
                               placeholder="길드 이름 입력" 
                               class="text-sm font-semibold !bg-rose-50 text-rose-700 w-48">
                    </div>
                    <p class="text-xs text-gray-400">${new Date(sheet.createdAt).toLocaleDateString('ko-KR')}</p>
                </div>
                <div class="flex items-center gap-3" onclick="event.stopPropagation()">
                    <button onclick="exportSheetToPreset('${sheet.id}')" class="text-rose-500 hover:text-rose-700" title="프리셋 내보내기">
                        <i class="ri-share-line text-xl"></i>
                    </button>
                    <button onclick="showEditSheetDialog('${sheet.id}')" class="text-gray-500 hover:text-rose-600" title="시트 편집">
                        <i class="ri-edit-line text-xl"></i>
                    </button>
                    <input type="number" value="${sheet.cutoff || 0}" 
                           onchange="updateExpeditionCutoff('${sheet.id}', this.value)"
                           placeholder="커트라인" 
                           class="w-32 text-center font-bold text-rose-600 !bg-rose-50">
                    <button onclick="deleteSheet('${sheet.id}')" class="delete-btn">
                        <i class="ri-delete-bin-line text-xl"></i>
                    </button>
                </div>
            </div>
            
            <!-- 회차 선택 UI -->
            <div class="mb-6 p-4 bg-rose-50 rounded-xl sheet-content">
                <div class="flex items-center gap-4 justify-between">
                    <div class="flex items-center gap-3 flex-1">
                        <i class="ri-history-line text-rose-600"></i>
                        <select onchange="changeRound('${sheet.id}', this.value)" 
                                class="!bg-white font-bold text-rose-600">
                            ${sheet.rounds.map(r => `
                                <option value="${r.id}" ${r.id === currentRound ? 'selected' : ''}>
                                    ${r.name} (${r.date})
                                </option>
                            `).join('')}
                        </select>
                        <button onclick="showRoundHistory('${sheet.id}')" 
                                class="text-rose-600 hover:text-rose-700 text-sm font-bold flex items-center gap-1">
                            <i class="ri-line-chart-line"></i> 성장 그래프
                        </button>
                    </div>
                    <div class="flex gap-2">
                        <button onclick="addNewRound('${sheet.id}')" 
                                class="bg-rose-600 text-white px-4 py-2 rounded-lg font-bold text-sm hover:bg-rose-700">
                            <i class="ri-add-line"></i> 회차 추가
                        </button>
                        ${sheet.rounds.length > 1 ? `
                        <button onclick="deleteRound('${sheet.id}', ${currentRound})" 
                                class="bg-red-500 text-white px-4 py-2 rounded-lg font-bold text-sm hover:bg-red-600">
                            <i class="ri-delete-bin-line"></i> 삭제
                        </button>
                        ` : ''}
                    </div>
                </div>
            </div>
            
            <div class="space-y-3 sheet-content">
                ${sheet.data.length > 0 ? `
                    <div class="apple-card !bg-rose-100 p-4 flex items-center gap-4">
                        <div class="w-40 font-bold text-rose-700">길드원</div>
                        <div class="w-40 text-center font-bold text-rose-700">총점</div>
                        <div class="w-40 text-center font-bold text-rose-700">1판 평균</div>
                    </div>
                ` : ''}
                ${sheet.data.length > 0 ? sheet.data.map((member, idx) => {
                    const roundData = member.history?.[currentRound] || { total: 0 };
                    const total = Number(roundData.total) || 0;
                    const avg = total / divisor;
                    const isUnder = sheet.cutoff > 0 && total < sheet.cutoff;
                    
                    return `
                        <div class="apple-card !bg-gray-50 p-4 flex items-center gap-4 ${isUnder ? 'border-2 border-red-300' : ''}">
                            <div class="w-40">
                                <div class="font-bold ${isUnder ? 'text-red-500' : ''}">${member.name}</div>
                                ${isUnder ? `<div class="text-xs text-red-500 mt-1">커트라인 미달</div>` : ''}
                            </div>
                            <div class="w-40 text-center">
                                <input type="number" value="${total}" 
                                       onchange="updateExpeditionTotal('${sheet.id}', ${idx}, this.value)"
                                       class="w-full text-center font-bold !bg-white ${isUnder ? 'border-2 border-red-400 !bg-red-50' : ''}"
                                       placeholder="총점">
                            </div>
                            <div class="w-40 text-center">
                                <div class="text-lg font-black ${isUnder ? 'text-red-500' : 'text-rose-600'}">
                                    ${avg.toFixed(1)}
                                </div>
                                <div class="text-xs text-gray-400">총점 ÷ ${divisor}</div>
                            </div>
                        </div>
                    `;
                }).join('') : '<div class="text-center py-8 text-gray-400">대시보드에서 길드원을 추가하세요</div>'}
            </div>
            
            ${sheet.data.length > 0 ? `
                <div class="mt-6 p-4 bg-rose-50 rounded-xl sheet-content">
                    <div class="flex justify-between items-center">
                        <span class="text-sm font-bold text-gray-600">길드 평균 총점 (${roundInfo.name})</span>
                        <div class="text-right">
                            <div class="text-2xl font-black text-rose-600">${calculateExpeditionAverageForRound(sheet, currentRound).toLocaleString()}</div>
                            <div class="text-xs text-gray-500">1판 평균 ${ (calculateExpeditionAverageForRound(sheet, currentRound) / divisor).toFixed(1) }</div>
                        </div>
                    </div>
                </div>
            ` : ''}
        </div>
    `;
}

function renderRankingSheet(sheet) {
    const sorted = [...sheet.data].sort((a,b) => b.score - a.score);
    return `
        <div class="apple-card p-6 sheet-card ${sheet.collapsed ? 'sheet-collapsed' : ''}" data-sheet-id="${sheet.id}">
            <div class="sheet-header flex justify-between items-start mb-6" onclick="toggleSheetCollapse('${sheet.id}')">
                <div class="flex-1">
                    <div class="flex items-center gap-3 mb-2">
                        <i class="ri-arrow-down-s-line text-2xl text-gray-400 collapse-icon"></i>
                        <i class="ri-medal-line text-2xl text-blue-600"></i>
                        <input type="text" value="${sheet.name}" 
                               onchange="updateSheetName('${sheet.id}', this.value)"
                               onclick="event.stopPropagation()"
                               class="text-xl font-bold text-blue-600 !bg-transparent border-0 !p-0 focus:!bg-blue-50"
                               style="width: auto; min-width: 200px;">
                    </div>
                    <div class="flex items-center gap-3 mb-1">
                        <input type="text" value="${sheet.guildName || ''}" 
                               onchange="updateSheetGuildName('${sheet.id}', this.value)"
                               onclick="event.stopPropagation()"
                               placeholder="길드 이름 입력" 
                               class="text-sm font-semibold !bg-blue-50 text-blue-700 w-48">
                    </div>
                    <p class="text-xs text-gray-400">${new Date(sheet.createdAt).toLocaleDateString('ko-KR')}</p>
                </div>
                <div class="flex gap-2" onclick="event.stopPropagation()">
                    <button onclick="exportSheetToPreset('${sheet.id}')" class="text-blue-500 hover:text-blue-700" title="프리셋 내보내기">
                        <i class="ri-share-line text-xl"></i>
                    </button>
                    <button onclick="showEditSheetDialog('${sheet.id}')" class="text-gray-500 hover:text-blue-600" title="시트 편집">
                        <i class="ri-edit-line text-xl"></i>
                    </button>
                    <button onclick="deleteSheet('${sheet.id}')" class="delete-btn">
                        <i class="ri-delete-bin-line text-xl"></i>
                    </button>
                </div>
            </div>
            
            <table class="sheet-content">
                <thead>
                    <tr>
                        <th>순위</th>
                        <th>이름</th>
                        <th>공성전</th>
                        <th>길드전</th>
                        <th>총력전</th>
                        <th>종합점수</th>
                    </tr>
                </thead>
                <tbody>
                    ${sorted.length > 0 ? sorted.map((member, idx) => `
                        <tr>
                            <td class="font-bold text-gray-400">${idx + 1}</td>
                            <td class="font-bold text-blue-600">${member.name}</td>
                            <td><input type="number" value="${member.siege}" onchange="updateRankingScore('${sheet.id}', '${member.name}', 'siege', this.value)" class="w-full !p-2 !bg-transparent border-0 text-center"></td>
                            <td><input type="number" value="${member.guildwar}" onchange="updateRankingScore('${sheet.id}', '${member.name}', 'guildwar', this.value)" class="w-full !p-2 !bg-transparent border-0 text-center"></td>
                            <td><input type="number" value="${member.totalwar}" onchange="updateRankingScore('${sheet.id}', '${member.name}', 'totalwar', this.value)" class="w-full !p-2 !bg-transparent border-0 text-center"></td>
                            <td class="font-black text-blue-600 text-center">${member.score.toFixed(1)}</td>
                        </tr>
                    `).join('') : '<tr><td colspan="6" class="text-center text-gray-400 py-8">대시보드에서 길드원을 추가하세요</td></tr>'}
                </tbody>
            </table>
        </div>
    `;
}

function renderGuildwarWinrateSheet(sheet) {
    const guildwarSheet = allSheets.find(s => s.type === 'guildwar');
    const matchesPerRound = Number.isFinite(sheet.matchesPerRound) ? sheet.matchesPerRound : 5;
    const viewMode = sheet.viewMode === 'season' ? 'season' : 'round';
    const currentRound = guildwarSheet?.currentRound || 1;
    const roundInfo = guildwarSheet?.rounds?.find(r => r.id === currentRound);
    const rounds = guildwarSheet?.rounds || (guildwarSheet ? [{ id: 1 }] : []);
    const roundCount = rounds.length || 1;

    const memberNames = guildMembers.length > 0 ? guildMembers : (guildwarSheet?.data?.map(m => m.name) || []);
    const rows = memberNames.map(name => {
        const member = guildwarSheet?.data?.find(m => m.name === name);
        let outer = 0;
        let inner = 0;
        let main = 0;
        if(member) {
            if(guildwarSheet?.rounds) {
                const roundData = member.history?.[currentRound];
                outer = roundData?.outer || 0;
                inner = roundData?.inner || 0;
                main = roundData?.main || 0;
            } else {
                outer = member.outer || 0;
                inner = member.inner || 0;
                main = member.main || 0;
            }
        }
        const wins = Math.max(0, Math.round(outer + inner + main));
        const total = Math.max(1, matchesPerRound);
        const losses = Math.max(0, total - wins);
        const rate = Math.min(100, Math.round((wins / total) * 100));
        let seasonWins = 0;
        if(member) {
            if(guildwarSheet?.rounds) {
                seasonWins = rounds.reduce((sum, round) => {
                    const roundData = member.history?.[round.id] || { outer: 0, inner: 0, main: 0 };
                    return sum + (roundData.outer || 0) + (roundData.inner || 0) + (roundData.main || 0);
                }, 0);
            } else {
                seasonWins = (member.outer || 0) + (member.inner || 0) + (member.main || 0);
            }
        }
        const seasonTotal = Math.max(1, roundCount * matchesPerRound);
        const seasonLosses = Math.max(0, seasonTotal - seasonWins);
        const seasonRate = Math.min(100, Math.round((seasonWins / seasonTotal) * 100));
        return { name, outer, inner, main, wins, losses, rate, seasonWins, seasonLosses, seasonRate };
    });

    return `
        <div class="apple-card p-6 sheet-card ${sheet.collapsed ? 'sheet-collapsed' : ''}" data-sheet-id="${sheet.id}">
            <div class="sheet-header flex justify-between items-start mb-6" onclick="toggleSheetCollapse('${sheet.id}')">
                <div class="flex-1">
                    <div class="flex items-center gap-3 mb-2">
                        <i class="ri-arrow-down-s-line text-2xl text-gray-400 collapse-icon"></i>
                        <i class="ri-percent-line text-2xl text-emerald-600"></i>
                        <input type="text" value="${sheet.name}" 
                               onchange="updateSheetName('${sheet.id}', this.value)"
                               onclick="event.stopPropagation()"
                               class="text-xl font-bold text-emerald-600 !bg-transparent border-0 !p-0 focus:!bg-emerald-50"
                               style="width: auto; min-width: 200px;">
                    </div>
                    <div class="flex items-center gap-3 mb-1">
                        <input type="text" value="${sheet.guildName || ''}" 
                               onchange="updateSheetGuildName('${sheet.id}', this.value)"
                               onclick="event.stopPropagation()"
                               placeholder="길드 이름 입력" 
                               class="text-sm font-semibold !bg-emerald-50 text-emerald-700 w-48">
                    </div>
                    <p class="text-xs text-gray-400">${new Date(sheet.createdAt).toLocaleDateString('ko-KR')}</p>
                </div>
                <div class="flex items-center gap-3" onclick="event.stopPropagation()">
                    <label class="text-xs font-bold text-gray-500">총전투수</label>
                    <input type="number" value="${matchesPerRound}" min="1"
                           onchange="updateGuildwarWinrateMatches('${sheet.id}', this.value)"
                           class="w-24 text-center font-bold text-emerald-600 !bg-emerald-50">
                    <select onchange="updateGuildwarWinrateView('${sheet.id}', this.value)" class="!bg-emerald-50 text-emerald-700 font-bold">
                        <option value="round" ${viewMode === 'round' ? 'selected' : ''}>현재 회차</option>
                        <option value="season" ${viewMode === 'season' ? 'selected' : ''}>전체 시즌 합계</option>
                    </select>
                    <button onclick="deleteSheet('${sheet.id}')" class="delete-btn">
                        <i class="ri-delete-bin-line text-xl"></i>
                    </button>
                </div>
            </div>
            <div class="mb-4 text-xs text-gray-500 sheet-content">
                ${guildwarSheet ? `현재 길드전 ${roundInfo ? roundInfo.name : `${currentRound}회차`} 데이터를 기준으로 승/패 및 승률을 계산합니다.` : '길드전 시트가 없어 승률을 계산할 수 없습니다.'}
            </div>
            <div class="sheet-content overflow-x-auto">
                ${viewMode === 'round' ? `
                <div class="text-xs font-bold text-gray-500 mb-2">현재 회차</div>
                <table>
                    <thead>
                        <tr>
                            <th>길드원</th>
                            <th>외성 승</th>
                            <th>내성 승</th>
                            <th>본성 승</th>
                            <th>승</th>
                            <th>패</th>
                            <th>승률</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rows.map(row => `
                            <tr>
                                <td class="font-semibold">${row.name}</td>
                                <td>${row.outer}</td>
                                <td>${row.inner}</td>
                                <td>${row.main}</td>
                                <td class="font-bold text-emerald-600">${row.wins}</td>
                                <td class="font-bold text-red-500">${row.losses}</td>
                                <td>
                                    <input type="number" min="0" max="100" value="${row.rate}"
                                           onchange="updateGuildwarWinrateRate('${sheet.id}', '${row.name}', this.value)"
                                           class="w-20 text-center font-bold !bg-emerald-50 text-emerald-700">
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
                ` : `
                <div class="text-xs font-bold text-gray-500 mb-2">전체 시즌 합계</div>
                <table>
                    <thead>
                        <tr>
                            <th>길드원</th>
                            <th>승</th>
                            <th>패</th>
                            <th>승률</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rows.map(row => `
                            <tr>
                                <td class="font-semibold">${row.name}</td>
                                <td class="font-bold text-emerald-600">${row.seasonWins}</td>
                                <td class="font-bold text-red-500">${row.seasonLosses}</td>
                                <td class="font-bold">${row.seasonRate}%</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
                `}
            </div>
        </div>
    `;
}

function ensureGeneralRowValuesForRound(row, roundId) {
    if(!row.history) row.history = {};
    if(!row.history[roundId]) row.history[roundId] = { values: [] };
    if(!Array.isArray(row.history[roundId].values)) row.history[roundId].values = [];
    return row.history[roundId].values;
}

function getGeneralRowValues(sheet, row, roundId) {
    if(sheet.rounds) {
        const targetRound = roundId || sheet.currentRound || 1;
        return ensureGeneralRowValuesForRound(row, targetRound);
    }
    if(!Array.isArray(row.values)) row.values = [];
    return row.values;
}

function forEachGeneralRowValues(sheet, row, callback) {
    if(sheet.rounds) {
        sheet.rounds.forEach(round => {
            const values = ensureGeneralRowValuesForRound(row, round.id);
            callback(values, round.id);
        });
        return;
    }
    callback(getGeneralRowValues(sheet, row));
}

function getGeneralDefaultValue(sheet, colIdx, colType) {
    if(colType === 'button') {
        const colName = sheet.columns[colIdx];
        const options = sheet.buttonOptions?.[colName] || ['옵션1', '옵션2'];
        return options[0];
    }
    if(colType === 'checkbox') return 'false';
    return '';
}

function renderGeneralSheet(sheet) {
    if(!sheet.columns || !sheet.data) {
        return `<div class="apple-card p-6 sheet-card" data-sheet-id="${sheet.id}">
            <h3 class="text-xl font-bold mb-4">${sheet.name}</h3>
            <p class="text-gray-400">일반 시트 (데이터 로딩 중...)</p>
        </div>`;
    }
    
    // 회차 구조 확인
    if(!sheet.rounds) sheet = migrateToRoundStructure(sheet);
    
    const currentRound = sheet.currentRound || 1;
    const roundInfo = sheet.rounds.find(r => r.id === currentRound) || sheet.rounds[0];
    
    return `
        <div class="apple-card p-6 sheet-card ${sheet.collapsed ? 'sheet-collapsed' : ''}" data-sheet-id="${sheet.id}">
            <div class="sheet-header flex justify-between items-start mb-6" onclick="toggleSheetCollapse('${sheet.id}')">
                <div class="flex-1">
                    <div class="flex items-center gap-3 mb-2">
                        <i class="ri-arrow-down-s-line text-2xl text-gray-400 collapse-icon"></i>
                        <i class="ri-table-line text-2xl text-emerald-600"></i>
                        <input type="text" value="${sheet.name}" 
                               onchange="updateSheetName('${sheet.id}', this.value)"
                               onclick="event.stopPropagation()"
                               class="text-xl font-bold text-emerald-600 !bg-transparent border-0 !p-0 focus:!bg-emerald-50"
                               style="width: auto; min-width: 200px;">
                    </div>
                    <p class="text-xs text-gray-400">${new Date(sheet.createdAt).toLocaleDateString('ko-KR')}</p>
                </div>
                <div class="flex gap-2" onclick="event.stopPropagation()">
                    <button onclick="exportSheetToPreset('${sheet.id}')" class="text-emerald-500 hover:text-emerald-700" title="프리셋 내보내기">
                        <i class="ri-share-line text-xl"></i>
                    </button>
                    <button onclick="showEditSheetDialog('${sheet.id}')" class="text-gray-500 hover:text-blue-600" title="시트 편집">
                        <i class="ri-edit-line text-xl"></i>
                    </button>
                    ${!sheet.useGuildMembers ? `
                        <button onclick="addGeneralRow('${sheet.id}')" class="text-emerald-600 hover:text-emerald-700">
                            <i class="ri-add-circle-line text-xl"></i>
                        </button>
                    ` : ''}
                    <button onclick="deleteSheet('${sheet.id}')" class="delete-btn">
                        <i class="ri-delete-bin-line text-xl"></i>
                    </button>
                </div>
            </div>
            
            <!-- 회차 선택 UI -->
            <div class="mb-6 p-4 bg-emerald-50 rounded-xl sheet-content">
                <div class="flex items-center gap-4 justify-between">
                    <div class="flex items-center gap-3 flex-1">
                        <i class="ri-history-line text-emerald-600"></i>
                        <select onchange="changeRound('${sheet.id}', this.value)" 
                                class="!bg-white font-bold text-emerald-600">
                            ${sheet.rounds.map(r => `
                                <option value="${r.id}" ${r.id === currentRound ? 'selected' : ''}>
                                    ${r.name} (${r.date})
                                </option>
                            `).join('')}
                        </select>
                        <button onclick="showRoundHistory('${sheet.id}')" 
                                class="text-emerald-600 hover:text-emerald-700 text-sm font-bold flex items-center gap-1">
                            <i class="ri-line-chart-line"></i> 성장 그래프
                        </button>
                    </div>
                    <div class="flex gap-2">
                        <button onclick="addNewRound('${sheet.id}')" 
                                class="bg-emerald-600 text-white px-4 py-2 rounded-lg font-bold text-sm hover:bg-emerald-700">
                            <i class="ri-add-line"></i> 회차 추가
                        </button>
                        ${sheet.rounds.length > 1 ? `
                        <button onclick="deleteRound('${sheet.id}', ${currentRound})" 
                                class="bg-red-500 text-white px-4 py-2 rounded-lg font-bold text-sm hover:bg-red-600">
                            <i class="ri-delete-bin-line"></i> 삭제
                        </button>
                        ` : ''}
                    </div>
                </div>
            </div>
            
            <div class="space-y-3 sheet-content">
                ${sheet.data.length > 0 ? sheet.data.map((row, rowIdx) => {
                    // 회차 구조에서 현재 회차 데이터 가져오기
                    const roundData = row.history?.[currentRound] || { values: row.values || [] };
                    const values = roundData.values || [];
                    
                    return `
                        <div class="apple-card !bg-gray-50 p-4">
                            <div class="grid gap-4" style="grid-template-columns: ${sheet.columns.map((col, idx) => {
                                if(idx === 0) return '200px';
                                const colType = sheet.columnTypes[idx] || 'text';
                                if(colType === 'button') return 'auto';
                                if(colType === 'checkbox') return '80px';
                                return '1fr';
                            }).join(' ')}${!sheet.useGuildMembers ? ' 50px' : ''};">
                                ${sheet.columns.map((colName, colIdx) => {
                                    const colType = sheet.columnTypes[colIdx] || 'text';
                                    const val = values[colIdx] !== undefined ? values[colIdx] : getGeneralDefaultValue(sheet, colIdx, colType);
                                    
                                    // 첫 번째 컬럼 (길드원 이름)은 특별 처리
                                    if(colIdx === 0) {
                                        return `
                                            <div>
                                                <label class="text-xs text-gray-500 block mb-1">${colName}</label>
                                                <div class="font-bold text-emerald-700">${val}</div>
                                            </div>
                                        `;
                                    }
                                    
                                    if(colType === 'button') {
                                        const options = sheet.buttonOptions?.[colName] || ['옵션1', '옵션2'];
                                        return `
                                            <div>
                                                <label class="text-xs text-gray-500 block mb-1">${colName}</label>
                                                <div class="inline-flex gap-1 bg-white rounded-lg p-1">
                                                    ${options.map(opt => `
                                                        <button onclick="updateGeneralCell('${sheet.id}', ${rowIdx}, ${colIdx}, '${opt}')"
                                                                class="px-3 py-1.5 rounded-md font-semibold text-xs transition-all ${val === opt ? 'bg-emerald-600 text-white' : 'text-gray-500 hover:bg-gray-100'}">
                                                            ${opt}
                                                        </button>
                                                    `).join('')}
                                                </div>
                                            </div>
                                        `;
                                    } else if(colType === 'checkbox') {
                                        return `
                                            <div class="text-center">
                                                <label class="text-xs text-gray-500 block mb-1">${colName}</label>
                                                <input type="checkbox" 
                                                       ${val === 'true' || val === true ? 'checked' : ''}
                                                       onchange="updateGeneralCell('${sheet.id}', ${rowIdx}, ${colIdx}, this.checked ? 'true' : 'false')"
                                                       class="w-5 h-5 cursor-pointer accent-emerald-600">
                                            </div>
                                        `;
                                    } else {
                                        return `
                                            <div>
                                                <label class="text-xs text-gray-500 block mb-1">${colName}</label>
                                                <input type="${colType}" 
                                                       value="${val}" 
                                                       onchange="updateGeneralCell('${sheet.id}', ${rowIdx}, ${colIdx}, this.value)"
                                                       class="w-full font-bold !bg-white text-center">
                                            </div>
                                        `;
                                    }
                                }).join('')}
                                ${!sheet.useGuildMembers ? `
                                    <div class="flex items-end">
                                        <button onclick="deleteGeneralRow('${sheet.id}', ${rowIdx})" class="delete-btn w-full">
                                            <i class="ri-close-line"></i>
                                        </button>
                                    </div>
                                ` : ''}
                            </div>
                            ${sheet.calculation?.type !== 'none' ? `
                                <div class="mt-3 pt-3 border-t border-gray-200 flex justify-between items-center">
                                    <span class="text-xs text-gray-500">${sheet.calculation.resultColumn || '결과'}</span>
                                    <span class="text-lg font-black text-emerald-600">${calculateGeneralRowResult(sheet, roundData)}</span>
                                </div>
                            ` : ''}
                        </div>
                    `;
                }).join('') : `
                    <div class="text-center py-8 text-gray-400">
                        ${sheet.useGuildMembers ? '대시보드에서 길드원을 추가하세요' : '+ 버튼을 눌러 행을 추가하세요'}
                    </div>
                `}
            </div>
            
            ${sheet.data.length > 0 && sheet.calculation?.type !== 'none' ? `
                <div class="mt-6 p-4 bg-emerald-50 rounded-xl sheet-content">
                    <div class="flex justify-between items-center">
                        <span class="text-sm font-bold text-gray-600">전체 ${getCalcTypeLabel(sheet.calculation.type)}</span>
                        <span class="text-2xl font-black text-emerald-600">${calculateGeneralSheetTotal(sheet)}</span>
                    </div>
                </div>
            ` : ''}
        </div>
    `;
}

function getCalcTypeLabel(type) {
    const labels = {
        'average': '평균',
        'sum': '합계',
        'max': '최대값',
        'min': '최소값',
        'count': '개수'
    };
    return labels[type] || '';
}

function calculateGeneralRowResult(sheet, row) {
    const calc = sheet.calculation;
    if(!calc || calc.type === 'none') return '';
    
    const targetValues = calc.targetColumns.map(idx => Number(row.values[idx]) || 0);
    
    switch(calc.type) {
        case 'average':
            return (targetValues.reduce((a,b) => a+b, 0) / targetValues.length).toFixed(2);
        case 'sum':
            return targetValues.reduce((a,b) => a+b, 0).toLocaleString();
        case 'max':
            return Math.max(...targetValues).toLocaleString();
        case 'min':
            return Math.min(...targetValues).toLocaleString();
        case 'count':
            return targetValues.filter(v => v > 0).length;
        default:
            return '';
    }
}

function calculateGeneralSheetTotal(sheet) {
    const calc = sheet.calculation;
    if(!calc || calc.type === 'none' || sheet.data.length === 0) return '0';
    
    const currentRound = sheet.currentRound || 1;
    const allValues = sheet.data.map(row => {
        if(!row) return 0;
        const rowValues = getGeneralRowValues(sheet, row, currentRound);
        const targetValues = calc.targetColumns.map(idx => Number(rowValues[idx]) || 0);
        switch(calc.type) {
            case 'average':
                return targetValues.reduce((a,b) => a+b, 0) / targetValues.length;
            case 'sum':
                return targetValues.reduce((a,b) => a+b, 0);
            case 'max':
                return Math.max(...targetValues);
            case 'min':
                return Math.min(...targetValues);
            default:
                return 0;
        }
    });
    
    if(calc.type === 'average') {
        return (allValues.reduce((a,b) => a+b, 0) / allValues.length).toFixed(2);
    } else if(calc.type === 'sum') {
        return allValues.reduce((a,b) => a+b, 0).toLocaleString();
    } else if(calc.type === 'max') {
        return Math.max(...allValues).toLocaleString();
    } else if(calc.type === 'min') {
        return Math.min(...allValues).toLocaleString();
    }
    
    return '0';
}

function addGeneralRow(sheetId) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    
    const defaultValues = sheet.columnTypes.map((type, idx) => {
        return getGeneralDefaultValue(sheet, idx, type);
    });
    
    if(sheet.rounds) {
        const history = {};
        sheet.rounds.forEach(round => {
            history[round.id] = { values: [...defaultValues] };
        });
        sheet.data.push({ history: history });
    } else {
        sheet.data.push({ values: defaultValues });
    }
    save();
}

function updateGeneralCell(sheetId, rowIdx, colIdx, value) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    
    // 회차 구조 지원
    if(sheet.rounds) {
        const currentRound = sheet.currentRound || 1;
        if(!sheet.data[rowIdx].history) sheet.data[rowIdx].history = {};
        if(!sheet.data[rowIdx].history[currentRound]) {
            sheet.data[rowIdx].history[currentRound] = { values: [] };
        }
        sheet.data[rowIdx].history[currentRound].values[colIdx] = value;
    } else {
        sheet.data[rowIdx].values[colIdx] = value;
    }
    save();
}

function deleteGeneralRow(sheetId, rowIdx) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    
    sheet.data.splice(rowIdx, 1);
    save();
}

function calculateSiegeAverage(sheet) {
    if(sheet.data.length === 0) return 0;
    // 회차 구조 확인
    if(!sheet.rounds) {
        const total = sheet.data.reduce((sum, member) => {
            return sum + (member.scores.reduce((a,b) => a+b, 0) / 7);
        }, 0);
        return Math.round(total / sheet.data.length);
    }
    // 회차별 데이터
    return calculateSiegeAverageForRound(sheet, sheet.currentRound);
}

function calculateSiegeAverageForRound(sheet, roundId) {
    if(sheet.data.length === 0) return 0;
    const total = sheet.data.reduce((sum, member) => {
        const roundData = member.history?.[roundId] || { scores: [0,0,0,0,0,0,0] };
        const scores = roundData.scores || [0,0,0,0,0,0,0];
        return sum + (scores.reduce((a,b) => a+b, 0) / 7);
    }, 0);
    return Math.round(total / sheet.data.length);
}

function calculateGuildWarTotal(sheet) {
    return sheet.data.reduce((sum, member) => {
        return sum + (member.outer * 20 + member.inner * 35 + member.main * 50);
    }, 0);
}

function calculateTotalWarAverage(sheet) {
    if(sheet.data.length === 0) return 0;
    const total = sheet.data.reduce((sum, member) => sum + member.rank, 0);
    return total / sheet.data.length;
}

function updateGuildwarWinrateMatches(sheetId, value) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    sheet.matchesPerRound = Math.max(1, parseInt(value, 10) || 5);
    save();
}

function updateGuildwarWinrateView(sheetId, value) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    sheet.viewMode = value === 'season' ? 'season' : 'round';
    save();
}

function getGuildwarMatchesPerRound() {
    const winrateSheet = allSheets.find(s => s.type === 'guildwar_winrate');
    return Number.isFinite(winrateSheet?.matchesPerRound) ? winrateSheet.matchesPerRound : 5;
}

function updateGuildwarWinrateRate(sheetId, memberName, value) {
    const sheet = allSheets.find(s => s.id === sheetId);
    const guildwarSheet = allSheets.find(s => s.type === 'guildwar');
    if(!sheet || !guildwarSheet) return;
    const total = Math.max(1, sheet.matchesPerRound || 5);
    const rate = Math.max(0, Math.min(100, parseInt(value, 10) || 0));
    const wins = Math.max(0, Math.min(total, Math.round((rate / 100) * total)));
    const member = guildwarSheet.data.find(m => m.name === memberName);
    if(!member) return;
    const currentRound = guildwarSheet.currentRound || 1;

    let outer = 0;
    let inner = 0;
    let main = 0;
    if(guildwarSheet.rounds) {
        if(!member.history) member.history = {};
        if(!member.history[currentRound]) {
            member.history[currentRound] = { outer: 0, inner: 0, main: 0 };
        }
        const roundData = member.history[currentRound];
        const existingTotal = (roundData.outer || 0) + (roundData.inner || 0) + (roundData.main || 0);
        if(existingTotal > 0) {
            outer = Math.round(wins * (roundData.outer || 0) / existingTotal);
            inner = Math.round(wins * (roundData.inner || 0) / existingTotal);
            main = wins - outer - inner;
        } else {
            const base = Math.floor(wins / 3);
            const remainder = wins - base * 3;
            outer = base + (remainder > 0 ? 1 : 0);
            inner = base + (remainder > 1 ? 1 : 0);
            main = base;
        }
        if(main < 0) {
            const overflow = (outer + inner) - wins;
            if(overflow > 0) {
                const reduceInner = Math.min(inner, overflow);
                inner -= reduceInner;
                outer = Math.max(0, outer - (overflow - reduceInner));
            }
            main = Math.max(0, wins - outer - inner);
        }
        roundData.outer = outer;
        roundData.inner = inner;
        roundData.main = main;
        member.outer = outer;
        member.inner = inner;
        member.main = main;
    } else {
        const existingTotal = (member.outer || 0) + (member.inner || 0) + (member.main || 0);
        if(existingTotal > 0) {
            outer = Math.round(wins * (member.outer || 0) / existingTotal);
            inner = Math.round(wins * (member.inner || 0) / existingTotal);
            main = wins - outer - inner;
        } else {
            const base = Math.floor(wins / 3);
            const remainder = wins - base * 3;
            outer = base + (remainder > 0 ? 1 : 0);
            inner = base + (remainder > 1 ? 1 : 0);
            main = base;
        }
        if(main < 0) {
            const overflow = (outer + inner) - wins;
            if(overflow > 0) {
                const reduceInner = Math.min(inner, overflow);
                inner -= reduceInner;
                outer = Math.max(0, outer - (overflow - reduceInner));
            }
            main = Math.max(0, wins - outer - inner);
        }
        member.outer = outer;
        member.inner = inner;
        member.main = main;
    }

    save();
}

function calculateExpeditionAverageForRound(sheet, roundId) {
    if(sheet.data.length === 0) return 0;
    const total = sheet.data.reduce((sum, member) => {
        const roundData = member.history?.[roundId] || { total: 0 };
        return sum + (Number(roundData.total) || 0);
    }, 0);
    return Math.round(total / sheet.data.length);
}

function deleteSheet(sheetId) {
    if(!confirm('이 시트를 삭제하시겠습니까?')) return;
    allSheets = allSheets.filter(s => s.id !== sheetId);
    save();
}

// 시트 접기/펼치기 함수
function toggleSheetCollapse(sheetId) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    
    sheet.collapsed = !sheet.collapsed;
    save();
}

// 시트 편집 함수들
function updateSheetName(sheetId, newName) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    sheet.name = newName;
    save();
}

function showEditSheetDialog(sheetId) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    
    let modalContent = '';
    
    if(sheet.type === 'general') {
        const scoreColumns = sheet.columns
            .map((col, idx) => ({ col, idx, type: sheet.columnTypes[idx] }))
            .filter(item => item.type === 'number');
        const scoreSection = sheet.useGuildMembers ? (
            scoreColumns.length > 0 ? scoreColumns.map(({ col }) => {
                const config = getScoreContributionColumnConfig(sheet, col);
                return `
                    <div class="border border-gray-200 rounded-lg p-3 bg-white">
                        <div class="flex items-center gap-2 mb-3">
                            <div class="font-semibold text-gray-700">${col}</div>
                            <label class="ml-auto text-xs font-bold text-gray-500 flex items-center gap-2">
                                <input type="checkbox" ${config.enabled ? 'checked' : ''}
                                       onchange="updateScoreContributionEnabled('${sheetId}', '${col}', this.checked)"
                                       class="accent-blue-600">
                                총점 반영
                            </label>
                        </div>
                        <div class="grid grid-cols-1 md:grid-cols-3 gap-2">
                            <select onchange="updateScoreContributionMode('${sheetId}', '${col}', this.value)" class="w-full !bg-gray-50">
                                <option value="high_positive" ${config.mode === 'high_positive' ? 'selected' : ''}>높을수록 +</option>
                                <option value="high_negative" ${config.mode === 'high_negative' ? 'selected' : ''}>높을수록 -</option>
                                <option value="low_positive" ${config.mode === 'low_positive' ? 'selected' : ''}>낮을수록 +</option>
                                <option value="low_negative" ${config.mode === 'low_negative' ? 'selected' : ''}>낮을수록 -</option>
                            </select>
                            <input type="number" step="0.1" value="${config.weight ?? 1}"
                                   onchange="updateScoreContributionWeight('${sheetId}', '${col}', this.value)"
                                   class="w-full !bg-gray-50" placeholder="가중치">
                            <div class="text-xs text-gray-400 flex items-center">
                                현재 회차 값 기준 자동 정규화
                            </div>
                        </div>
                    </div>
                `;
            }).join('') : '<p class="text-sm text-gray-500">숫자 타입 컬럼이 없습니다.</p>'
        ) : '<p class="text-sm text-gray-500">길드원 연동 시트에서만 총점 관여 설정이 가능합니다.</p>';
        
        // 일반 시트 편집 (기존 로직)
        modalContent = `
            <div class="space-y-6">
                <!-- 컬럼 목록 -->
                <div>
                    <h3 class="text-lg font-bold mb-4">컬럼 관리</h3>
                    <div id="column-list" class="space-y-3">
                        ${sheet.columns.map((col, idx) => {
                            const isButton = sheet.columnTypes[idx] === 'button';
                            const options = isButton ? (sheet.buttonOptions?.[col] || ['옵션1', '옵션2']) : [];
                            return `
                            <div class="border border-gray-200 rounded-lg p-3 bg-white">
                                <div class="flex gap-2 items-center mb-2">
                                    <input type="text" value="${col}" 
                                           onchange="updateColumnName('${sheetId}', ${idx}, this.value)"
                                           class="flex-1 !bg-gray-50">
                                    <select onchange="updateColumnType('${sheetId}', ${idx}, this.value)" class="w-32 !bg-gray-50">
                                        <option value="text" ${sheet.columnTypes[idx] === 'text' ? 'selected' : ''}>텍스트</option>
                                        <option value="number" ${sheet.columnTypes[idx] === 'number' ? 'selected' : ''}>숫자</option>
                                        <option value="button" ${sheet.columnTypes[idx] === 'button' ? 'selected' : ''}>버튼</option>
                                        <option value="checkbox" ${sheet.columnTypes[idx] === 'checkbox' ? 'selected' : ''}>체크박스</option>
                                    </select>
                                    ${idx > 0 ? `
                                        <button onclick="deleteColumn('${sheetId}', ${idx})" class="delete-btn">
                                            <i class="ri-delete-bin-line"></i>
                                        </button>
                                    ` : '<div class="w-8"></div>'}
                                </div>
                                ${isButton ? `
                                    <div class="pl-2 border-l-2 border-blue-200 ml-2">
                                        <label class="text-xs font-bold text-gray-500 block mb-2">버튼 옵션 값</label>
                                        <div class="space-y-2">
                                            ${options.map((opt, optIdx) => `
                                                <div class="flex gap-2 items-center">
                                                    <input type="text" value="${opt}" 
                                                           onchange="updateButtonOption('${sheetId}', '${col}', ${optIdx}, this.value)"
                                                           placeholder="옵션 ${optIdx + 1}"
                                                           class="flex-1 !bg-blue-50 text-sm">
                                                    ${options.length > 2 ? `
                                                        <button onclick="deleteButtonOption('${sheetId}', '${col}', ${optIdx})" class="text-red-500 text-xs">
                                                            <i class="ri-close-circle-line"></i>
                                                        </button>
                                                    ` : ''}
                                                </div>
                                            `).join('')}
                                            <button onclick="addButtonOption('${sheetId}', '${col}')" class="text-xs text-blue-600 hover:text-blue-700">
                                                <i class="ri-add-line"></i> 옵션 추가
                                            </button>
                                        </div>
                                    </div>
                                ` : ''}
                            </div>
                        `}).join('')}
                    </div>
                    <button onclick="addColumn('${sheetId}')" class="mt-4 w-full py-2 bg-blue-600 text-white rounded-lg font-bold">
                        <i class="ri-add-line"></i> 컬럼 추가
                    </button>
                </div>
                
                <!-- 계산 설정 -->
                <div>
                    <h3 class="text-lg font-bold mb-4">계산 설정</h3>
                    <select id="calc-type-${sheetId}" onchange="updateCalculationType('${sheetId}', this.value)" class="w-full !bg-gray-50">
                        <option value="none" ${sheet.calculation?.type === 'none' ? 'selected' : ''}>계산 안 함</option>
                        <option value="sum" ${sheet.calculation?.type === 'sum' ? 'selected' : ''}>합계</option>
                        <option value="average" ${sheet.calculation?.type === 'average' ? 'selected' : ''}>평균</option>
                        <option value="max" ${sheet.calculation?.type === 'max' ? 'selected' : ''}>최대값</option>
                        <option value="min" ${sheet.calculation?.type === 'min' ? 'selected' : ''}>최소값</option>
                    </select>
                </div>
                
                <!-- 총점 관여 -->
                <div>
                    <h3 class="text-lg font-bold mb-4">총점 관여</h3>
                    <p class="text-xs text-gray-500 mb-3">숫자 컬럼만 지원하며, 길드원 연동 시트에서만 적용됩니다.</p>
                    <div class="space-y-3">
                        ${scoreSection}
                    </div>
                </div>
            </div>
        `;
    } else if(sheet.type === 'siege') {
        // 공성전 시트 편집
        modalContent = `
            <div class="space-y-6">
                <div>
                    <h3 class="text-lg font-bold mb-4">공성전 설정</h3>
                    <div class="space-y-4">
                        <div>
                            <label class="block text-sm font-bold mb-2">커트라인</label>
                            <input type="number" value="${sheet.cutoff || 0}" 
                                   onchange="updateSiegeCutoff('${sheetId}', this.value)"
                                   class="w-full !bg-gray-50">
                            <p class="text-xs text-gray-400 mt-1">평균이 이 값보다 낮으면 빨간색으로 강조됩니다</p>
                        </div>
                        <div>
                            <label class="block text-sm font-bold mb-2">길드 이름</label>
                            <input type="text" value="${sheet.guildName || ''}" 
                                   onchange="updateSheetGuildName('${sheetId}', this.value)"
                                   placeholder="길드 이름" 
                                   class="w-full !bg-gray-50">
                        </div>
                    </div>
                </div>
            </div>
        `;
    } else if(sheet.type === 'guildwar') {
        // 길드전 시트 편집
        modalContent = `
            <div class="space-y-6">
                <div>
                    <h3 class="text-lg font-bold mb-4">길드전 설정</h3>
                    <div class="space-y-4">
                        <div>
                            <label class="block text-sm font-bold mb-2">점수 가중치</label>
                            <div class="grid grid-cols-3 gap-4">
                                <div>
                                    <label class="block text-xs text-gray-500 mb-1">외성</label>
                                    <input type="number" value="${sheet.weights?.outer || 20}" 
                                           onchange="updateGuildWarWeight('${sheetId}', 'outer', this.value)"
                                           class="w-full !bg-gray-50">
                                </div>
                                <div>
                                    <label class="block text-xs text-gray-500 mb-1">내성</label>
                                    <input type="number" value="${sheet.weights?.inner || 35}" 
                                           onchange="updateGuildWarWeight('${sheetId}', 'inner', this.value)"
                                           class="w-full !bg-gray-50">
                                </div>
                                <div>
                                    <label class="block text-xs text-gray-500 mb-1">본성</label>
                                    <input type="number" value="${sheet.weights?.main || 50}" 
                                           onchange="updateGuildWarWeight('${sheetId}', 'main', this.value)"
                                           class="w-full !bg-gray-50">
                                </div>
                            </div>
                            <p class="text-xs text-gray-400 mt-2">총점 = (외성 × ${sheet.weights?.outer || 20}) + (내성 × ${sheet.weights?.inner || 35}) + (본성 × ${sheet.weights?.main || 50})</p>
                        </div>
                        <div>
                            <label class="block text-sm font-bold mb-2">대시보드 반영 기준</label>
                            <select onchange="updateGuildwarDashboardMetric('${sheetId}', this.value)" class="w-full !bg-gray-50">
                                <option value="score" ${sheet.dashboardMetric !== 'winrate' ? 'selected' : ''}>길드전 총점</option>
                                <option value="winrate" ${sheet.dashboardMetric === 'winrate' ? 'selected' : ''}>길드전 승률</option>
                            </select>
                            <p class="text-xs text-gray-400 mt-2">대시보드 종합 점수에 반영할 기준을 선택합니다.</p>
                        </div>
                        <div>
                            <label class="block text-sm font-bold mb-2">길드 이름</label>
                            <input type="text" value="${sheet.guildName || ''}" 
                                   onchange="updateSheetGuildName('${sheetId}', this.value)"
                                   placeholder="길드 이름" 
                                   class="w-full !bg-gray-50">
                        </div>
                    </div>
                </div>
            </div>
        `;
    } else if(sheet.type === 'totalwar') {
        // 총력전 시트 편집
        modalContent = `
            <div class="space-y-6">
                <div>
                    <h3 class="text-lg font-bold mb-4">총력전 설정</h3>
                    <div class="space-y-4">
                        <div>
                            <label class="block text-sm font-bold mb-2">길드 이름</label>
                            <input type="text" value="${sheet.guildName || ''}" 
                                   onchange="updateSheetGuildName('${sheetId}', this.value)"
                                   placeholder="길드 이름" 
                                   class="w-full !bg-gray-50">
                        </div>
                    </div>
                </div>
            </div>
        `;
    } else if(sheet.type === 'expedition') {
        // 강림 원정대 시트 편집
        modalContent = `
            <div class="space-y-6">
                <div>
                    <h3 class="text-lg font-bold mb-4">강림 원정대 설정</h3>
                    <div class="space-y-4">
                        <div>
                            <label class="block text-sm font-bold mb-2">총점 커트라인</label>
                            <input type="number" value="${sheet.cutoff || 0}" 
                                   onchange="updateExpeditionCutoff('${sheetId}', this.value)"
                                   class="w-full !bg-gray-50">
                            <p class="text-xs text-gray-400 mt-1">총점이 이 값보다 낮으면 빨간색으로 강조됩니다</p>
                        </div>
                        <div>
                            <label class="block text-sm font-bold mb-2">길드 이름</label>
                            <input type="text" value="${sheet.guildName || ''}" 
                                   onchange="updateSheetGuildName('${sheetId}', this.value)"
                                   placeholder="길드 이름" 
                                   class="w-full !bg-gray-50">
                        </div>
                    </div>
                </div>
            </div>
        `;
    } else if(sheet.type === 'ranking') {
        // 랭킹 시트 편집
        modalContent = `
            <div class="space-y-6">
                <div>
                    <h3 class="text-lg font-bold mb-4">랭킹 설정</h3>
                    <div class="space-y-4">
                        <div>
                            <label class="block text-sm font-bold mb-2">길드 이름</label>
                            <input type="text" value="${sheet.guildName || ''}" 
                                   onchange="updateSheetGuildName('${sheetId}', this.value)"
                                   placeholder="길드 이름" 
                                   class="w-full !bg-gray-50">
                        </div>
                    </div>
                </div>
            </div>
        `;
    }
    
    // 모달 생성
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[2000]';
    modal.innerHTML = `
        <div class="apple-card p-8 max-w-2xl w-full max-h-[80vh] overflow-y-auto">
            <div class="flex justify-between items-center mb-6">
                <h2 class="text-2xl font-bold">시트 편집: ${sheet.name}</h2>
                <button onclick="this.closest('.fixed').remove()" class="text-gray-400 hover:text-black">
                    <i class="ri-close-line text-2xl"></i>
                </button>
            </div>
            
            ${modalContent}
            
            <div class="mt-6 flex gap-2">
                <button onclick="this.closest('.fixed').remove()" class="flex-1 py-3 bg-gray-200 rounded-xl font-bold">
                    닫기
                </button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
}

function updateColumnName(sheetId, colIdx, newName) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    
    const oldName = sheet.columns[colIdx];
    sheet.columns[colIdx] = newName;
    
    // buttonOptions 키도 업데이트
    if(sheet.buttonOptions && sheet.buttonOptions[oldName]) {
        sheet.buttonOptions[newName] = sheet.buttonOptions[oldName];
        delete sheet.buttonOptions[oldName];
    }
    
    if(sheet.scoreContribution?.columns?.[oldName]) {
        sheet.scoreContribution.columns[newName] = sheet.scoreContribution.columns[oldName];
        delete sheet.scoreContribution.columns[oldName];
    }
    
    save();
}

function updateColumnType(sheetId, colIdx, newType) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    
    const colName = sheet.columns[colIdx];
    sheet.columnTypes[colIdx] = newType;
    if(!sheet.buttonOptions) sheet.buttonOptions = {};
    
    // 버튼 타입이면 기본 옵션 추가
    if(newType === 'button' && !sheet.buttonOptions[colName]) {
        sheet.buttonOptions[colName] = ['옵션1', '옵션2'];
    }
    
    if(newType !== 'number' && sheet.scoreContribution?.columns?.[colName]) {
        sheet.scoreContribution.columns[colName].enabled = false;
    }
    
    // 모든 행의 해당 컬럼 값을 기본값으로 초기화
    const defaultValue = newType === 'number' ? 0 : getGeneralDefaultValue(sheet, colIdx, newType);
    sheet.data.forEach(row => {
        forEachGeneralRowValues(sheet, row, values => {
            values[colIdx] = defaultValue;
        });
    });
    
    save();
}

function addColumn(sheetId) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    
    const newColName = `새 컬럼 ${sheet.columns.length}`;
    sheet.columns.push(newColName);
    sheet.columnTypes.push('text');
    
    // 모든 행에 빈 값 추가
    sheet.data.forEach(row => {
        forEachGeneralRowValues(sheet, row, values => {
            values.push('');
        });
    });
    
    save();
    // 모달 다시 렌더링
    document.querySelector('.fixed').remove();
    showEditSheetDialog(sheetId);
}

function deleteColumn(sheetId, colIdx) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    
    if(!confirm(`"${sheet.columns[colIdx]}" 컬럼을 삭제하시겠습니까?`)) return;
    
    const colName = sheet.columns[colIdx];
    
    // 컬럼 삭제
    sheet.columns.splice(colIdx, 1);
    sheet.columnTypes.splice(colIdx, 1);
    
    // buttonOptions 삭제
    if(sheet.buttonOptions && sheet.buttonOptions[colName]) {
        delete sheet.buttonOptions[colName];
    }
    
    if(sheet.scoreContribution?.columns?.[colName]) {
        delete sheet.scoreContribution.columns[colName];
    }
    
    // 모든 행에서 해당 컬럼 값 삭제
    sheet.data.forEach(row => {
        forEachGeneralRowValues(sheet, row, values => {
            values.splice(colIdx, 1);
        });
    });
    
    save();
    // 모달 다시 렌더링
    document.querySelector('.fixed').remove();
    showEditSheetDialog(sheetId);
}

function updateCalculationType(sheetId, calcType) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    
    sheet.calculation.type = calcType;
    
    if(calcType !== 'none') {
        // 숫자 컬럼들을 자동으로 계산 대상으로 설정
        sheet.calculation.targetColumns = sheet.columnTypes
            .map((type, idx) => type === 'number' ? idx : -1)
            .filter(idx => idx !== -1);
    }
    
    save();
}

function updateButtonOption(sheetId, columnName, optionIndex, newValue) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    if(!sheet.buttonOptions) sheet.buttonOptions = {};
    if(!sheet.buttonOptions[columnName]) {
        sheet.buttonOptions[columnName] = ['옵션1', '옵션2'];
    }
    
    const oldValue = sheet.buttonOptions[columnName][optionIndex];
    sheet.buttonOptions[columnName][optionIndex] = newValue;
    
    // 모든 행에서 이전 옵션 값을 새 옵션 값으로 업데이트
    const colIdx = sheet.columns.indexOf(columnName);
    if(colIdx !== -1) {
        sheet.data.forEach(row => {
            forEachGeneralRowValues(sheet, row, values => {
                if(values[colIdx] === oldValue) {
                    values[colIdx] = newValue;
                }
            });
        });
    }
    
    save();
}

function addButtonOption(sheetId, columnName) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    
    if(!sheet.buttonOptions) sheet.buttonOptions = {};
    if(!sheet.buttonOptions[columnName]) {
        sheet.buttonOptions[columnName] = [];
    }
    
    const newOptionName = `옵션${sheet.buttonOptions[columnName].length + 1}`;
    sheet.buttonOptions[columnName].push(newOptionName);
    
    save();
    
    // 모달 다시 렌더링
    document.querySelector('.fixed').remove();
    showEditSheetDialog(sheetId);
}

function deleteButtonOption(sheetId, columnName, optionIndex) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet || !sheet.buttonOptions || !sheet.buttonOptions[columnName]) return;
    
    if(sheet.buttonOptions[columnName].length <= 2) {
        alert('최소 2개의 옵션이 필요합니다.');
        return;
    }
    
    const deletedValue = sheet.buttonOptions[columnName][optionIndex];
    sheet.buttonOptions[columnName].splice(optionIndex, 1);
    
    // 모든 행에서 삭제된 옵션 값을 첫 번째 옵션으로 변경
    const colIdx = sheet.columns.indexOf(columnName);
    if(colIdx !== -1) {
        const firstOption = sheet.buttonOptions[columnName][0];
        sheet.data.forEach(row => {
            forEachGeneralRowValues(sheet, row, values => {
                if(values[colIdx] === deletedValue) {
                    values[colIdx] = firstOption;
                }
            });
        });
    }
    
    save();
    
    // 모달 다시 렌더링
    document.querySelector('.fixed').remove();
    showEditSheetDialog(sheetId);
}

function updateScoreContributionEnabled(sheetId, columnName, enabled) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    const config = getScoreContributionColumnConfig(sheet, columnName);
    config.enabled = !!enabled;
    save();
}

function updateScoreContributionMode(sheetId, columnName, mode) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    const config = getScoreContributionColumnConfig(sheet, columnName);
    config.mode = mode;
    save();
}

function updateScoreContributionWeight(sheetId, columnName, value) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    const config = getScoreContributionColumnConfig(sheet, columnName);
    const parsed = Number(value);
    config.weight = Number.isNaN(parsed) ? 0 : parsed;
    save();
}

function updateGuildWarWeight(sheetId, weightType, value) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    
    if(!sheet.weights) {
        sheet.weights = { outer: 20, inner: 35, main: 50 };
    }
    
    sheet.weights[weightType] = Number(value) || 0;
    save();
}

function updateGuildwarDashboardMetric(sheetId, value) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    sheet.dashboardMetric = value === 'winrate' ? 'winrate' : 'score';
    save();
}

function handleDeleteCommand(message) {
    if(allSheets.length === 0) {
        addChatMessage('❌ 삭제할 시트가 없습니다.', 'ai');
        return;
    }
    
    if(message.includes('모든') || message.includes('전체')) {
        if(confirm('모든 시트를 삭제하시겠습니까?')) {
            allSheets = [];
            save();
            addChatMessage('✅ 모든 시트를 삭제했습니다.', 'ai');
        }
        return;
    }
    
    for(let sheet of allSheets) {
        if(message.includes(sheet.name)) {
            allSheets = allSheets.filter(s => s.id !== sheet.id);
            save();
            addChatMessage(`✅ "${sheet.name}" 시트를 삭제했습니다.`, 'ai');
            return;
        }
    }
    
    addChatMessage('❌ 삭제할 시트를 찾을 수 없습니다.', 'ai');
}

function handleRenameCommand(message) {
    // 예시: "홍길동 이름 변경", "홍길동을 길동이로 이름 바꿔"
    const directMatch = message.match(/(.+?)\s*(?:을|를)?\s*([^\s]+)\s*(?:으로|로)\s*(?:이름\s*)?(?:바꿔|변경)/);
    if(directMatch) {
        const oldName = directMatch[1].trim();
        const newName = directMatch[2].trim();
        renameMember(oldName, newName);
        return;
    }
    
    // "이름 변경"만 입력된 경우, 선택 UI 유도
    addChatMessage('변경할 길드원과 새 이름을 입력해주세요. 예) "홍길동을 길동이로 이름 변경"', 'ai');
}

function handleAnalysisCommand(message) {
    const dataTab = document.querySelectorAll('.nav-item')[2];
    switchTab('data', dataTab);
    addChatMessage('📊 데이터 분석 화면으로 이동했습니다.', 'ai');
}

function renderAnalytics() {
    // 데이터 분석 탭 제거됨 - 개인 분석으로 대체
}

function showMemberAnalysis(memberName) {
    // 길드원의 데이터 수집
    const siegeSheet = allSheets.find(s => s.type === 'siege');
    const guildwarSheet = allSheets.find(s => s.type === 'guildwar');
    const totalwarSheet = allSheets.find(s => s.type === 'totalwar');
    
    // 개인 점수
    let siegeScore = 0;
    let guildwarScore = 0;
    let totalwarRank = 100;
    
    // 공성전 점수 (현재 회차)
    if(siegeSheet) {
        const member = siegeSheet.data.find(m => m.name === memberName);
        if(member) {
            if(siegeSheet.rounds) {
                const currentRound = siegeSheet.currentRound || 1;
                const roundData = member.history?.[currentRound] || { scores: [0,0,0,0,0,0,0] };
                const scores = roundData.scores || [0,0,0,0,0,0,0];
                siegeScore = scores.reduce((a,b) => a+b, 0) / 7;
            } else {
                siegeScore = member.scores.reduce((a,b) => a+b, 0) / 7;
            }
        }
    }
    
    // 길드전 점수 (현재 회차)
    if(guildwarSheet) {
        const weights = guildwarSheet.weights || { outer: 20, inner: 35, main: 50 };
        const member = guildwarSheet.data.find(m => m.name === memberName);
        if(member) {
            if(guildwarSheet.rounds) {
                const currentRound = guildwarSheet.currentRound || 1;
                const roundData = member.history?.[currentRound] || { outer: 0, inner: 0, main: 0 };
                guildwarScore = roundData.outer * weights.outer + roundData.inner * weights.inner + roundData.main * weights.main;
            } else {
                guildwarScore = member.outer * weights.outer + member.inner * weights.inner + member.main * weights.main;
            }
        }
    }
    
    // 총력전 순위 (현재 회차)
    if(totalwarSheet) {
        const member = totalwarSheet.data.find(m => m.name === memberName);
        if(member) {
            if(totalwarSheet.rounds) {
                const currentRound = totalwarSheet.currentRound || 1;
                const roundData = member.history?.[currentRound] || { rank: 100 };
                totalwarRank = roundData.rank;
            } else {
                totalwarRank = member.rank;
            }
        }
    }
    
    // 길드 평균 계산 (현재 회차)
    let avgSiege = 0;
    if(siegeSheet && siegeSheet.data.length > 0) {
        const total = siegeSheet.data.reduce((sum, m) => {
            if(siegeSheet.rounds) {
                const currentRound = siegeSheet.currentRound || 1;
                const roundData = m.history?.[currentRound] || { scores: [0,0,0,0,0,0,0] };
                const scores = roundData.scores || [0,0,0,0,0,0,0];
                return sum + (scores.reduce((a,b) => a+b, 0) / 7);
            } else {
                return sum + (m.scores.reduce((a,b) => a+b, 0) / 7);
            }
        }, 0);
        avgSiege = total / siegeSheet.data.length;
    }
    
    let avgGuildwar = 0;
    if(guildwarSheet && guildwarSheet.data.length > 0) {
        const weights = guildwarSheet.weights || { outer: 20, inner: 35, main: 50 };
        const total = guildwarSheet.data.reduce((sum, m) => {
            if(guildwarSheet.rounds) {
                const currentRound = guildwarSheet.currentRound || 1;
                const roundData = m.history?.[currentRound] || { outer: 0, inner: 0, main: 0 };
                return sum + (roundData.outer * weights.outer + roundData.inner * weights.inner + roundData.main * weights.main);
            } else {
                return sum + (m.outer * weights.outer + m.inner * weights.inner + m.main * weights.main);
            }
        }, 0);
        avgGuildwar = total / guildwarSheet.data.length;
    }
    
    let avgTotalwar = 100;
    if(totalwarSheet && totalwarSheet.data.length > 0) {
        const total = totalwarSheet.data.reduce((sum, m) => {
            if(totalwarSheet.rounds) {
                const currentRound = totalwarSheet.currentRound || 1;
                const roundData = m.history?.[currentRound] || { rank: 100 };
                return sum + roundData.rank;
            } else {
                return sum + m.rank;
            }
        }, 0);
        avgTotalwar = total / totalwarSheet.data.length;
    }
    
    // 모달 표시
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[2000] p-8';
    modal.innerHTML = `
        <div class="apple-card p-8 max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div class="flex justify-between items-start mb-8">
                <div>
                    <h2 class="text-3xl font-bold mb-2">${memberName} 길드원 분석</h2>
                    <p class="text-gray-500">길드 평균과 비교한 개인 성과 분석</p>
                </div>
                <button onclick="this.closest('.fixed').remove()" class="text-gray-400 hover:text-gray-600">
                    <i class="ri-close-line text-2xl"></i>
                </button>
            </div>
            
            <!-- 육각 그래프 -->
            <div class="apple-card p-8 mb-8 bg-gradient-to-br from-blue-50 to-purple-50">
                <canvas id="member-radar-chart" width="400" height="400"></canvas>
            </div>
            
            <!-- 총력전 점수 그래프 -->
            <div class="apple-card p-8 mb-8">
                <div class="flex justify-between items-center mb-6">
                    <h3 class="text-xl font-bold">총력전 순위 현황</h3>
                    <div class="text-sm text-gray-500">
                        커트라인: 상위 <span class="font-bold text-amber-600">${window.totalwarCutoff}%</span>
                    </div>
                </div>
                <canvas id="totalwar-bar-chart" width="600" height="300"></canvas>
                ${totalwarRank > window.totalwarCutoff ? `
                <div class="mt-6 p-4 bg-red-50 border-2 border-red-300 rounded-xl">
                    <div class="flex items-start gap-3">
                        <i class="ri-error-warning-line text-2xl text-red-600 flex-shrink-0"></i>
                        <div>
                            <h4 class="font-bold text-red-800 mb-1">⚠️ 커트라인 미달</h4>
                            <p class="text-sm text-red-700">
                                현재 순위(${totalwarRank}%)가 커트라인(상위 ${window.totalwarCutoff}%)보다 낮습니다. 
                                <strong>${(totalwarRank - window.totalwarCutoff).toFixed(1)}%p</strong> 향상이 필요합니다.
                            </p>
                        </div>
                    </div>
                </div>
                ` : `
                <div class="mt-6 p-4 bg-green-50 border-2 border-green-300 rounded-xl">
                    <div class="flex items-start gap-3">
                        <i class="ri-checkbox-circle-line text-2xl text-green-600 flex-shrink-0"></i>
                        <div>
                            <h4 class="font-bold text-green-800 mb-1">✅ 커트라인 통과</h4>
                            <p class="text-sm text-green-700">
                                현재 순위(${totalwarRank}%)가 커트라인(상위 ${window.totalwarCutoff}%)을 충족합니다. 
                                <strong>${(window.totalwarCutoff - totalwarRank).toFixed(1)}%p</strong> 여유가 있습니다.
                            </p>
                        </div>
                    </div>
                </div>
                `}
            </div>
            
            <!-- 상세 점수 비교 -->
            <div class="grid grid-cols-3 gap-6 mb-8">
                <div class="apple-card p-6 text-center">
                    <i class="ri-castle-line text-4xl text-purple-600 mb-3"></i>
                    <h3 class="text-sm font-bold text-gray-500 mb-2">공성전</h3>
                    <div class="text-3xl font-black text-purple-600 mb-1">${Math.round(siegeScore).toLocaleString()}</div>
                    <div class="text-xs text-gray-400">평균: ${Math.round(avgSiege).toLocaleString()}</div>
                    <div class="mt-2 ${siegeScore >= avgSiege ? 'text-green-600' : 'text-red-600'} text-sm font-bold">
                        ${siegeScore >= avgSiege ? '▲' : '▼'} ${Math.abs(Math.round(siegeScore - avgSiege)).toLocaleString()}
                    </div>
                </div>
                
                <div class="apple-card p-6 text-center">
                    <i class="ri-sword-line text-4xl text-red-600 mb-3"></i>
                    <h3 class="text-sm font-bold text-gray-500 mb-2">길드전</h3>
                    <div class="text-3xl font-black text-red-600 mb-1">${Math.round(guildwarScore).toLocaleString()}</div>
                    <div class="text-xs text-gray-400">평균: ${Math.round(avgGuildwar).toLocaleString()}</div>
                    <div class="mt-2 ${guildwarScore >= avgGuildwar ? 'text-green-600' : 'text-red-600'} text-sm font-bold">
                        ${guildwarScore >= avgGuildwar ? '▲' : '▼'} ${Math.abs(Math.round(guildwarScore - avgGuildwar)).toLocaleString()}
                    </div>
                </div>
                
                <div class="apple-card p-6 text-center">
                    <i class="ri-trophy-line text-4xl text-amber-600 mb-3"></i>
                    <h3 class="text-sm font-bold text-gray-500 mb-2">총력전</h3>
                    <div class="text-3xl font-black text-amber-600 mb-1">${totalwarRank}%</div>
                    <div class="text-xs text-gray-400">평균: ${Math.round(avgTotalwar)}%</div>
                    <div class="mt-2 ${totalwarRank <= avgTotalwar ? 'text-green-600' : 'text-red-600'} text-sm font-bold">
                        ${totalwarRank <= avgTotalwar ? '▲' : '▼'} ${Math.abs(Math.round(totalwarRank - avgTotalwar))}%
                    </div>
                </div>
            </div>
            
            <!-- AI 피드백 -->
            <div class="apple-card p-6 bg-blue-50">
                <div class="flex items-start gap-3 mb-4">
                    <i class="ri-sparkling-line text-2xl text-blue-600"></i>
                    <h3 class="text-lg font-bold text-blue-900">AI 분석 피드백</h3>
                </div>
                <div id="ai-feedback" class="text-gray-700 leading-relaxed">
                    <div class="flex items-center gap-2">
                        <div class="animate-spin rounded-full h-4 w-4 border-2 border-blue-600 border-t-transparent"></div>
                        <span class="text-sm text-gray-500">AI가 분석 중입니다...</span>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    
    // 육각 그래프 그리기
    const ctx = document.getElementById('member-radar-chart');
    new Chart(ctx, {
        type: 'radar',
        data: {
            labels: ['공성전', '길드전', '총력전 (역산)'],
            datasets: [
                {
                    label: memberName,
                    data: [
                        Math.round(siegeScore),
                        Math.round(guildwarScore),
                        100 - totalwarRank  // % 역산 (낮을수록 좋음)
                    ],
                    backgroundColor: 'rgba(0, 113, 227, 0.2)',
                    borderColor: '#0071E3',
                    borderWidth: 3,
                    pointBackgroundColor: '#0071E3',
                    pointBorderColor: '#fff',
                    pointHoverBackgroundColor: '#fff',
                    pointHoverBorderColor: '#0071E3',
                    pointRadius: 6,
                    pointHoverRadius: 8
                },
                {
                    label: '길드 평균',
                    data: [
                        Math.round(avgSiege),
                        Math.round(avgGuildwar),
                        100 - avgTotalwar
                    ],
                    backgroundColor: 'rgba(156, 163, 175, 0.2)',
                    borderColor: '#9CA3AF',
                    borderWidth: 2,
                    borderDash: [5, 5],
                    pointBackgroundColor: '#9CA3AF',
                    pointBorderColor: '#fff',
                    pointRadius: 4
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    display: true,
                    position: 'top',
                    labels: {
                        font: { size: 14, weight: 'bold' },
                        padding: 20
                    }
                }
            },
            scales: {
                r: {
                    beginAtZero: true,
                    grid: { color: '#E5E7EB' },
                    angleLines: { color: '#E5E7EB' },
                    pointLabels: {
                        font: { size: 13, weight: 'bold' },
                        color: '#374151'
                    },
                    ticks: {
                        backdropColor: 'transparent',
                        color: '#9CA3AF',
                        font: { size: 11 }
                    }
                }
            }
        }
    });
    
    // 총력전 라인 차트 그리기 (회차별 성장)
    const totalwarCtx = document.getElementById('totalwar-bar-chart');
    const cutoffValue = window.totalwarCutoff;
    const isBelowCutoff = totalwarRank > cutoffValue;
    
    // 총력전 시트에서 회차 데이터 가져오기
    const totalwarHistory = [];
    const roundLabels = [];
    const avgHistory = [];
    
    if(totalwarSheet && totalwarSheet.rounds) {
        const member = totalwarSheet.data.find(m => m.name === memberName);
        const sortedRounds = totalwarSheet.rounds.sort((a, b) => a.id - b.id);
        
        sortedRounds.forEach(round => {
            roundLabels.push(`${round.name}\n(${round.date})`);
            
            // 개인 데이터 (실제 순위 % 그대로 사용)
            const memberRoundData = member?.history?.[round.id];
            totalwarHistory.push(memberRoundData ? memberRoundData.rank : 100);
            
            // 평균 데이터 (실제 순위 % 그대로 사용)
            const avgRank = totalwarSheet.data.reduce((sum, m) => {
                const roundData = m.history?.[round.id];
                return sum + (roundData ? roundData.rank : 100);
            }, 0) / totalwarSheet.data.length;
            avgHistory.push(avgRank);
        });
    }
    
    // Y축 범위 자동 계산 (데이터 기반)
    const allValues = [...totalwarHistory, ...avgHistory, cutoffValue].filter(v => v > 0);
    let minValue = Math.min(...allValues);
    let maxValue = Math.max(...allValues);
    
    // 여유 공간 추가 (범위의 20%)
    const range = maxValue - minValue;
    const padding = Math.max(range * 0.2, 5); // 최소 5% 패딩
    minValue = Math.max(0, minValue - padding);
    maxValue = Math.min(100, maxValue + padding);
    
    // 최소 범위 보장 (너무 좁으면 10% 범위 확보)
    if(maxValue - minValue < 10) {
        const center = (maxValue + minValue) / 2;
        minValue = Math.max(0, center - 5);
        maxValue = Math.min(100, center + 5);
    }
    
    new Chart(totalwarCtx, {
        type: 'line',
        data: {
            labels: roundLabels.length > 0 ? roundLabels : ['현재'],
            datasets: [
                {
                    label: memberName,
                    data: totalwarHistory.length > 0 ? totalwarHistory : [totalwarRank],
                    borderColor: isBelowCutoff ? '#DC2626' : '#2563EB',
                    backgroundColor: isBelowCutoff ? 'rgba(239, 68, 68, 0.2)' : 'rgba(59, 130, 246, 0.2)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.4,
                    pointRadius: 6,
                    pointHoverRadius: 8,
                    pointBackgroundColor: isBelowCutoff ? '#DC2626' : '#2563EB',
                    pointBorderColor: '#fff',
                    pointBorderWidth: 2
                },
                {
                    label: '길드 평균',
                    data: avgHistory.length > 0 ? avgHistory : [avgTotalwar],
                    borderColor: '#9CA3AF',
                    backgroundColor: 'rgba(156, 163, 175, 0.1)',
                    borderWidth: 2,
                    borderDash: [5, 5],
                    fill: false,
                    tension: 0.4,
                    pointRadius: 4,
                    pointBackgroundColor: '#9CA3AF',
                    pointBorderColor: '#fff',
                    pointBorderWidth: 1
                },
                {
                    label: '커트라인',
                    data: new Array(roundLabels.length > 0 ? roundLabels.length : 1).fill(cutoffValue),
                    borderColor: '#D97706',
                    backgroundColor: 'transparent',
                    borderWidth: 2,
                    borderDash: [10, 5],
                    fill: false,
                    pointRadius: 0
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    display: true,
                    position: 'top',
                    labels: {
                        font: { size: 13, weight: 'bold' },
                        padding: 15
                    }
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const value = context.parsed.y;
                            return `${context.dataset.label}: 상위 ${value.toFixed(1)}%`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    reverse: true,  // Y축 반전: 0%가 위, 100%가 아래
                    min: minValue,
                    max: maxValue,
                    title: {
                        display: true,
                        text: '순위 (%) - 낮을수록 좋음 ↑',
                        font: { size: 12, weight: 'bold' }
                    },
                    ticks: {
                        callback: function(value) {
                            return value.toFixed(1) + '%';
                        },
                        stepSize: Math.max(1, (maxValue - minValue) / 10) // 적절한 간격
                    },
                    grid: {
                        color: '#E5E7EB'
                    }
                },
                x: {
                    grid: {
                        display: false
                    }
                }
            }
        }
    });
    
    // AI 피드백 생성
    generateAIFeedback(memberName, siegeScore, avgSiege, guildwarScore, avgGuildwar, totalwarRank, avgTotalwar);
}

async function generateAIFeedback(memberName, siegeScore, avgSiege, guildwarScore, avgGuildwar, totalwarRank, avgTotalwar) {
    try {
        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${API_KEY}`
            },
            body: JSON.stringify({
                model: 'llama-3.3-70b-versatile',
                messages: [{
                    role: 'system',
                    content: `당신은 게임 길드 분석 전문가입니다. 길드원의 성과 데이터를 분석하고 건설적인 피드백을 제공합니다.

**중요: 총력전 % 해석 방법**
- 총력전 %는 "상위 %"를 의미합니다
- 숫자가 **낮을수록** 순위가 **높습니다** (좋은 것)
- 예: 5% = 상위 5% (매우 우수), 50% = 상위 50% (평균), 90% = 상위 90% (개선 필요)

3-4문장으로 간결하게 요약하세요.`
                }, {
                    role: 'user',
                    content: `${memberName} 길드원의 성과를 분석해주세요.

**개인 점수:**
- 공성전: ${Math.round(siegeScore)}점 (길드 평균: ${Math.round(avgSiege)}점) → ${siegeScore >= avgSiege ? '평균 이상' : '평균 이하'}
- 길드전: ${Math.round(guildwarScore)}점 (길드 평균: ${Math.round(avgGuildwar)}점) → ${guildwarScore >= avgGuildwar ? '평균 이상' : '평균 이하'}
- 총력전: 상위 ${totalwarRank}% (길드 평균: 상위 ${Math.round(avgTotalwar)}%) → ${totalwarRank <= avgTotalwar ? '평균보다 높은 순위' : '평균보다 낮은 순위'} (낮을수록 좋음!)

**요청사항:**
1. 각 콘텐츠별 강점과 약점을 명확히 파악해주세요
2. 특히 개선이 필요한 부분을 구체적으로 지적해주세요
3. 격려와 함께 실천 가능한 조언을 해주세요
4. 3-4문장으로 간결하게 요약하세요`
                }],
                temperature: 0.7,
                max_tokens: 300
            })
        });
        
        const data = await response.json();
        const feedback = data.choices[0].message.content;
        
        document.getElementById('ai-feedback').innerHTML = `
            <p class="whitespace-pre-line">${feedback}</p>
        `;
        
    } catch(error) {
        document.getElementById('ai-feedback').innerHTML = `
            <p class="text-red-600">❌ AI 피드백 생성 중 오류가 발생했습니다.</p>
        `;
        console.error('AI 피드백 오류:', error);
    }
}

function exportAllData() {
    const data = {
        version: '2.0',
        exportDate: new Date().toISOString(),
        guilds: guilds,
        guildData: guildData,
        currentGuildId: currentGuildId,
        aiRequestCount: aiRequestCount
    };
    
    const blob = new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `AI_Spreadsheet_MultiGuild_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
}

function importAllData(event) {
    const file = event.target.files[0];
    if(!file) return;
    
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const data = JSON.parse(e.target.result);
            
            if(data.version === '2.0') {
                // 새 버전 (멀티 길드)
                guilds = data.guilds || guilds;
                guildData = data.guildData || guildData;
                currentGuildId = data.currentGuildId || guilds[0].id;
                allSheets = guildData[currentGuildId]?.sheets || [];
                guildMembers = guildData[currentGuildId]?.members || [];
                aiRequestCount = data.aiRequestCount || 0;
            } else {
                // 구 버전 (단일 길드) - 마이그레이션
                const migratedGuildId = `guild-${Date.now()}`;
                guilds = [{ id: migratedGuildId, name: '가져온 길드', createdAt: new Date().toISOString() }];
                guildData = {
                    [migratedGuildId]: {
                        sheets: data.sheets || [],
                        members: data.guildMembers || []
                    }
                };
                currentGuildId = migratedGuildId;
                allSheets = guildData[migratedGuildId].sheets;
                guildMembers = guildData[migratedGuildId].members;
                aiRequestCount = data.aiRequestCount || 0;
            }
            
            save();
            addChatMessage('✅ 데이터를 불러왔습니다.', 'ai');
        } catch(error) {
            alert('파일을 읽을 수 없습니다.');
        }
    };
    reader.readAsText(file);
}

// CSV 파일 가져오기 함수
function importCSV(event) {
    const file = event.target.files[0];
    if(!file) return;
    
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const csvText = e.target.result;
            parseCSVToSheet(csvText, file.name);
        } catch(error) {
            alert('CSV 파일을 읽을 수 없습니다: ' + error.message);
            console.error('CSV 파싱 오류:', error);
        }
    };
    reader.readAsText(file, 'UTF-8');
    
    // 파일 입력 초기화 (같은 파일 재선택 가능하도록)
    event.target.value = '';
}

// CSV 파일 가져오기 (고급 매핑)
function importCSVAdvanced(event) {
    const file = event.target.files[0];
    if(!file) return;
    
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const csvText = e.target.result;
            parseCSVToAdvancedMapping(csvText, file.name);
        } catch(error) {
            alert('CSV 파일을 읽을 수 없습니다: ' + error.message);
            console.error('CSV 파싱 오류:', error);
        }
    };
    reader.readAsText(file, 'UTF-8');
    
    // 파일 입력 초기화 (같은 파일 재선택 가능하도록)
    event.target.value = '';
}

function escapeCsvHtml(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function parseCSVToSheet(csvText, fileName) {
    // CSV 파싱 (쉼표 또는 탭 구분)
    const lines = csvText.trim().split('\n').map(line => line.trim()).filter(line => line);
    
    if(lines.length < 2) {
        alert('CSV 파일에 데이터가 충분하지 않습니다. (최소 헤더 + 1행 필요)');
        return;
    }
    
    // 구분자 감지 (쉼표 또는 탭)
    const delimiter = lines[0].includes('\t') ? '\t' : ',';
    
    // 헤더 파싱
    const headers = parseCSVLine(lines[0], delimiter);
    
    // 데이터 파싱
    const rows = [];
    for(let i = 1; i < lines.length; i++) {
        const values = parseCSVLine(lines[i], delimiter);
        if(values.length > 0 && values.some(v => v !== '')) {
            rows.push(values);
        }
    }
    
    if(rows.length === 0) {
        alert('CSV 파일에 데이터 행이 없습니다.');
        return;
    }
    
    // 컬럼 매핑 다이얼로그 표시
    showCSVMappingDialog(headers, rows, fileName, delimiter);
}

// CSV 컬럼 매핑 다이얼로그
function showCSVMappingDialog(headers, rows, fileName, delimiter) {
    // 자동 매핑 감지
    const autoMapping = {
        nameColumn: -1,
        siegeColumn: -1,
        guildwarColumn: -1,
        totalwarColumn: -1
    };
    
    headers.forEach((header, idx) => {
        const lowerHeader = header.toLowerCase();
        
        // 이름 컬럼 감지
        if(lowerHeader.includes('이름') || lowerHeader.includes('길드원') || 
           lowerHeader.includes('멤버') || lowerHeader.includes('name') || 
           lowerHeader.includes('member') || lowerHeader.includes('유저')) {
            autoMapping.nameColumn = idx;
        }
        
        // 공성전 컬럼 감지
        if(lowerHeader.includes('공성') || lowerHeader.includes('siege')) {
            autoMapping.siegeColumn = idx;
        }
        
        // 길드전 컬럼 감지
        if(lowerHeader.includes('길드전') || lowerHeader.includes('길전') || 
           lowerHeader.includes('guildwar') || lowerHeader.includes('외성') || 
           lowerHeader.includes('내성') || lowerHeader.includes('본성')) {
            autoMapping.guildwarColumn = idx;
        }
        
        // 총력전 컬럼 감지
        if(lowerHeader.includes('총력') || lowerHeader.includes('totalwar') || 
           lowerHeader.includes('순위') || lowerHeader.includes('랭킹') || 
           lowerHeader.includes('rank') || lowerHeader.includes('%') ||
           lowerHeader.includes('퍼센트') || lowerHeader.includes('percent')) {
            autoMapping.totalwarColumn = idx;
        }
    });
    
    // 모달 생성
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[2000] p-4';
    modal.innerHTML = `
        <div class="apple-card p-8 max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            <div class="mb-6">
                <h2 class="text-2xl font-bold mb-2">간편 CSV 가져오기</h2>
                <p class="text-sm text-gray-500">필요한 컬럼만 선택하면 자동으로 대시보드에 반영됩니다</p>
            </div>
            
            <div class="space-y-6">
                <!-- 길드원 이름 컬럼 -->
                <div class="apple-card p-4 bg-blue-50">
                    <label class="block text-sm font-bold text-blue-900 mb-2">
                        <i class="ri-user-line"></i> 길드원 이름 컬럼 (필수)
                    </label>
                    <select id="csv-name-column" class="w-full !bg-white">
                        <option value="-1">선택 안 함</option>
                        ${headers.map((h, idx) => `
                            <option value="${idx}" ${idx === autoMapping.nameColumn ? 'selected' : ''}>
                                ${h} (예: ${rows[0][idx] || '-'})
                            </option>
                        `).join('')}
                    </select>
                    <p class="text-xs text-gray-600 mt-2">선택한 컬럼의 값들이 길드원으로 추가됩니다</p>
                </div>
                
                <!-- 공성전 점수 컬럼 -->
                <div class="apple-card p-4 bg-purple-50">
                    <label class="block text-sm font-bold text-purple-900 mb-2">
                        <i class="ri-castle-line"></i> 공성전 점수 컬럼
                    </label>
                    <select id="csv-siege-column" class="w-full !bg-white">
                        <option value="-1">선택 안 함</option>
                        ${headers.map((h, idx) => `
                            <option value="${idx}" ${idx === autoMapping.siegeColumn ? 'selected' : ''}>
                                ${h} (예: ${rows[0][idx] || '-'})
                            </option>
                        `).join('')}
                    </select>
                    <p class="text-xs text-gray-600 mt-2">공성전 평균 점수가 자동으로 대시보드에 반영됩니다</p>
                </div>
                
                <!-- 길드전 점수 컬럼 -->
                <div class="apple-card p-4 bg-red-50">
                    <label class="block text-sm font-bold text-red-900 mb-2">
                        <i class="ri-sword-line"></i> 길드전 점수 컬럼
                    </label>
                    <select id="csv-guildwar-column" class="w-full !bg-white">
                        <option value="-1">선택 안 함</option>
                        ${headers.map((h, idx) => `
                            <option value="${idx}" ${idx === autoMapping.guildwarColumn ? 'selected' : ''}>
                                ${h} (예: ${rows[0][idx] || '-'})
                            </option>
                        `).join('')}
                    </select>
                    <p class="text-xs text-gray-600 mt-2">길드전 총점이 자동으로 대시보드에 반영됩니다</p>
                </div>
                
                <!-- 총력전 순위 컬럼 -->
                <div class="apple-card p-4 bg-amber-50">
                    <label class="block text-sm font-bold text-amber-900 mb-2">
                        <i class="ri-trophy-line"></i> 총력전 상위 % 컬럼
                    </label>
                    <select id="csv-totalwar-column" class="w-full !bg-white">
                        <option value="-1">선택 안 함</option>
                        ${headers.map((h, idx) => `
                            <option value="${idx}" ${idx === autoMapping.totalwarColumn ? 'selected' : ''}>
                                ${h} (예: ${rows[0][idx] || '-'})
                            </option>
                        `).join('')}
                    </select>
                    <p class="text-xs text-gray-600 mt-2">총력전 상위 % (예: 0.9%, 1.5%)가 자동으로 대시보드에 반영됩니다</p>
                </div>
                
                <!-- 미리보기 -->
                <div class="apple-card p-4 bg-gray-50">
                    <h3 class="text-sm font-bold text-gray-700 mb-3">
                        <i class="ri-eye-line"></i> 데이터 미리보기 (첫 3행)
                    </h3>
                    <div class="overflow-x-auto">
                        <table class="text-xs">
                            <thead>
                                <tr>
                                    ${headers.map(h => `<th class="px-2 py-1">${h}</th>`).join('')}
                                </tr>
                            </thead>
                            <tbody>
                                ${rows.slice(0, 3).map(row => `
                                    <tr>
                                        ${row.map(cell => `<td class="px-2 py-1">${cell}</td>`).join('')}
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
            
            <div class="mt-6 flex gap-2">
                <button onclick="this.closest('.fixed').remove()" class="flex-1 py-3 bg-gray-200 rounded-xl font-bold">
                    취소
                </button>
                <button onclick="applyCSVMapping('${fileName}')" class="flex-1 py-3 bg-blue-600 text-white rounded-xl font-bold">
                    가져오기
                </button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    
    // 임시 저장 (applyCSVMapping에서 사용)
    window.tempCSVData = { headers, rows, delimiter };
}

function parseCSVToAdvancedMapping(csvText, fileName) {
    // CSV 파싱 (쉼표 또는 탭 구분)
    const lines = csvText.trim().split('\n').map(line => line.trim()).filter(line => line);
    
    if(lines.length < 2) {
        alert('CSV 파일에 데이터가 충분하지 않습니다. (최소 헤더 + 1행 필요)');
        return;
    }
    
    // 구분자 감지 (쉼표 또는 탭)
    const delimiter = lines[0].includes('\t') ? '\t' : ',';
    
    // 헤더 파싱
    const headers = parseCSVLine(lines[0], delimiter);
    
    // 데이터 파싱
    const rows = [];
    for(let i = 1; i < lines.length; i++) {
        const values = parseCSVLine(lines[i], delimiter);
        if(values.length > 0 && values.some(v => v !== '')) {
            rows.push(values);
        }
    }
    
    if(rows.length === 0) {
        alert('CSV 파일에 데이터 행이 없습니다.');
        return;
    }
    
    showCSVAdvancedMappingDialog(headers, rows, fileName, delimiter);
}

function getAdvancedMappingTargets(sheet) {
    if(!sheet) return [];
    
    if(sheet.type === 'siege') {
        return [
            { key: 'name', label: '길드원 이름', required: true },
            { key: 'siege_avg', label: '공성전 평균 점수', required: false },
            { key: 'siege_day_0', label: '월요일 점수', required: false },
            { key: 'siege_day_1', label: '화요일 점수', required: false },
            { key: 'siege_day_2', label: '수요일 점수', required: false },
            { key: 'siege_day_3', label: '목요일 점수', required: false },
            { key: 'siege_day_4', label: '금요일 점수', required: false },
            { key: 'siege_day_5', label: '토요일 점수', required: false },
            { key: 'siege_day_6', label: '일요일 점수', required: false }
        ];
    }
    
    if(sheet.type === 'guildwar') {
        return [
            { key: 'name', label: '길드원 이름', required: true },
            { key: 'guildwar_outer', label: '외성 점수', required: false },
            { key: 'guildwar_inner', label: '내성 점수', required: false },
            { key: 'guildwar_main', label: '본성 점수', required: false },
            { key: 'guildwar_total', label: '길드전 총점', required: false }
        ];
    }
    
    if(sheet.type === 'totalwar') {
        return [
            { key: 'name', label: '길드원 이름', required: true },
            { key: 'totalwar_rank', label: '총력전 상위 %', required: false }
        ];
    }

    if(sheet.type === 'expedition') {
        return [
            { key: 'name', label: '길드원 이름', required: true },
            { key: 'expedition_total', label: '총점', required: false }
        ];
    }
    
    if(sheet.type === 'ranking') {
        return [
            { key: 'name', label: '길드원 이름', required: true },
            { key: 'ranking_siege', label: '공성전 점수', required: false },
            { key: 'ranking_guildwar', label: '길드전 점수', required: false },
            { key: 'ranking_totalwar', label: '총력전 %', required: false }
        ];
    }
    
    if(sheet.type === 'general') {
        return sheet.columns.map((col, idx) => ({
            key: `col_${idx}`,
            label: `${col}${sheet.useGuildMembers && idx === 0 ? ' (길드원)' : ''}`,
            required: sheet.useGuildMembers && idx === 0
        }));
    }
    
    return [];
}

function showCSVAdvancedMappingDialog(headers, rows, fileName, delimiter) {
    if(allSheets.length === 0) {
        alert('매핑할 시트가 없습니다. 먼저 시트를 만들어주세요.');
        return;
    }
    
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[2000] p-4 csv-advanced-modal';
    modal.innerHTML = `
        <div class="apple-card p-8 max-w-6xl w-full max-h-[90vh] overflow-y-auto">
            <div class="mb-6">
                <h2 class="text-2xl font-bold mb-2">CSV 매핑 가져오기</h2>
                <p class="text-sm text-gray-500">CSV를 시트로 미리보고 클릭해서 매핑할 컬럼을 선택하세요</p>
            </div>
            
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div>
                    <label class="block text-sm font-bold text-gray-700 mb-2">대상 시트 선택</label>
                    <select id="csv-advanced-target-sheet" class="w-full !bg-white mb-4">
                        ${allSheets.map(sheet => `
                            <option value="${sheet.id}">${sheet.name} (${sheet.type})</option>
                        `).join('')}
                    </select>
                    
                    <div class="apple-card p-4 bg-gray-50">
                        <div class="flex items-center justify-between mb-2">
                            <h3 class="text-sm font-bold text-gray-700">
                                <i class="ri-links-line"></i> 매핑 대상 컬럼
                            </h3>
                            <span class="text-xs text-gray-500">대상 클릭 → CSV 헤더 클릭</span>
                        </div>
                        <div id="csv-advanced-mapping-panel" class="space-y-2"></div>
                    </div>
                </div>
                
                <div>
                    <div class="apple-card p-4 bg-white">
                        <h3 class="text-sm font-bold text-gray-700 mb-3">
                            <i class="ri-table-line"></i> CSV 미리보기 (헤더 클릭)
                        </h3>
                        <div id="csv-advanced-preview" class="overflow-auto max-h-[60vh]"></div>
                    </div>
                </div>
            </div>
            
            <div class="mt-6 flex gap-2">
                <button onclick="this.closest('.csv-advanced-modal').remove()" class="flex-1 py-3 bg-gray-200 rounded-xl font-bold">
                    취소
                </button>
                <button onclick="applyCSVAdvancedMapping()" class="flex-1 py-3 bg-blue-600 text-white rounded-xl font-bold">
                    가져오기
                </button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    
    window.tempCSVAdvanced = {
        headers,
        rows,
        delimiter,
        mapping: {},
        activeTarget: null,
        sheetId: allSheets[0].id
    };
    
    const sheetSelect = document.getElementById('csv-advanced-target-sheet');
    sheetSelect.addEventListener('change', () => {
        window.tempCSVAdvanced.sheetId = sheetSelect.value;
        window.tempCSVAdvanced.mapping = {};
        window.tempCSVAdvanced.activeTarget = null;
        renderCSVAdvancedMappingPanel();
        renderCSVAdvancedPreview();
    });
    
    renderCSVAdvancedMappingPanel();
    renderCSVAdvancedPreview();
}

function renderCSVAdvancedMappingPanel() {
    const panel = document.getElementById('csv-advanced-mapping-panel');
    if(!panel) return;
    
    const { headers, mapping, activeTarget, sheetId } = window.tempCSVAdvanced || {};
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    
    const targets = getAdvancedMappingTargets(sheet);
    
    panel.innerHTML = targets.map(target => {
        const mappedIdx = mapping[target.key];
        const mappedLabel = mappedIdx !== undefined ? headers[mappedIdx] : '미지정';
        const isActive = activeTarget === target.key;
        return `
            <div class="flex items-center justify-between gap-2 p-2 rounded-lg ${isActive ? 'bg-blue-50' : 'bg-white'}">
                <button class="flex-1 text-left text-sm font-semibold ${isActive ? 'text-blue-700' : 'text-gray-800'}" data-target-key="${target.key}">
                    ${target.required ? '<span class="text-red-500">*</span>' : ''}
                    ${escapeCsvHtml(target.label)}
                </button>
                <span class="text-xs px-2 py-1 rounded bg-gray-100 text-gray-600 truncate max-w-[160px]" title="${escapeCsvHtml(mappedLabel)}">
                    ${escapeCsvHtml(mappedLabel)}
                </span>
                <button class="text-xs text-gray-400 hover:text-gray-600" data-action="clear" data-target-key="${target.key}">
                    해제
                </button>
            </div>
        `;
    }).join('');
    
    panel.onclick = (event) => {
        const clearBtn = event.target.closest('button[data-action="clear"]');
        if(clearBtn) {
            const key = clearBtn.dataset.targetKey;
            delete window.tempCSVAdvanced.mapping[key];
            renderCSVAdvancedMappingPanel();
            renderCSVAdvancedPreview();
            return;
        }
        
        const targetBtn = event.target.closest('button[data-target-key]');
        if(!targetBtn) return;
        window.tempCSVAdvanced.activeTarget = targetBtn.dataset.targetKey;
        renderCSVAdvancedMappingPanel();
    };
}

function renderCSVAdvancedPreview() {
    const container = document.getElementById('csv-advanced-preview');
    if(!container) return;
    
    const { headers, rows, mapping } = window.tempCSVAdvanced || {};
    if(!headers || !rows) return;
    
    const mappedColumns = new Set(Object.values(mapping));
    
    container.innerHTML = `
        <table class="text-xs min-w-full">
            <thead>
                <tr>
                    ${headers.map((header, idx) => `
                        <th class="px-3 py-2 text-left border-b ${mappedColumns.has(idx) ? 'bg-blue-50 text-blue-700' : 'bg-gray-50 text-gray-700'} cursor-pointer" data-col-index="${idx}">
                            ${escapeCsvHtml(header || `컬럼 ${idx + 1}`)}
                        </th>
                    `).join('')}
                </tr>
            </thead>
            <tbody>
                ${rows.slice(0, 10).map(row => `
                    <tr>
                        ${headers.map((_, idx) => `
                            <td class="px-3 py-2 border-b text-gray-700">
                                ${escapeCsvHtml(row[idx] ?? '')}
                            </td>
                        `).join('')}
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
    
    container.onclick = (event) => {
        const headerCell = event.target.closest('th[data-col-index]');
        if(!headerCell) return;
        const currentTarget = window.tempCSVAdvanced?.activeTarget;
        if(!currentTarget) {
            alert('먼저 매핑할 대상 컬럼을 선택하세요.');
            return;
        }
        const colIdx = parseInt(headerCell.dataset.colIndex);
        window.tempCSVAdvanced.mapping[currentTarget] = colIdx;
        window.tempCSVAdvanced.activeTarget = null;
        renderCSVAdvancedMappingPanel();
        renderCSVAdvancedPreview();
    };
}

function parseNumberValue(value, fallback = 0) {
    if(value === undefined || value === null) return fallback;
    const numeric = parseFloat(String(value).replace(/,/g, '').trim());
    return isNaN(numeric) ? fallback : numeric;
}

function parsePercentValue(value, fallback = 100) {
    if(value === undefined || value === null) return fallback;
    let text = String(value).replace('%', '').replace(/\s/g, '').trim();
    const numeric = parseFloat(text);
    return isNaN(numeric) ? fallback : numeric;
}

function normalizeGeneralValue(type, value, sheet, colIdx) {
    if(type === 'number') {
        return parseNumberValue(value, 0);
    }
    if(type === 'checkbox') {
        const normalized = String(value || '').toLowerCase().trim();
        const truthy = ['true', '1', 'y', 'yes', 'o', 'ok', 'checked'];
        return truthy.includes(normalized) ? 'true' : 'false';
    }
    if(type === 'button') {
        const colName = sheet.columns[colIdx];
        const options = sheet.buttonOptions?.[colName] || ['옵션1', '옵션2'];
        return options.includes(value) ? value : options[0];
    }
    return String(value ?? '');
}

function applyCSVAdvancedMapping() {
    const tempData = window.tempCSVAdvanced;
    if(!tempData) return;
    
    const { headers, rows, mapping, sheetId } = tempData;
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) {
        alert('선택한 시트를 찾을 수 없습니다.');
        return;
    }
    
    const targets = getAdvancedMappingTargets(sheet);
    const missingRequired = targets.filter(target => target.required && mapping[target.key] === undefined);
    if(missingRequired.length > 0) {
        alert(`필수 컬럼이 매핑되지 않았습니다: ${missingRequired.map(t => t.label).join(', ')}`);
        return;
    }
    
    document.querySelector('.csv-advanced-modal')?.remove();
    
    const addedMembers = new Set();
    const updatedMembers = new Set();
    
    rows.forEach(row => {
        const getValue = (key) => {
            const idx = mapping[key];
            if(idx === undefined) return undefined;
            return row[idx];
        };
        
        let memberName = null;
        if(mapping.name !== undefined) {
            memberName = String(getValue('name') || '').trim();
            if(!memberName) return;
            
            if(!guildMembers.includes(memberName)) {
                const added = addMemberByName(memberName);
                if(added) addedMembers.add(memberName);
            } else {
                updatedMembers.add(memberName);
            }
        }
        
        if(sheet.type === 'siege') {
            const member = sheet.data.find(m => m.name === memberName);
            if(!member) return;
            const currentRound = sheet.currentRound || 1;
            const scores = Array(7).fill(0);
            let hasDayMapping = false;
            
            for(let i = 0; i < 7; i++) {
                const dayKey = `siege_day_${i}`;
                if(mapping[dayKey] !== undefined) {
                    scores[i] = parseNumberValue(getValue(dayKey), 0);
                    hasDayMapping = true;
                }
            }
            
            if(!hasDayMapping && mapping.siege_avg !== undefined) {
                const avg = parseNumberValue(getValue('siege_avg'), 0);
                for(let i = 0; i < 7; i++) scores[i] = avg;
            }
            
            if(sheet.rounds) {
                if(!member.history) member.history = {};
                if(!member.history[currentRound]) {
                    member.history[currentRound] = { scores: Array(7).fill(0) };
                }
                member.history[currentRound].scores = scores.map(v => Math.round(v));
            } else {
                member.scores = scores.map(v => Math.round(v));
            }
        } else if(sheet.type === 'guildwar') {
            const member = sheet.data.find(m => m.name === memberName);
            if(!member) return;
            const currentRound = sheet.currentRound || 1;
            const weights = sheet.weights || { outer: 20, inner: 35, main: 50 };
            
            const hasOuter = mapping.guildwar_outer !== undefined;
            const hasInner = mapping.guildwar_inner !== undefined;
            const hasMain = mapping.guildwar_main !== undefined;
            const hasParts = hasOuter || hasInner || hasMain;
            
            let outerVal = hasOuter ? parseNumberValue(getValue('guildwar_outer'), 0) : 0;
            let innerVal = hasInner ? parseNumberValue(getValue('guildwar_inner'), 0) : 0;
            let mainVal = hasMain ? parseNumberValue(getValue('guildwar_main'), 0) : 0;
            
            if(!hasParts && mapping.guildwar_total !== undefined) {
                const totalVal = parseNumberValue(getValue('guildwar_total'), 0);
                const totalWeight = weights.outer + weights.inner + weights.main;
                outerVal = Math.round((totalVal / totalWeight) * weights.outer);
                innerVal = Math.round((totalVal / totalWeight) * weights.inner);
                mainVal = Math.round((totalVal / totalWeight) * weights.main);
            }
            
            if(sheet.rounds) {
                if(!member.history) member.history = {};
                if(!member.history[currentRound]) {
                    member.history[currentRound] = { outer: 0, inner: 0, main: 0 };
                }
                if(hasParts || mapping.guildwar_total !== undefined) {
                    member.history[currentRound].outer = outerVal;
                    member.history[currentRound].inner = innerVal;
                    member.history[currentRound].main = mainVal;
                }
            } else {
                if(hasParts || mapping.guildwar_total !== undefined) {
                    member.outer = outerVal;
                    member.inner = innerVal;
                    member.main = mainVal;
                }
            }
        } else if(sheet.type === 'totalwar') {
            const member = sheet.data.find(m => m.name === memberName);
            if(!member) return;
            const currentRound = sheet.currentRound || 1;
            if(mapping.totalwar_rank !== undefined) {
                const rankVal = parsePercentValue(getValue('totalwar_rank'), 100);
                if(sheet.rounds) {
                    if(!member.history) member.history = {};
                    if(!member.history[currentRound]) {
                        member.history[currentRound] = { rank: 100 };
                    }
                    member.history[currentRound].rank = rankVal;
                } else {
                    member.rank = rankVal;
                }
            }
        } else if(sheet.type === 'expedition') {
            const member = sheet.data.find(m => m.name === memberName);
            if(!member) return;
            const currentRound = sheet.currentRound || 1;
            if(mapping.expedition_total !== undefined) {
                const totalVal = parseNumberValue(getValue('expedition_total'), 0);
                if(sheet.rounds) {
                    if(!member.history) member.history = {};
                    if(!member.history[currentRound]) {
                        member.history[currentRound] = { total: 0 };
                    }
                    member.history[currentRound].total = totalVal;
                } else {
                    member.total = totalVal;
                }
            }
        } else if(sheet.type === 'ranking') {
            const member = sheet.data.find(m => m.name === memberName);
            if(!member) return;
            if(mapping.ranking_siege !== undefined) {
                member.siege = parseNumberValue(getValue('ranking_siege'), 0);
            }
            if(mapping.ranking_guildwar !== undefined) {
                member.guildwar = parseNumberValue(getValue('ranking_guildwar'), 0);
            }
            if(mapping.ranking_totalwar !== undefined) {
                member.totalwar = parsePercentValue(getValue('ranking_totalwar'), 100);
            }
            member.score = (member.siege + member.guildwar + member.totalwar) / 3;
        } else if(sheet.type === 'general') {
            if(sheet.useGuildMembers) {
                const nameIdx = mapping.col_0;
                const nameValue = nameIdx !== undefined ? String(row[nameIdx] || '').trim() : '';
                if(!nameValue) return;
                const currentRound = sheet.currentRound || 1;
                
                if(!guildMembers.includes(nameValue)) {
                    const added = addMemberByName(nameValue);
                    if(added) addedMembers.add(nameValue);
                } else {
                    updatedMembers.add(nameValue);
                }
                
                let targetRow = sheet.data.find(r => getGeneralRowValues(sheet, r, currentRound)[0] === nameValue);
                if(!targetRow) {
                    const defaultValues = sheet.columnTypes.map((type, idx) => {
                        if(idx === 0) return nameValue;
                        if(type === 'button') {
                            const colName = sheet.columns[idx];
                            const options = sheet.buttonOptions?.[colName] || ['옵션1', '옵션2'];
                            return options[0];
                        } else if(type === 'checkbox') {
                            return 'false';
                        } else if(type === 'number') {
                            return 0;
                        } else {
                            return '';
                        }
                    });
                    if(sheet.rounds) {
                        const history = {};
                        sheet.rounds.forEach(round => {
                            history[round.id] = { values: [...defaultValues] };
                        });
                        sheet.data.push({ history: history });
                    } else {
                        sheet.data.push({ values: defaultValues });
                    }
                    targetRow = sheet.data.find(r => getGeneralRowValues(sheet, r, currentRound)[0] === nameValue);
                }
                
                const targetValues = getGeneralRowValues(sheet, targetRow, currentRound);
                sheet.columnTypes.forEach((type, idx) => {
                    const key = `col_${idx}`;
                    if(mapping[key] !== undefined) {
                        targetValues[idx] = normalizeGeneralValue(type, row[mapping[key]], sheet, idx);
                    }
                });
            } else {
                const newValues = sheet.columnTypes.map((type, idx) => {
                    const key = `col_${idx}`;
                    if(mapping[key] === undefined) {
                        return type === 'number' ? 0 : (type === 'checkbox' ? 'false' : '');
                    }
                    return normalizeGeneralValue(type, row[mapping[key]], sheet, idx);
                });
                if(sheet.rounds) {
                    const history = {};
                    sheet.rounds.forEach(round => {
                        history[round.id] = { values: [...newValues] };
                    });
                    sheet.data.push({ history: history });
                } else {
                    sheet.data.push({ values: newValues });
                }
            }
        }
    });
    
    save();
    
    let message = 'CSV 매핑 가져오기가 완료되었습니다.';
    if(addedMembers.size > 0) {
        message += `\n✅ 새 길드원 ${addedMembers.size}명 추가`;
    }
    if(updatedMembers.size > 0) {
        message += `\n🔄 기존 길드원 ${updatedMembers.size}명 업데이트`;
    }
    
    showSaveMessage('CSV 매핑 가져오기 완료!', 'success');
    addChatMessage(message, 'ai');
    
    delete window.tempCSVAdvanced;
}

// CSV 매핑 적용 및 데이터 가져오기
function applyCSVMapping(fileName) {
    const { headers, rows } = window.tempCSVData;
    
    const nameColumnIdx = parseInt(document.getElementById('csv-name-column').value);
    const siegeColumnIdx = parseInt(document.getElementById('csv-siege-column').value);
    const guildwarColumnIdx = parseInt(document.getElementById('csv-guildwar-column').value);
    const totalwarColumnIdx = parseInt(document.getElementById('csv-totalwar-column').value);
    
    if(nameColumnIdx === -1) {
        alert('길드원 이름 컬럼은 필수입니다!');
        return;
    }
    
    // 모달 닫기
    document.querySelector('.fixed').remove();
    
    // 길드원 추가 및 데이터 매핑
    const addedMembers = [];
    const updatedMembers = [];
    const updatedData = {
        siege: siegeColumnIdx !== -1,
        guildwar: guildwarColumnIdx !== -1,
        totalwar: totalwarColumnIdx !== -1
    };
    
    console.log('[CSV Import] 컬럼 매핑:', {
        name: nameColumnIdx,
        siege: siegeColumnIdx,
        guildwar: guildwarColumnIdx,
        totalwar: totalwarColumnIdx
    });
    
    rows.forEach((row, rowIdx) => {
        const memberName = row[nameColumnIdx];
        if(!memberName || memberName.trim() === '') {
            console.log(`[CSV Import] 행 ${rowIdx}: 이름 없음, 스킵`);
            return;
        }
        
        console.log(`[CSV Import] 행 ${rowIdx}: ${memberName}`, row);
        
        // 길드원 추가 (새 멤버인 경우만)
        if(!guildMembers.includes(memberName)) {
            guildMembers.push(memberName);
            addedMembers.push(memberName);
            
            // 모든 시트에 새 멤버 추가
            allSheets.forEach(sheet => {
                if(sheet.type === 'siege') {
                    if(sheet.rounds) {
                        // 회차 구조
                        const history = {};
                        sheet.rounds.forEach(round => {
                            history[round.id] = { scores: [0,0,0,0,0,0,0] };
                        });
                        sheet.data.push({ name: memberName, history: history });
                    } else {
                        // 기존 구조
                        sheet.data.push({ name: memberName, scores: [0,0,0,0,0,0,0] });
                    }
                } else if(sheet.type === 'guildwar') {
                    if(sheet.rounds) {
                        // 회차 구조
                        const history = {};
                        sheet.rounds.forEach(round => {
                            history[round.id] = { outer: 0, inner: 0, main: 0 };
                        });
                        sheet.data.push({ name: memberName, history: history });
                    } else {
                        // 기존 구조
                        sheet.data.push({ name: memberName, outer: 0, inner: 0, main: 0 });
                    }
                } else if(sheet.type === 'totalwar') {
                    if(sheet.rounds) {
                        // 회차 구조
                        const history = {};
                        sheet.rounds.forEach(round => {
                            history[round.id] = { rank: 100 };
                        });
                        sheet.data.push({ name: memberName, history: history });
                    } else {
                        // 기존 구조
                        sheet.data.push({ name: memberName, rank: 100 });
                    }
                } else if(sheet.type === 'ranking') {
                    sheet.data.push({ name: memberName, siege: 0, guildwar: 0, totalwar: 0, score: 0 });
                } else if(sheet.type === 'general' && sheet.useGuildMembers) {
                    const defaultValues = sheet.columnTypes.map((type, idx) => {
                        if(idx === 0) return memberName;
                        if(type === 'button') {
                            const colName = sheet.columns[idx];
                            const options = sheet.buttonOptions?.[colName] || ['옵션1', '옵션2'];
                            return options[0];
                        } else if(type === 'checkbox') {
                            return 'false';
                        } else if(type === 'number') {
                            return 0;
                        } else {
                            return '';
                        }
                    });
                    if(sheet.rounds) {
                        const history = {};
                        sheet.rounds.forEach(round => {
                            history[round.id] = { values: [...defaultValues] };
                        });
                        sheet.data.push({ history: history });
                    } else {
                        sheet.data.push({ values: defaultValues });
                    }
                }
            });
            console.log(`[CSV Import] 새 길드원 추가: ${memberName}`);
        } else {
            updatedMembers.push(memberName);
            console.log(`[CSV Import] 기존 길드원: ${memberName}`);
        }
        
        // 공성전 데이터 업데이트 (기존 멤버도 포함)
        if(siegeColumnIdx !== -1) {
            const siegeValue = row[siegeColumnIdx];
            const siegeScore = parseFloat(siegeValue) || 0;
            console.log(`[CSV Import] ${memberName} 공성전: ${siegeValue} -> ${siegeScore}`);
            
            allSheets.forEach(sheet => {
                if(sheet.type === 'siege') {
                    const member = sheet.data.find(m => m.name === memberName);
                    if(member) {
                        if(sheet.rounds) {
                            // 회차 구조 - 현재 회차에 데이터 입력
                            const currentRound = sheet.currentRound || 1;
                            if(!member.history) member.history = {};
                            if(!member.history[currentRound]) {
                                member.history[currentRound] = { scores: [0,0,0,0,0,0,0] };
                            }
                            // 평균 점수를 모든 요일에 균등 배분
                            member.history[currentRound].scores = Array(7).fill(Math.round(siegeScore));
                        } else {
                            // 기존 구조
                            member.scores = Array(7).fill(Math.round(siegeScore));
                        }
                        console.log(`[CSV Import] ${memberName} 공성전 시트 업데이트 완료`);
                    }
                }
            });
        }
        
        // 길드전 데이터 업데이트 (기존 멤버도 포함)
        if(guildwarColumnIdx !== -1) {
            const guildwarValue = row[guildwarColumnIdx];
            const guildwarScore = parseFloat(guildwarValue) || 0;
            console.log(`[CSV Import] ${memberName} 길드전: ${guildwarValue} -> ${guildwarScore}`);
            
            allSheets.forEach(sheet => {
                if(sheet.type === 'guildwar') {
                    const member = sheet.data.find(m => m.name === memberName);
                    if(member) {
                        // 총점을 역산하여 외성/내성/본성에 배분 (20:35:50 비율)
                        const weights = sheet.weights || { outer: 20, inner: 35, main: 50 };
                        const totalWeight = weights.outer + weights.inner + weights.main;
                        const outerVal = Math.round((guildwarScore / totalWeight) * weights.outer);
                        const innerVal = Math.round((guildwarScore / totalWeight) * weights.inner);
                        const mainVal = Math.round((guildwarScore / totalWeight) * weights.main);
                        
                        if(sheet.rounds) {
                            // 회차 구조 - 현재 회차에 데이터 입력
                            const currentRound = sheet.currentRound || 1;
                            if(!member.history) member.history = {};
                            if(!member.history[currentRound]) {
                                member.history[currentRound] = { outer: 0, inner: 0, main: 0 };
                            }
                            member.history[currentRound].outer = outerVal;
                            member.history[currentRound].inner = innerVal;
                            member.history[currentRound].main = mainVal;
                        } else {
                            // 기존 구조
                            member.outer = outerVal;
                            member.inner = innerVal;
                            member.main = mainVal;
                        }
                        console.log(`[CSV Import] ${memberName} 길드전 시트 업데이트 완료`);
                    }
                }
            });
        }
        
        // 총력전 데이터 업데이트 (기존 멤버도 포함)
        if(totalwarColumnIdx !== -1) {
            let totalwarValue = row[totalwarColumnIdx];
            let totalwarRank = totalwarValue;
            
            console.log(`[CSV Import] ${memberName} 총력전 원본: "${totalwarValue}" (타입: ${typeof totalwarValue})`);
            
            // % 기호 제거 및 숫자 변환
            if(typeof totalwarRank === 'string') {
                totalwarRank = totalwarRank.replace('%', '').replace(/\s/g, '').trim();
            }
            totalwarRank = parseFloat(totalwarRank);
            
            if(isNaN(totalwarRank)) {
                console.warn(`[CSV Import] ${memberName} 총력전 파싱 실패: "${totalwarValue}" -> NaN, 기본값 100 사용`);
                totalwarRank = 100;
            }
            
            console.log(`[CSV Import] ${memberName} 총력전 변환: "${totalwarValue}" -> ${totalwarRank}%`);
            
            allSheets.forEach(sheet => {
                if(sheet.type === 'totalwar') {
                    const member = sheet.data.find(m => m.name === memberName);
                    if(member) {
                        if(sheet.rounds) {
                            // 회차 구조 - 현재 회차에 데이터 입력
                            const currentRound = sheet.currentRound || 1;
                            if(!member.history) member.history = {};
                            if(!member.history[currentRound]) {
                                member.history[currentRound] = { rank: 100 };
                            }
                            member.history[currentRound].rank = totalwarRank;
                        } else {
                            // 기존 구조
                            member.rank = totalwarRank;
                        }
                        console.log(`[CSV Import] ${memberName} 총력전 시트 업데이트 완료: ${totalwarRank}%`);
                    } else {
                        console.warn(`[CSV Import] ${memberName} 총력전 시트에서 찾을 수 없음`);
                    }
                }
            });
        }
    });
    
    save();
    
    // 성공 메시지
    let message = '';
    if(addedMembers.length > 0) {
        message += `✅ ${addedMembers.length}명의 길드원을 추가했습니다!\n`;
    }
    if(updatedMembers.length > 0) {
        message += `🔄 ${updatedMembers.length}명의 기존 길드원 데이터를 업데이트했습니다!\n`;
    }
    
    const dataTypes = [];
    if(updatedData.siege) dataTypes.push('공성전');
    if(updatedData.guildwar) dataTypes.push('길드전');
    if(updatedData.totalwar) dataTypes.push('총력전');
    
    if(dataTypes.length > 0) {
        message += `📊 ${dataTypes.join(', ')} 데이터를 대시보드에 반영했습니다.`;
    }
    
    showSaveMessage('CSV 가져오기 완료!', 'success');
    addChatMessage(message, 'ai');
    
    console.log('[CSV Import] 완료:', {
        추가: addedMembers.length,
        업데이트: updatedMembers.length,
        총길드원: guildMembers.length
    });
    
    // 대시보드로 이동
    const dashboardTab = document.querySelectorAll('.nav-item')[0];
    switchTab('dashboard', dashboardTab);
    
    // 임시 데이터 정리
    delete window.tempCSVData;
}

// CSV 한 줄 파싱 함수 (따옴표 처리 포함)
function parseCSVLine(line, delimiter = ',') {
    const result = [];
    let current = '';
    let inQuotes = false;
    
    for(let i = 0; i < line.length; i++) {
        const char = line[i];
        
        if(char === '"') {
            if(inQuotes && line[i + 1] === '"') {
                // 연속된 따옴표는 하나의 따옴표로
                current += '"';
                i++;
            } else {
                // 따옴표 토글
                inQuotes = !inQuotes;
            }
        } else if(char === delimiter && !inQuotes) {
            // 구분자 발견 (따옴표 밖)
            result.push(current.trim());
            current = '';
        } else {
            current += char;
        }
    }
    
    // 마지막 필드 추가
    result.push(current.trim());
    
    return result;
}

// WebSocket 연결 함수
function connectToServer(serverUrl) {
    if (ws) {
        ws.close();
    }
    
    const wsUrl = serverUrl.replace('http://', 'ws://').replace('https://', 'wss://');
    
    try {
        ws = new WebSocket(wsUrl);
        
        ws.onopen = () => {
            console.log('[WebSocket] 서버에 연결되었습니다');
            isConnected = true;
            updateConnectionStatus('연결됨', 'green');
        };
        
        ws.onmessage = (event) => {
            const data = JSON.parse(event.data);
            
            switch(data.type) {
                case 'welcome':
                    console.log('[WebSocket] 환영 메시지:', data.message);
                    isHost = data.isHost;
                    
                    if (isHost) {
                        console.log('[WebSocket] 이 클라이언트가 호스트입니다');
                        updateConnectionStatus('호스트 (연결됨)', 'blue');
                        // 호스트는 자신의 데이터를 서버로 전송
                        const payload = {
                            guilds: guilds,
                            guildData: guildData,
                            currentGuildId: currentGuildId
                        };
                        ws.send(JSON.stringify({ type: 'sync', payload: payload }));
                    } else {
                        console.log('[WebSocket] 게스트로 연결되었습니다');
                        updateConnectionStatus('게스트 (연결됨)', 'green');
                        
                        // 서버에 저장된 데이터가 있으면 로드
                        if (data.data) {
                            loadServerData(data.data);
                        }
                    }
                    break;
                    
                case 'update':
                    console.log('[WebSocket] 데이터 업데이트 수신');
                    loadServerData(data.payload);
                    break;
                    
                case 'host_disconnected':
                    console.log('[WebSocket] 호스트 연결 종료');
                    alert('호스트가 연결을 종료했습니다. 서버 연결이 해제됩니다.');
                    disconnectFromServer();
                    break;
            }
        };
        
        ws.onerror = (error) => {
            console.error('[WebSocket] 오류:', error);
            updateConnectionStatus('연결 오류', 'red');
        };
        
        ws.onclose = () => {
            console.log('[WebSocket] 연결 종료');
            isConnected = false;
            isHost = false;
            updateConnectionStatus('연결 끊김', 'gray');
            
            // 5초 후 재연결 시도
            if (reconnectTimer) clearTimeout(reconnectTimer);
            reconnectTimer = setTimeout(() => {
                const savedServerUrl = localStorage.getItem('server_url');
                if (savedServerUrl) {
                    console.log('[WebSocket] 재연결 시도...');
                    connectToServer(savedServerUrl);
                }
            }, 5000);
        };
        
    } catch (error) {
        console.error('[WebSocket] 연결 실패:', error);
        alert('서버 연결에 실패했습니다: ' + error.message);
    }
}

function disconnectFromServer() {
    if (ws) {
        ws.close();
        ws = null;
    }
    isConnected = false;
    isHost = false;
    localStorage.removeItem('server_url');
    updateConnectionStatus('오프라인', 'gray');
    
    if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }
}

function loadServerData(data) {
    if (!data) return;
    
    console.log('[WebSocket] 서버 데이터 로드 중...');
    
    guilds = data.guilds || guilds;
    guildData = data.guildData || guildData;
    currentGuildId = data.currentGuildId || currentGuildId;
    
    allSheets = guildData[currentGuildId]?.sheets || [];
    guildMembers = guildData[currentGuildId]?.members || [];
    
    // LocalStorage에 저장 (로컬 백업)
    localStorage.setItem('guild_data_v2', JSON.stringify(guildData));
    localStorage.setItem('guilds_v2', JSON.stringify(guilds));
    localStorage.setItem('current_guild_id', currentGuildId);
    
    updateDashboard();
    renderSheets();
    renderGuildSelector();
}

function updateConnectionStatus(status, color) {
    const statusEl = document.getElementById('connection-status');
    if (statusEl) {
        statusEl.textContent = status;
        statusEl.style.color = color;
    }
    
    const indicator = document.getElementById('connection-indicator');
    if (indicator) {
        indicator.style.backgroundColor = color;
    }
}

function showServerDialog() {
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[2000]';
    modal.innerHTML = `
        <div class="apple-card p-8 max-w-md w-full">
            <h2 class="text-2xl font-bold mb-6">멀티플레이어 서버</h2>
            
            <div class="space-y-6">
                <div>
                    <label class="block text-sm font-bold mb-2">연결 상태</label>
                    <div class="flex items-center gap-2">
                        <div id="connection-indicator" class="w-3 h-3 rounded-full bg-gray-400"></div>
                        <span id="connection-status" class="text-sm text-gray-500">오프라인</span>
                    </div>
                </div>
                
                ${!isConnected ? `
                    <div>
                        <label class="block text-sm font-bold mb-2">서버 URL</label>
                        <input type="text" id="server-url-input" 
                               placeholder="http://192.168.x.x:8080" 
                               value="${localStorage.getItem('server_url') || ''}"
                               class="w-full">
                        <p class="text-xs text-gray-400 mt-2">
                            호스트 컴퓨터의 네트워크 IP 주소를 입력하세요
                        </p>
                    </div>
                    
                    <button onclick="connectToServerFromDialog()" class="w-full py-3 bg-blue-600 text-white rounded-xl font-bold">
                        연결
                    </button>
                ` : `
                    <div class="p-4 bg-green-50 rounded-xl">
                        <p class="text-sm text-green-800">
                            ${isHost ? '🎮 호스트로 연결되었습니다' : '👥 게스트로 연결되었습니다'}
                        </p>
                        <p class="text-xs text-gray-500 mt-1">
                            데이터가 자동으로 동기화됩니다
                        </p>
                    </div>
                    
                    <button onclick="disconnectFromServer(); this.closest('.fixed').remove();" class="w-full py-3 bg-red-500 text-white rounded-xl font-bold">
                        연결 해제
                    </button>
                `}
            </div>
            
            <button onclick="this.closest('.fixed').remove()" class="mt-6 w-full py-3 bg-gray-200 rounded-xl font-bold">
                닫기
            </button>
        </div>
    `;
    
    document.body.appendChild(modal);
    
    // 현재 연결 상태 업데이트
    if (isConnected) {
        updateConnectionStatus(isHost ? '호스트 (연결됨)' : '게스트 (연결됨)', isHost ? 'blue' : 'green');
    } else {
        updateConnectionStatus('오프라인', 'gray');
    }
}

function connectToServerFromDialog() {
    const input = document.getElementById('server-url-input');
    const serverUrl = input.value.trim();
    
    if (!serverUrl) {
        alert('서버 URL을 입력하세요');
        return;
    }
    
    localStorage.setItem('server_url', serverUrl);
    connectToServer(serverUrl);
}

function showServerGuide() {
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[2000] overflow-y-auto p-4';
    modal.innerHTML = `
        <div class="apple-card p-8 max-w-2xl w-full my-8">
            <div class="flex justify-between items-start mb-6">
                <div>
                    <h2 class="text-3xl font-bold mb-2">🚀 서버 시작 가이드</h2>
                    <p class="text-gray-500">외부 인터넷에서 접속 가능하게 만들기</p>
                </div>
                <button onclick="this.closest('.fixed').remove()" class="text-gray-400 hover:text-gray-600">
                    <i class="ri-close-line text-2xl"></i>
                </button>
            </div>
            
            <div class="space-y-6">
                <!-- 방법 1: 포트포워딩 -->
                <div class="border-2 border-green-200 rounded-2xl p-6 bg-green-50">
                    <div class="flex items-center gap-3 mb-4">
                        <div class="w-10 h-10 bg-green-600 rounded-full flex items-center justify-center text-white font-bold">1</div>
                        <h3 class="text-xl font-bold text-green-800">포트포워딩 (추천)</h3>
                    </div>
                    
                    <div class="space-y-3 ml-13">
                        <div class="bg-white rounded-xl p-4">
                            <p class="text-sm font-bold mb-2">✅ 장점</p>
                            <ul class="text-sm text-gray-600 space-y-1">
                                <li>• 완전 무료, 영구 사용</li>
                                <li>• 마인크래프트 방식과 동일</li>
                                <li>• 빠른 속도</li>
                            </ul>
                        </div>
                        
                        <div class="bg-white rounded-xl p-4">
                            <p class="text-sm font-bold mb-3">📋 설정 단계</p>
                            <div class="space-y-3 text-sm">
                                <div class="flex gap-3">
                                    <span class="font-bold text-green-600 flex-shrink-0">STEP 1</span>
                                    <div>
                                        <p class="font-semibold mb-1">내 로컬 IP 확인</p>
                                        <div class="bg-gray-900 text-green-400 p-3 rounded-lg font-mono text-xs overflow-x-auto">
                                            ipconfig | findstr IPv4
                                        </div>
                                        <p class="text-gray-500 mt-1">→ 예: 192.168.0.100</p>
                                    </div>
                                </div>
                                
                                <div class="flex gap-3">
                                    <span class="font-bold text-green-600 flex-shrink-0">STEP 2</span>
                                    <div>
                                        <p class="font-semibold mb-1">공유기 포트포워딩 설정</p>
                                        <p class="text-gray-600">공유기 관리자 페이지 접속:</p>
                                        <div class="bg-blue-50 p-3 rounded-lg mt-2">
                                            <p class="font-mono text-xs">http://192.168.0.1 (일반)</p>
                                            <p class="font-mono text-xs">http://192.168.219.1 (KT)</p>
                                            <p class="font-mono text-xs">http://192.168.35.1 (LG U+)</p>
                                        </div>
                                        <div class="mt-2 bg-gray-50 p-3 rounded-lg">
                                            <p class="text-xs font-bold mb-2">설정 값:</p>
                                            <p class="text-xs">• 내부 IP: <span class="font-bold text-green-600">192.168.0.100</span></p>
                                            <p class="text-xs">• 내부 포트: <span class="font-bold text-green-600">8080</span></p>
                                            <p class="text-xs">• 외부 포트: <span class="font-bold text-green-600">8080</span></p>
                                            <p class="text-xs">• 프로토콜: <span class="font-bold text-green-600">TCP</span></p>
                                        </div>
                                    </div>
                                </div>
                                
                                <div class="flex gap-3">
                                    <span class="font-bold text-green-600 flex-shrink-0">STEP 3</span>
                                    <div>
                                        <p class="font-semibold mb-1">공인 IP 확인</p>
                                        <div class="bg-gray-900 text-green-400 p-3 rounded-lg font-mono text-xs overflow-x-auto">
                                            (Invoke-WebRequest -Uri "http://ipinfo.io/ip").Content.Trim()
                                        </div>
                                        <p class="text-gray-500 mt-1">→ 예: 123.456.789.012</p>
                                    </div>
                                </div>
                                
                                <div class="flex gap-3">
                                    <span class="font-bold text-green-600 flex-shrink-0">STEP 4</span>
                                    <div>
                                        <p class="font-semibold mb-1">PowerShell에서 서버 시작</p>
                                        <div class="bg-gray-900 text-green-400 p-3 rounded-lg font-mono text-xs">
                                            npm start
                                        </div>
                                    </div>
                                </div>
                                
                                <div class="flex gap-3">
                                    <span class="font-bold text-green-600 flex-shrink-0">STEP 5</span>
                                    <div>
                                        <p class="font-semibold mb-1">친구들에게 URL 공유</p>
                                        <div class="bg-blue-50 p-3 rounded-lg font-mono text-sm">
                                            http://123.456.789.012:8080
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        
                        <button onclick="openGuideFile('PORT_FORWARD_GUIDE.md')" class="w-full py-2 bg-green-600 text-white rounded-lg font-bold text-sm">
                            📄 상세 가이드 보기
                        </button>
                    </div>
                </div>
                
                <!-- 방법 2: ngrok -->
                <div class="border-2 border-blue-200 rounded-2xl p-6 bg-blue-50">
                    <div class="flex items-center gap-3 mb-4">
                        <div class="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center text-white font-bold">2</div>
                        <h3 class="text-xl font-bold text-blue-800">ngrok (대안)</h3>
                    </div>
                    
                    <div class="space-y-3 ml-13">
                        <div class="bg-white rounded-xl p-4">
                            <p class="text-sm font-bold mb-2">ℹ️ 특징</p>
                            <ul class="text-sm text-gray-600 space-y-1">
                                <li>• 설정 간단 (5분 완료)</li>
                                <li>• 공유기 설정 불필요</li>
                                <li>• 무료 버전은 URL이 매번 변경됨</li>
                            </ul>
                        </div>
                        
                        <div class="bg-white rounded-xl p-4">
                            <p class="text-sm font-bold mb-3">📋 설정 단계</p>
                            <div class="space-y-3 text-sm">
                                <div class="flex gap-3">
                                    <span class="font-bold text-blue-600 flex-shrink-0">STEP 1</span>
                                    <div>
                                        <p class="font-semibold mb-1">ngrok 설치</p>
                                        <div class="bg-gray-900 text-green-400 p-3 rounded-lg font-mono text-xs">
                                            npm install -g ngrok
                                        </div>
                                    </div>
                                </div>
                                
                                <div class="flex gap-3">
                                    <span class="font-bold text-blue-600 flex-shrink-0">STEP 2</span>
                                    <div>
                                        <p class="font-semibold mb-1">ngrok 회원가입 및 토큰 설정</p>
                                        <a href="https://dashboard.ngrok.com/get-started/your-authtoken" target="_blank" 
                                           class="inline-block bg-blue-600 text-white px-4 py-2 rounded-lg text-xs font-bold mt-2 hover:bg-blue-700">
                                            🔗 ngrok 회원가입 & 토큰 받기
                                        </a>
                                        <div class="bg-gray-900 text-green-400 p-3 rounded-lg font-mono text-xs mt-2">
                                            ngrok config add-authtoken YOUR_TOKEN
                                        </div>
                                    </div>
                                </div>
                                
                                <div class="flex gap-3">
                                    <span class="font-bold text-blue-600 flex-shrink-0">STEP 3</span>
                                    <div>
                                        <p class="font-semibold mb-1">자동 실행</p>
                                        <div class="bg-gray-900 text-green-400 p-3 rounded-lg font-mono text-xs">
                                            ./start-external.bat
                                        </div>
                                        <p class="text-gray-500 mt-1">→ https://abc123.ngrok-free.app URL 획득</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                        
                        <button onclick="openGuideFile('EXTERNAL_ACCESS.md')" class="w-full py-2 bg-blue-600 text-white rounded-lg font-bold text-sm">
                            📄 상세 가이드 보기
                        </button>
                    </div>
                </div>
                
                <!-- 방법 3: 로컬 네트워크 -->
                <div class="border-2 border-gray-200 rounded-2xl p-6 bg-gray-50">
                    <div class="flex items-center gap-3 mb-4">
                        <div class="w-10 h-10 bg-gray-600 rounded-full flex items-center justify-center text-white font-bold">3</div>
                        <h3 class="text-xl font-bold text-gray-800">로컬 네트워크 (같은 Wi-Fi)</h3>
                    </div>
                    
                    <div class="space-y-3 ml-13">
                        <div class="bg-white rounded-xl p-4">
                            <p class="text-sm font-bold mb-2">📶 특징</p>
                            <ul class="text-sm text-gray-600 space-y-1">
                                <li>• 설정 불필요</li>
                                <li>• 같은 Wi-Fi에서만 접속 가능</li>
                            </ul>
                        </div>
                        
                        <div class="bg-white rounded-xl p-4 text-sm">
                            <p class="font-semibold mb-2">실행 방법:</p>
                            <div class="bg-gray-900 text-green-400 p-3 rounded-lg font-mono text-xs">
                                npm start
                            </div>
                            <p class="text-gray-500 mt-2">터미널에 표시된 네트워크 주소를 친구들에게 공유</p>
                        </div>
                    </div>
                </div>
            </div>
            
            <div class="mt-8 p-4 bg-yellow-50 border-2 border-yellow-200 rounded-xl">
                <div class="flex gap-3">
                    <i class="ri-lightbulb-line text-yellow-600 text-xl flex-shrink-0"></i>
                    <div class="text-sm">
                        <p class="font-bold text-yellow-800 mb-1">💡 추천 방법</p>
                        <p class="text-yellow-700">
                            <strong>포트포워딩</strong>이 가장 안정적이고 무료입니다! 
                            공유기 설정이 어렵다면 ngrok을 사용하세요.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
}

function openGuideFile(filename) {
    window.open(filename, '_blank');
}

// Firebase Firestore 함수
async function saveToFirestore() {
    if (!window.firebaseDB) return;
    
    try {
        const docRef = window.firestoreDoc(window.firebaseDB, 'guildApp', 'sharedData');
        await window.firestoreSetDoc(docRef, {
            guilds: guilds,
            guildData: guildData,
            currentGuildId: currentGuildId,
            aiRequestCount: aiRequestCount,
            lastUpdated: new Date().toISOString()
        });
        console.log('[Firestore] 데이터 저장 완료');
    } catch (error) {
        console.error('[Firestore] 저장 오류:', error);
    }
}

function subscribeToFirestore() {
    if (!window.firebaseDB) {
        console.warn('[Firestore] Firebase가 초기화되지 않았습니다');
        return;
    }
    
    try {
        const docRef = window.firestoreDoc(window.firebaseDB, 'guildApp', 'sharedData');
        
        unsubscribeFirestore = window.firestoreOnSnapshot(docRef, (doc) => {
            if (doc.exists()) {
                const data = doc.data();
                console.log('[Firestore] 데이터 업데이트 수신');
                
                // 데이터 로드
                guilds = data.guilds || guilds;
                guildData = data.guildData || guildData;
                currentGuildId = data.currentGuildId || currentGuildId;
                aiRequestCount = data.aiRequestCount || 0;
                
                allSheets = guildData[currentGuildId]?.sheets || [];
                guildMembers = guildData[currentGuildId]?.members || [];
                
                // LocalStorage 백업
                localStorage.setItem('guild_data_v2', JSON.stringify(guildData));
                localStorage.setItem('guilds_v2', JSON.stringify(guilds));
                localStorage.setItem('current_guild_id', currentGuildId);
                localStorage.setItem('ai_request_count', aiRequestCount);
                
                // UI 업데이트
                updateDashboard();
                renderSheets();
                renderGuildSelector();
            } else {
                console.log('[Firestore] 문서가 존재하지 않음, 초기 데이터 생성');
                saveToFirestore();
            }
        }, (error) => {
            console.error('[Firestore] 구독 오류:', error);
        });
        
        useFirebase = true;
        console.log('[Firestore] 실시간 동기화 시작');
    } catch (error) {
        console.error('[Firestore] 구독 실패:', error);
    }
}

function unsubscribeFromFirestore() {
    if (unsubscribeFirestore) {
        unsubscribeFirestore();
        unsubscribeFirestore = null;
        useFirebase = false;
        console.log('[Firestore] 실시간 동기화 중지');
    }
}

window.onload = () => {
    renderGuildSelector();
    updateDashboard();
    normalizeFreeLayoutState();
    updateSheetLayoutControls();
    renderSheets();
    loadWeightSettings();
    loadSheetSizeSettings();
    initMobileMode();
    setInterval(initDirectMessagingSystem, 1500);
};

// 가중치 조절 함수
function updateWeights() {
    const siegeWeight = parseInt(document.getElementById('siege-weight').value);
    const guildwarWeight = parseInt(document.getElementById('guildwar-weight').value);
    const totalwarWeight = parseInt(document.getElementById('totalwar-weight').value);
    const expeditionWeight = parseInt(document.getElementById('expedition-weight').value);
    
    const total = siegeWeight + guildwarWeight + totalwarWeight + expeditionWeight;
    
    // 합계가 100%가 아니면 자동 조정
    if(total !== 100) {
        // 마지막에 조정한 슬라이더를 기준으로 다른 값들을 조정
        const diff = 100 - total;
        const event = window.event;
        const changedElement = event?.target?.id;
        const ids = ['siege-weight', 'guildwar-weight', 'totalwar-weight', 'expedition-weight'];
        const otherIds = ids.filter(id => id !== changedElement);
        
        if(otherIds.length > 0) {
            const baseShare = Math.trunc(diff / otherIds.length);
            let remainder = diff - (baseShare * otherIds.length);
            
            otherIds.forEach((id, idx) => {
                const currentVal = parseInt(document.getElementById(id).value);
                const add = baseShare + (remainder !== 0 ? (remainder > 0 ? 1 : -1) : 0);
                if(remainder !== 0) remainder += remainder > 0 ? -1 : 1;
                const nextVal = Math.max(0, Math.min(100, currentVal + add));
                document.getElementById(id).value = nextVal;
            });
        }
        
        // 여전히 합계가 100이 아니면 변경한 슬라이더를 보정
        if(changedElement) {
            const updatedTotal = ids.reduce((sum, id) => sum + parseInt(document.getElementById(id).value), 0);
            if(updatedTotal !== 100) {
                const currentVal = parseInt(document.getElementById(changedElement).value);
                const corrected = Math.max(0, Math.min(100, currentVal + (100 - updatedTotal)));
                document.getElementById(changedElement).value = corrected;
            }
        }
    }
    
    // UI 업데이트
    const finalSiege = parseInt(document.getElementById('siege-weight').value);
    const finalGuildwar = parseInt(document.getElementById('guildwar-weight').value);
    const finalTotalwar = parseInt(document.getElementById('totalwar-weight').value);
    const finalExpedition = parseInt(document.getElementById('expedition-weight').value);
    const finalTotal = finalSiege + finalGuildwar + finalTotalwar + finalExpedition;
    
    document.getElementById('siege-weight-value').textContent = `${finalSiege}%`;
    document.getElementById('guildwar-weight-value').textContent = `${finalGuildwar}%`;
    document.getElementById('totalwar-weight-value').textContent = `${finalTotalwar}%`;
    document.getElementById('expedition-weight-value').textContent = `${finalExpedition}%`;
    document.getElementById('total-weight').textContent = `${finalTotal}%`;
    
    // 합계가 100%이면 저장
    if(finalTotal === 100) {
        window.scoreWeights = {
            siege: finalSiege,
            guildwar: finalGuildwar,
            totalwar: finalTotalwar,
            expedition: finalExpedition
        };
        localStorage.setItem('score_weights', JSON.stringify(window.scoreWeights));
        updateDashboard(); // 대시보드 실시간 업데이트
        
        document.getElementById('total-weight').parentElement.classList.remove('bg-red-50');
        document.getElementById('total-weight').classList.remove('text-red-600');
        document.getElementById('total-weight').parentElement.classList.add('bg-blue-50');
        document.getElementById('total-weight').classList.add('text-blue-600');
    } else {
        // 합계가 100%가 아니면 경고 표시
        document.getElementById('total-weight').parentElement.classList.remove('bg-blue-50');
        document.getElementById('total-weight').classList.remove('text-blue-600');
        document.getElementById('total-weight').parentElement.classList.add('bg-red-50');
        document.getElementById('total-weight').classList.add('text-red-600');
    }
}

// 가중치 설정 로드
function loadWeightSettings() {
    const weights = window.scoreWeights;
    const cutoff = window.totalwarCutoff;
    
    if(document.getElementById('siege-weight')) {
        if(weights.expedition === undefined) {
            weights.expedition = 0;
        }
        document.getElementById('siege-weight').value = weights.siege;
        document.getElementById('guildwar-weight').value = weights.guildwar;
        document.getElementById('totalwar-weight').value = weights.totalwar;
        document.getElementById('expedition-weight').value = weights.expedition;
        
        document.getElementById('siege-weight-value').textContent = `${weights.siege}%`;
        document.getElementById('guildwar-weight-value').textContent = `${weights.guildwar}%`;
        document.getElementById('totalwar-weight-value').textContent = `${weights.totalwar}%`;
        document.getElementById('expedition-weight-value').textContent = `${weights.expedition}%`;
        document.getElementById('total-weight').textContent = `${weights.siege + weights.guildwar + weights.totalwar + weights.expedition}%`;
    }
    
    if(document.getElementById('totalwar-cutoff')) {
        document.getElementById('totalwar-cutoff').value = cutoff;
    }
}

function updateSheetSizeSettings() {
    const scaleInput = document.getElementById('sheet-scale');
    const maxWidthInput = document.getElementById('sheet-max-width');
    if(!scaleInput || !maxWidthInput) return;
    
    const scale = parseInt(scaleInput.value) / 100;
    const maxWidth = parseInt(maxWidthInput.value);
    
    document.documentElement.style.setProperty('--sheet-scale', scale.toString());
    document.documentElement.style.setProperty('--sheet-max-width', `${maxWidth}px`);
    
    document.getElementById('sheet-scale-value').textContent = `${Math.round(scale * 100)}%`;
    document.getElementById('sheet-max-width-value').textContent = `${maxWidth}px`;
    
    localStorage.setItem('sheet_scale', scale.toString());
    localStorage.setItem('sheet_max_width', maxWidth.toString());
}

function loadSheetSizeSettings() {
    let scaleStored = parseFloat(localStorage.getItem('sheet_scale'));
    if(Number.isNaN(scaleStored) || scaleStored <= 0) scaleStored = 1;
    scaleStored = Math.min(1.1, Math.max(0.3, scaleStored));
    const maxWidthStored = parseInt(localStorage.getItem('sheet_max_width')) || 1200;
    
    document.documentElement.style.setProperty('--sheet-scale', scaleStored.toString());
    document.documentElement.style.setProperty('--sheet-max-width', `${maxWidthStored}px`);
    
    const scaleInput = document.getElementById('sheet-scale');
    const maxWidthInput = document.getElementById('sheet-max-width');
    if(scaleInput) scaleInput.value = Math.round(scaleStored * 100);
    if(maxWidthInput) maxWidthInput.value = maxWidthStored;
    
    const scaleValue = document.getElementById('sheet-scale-value');
    const maxWidthValue = document.getElementById('sheet-max-width-value');
    if(scaleValue) scaleValue.textContent = `${Math.round(scaleStored * 100)}%`;
    if(maxWidthValue) maxWidthValue.textContent = `${maxWidthStored}px`;
}

// 총력전 커트라인 저장
function saveTotalwarCutoff() {
    const cutoff = parseFloat(document.getElementById('totalwar-cutoff').value) || 10;
    window.totalwarCutoff = cutoff;
    localStorage.setItem('totalwar_cutoff', cutoff);
    showSaveMessage('총력전 커트라인 저장 완료!', 'success');
}

// ===== 회차 관리 함수 =====

// 회차 변경
function changeRound(sheetId, roundId) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    
    sheet.currentRound = parseInt(roundId);
    save();
}

// 새 회차 추가
function addNewRound(sheetId) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet || !sheet.rounds) return;
    
    const newId = sheet.rounds.length > 0 ? Math.max(...sheet.rounds.map(r => r.id)) + 1 : 1;
    const roundName = prompt('새 회차 이름을 입력하세요:', `${newId}회차`);
    if(!roundName) return;
    
    const newRound = {
        id: newId,
        name: roundName,
        date: new Date().toISOString().split('T')[0],
        note: ''
    };
    
    sheet.rounds.push(newRound);
    
    // 현재 회차의 데이터를 새 회차로 복사
    const currentRound = sheet.currentRound || 1;
    
    sheet.data.forEach(member => {
        if(!member.history) member.history = {};
        
        // 현재 회차 데이터 가져오기
        const currentData = member.history[currentRound];
        
        if(sheet.type === 'siege') {
            // 현재 회차의 점수를 그대로 복사
            const scores = currentData?.scores || [0,0,0,0,0,0,0];
            member.history[newId] = { scores: [...scores] };
        } else if(sheet.type === 'guildwar') {
            // 현재 회차의 외성/내성/본성 점수를 그대로 복사
            const outer = currentData?.outer || 0;
            const inner = currentData?.inner || 0;
            const main = currentData?.main || 0;
            member.history[newId] = { outer: outer, inner: inner, main: main };
        } else if(sheet.type === 'totalwar') {
            // 현재 회차의 순위를 그대로 복사
            const rank = currentData?.rank || 100;
            member.history[newId] = { rank: rank };
        } else if(sheet.type === 'expedition') {
            const total = currentData?.total || 0;
            member.history[newId] = { total: total };
        } else if(sheet.type === 'general') {
            // 현재 회차의 값들을 그대로 복사
            const values = currentData?.values || [];
            member.history[newId] = { values: [...values] };
        }
    });
    
    sheet.currentRound = newId;
    save();
    showSaveMessage(`${roundName} 추가 완료! (이전 데이터 복사됨)`, 'success');
}

// 회차 삭제
function deleteRound(sheetId, roundId) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet || !sheet.rounds) return;
    
    if(sheet.rounds.length <= 1) {
        alert('최소 1개의 회차는 유지되어야 합니다.');
        return;
    }
    
    const roundInfo = sheet.rounds.find(r => r.id === roundId);
    if(!confirm(`"${roundInfo.name}"를 삭제하시겠습니까?`)) return;
    
    // 회차 제거
    sheet.rounds = sheet.rounds.filter(r => r.id !== roundId);
    
    // 모든 길드원의 해당 회차 데이터 제거
    sheet.data.forEach(member => {
        if(member.history) {
            delete member.history[roundId];
        }
    });
    
    // 현재 회차가 삭제된 회차였다면 첫 번째 회차로 변경
    if(sheet.currentRound === roundId) {
        sheet.currentRound = sheet.rounds[0].id;
    }
    
    save();
    showSaveMessage(`회차 삭제 완료!`, 'success');
}

// 회차별 성장 그래프 표시
function showRoundHistory(sheetId) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet || !sheet.rounds) return;
    
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[2000] p-8';
    modal.innerHTML = `
        <div class="apple-card p-8 max-w-6xl w-full max-h-[90vh] overflow-y-auto">
            <div class="flex justify-between items-center mb-8">
                <div>
                    <h2 class="text-3xl font-bold mb-2">${sheet.name} - 회차별 성장 그래프</h2>
                    <p class="text-gray-500">전체 ${sheet.rounds.length}회차 데이터</p>
                </div>
                <button onclick="this.closest('.fixed').remove()" class="text-gray-400 hover:text-gray-600">
                    <i class="ri-close-line text-2xl"></i>
                </button>
            </div>
            
            <!-- 길드원 선택 -->
            <div class="mb-6">
                <label class="text-sm font-bold history-select-label history-select-label--${sheet.type} block mb-2">분석할 길드원 선택</label>
                <div class="history-select-wrap">
                    <select id="member-select-history" onchange="updateHistoryChart('${sheetId}')"
                            class="history-select history-select--${sheet.type}" aria-label="길드원 선택">
                        <option value="all">전체 길드원 평균</option>
                        ${sheet.data.map(m => `
                            <option value="${m.name}">${m.name}</option>
                        `).join('')}
                    </select>
                    <i class="ri-arrow-down-s-line history-select-icon"></i>
                </div>
            </div>
            
            <!-- 그래프 -->
            <div class="apple-card p-8 bg-gradient-to-br from-purple-50 to-blue-50">
                <canvas id="history-chart" width="800" height="400"></canvas>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    
    // 초기 차트 그리기
    drawHistoryChart(sheet, 'all');
}

// 히스토리 차트 그리기
function drawHistoryChart(sheet, memberName) {
    const ctx = document.getElementById('history-chart');
    if(!ctx) return;
    
    const rounds = sheet.rounds.sort((a, b) => a.id - b.id);
    const labels = rounds.map(r => `${r.name}\n(${r.date})`);
    
    let data = [];
    let chartLabel = '';
    let borderColor = '#0071E3';
    let backgroundColor = 'rgba(0, 113, 227, 0.2)';
    
    if(memberName === 'all') {
        // 전체 평균
        chartLabel = '전체 길드원 평균';
        data = rounds.map(round => {
            const total = sheet.data.reduce((sum, member) => {
                const roundData = member.history?.[round.id];
                if(!roundData) return sum;
                
                if(sheet.type === 'siege') {
                    const scores = roundData.scores || [0,0,0,0,0,0,0];
                    return sum + (scores.reduce((a,b) => a+b, 0) / 7);
                } else if(sheet.type === 'guildwar') {
                    const weights = sheet.weights || { outer: 20, inner: 35, main: 50 };
                    return sum + (roundData.outer * weights.outer + roundData.inner * weights.inner + roundData.main * weights.main);
                } else if(sheet.type === 'totalwar') {
                    return sum + roundData.rank; // 실제 순위 사용
                } else if(sheet.type === 'expedition') {
                    const divisor = sheet.divisor || 3;
                    const total = Number(roundData.total) || 0;
                    return sum + (divisor > 0 ? total / divisor : 0);
                }
                return sum;
            }, 0);
            return Math.round(total / sheet.data.length);
        });
    } else {
        // 개인
        chartLabel = memberName;
        const member = sheet.data.find(m => m.name === memberName);
        if(!member) return;
        
        data = rounds.map(round => {
            const roundData = member.history?.[round.id];
            if(!roundData) return 0;
            
            if(sheet.type === 'siege') {
                const scores = roundData.scores || [0,0,0,0,0,0,0];
                return Math.round(scores.reduce((a,b) => a+b, 0) / 7);
            } else if(sheet.type === 'guildwar') {
                const weights = sheet.weights || { outer: 20, inner: 35, main: 50 };
                return roundData.outer * weights.outer + roundData.inner * weights.inner + roundData.main * weights.main;
            } else if(sheet.type === 'totalwar') {
                return roundData.rank; // 실제 순위 사용
            } else if(sheet.type === 'expedition') {
                const divisor = sheet.divisor || 3;
                const total = Number(roundData.total) || 0;
                return divisor > 0 ? total / divisor : 0;
            }
            return 0;
        });
        
        borderColor = '#8B5CF6';
        backgroundColor = 'rgba(139, 92, 246, 0.2)';
    }
    
    // 기존 차트 제거
    if(window.historyChartInstance) {
        window.historyChartInstance.destroy();
    }
    
    // 총력전일 때 Y축 설정 변경
    const isReversed = sheet.type === 'totalwar';
    let yTitle = '점수';
    if(sheet.type === 'expedition') {
        yTitle = '1판 평균 점수';
    } else if(sheet.type === 'guildwar') {
        yTitle = '총점';
    } else if(sheet.type === 'siege') {
        yTitle = '평균 점수';
    } else if(sheet.type === 'totalwar') {
        yTitle = '순위 (%) - 낮을수록 좋음 ↑';
    }
    
    window.historyChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: chartLabel,
                data: data,
                borderColor: borderColor,
                backgroundColor: backgroundColor,
                borderWidth: 3,
                fill: true,
                tension: 0.4,
                pointRadius: 6,
                pointHoverRadius: 8,
                pointBackgroundColor: borderColor,
                pointBorderColor: '#fff',
                pointBorderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    display: true,
                    position: 'top',
                    labels: {
                        font: { size: 14, weight: 'bold' },
                        padding: 20
                    }
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            let label = context.dataset.label || '';
                            if(label) {
                                label += ': ';
                            }
                            if(isReversed) {
                                label += '상위 ' + context.parsed.y.toFixed(1) + '%';
                            } else {
                                label += context.parsed.y.toLocaleString();
                            }
                            return label;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    reverse: isReversed,  // 총력전일 때만 Y축 반전
                    max: isReversed ? 100 : undefined,
                    title: {
                        display: true,
                        text: yTitle,
                        font: { size: 12, weight: 'bold' }
                    },
                    ticks: {
                        callback: function(value) {
                            if(isReversed) {
                                return value.toFixed(0) + '%';
                            }
                            return value.toLocaleString();
                        }
                    },
                    grid: {
                        color: '#E5E7EB'
                    }
                },
                x: {
                    grid: {
                        display: false
                    }
                }
            }
        }
    });
}

// 히스토리 차트 업데이트
function updateHistoryChart(sheetId) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    
    const memberName = document.getElementById('member-select-history').value;
    drawHistoryChart(sheet, memberName);
}

