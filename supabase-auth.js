// 아이디/닉네임 기반 인증 모듈 (IIFE로 중복 선언 방지)
(function() {
    'use strict';
    
    // Supabase 설정
    const SUPABASE_URL = 'https://ueuximbodizernqeslxz.supabase.co';
    const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVldXhpbWJvZGl6ZXJucWVzbHh6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjkxMzUyNzIsImV4cCI6MjA4NDcxMTI3Mn0.cQ7H1QNn3cWiKZY0-Y7H41Q7VjVaBcCRv-u-z2d4RXE';

    // Supabase 클라이언트
    let supabase;
    let currentUser = null;
    
    // 간단한 해시 함수 (실제 프로덕션에서는 bcrypt 사용 권장)
    async function simpleHash(password) {
        const msgBuffer = new TextEncoder().encode(password);
        const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
        return hashHex;
    }

    // 초기화 함수
    function initSupabase() {
        if (SUPABASE_URL === 'YOUR_SUPABASE_URL' || SUPABASE_ANON_KEY === 'YOUR_SUPABASE_ANON_KEY') {
            console.warn('[Auth] 설정이 필요합니다.');
            hideLoginScreen();
            return;
        }
        
        try {
            supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
            window.supabaseClient = supabase;
            console.log('[Auth] 초기화 완료');
            
            checkSession();
        } catch (error) {
            console.error('[Auth] 초기화 오류:', error);
            hideLoginScreen();
        }
    }

    async function checkSession() {
        try {
            // LocalStorage에서 세션 확인
            const savedUser = localStorage.getItem('custom_user');
            if (savedUser) {
                currentUser = JSON.parse(savedUser);
                window.currentUser = currentUser;
                window.supabaseClient = supabase;
                hideLoginScreen();
                loadUserData();
            } else {
                showLoginScreen();
            }
        } catch (error) {
            console.error('[Auth] 세션 확인 오류:', error);
            showLoginScreen();
        }
    }

    // 아이디 로그인
    async function signIn() {
        console.log('[Auth] signIn 함수 호출됨');
        
        const username = document.getElementById('login-username').value.trim();
        const password = document.getElementById('login-password').value;
        
        if (!username || !password) {
            showLoginError('아이디와 비밀번호를 입력하세요');
            return;
        }
        
        if (!supabase) {
            showLoginError('초기화 중입니다. 잠시 후 다시 시도하세요.');
            return;
        }
        
        try {
            console.log('[Auth] 로그인 시도 중...');
            
            // 비밀번호 해시
            const passwordHash = await simpleHash(password);
            
            // DB에서 사용자 조회
            const { data, error } = await supabase
                .from('custom_users')
                .select('*')
                .eq('username', username)
                .eq('password_hash', passwordHash)
                .single();
            
            if (error || !data) {
                showLoginError('아이디 또는 비밀번호가 잘못되었습니다');
                return;
            }
            
            // 로그인 성공
            currentUser = {
                id: data.id,
                username: data.username,
                nickname: data.nickname
            };
            
            // LocalStorage에 세션 저장
            localStorage.setItem('custom_user', JSON.stringify(currentUser));
            
            // window 객체에 노출
            window.currentUser = currentUser;
            window.supabaseClient = supabase;
            
            // last_login 업데이트
            await supabase
                .from('custom_users')
                .update({ last_login: new Date().toISOString() })
                .eq('id', data.id);
            
            console.log('[Auth] 로그인 성공:', currentUser.username);
            showLoginSuccess(`${currentUser.nickname}님 환영합니다!`);
            
            setTimeout(() => {
                hideLoginScreen();
                loadUserData();
            }, 1000);
            
        } catch (error) {
            console.error('[Auth] 로그인 오류:', error);
            showLoginError('로그인 중 오류가 발생했습니다');
        }
    }

    // 회원가입
    async function signUp() {
        console.log('[Auth] signUp 함수 호출됨');
        
        const username = document.getElementById('login-username').value.trim();
        const nickname = document.getElementById('login-nickname').value.trim();
        const password = document.getElementById('login-password').value;
        
        if (!username || !nickname || !password) {
            showLoginError('모든 항목을 입력하세요');
            return;
        }
        
        // 유효성 검사
        if (username.length < 3 || username.length > 20) {
            showLoginError('아이디는 3-20자여야 합니다');
            return;
        }
        
        if (!/^[a-zA-Z0-9_]+$/.test(username)) {
            showLoginError('아이디는 영문, 숫자, _만 사용 가능합니다');
            return;
        }
        
        if (nickname.length < 2 || nickname.length > 20) {
            showLoginError('닉네임은 2-20자여야 합니다');
            return;
        }
        
        if (password.length < 6) {
            showLoginError('비밀번호는 최소 6자 이상이어야 합니다');
            return;
        }
        
        if (!supabase) {
            showLoginError('초기화 중입니다. 잠시 후 다시 시도하세요.');
            return;
        }
        
        try {
            console.log('[Auth] 회원가입 시도 중...', { username, nickname });
            
            // 비밀번호 해시
            const passwordHash = await simpleHash(password);
            console.log('[Auth] 비밀번호 해시 완료');
            
            // DB에 사용자 추가
            const { data, error } = await supabase
                .from('custom_users')
                .insert({
                    username: username,
                    nickname: nickname,
                    password_hash: passwordHash
                })
                .select()
                .single();
            
            if (error) {
                console.error('[Auth] Supabase 오류:', error);
                
                // 에러 타입별 처리
                if (error.code === '23505') { 
                    showLoginError('이미 사용 중인 아이디입니다');
                } else if (error.code === '42P01') {
                    showLoginError('⚠️ 테이블이 생성되지 않았습니다\n\nSupabase Dashboard > SQL Editor에서\nsupabase-setup-users.sql 파일을 실행하세요');
                } else if (error.code === '42501') {
                    showLoginError('⚠️ 권한 오류\n\nSupabase Dashboard에서 RLS 정책을 확인하세요');
                } else {
                    showLoginError(`오류: ${error.message}\n\n코드: ${error.code || '없음'}\n\n콘솔을 확인하세요`);
                }
                return;
            }
            
            console.log('[Auth] 회원가입 성공:', username);
            showLoginSuccess('회원가입 성공! 로그인해주세요.');
            
            // 입력창 초기화
            document.getElementById('login-password').value = '';
            document.getElementById('login-nickname').value = '';
            
            // 회원가입 모드 종료
            setTimeout(() => {
                toggleSignupMode();
            }, 1500);
            
        } catch (error) {
            console.error('[Auth] 회원가입 예외 발생:', error);
            showLoginError(`회원가입 중 오류: ${error.message}`);
        }
    }

    // 로그아웃
    async function signOut() {
        if (!confirm('로그아웃하시겠습니까?')) return;
        
        try {
            // LocalStorage에서 세션 삭제
            localStorage.removeItem('custom_user');
            
            currentUser = null;
            window.currentUser = null;
            
            showLoginScreen();
            
            showSaveMessage('로그아웃되었습니다', 'success');
        } catch (error) {
            console.error('[Auth] 로그아웃 오류:', error);
            alert('로그아웃 중 오류가 발생했습니다');
        }
    }

    // 사용자 데이터 불러오기 (Supabase 우선)
    async function loadUserData() {
        console.log('[Auth] loadUserData 함수 호출됨');
        console.log('[Auth] currentUser:', currentUser ? currentUser.username : 'null');
        
        if (!currentUser || !supabase) {
            console.warn('[Auth] 사용자 데이터 불러오기 건너뜀');
            return;
        }
        
        try {
            console.log('[Auth] DB에서 데이터 조회 중... user_id:', currentUser.id);
            const { data, error } = await supabase
                .from('user_data')
                .select('*')
                .eq('user_id', currentUser.id)
                .single();
            
            if (error && error.code !== 'PGRST116') throw error;
            
            if (data) {
                console.log('[Auth] ✅ Supabase에서 데이터 불러오기 성공!');
                console.log('[Auth] 데이터 업데이트:', data.updated_at);
                
                // Supabase 데이터를 우선으로 사용
                window.guilds = data.guilds || [{ id: 'guild-1', name: '기본 길드', createdAt: new Date().toISOString() }];
                window.guildData = data.guild_data || {};
                window.currentGuildId = data.current_guild_id || 'guild-1';
                window.allSheets = window.guildData[window.currentGuildId]?.sheets || [];
                window.guildMembers = window.guildData[window.currentGuildId]?.members || [];
                window.aiRequestCount = data.ai_request_count || 0;
                
                // LocalStorage에도 백업 (오프라인 모드용)
                localStorage.setItem('guild_data_v2', JSON.stringify(window.guildData));
                localStorage.setItem('guilds_v2', JSON.stringify(window.guilds));
                localStorage.setItem('current_guild_id', window.currentGuildId);
                localStorage.setItem('ai_request_count', window.aiRequestCount);
                
                console.log('[Auth] window 객체에 데이터 복원 완료');
                console.log('[Auth] LocalStorage 백업 완료');
                
                if (typeof window.syncFromWindow === 'function') {
                    window.syncFromWindow();
                }
                
                if (typeof window.updateDashboard === 'function') window.updateDashboard();
                if (typeof window.renderSheets === 'function') window.renderSheets();
                if (typeof window.renderGuildSelector === 'function') window.renderGuildSelector();
                
                const userInfoEl = document.getElementById('user-info');
                if (userInfoEl) {
                    userInfoEl.textContent = `${currentUser.nickname} (${currentUser.username})`;
                }
                
                showSaveMessage(`${currentUser.nickname}님의 데이터를 불러왔습니다`, 'success');
                
                // 즉시 한 번 저장 (동기화 보장)
                setTimeout(() => {
                    if (typeof window.save === 'function') {
                        console.log('[Auth] 로그인 후 즉시 저장');
                        window.save();
                    }
                }, 1000);
                
            } else {
                console.log('[Auth] ℹ️ 신규 사용자 - 초기 데이터 생성');
                
                // LocalStorage에 기존 데이터가 있으면 가져오기
                const localGuildData = localStorage.getItem('guild_data_v2');
                const localGuilds = localStorage.getItem('guilds_v2');
                
                if (localGuildData && localGuilds) {
                    console.log('[Auth] LocalStorage에서 기존 데이터 발견 - 마이그레이션');
                    window.guilds = JSON.parse(localGuilds);
                    window.guildData = JSON.parse(localGuildData);
                    window.currentGuildId = localStorage.getItem('current_guild_id') || 'guild-1';
                    window.allSheets = window.guildData[window.currentGuildId]?.sheets || [];
                    window.guildMembers = window.guildData[window.currentGuildId]?.members || [];
                    
                    // Supabase에 업로드
                    await saveUserData();
                    showSaveMessage('기존 데이터를 클라우드로 업로드했습니다', 'success');
                } else {
                    // 완전 신규 사용자
                    window.guilds = [{ id: 'guild-1', name: '기본 길드', createdAt: new Date().toISOString() }];
                    window.guildData = { 'guild-1': { sheets: [], members: [] } };
                    window.currentGuildId = 'guild-1';
                    window.allSheets = [];
                    window.guildMembers = [];
                    
                    await saveUserData();
                }
                
                if (typeof window.syncFromWindow === 'function') {
                    window.syncFromWindow();
                }
                
                if (typeof window.updateDashboard === 'function') window.updateDashboard();
                if (typeof window.renderSheets === 'function') window.renderSheets();
                if (typeof window.renderGuildSelector === 'function') window.renderGuildSelector();
                
                const userInfoEl = document.getElementById('user-info');
                if (userInfoEl) {
                    userInfoEl.textContent = `${currentUser.nickname} (${currentUser.username})`;
                }
                
                // 즉시 저장하여 Supabase 동기화
                setTimeout(() => {
                    if (typeof window.save === 'function') {
                        console.log('[Auth] 신규 사용자 데이터 Supabase 저장');
                        window.save();
                    }
                }, 1000);
            }
        } catch (error) {
            console.error('[Auth] ❌ 데이터 불러오기 오류:', error);
            
            // 오류 발생 시 LocalStorage 폴백
            console.log('[Auth] LocalStorage 폴백 모드');
            const localGuildData = localStorage.getItem('guild_data_v2');
            const localGuilds = localStorage.getItem('guilds_v2');
            
            if (localGuildData && localGuilds) {
                window.guilds = JSON.parse(localGuilds);
                window.guildData = JSON.parse(localGuildData);
                window.currentGuildId = localStorage.getItem('current_guild_id') || 'guild-1';
                window.allSheets = window.guildData[window.currentGuildId]?.sheets || [];
                window.guildMembers = window.guildData[window.currentGuildId]?.members || [];
                
                if (typeof window.syncFromWindow === 'function') {
                    window.syncFromWindow();
                }
                
                if (typeof window.updateDashboard === 'function') window.updateDashboard();
                if (typeof window.renderSheets === 'function') window.renderSheets();
                if (typeof window.renderGuildSelector === 'function') window.renderGuildSelector();
                
                showSaveMessage('오프라인 데이터를 불러왔습니다', 'success');
            }
        }
    }

    // 사용자 데이터 저장
    async function saveUserData() {
        console.log('[Auth] saveUserData 함수 호출됨');
        console.log('[Auth] currentUser:', currentUser ? currentUser.username : 'null');
        
        if (!currentUser || !supabase) {
            console.warn('[Auth] 데이터 저장 건너뜀 (로그인 안 됨)');
            return false;
        }
        
        try {
            if (typeof window.guilds === 'undefined') {
                console.warn('[Auth] 전역 변수가 아직 로드되지 않았습니다');
                return false;
            }
            
            const userData = {
                user_id: currentUser.id,
                guilds: window.guilds,
                guild_data: window.guildData,
                current_guild_id: window.currentGuildId,
                ai_request_count: window.aiRequestCount || 0,
                updated_at: new Date().toISOString()
            };
            
            console.log('[Auth] Supabase 저장 시도...', {
                user_id: userData.user_id,
                guilds_count: userData.guilds?.length,
                sheets_count: userData.guild_data?.[userData.current_guild_id]?.sheets?.length,
                members_count: userData.guild_data?.[userData.current_guild_id]?.members?.length
            });
            
            // 외래 키 제약 무시하고 직접 저장
            const { data, error } = await supabase
                .from('user_data')
                .upsert([userData], { onConflict: ['user_id'] });
            
            if (error) {
                console.error('[Auth] Supabase 저장 오류:', error);
                console.error('[Auth] 상세 오류:', JSON.stringify(error, null, 2));
                
                // 외래 키 제약 오류인 경우
                if (error.code === '23503') {
                    console.error('[Auth] ⚠️ 외래 키 제약 오류 - Supabase 설정 필요');
                    showSaveMessage('⚠️ 클라우드 저장을 위해 관리자 설정이 필요합니다', 'warning');
                    // 로컬 저장은 이미 되었으므로 false 반환
                    return false;
                }
                
                throw error;
            }
            
            console.log('[Auth] ✅ Supabase 저장 완료!');
            return true;
            
        } catch (error) {
            console.error('[Auth] ❌ 데이터 저장 예외:', error);
            console.error('[Auth] 오류 상세:', {
                message: error.message,
                code: error.code,
                details: error.details
            });
            
            // 사용자에게 알림
            if (typeof showSaveMessage === 'function') {
                showSaveMessage('클라우드 저장 실패 (LocalStorage는 저장됨)', 'error');
            }
            
            return false;
        }
    }

    // 기존 save() 함수에 Supabase 저장 추가
    if (typeof save !== 'undefined') {
        const originalSave = save;
        window.save = function() {
            originalSave();
            saveUserData();
        };
    }

    // UI 헬퍼 함수
    function showLoginScreen() {
        document.getElementById('login-screen').style.display = 'flex';
        document.getElementById('main-app').style.display = 'none';
    }

    function hideLoginScreen() {
        document.getElementById('login-screen').style.display = 'none';
        document.getElementById('main-app').style.display = 'flex';
    }

    function showLoginError(message) {
        const errorEl = document.getElementById('login-error');
        const successEl = document.getElementById('login-success');
        
        errorEl.innerHTML = message.replace(/\n/g, '<br>');
        errorEl.classList.remove('hidden');
        successEl.classList.add('hidden');
        
        setTimeout(() => errorEl.classList.add('hidden'), 8000);
    }

    function showLoginSuccess(message) {
        const errorEl = document.getElementById('login-error');
        const successEl = document.getElementById('login-success');
        
        successEl.innerHTML = message.replace(/\n/g, '<br>');
        successEl.classList.remove('hidden');
        errorEl.classList.add('hidden');
        
        setTimeout(() => successEl.classList.add('hidden'), 3000);
    }

    // 회원가입 모드 토글
    function toggleSignupMode() {
        const nicknameField = document.getElementById('nickname-field');
        const loginBtn = document.getElementById('btn-signin');
        const signupBtn = document.getElementById('btn-signup');
        const usernameLabel = document.querySelector('label[for="login-username"]');
        
        if (nicknameField.classList.contains('hidden')) {
            // 회원가입 모드로 전환
            nicknameField.classList.remove('hidden');
            loginBtn.classList.add('hidden');
            signupBtn.textContent = '가입하기';
            signupBtn.classList.remove('bg-gray-100', 'text-gray-700', 'hover:bg-gray-200');
            signupBtn.classList.add('bg-green-600', 'text-white', 'hover:bg-green-700');
            usernameLabel.textContent = '아이디 (3-20자, 영문/숫자/_)';
        } else {
            // 로그인 모드로 전환
            nicknameField.classList.add('hidden');
            loginBtn.classList.remove('hidden');
            signupBtn.textContent = '회원가입';
            signupBtn.classList.remove('bg-green-600', 'text-white', 'hover:bg-green-700');
            signupBtn.classList.add('bg-gray-100', 'text-gray-700', 'hover:bg-gray-200');
            usernameLabel.textContent = '아이디';
        }
    }

    // 이벤트 리스너 등록 함수
    function attachEventListeners() {
        console.log('[Auth] 이벤트 리스너 등록 중...');
        
        const loginBtn = document.getElementById('btn-signin');
        const signupBtn = document.getElementById('btn-signup');
        
        if (loginBtn) {
            loginBtn.addEventListener('click', signIn);
        }
        
        if (signupBtn) {
            signupBtn.addEventListener('click', () => {
                const nicknameField = document.getElementById('nickname-field');
                if (nicknameField.classList.contains('hidden')) {
                    toggleSignupMode();
                } else {
                    signUp();
                }
            });
        }
        
        const usernameInput = document.getElementById('login-username');
        const passwordInput = document.getElementById('login-password');
        
        if (usernameInput && passwordInput) {
            passwordInput.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    const nicknameField = document.getElementById('nickname-field');
                    if (nicknameField.classList.contains('hidden')) {
                        signIn();
                    } else {
                        signUp();
                    }
                }
            });
        }
    }

    // 전역 함수로 노출
    window.signOut = signOut;
    window.saveUserData = saveUserData;

    // 페이지 로드 시 초기화
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            console.log('[Auth] DOMContentLoaded - 초기화 시작');
            initSupabase();
            attachEventListeners();
        });
    } else {
        console.log('[Auth] DOM 이미 로드됨 - 즉시 초기화');
        initSupabase();
        attachEventListeners();
    }
})();
