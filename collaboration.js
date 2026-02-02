// 협업 룸 시스템
// Supabase Realtime을 사용한 실시간 협업 기능

// 현재 룸 정보
window.currentRoom = null;
window.roomRole = null; // 'host' or 'guest'
window.roomChannel = null;
window.collabLocalBackup = null;
const COLLAB_BACKUP_KEY = 'collab_backup_v2';

function backupLocalStateForRoom() {
    if(window.collabLocalBackup) return;
    const backup = {
        guilds: JSON.parse(JSON.stringify(window.guilds || [])),
        guildData: JSON.parse(JSON.stringify(window.guildData || {})),
        currentGuildId: window.currentGuildId || null,
        allSheets: JSON.parse(JSON.stringify(window.allSheets || [])),
        guildMembers: JSON.parse(JSON.stringify(window.guildMembers || [])),
        aiRequestCount: window.aiRequestCount || 0,
        sheetLayout: window.sheetLayout || 'list'
    };
    window.collabLocalBackup = backup;
    localStorage.setItem(COLLAB_BACKUP_KEY, JSON.stringify({
        ...backup,
        backedUpAt: new Date().toISOString()
    }));
}

function restoreLocalStateFromRoom() {
    let backup = window.collabLocalBackup;
    if(!backup) {
        const stored = localStorage.getItem(COLLAB_BACKUP_KEY);
        if(stored) {
            try {
                backup = JSON.parse(stored);
            } catch {
                backup = null;
            }
        }
    }
    if(!backup) return;
    
    window.guilds = backup.guilds;
    window.guildData = backup.guildData;
    window.currentGuildId = backup.currentGuildId;
    window.allSheets = backup.allSheets;
    window.guildMembers = backup.guildMembers;
    window.aiRequestCount = backup.aiRequestCount;
    window.sheetLayout = backup.sheetLayout;
    
    guilds = window.guilds;
    guildData = window.guildData;
    currentGuildId = window.currentGuildId;
    allSheets = window.allSheets;
    guildMembers = window.guildMembers;
    aiRequestCount = window.aiRequestCount;
    sheetLayout = window.sheetLayout;
    
    window.collabLocalBackup = null;
    localStorage.removeItem(COLLAB_BACKUP_KEY);
}

function hasAnyLocalData() {
    if((window.allSheets && window.allSheets.length > 0) || (window.guildMembers && window.guildMembers.length > 0)) return true;
    const data = window.guildData || {};
    return Object.values(data).some(entry => (entry?.sheets?.length || 0) > 0 || (entry?.members?.length || 0) > 0);
}

function maybeRestoreCollabBackup() {
    if(window.currentRoom) return;
    if(window.collabLocalBackup) return;
    if(hasAnyLocalData()) return;
    const stored = localStorage.getItem(COLLAB_BACKUP_KEY);
    if(!stored) return;
    if(confirm('협업 룸에서 나가기 전 데이터 백업이 있습니다. 복구할까요?')) {
        restoreLocalStateFromRoom();
        if(typeof window.save === 'function') window.save();
    }
}

// 룸 코드 생성 (8자리: ABCD-1234)
function generateRoomCode() {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const numbers = '0123456789';
    
    let code = '';
    for(let i = 0; i < 4; i++) {
        code += letters.charAt(Math.floor(Math.random() * letters.length));
    }
    code += '-';
    for(let i = 0; i < 4; i++) {
        code += numbers.charAt(Math.floor(Math.random() * numbers.length));
    }
    
    return code;
}

// 새 룸 만들기
async function createRoom() {
    const roomName = document.getElementById('new-room-name').value.trim();
    const permission = document.getElementById('new-room-permission').value;
    
    if(!roomName) {
        alert('룸 이름을 입력해주세요.');
        return;
    }
    
    // Supabase 클라이언트와 사용자 정보 확인
    console.log('[Room] createRoom 호출됨');
    
    if(!window.supabaseClient) {
        alert('Supabase 클라이언트가 초기화되지 않았습니다.\n페이지를 새로고침해주세요.');
        return;
    }
    
    if(!window.currentUser) {
        alert('로그인이 필요합니다.');
        return;
    }
    
    try {
        const roomCode = generateRoomCode();
        
        console.log('[Room] 룸 생성 시도:', {
            roomCode,
            roomName,
            hostId: window.currentUser.id,
            hostUsername: window.currentUser.username,
            hostNickname: window.currentUser.nickname
        });
        
        // Supabase에 룸 정보 저장
        const { data, error } = await window.supabaseClient
            .from('collaboration_rooms')
            .insert({
                room_code: roomCode,
                room_name: roomName,
                host_id: window.currentUser.id,
                host_email: window.currentUser.username, // username으로 변경
                permission: permission,
                guild_data: JSON.stringify({
                    sheets: window.allSheets,
                    members: window.guildMembers
                }),
                created_at: new Date().toISOString()
            })
            .select()
            .single();
        
        if(error) throw error;
        
        console.log('[Room] 룸 생성 성공:', data);
        
        // 룸 참가
        window.currentRoom = data;
        window.roomRole = 'host';
        
        // Realtime 채널 구독
        await subscribeToRoom(roomCode);
        
        // UI 업데이트
        updateRoomUI();
        
        // 성공 메시지
        showSaveMessage(`룸 생성 완료! 코드: ${roomCode}`, 'success');
        
        // 입력창 초기화
        document.getElementById('new-room-name').value = '';
        
        // 룸 코드 복사 제안
        if(confirm(`룸 코드 "${roomCode}"가 생성되었습니다.\n클립보드에 복사하시겠습니까?\n\n다른 사용자에게 이 코드를 공유하세요.`)) {
            navigator.clipboard.writeText(roomCode);
        }
        
    } catch(error) {
        console.error('[Room] 룸 생성 오류:', error);
        alert('룸 생성에 실패했습니다: ' + error.message);
    }
}

// 룸 참가하기
async function joinRoom() {
    const roomCode = document.getElementById('join-room-code').value.trim().toUpperCase();
    
    if(!roomCode) {
        alert('룸 코드를 입력해주세요.');
        return;
    }
    
    if(!window.supabaseClient || !window.currentUser) {
        alert('로그인이 필요합니다.');
        return;
    }
    
    try {
        if(!window.currentRoom) {
            backupLocalStateForRoom();
        }
        // Supabase에서 룸 정보 조회
        const { data, error } = await window.supabaseClient
            .from('collaboration_rooms')
            .select('*')
            .eq('room_code', roomCode)
            .single();
        
        if(error || !data) {
            alert('존재하지 않는 룸 코드입니다.');
            return;
        }
        
        // 룸 데이터 로드
        window.currentRoom = data;
        window.roomRole = 'guest';
        
        // 호스트의 데이터를 현재 세션에 로드
        const guildData = JSON.parse(data.guild_data);
        window.allSheets = guildData.sheets || [];
        window.guildMembers = guildData.members || [];
        
        // 로컬 변수 동기화
        allSheets = window.allSheets;
        guildMembers = window.guildMembers;
        
        // UI 업데이트
        renderSheets();
        updateDashboard();
        
        // Realtime 채널 구독
        await subscribeToRoom(roomCode);
        
        // UI 업데이트
        updateRoomUI();
        
        showSaveMessage(`룸 "${data.room_name}"에 참가했습니다!`, 'success');
        
        // 입력창 초기화
        document.getElementById('join-room-code').value = '';
        
    } catch(error) {
        console.error('[Room] 룸 참가 오류:', error);
        alert('룸 참가에 실패했습니다: ' + error.message);
    }
}

// Realtime 채널 구독
async function subscribeToRoom(roomCode) {
    if(!window.supabaseClient) return;
    
    // 기존 채널 구독 해제
    if(window.roomChannel) {
        await window.supabaseClient.removeChannel(window.roomChannel);
    }
    
    // 새 채널 구독
    window.roomChannel = window.supabaseClient.channel(`room:${roomCode}`)
        .on('broadcast', { event: 'data_update' }, (payload) => {
            console.log('[Room] 데이터 업데이트 수신:', payload);
            
            // 자신이 보낸 메시지는 무시
            if(payload.payload.sender_id === window.currentUser.id) return;
            
            // 데이터 업데이트 적용
            if(payload.payload.sheets) {
                window.allSheets = payload.payload.sheets;
                allSheets = window.allSheets;
                renderSheets();
            }
            
            if(payload.payload.members) {
                window.guildMembers = payload.payload.members;
                guildMembers = window.guildMembers;
                updateDashboard();
            }
            
            showSaveMessage('데이터가 동기화되었습니다', 'success');
        })
        .on('presence', { event: 'sync' }, () => {
            const state = window.roomChannel.presenceState();
            updateRoomMembers(state);
        })
        .subscribe(async (status) => {
            if(status === 'SUBSCRIBED') {
                console.log('[Room] 채널 구독 완료:', roomCode);
                
                // Presence 추적 시작
                await window.roomChannel.track({
                    user_id: window.currentUser.id,
                    user_name: window.currentUser.nickname || window.currentUser.username,
                    role: window.roomRole,
                    online_at: new Date().toISOString()
                });
            }
        });
}

// 룸 나가기
async function leaveRoom() {
    if(!confirm('룸에서 나가시겠습니까?\n로컬 데이터는 유지됩니다.')) return;
    
    try {
        const wasGuest = window.roomRole === 'guest';
        // 채널 구독 해제
        if(window.roomChannel) {
            await window.supabaseClient.removeChannel(window.roomChannel);
            window.roomChannel = null;
        }
        
        // 룸 정보 초기화
        window.currentRoom = null;
        window.roomRole = null;
        
        if(wasGuest) {
            restoreLocalStateFromRoom();
            save();
        } else {
            localStorage.removeItem(COLLAB_BACKUP_KEY);
        }
        
        // UI 업데이트
        updateRoomUI();
        
        showSaveMessage('룸에서 나왔습니다', 'success');
        
    } catch(error) {
        console.error('[Room] 룸 나가기 오류:', error);
        alert('룸 나가기에 실패했습니다: ' + error.message);
    }
}

// 데이터 변경 시 다른 사용자에게 브로드캐스트
async function broadcastDataUpdate() {
    if(!window.roomChannel || !window.currentRoom) return;
    
    // 호스트가 아닌 경우 permission 체크
    if(window.roomRole !== 'host' && window.currentRoom.permission === 'view') {
        console.log('[Room] 읽기 전용 모드: 브로드캐스트 불가');
        return;
    }
    
    try {
        await window.roomChannel.send({
            type: 'broadcast',
            event: 'data_update',
            payload: {
                sender_id: window.currentUser.id,
                sheets: window.allSheets,
                members: window.guildMembers,
                timestamp: new Date().toISOString()
            }
        });
        
        // 호스트인 경우 Supabase에도 업데이트
        if(window.roomRole === 'host') {
            await window.supabaseClient
                .from('collaboration_rooms')
                .update({
                    guild_data: JSON.stringify({
                        sheets: window.allSheets,
                        members: window.guildMembers
                    }),
                    updated_at: new Date().toISOString()
                })
                .eq('room_code', window.currentRoom.room_code);
        }
        
        console.log('[Room] 데이터 브로드캐스트 완료');
        
    } catch(error) {
        console.error('[Room] 브로드캐스트 오류:', error);
    }
}

// 룸 멤버 목록 업데이트
function updateRoomMembers(presenceState) {
    const membersList = document.getElementById('room-members-list');
    if(!membersList) return;
    
    const members = Object.values(presenceState).flat();
    
    membersList.innerHTML = members.map(member => `
        <div class="bg-white px-3 py-2 rounded-lg border border-green-200 flex items-center gap-2">
            <div class="w-2 h-2 bg-green-500 rounded-full"></div>
            <span class="text-sm font-semibold">${member.user_name || member.user_email}</span>
            ${member.role === 'host' ? '<span class="text-xs bg-blue-500 text-white px-2 py-0.5 rounded-full">호스트</span>' : ''}
        </div>
    `).join('');
}

// 룸 UI 업데이트
function updateRoomUI() {
    const statusText = document.getElementById('room-status-text');
    const indicator = document.getElementById('room-indicator');
    const currentRoomInfo = document.getElementById('current-room-info');
    
    if(window.currentRoom) {
        statusText.textContent = `"${window.currentRoom.room_name}"에 참가 중`;
        
        indicator.innerHTML = `
            <div class="w-3 h-3 bg-green-500 rounded-full animate-pulse"></div>
            <span class="text-sm font-bold text-green-600">온라인</span>
        `;
        
        document.getElementById('current-room-code').textContent = window.currentRoom.room_code;
        document.getElementById('current-room-role').textContent = window.roomRole === 'host' ? '호스트' : '게스트';
        
        currentRoomInfo.classList.remove('hidden');
        
    } else {
        statusText.textContent = '룸에 참가하지 않았습니다';
        
        indicator.innerHTML = `
            <div class="w-3 h-3 bg-gray-400 rounded-full"></div>
            <span class="text-sm font-bold text-gray-400">오프라인</span>
        `;
        
        currentRoomInfo.classList.add('hidden');
    }
}

// save() 함수에 브로드캐스트 추가
const originalSave = window.save;
if(originalSave) {
    window.save = function() {
        originalSave.call(this);
        
        // 룸에 참가 중이면 브로드캐스트
        if(window.currentRoom) {
            broadcastDataUpdate();
        }
    };
}

// 페이지 로드 시 룸 UI 초기화
window.addEventListener('load', () => {
    setTimeout(() => {
        updateRoomUI();
        maybeRestoreCollabBackup();
    }, 1000);
});
