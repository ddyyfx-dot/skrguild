# 회원가입 오류 해결 가이드

## 🔍 오류 진단

### 1단계: 테스트 페이지 실행

브라우저에서 `test-auth.html` 파일을 열어 단계별 테스트를 실행하세요:

```
C:\Users\PC\Documents\index\test-auth.html
```

버튼을 순서대로 클릭하여 어느 단계에서 문제가 발생하는지 확인합니다.

---

## 🛠️ 자주 발생하는 오류

### ❌ 오류 1: "테이블이 생성되지 않았습니다" (42P01)

**원인**: `custom_users` 테이블이 Supabase에 생성되지 않음

**해결 방법**:
1. Supabase Dashboard 접속: https://supabase.com/dashboard
2. 프로젝트 선택
3. 좌측 메뉴 → **SQL Editor** 클릭
4. `supabase-setup-users.sql` 파일 내용 복사
5. 붙여넣기 후 **Run** 버튼 클릭
6. 성공 메시지 확인

**확인 방법**:
```sql
-- Table Editor에서 custom_users 테이블 확인
SELECT * FROM custom_users LIMIT 5;
```

---

### ❌ 오류 2: "권한 오류" (42501)

**원인**: RLS (Row Level Security) 정책 문제

**해결 방법 1**: RLS 정책 재설정
```sql
-- 기존 정책 삭제
DROP POLICY IF EXISTS "Enable read access for all users" ON custom_users;
DROP POLICY IF EXISTS "Enable insert for all users" ON custom_users;
DROP POLICY IF EXISTS "Enable update for users based on id" ON custom_users;

-- 정책 다시 생성
CREATE POLICY "Enable read access for all users"
    ON custom_users FOR SELECT USING (true);

CREATE POLICY "Enable insert for all users"
    ON custom_users FOR INSERT WITH CHECK (true);

CREATE POLICY "Enable update for users based on id"
    ON custom_users FOR UPDATE USING (true) WITH CHECK (true);
```

**해결 방법 2**: RLS 임시 비활성화 (테스트용)
```sql
ALTER TABLE custom_users DISABLE ROW LEVEL SECURITY;
```

---

### ❌ 오류 3: "이미 사용 중인 아이디입니다" (23505)

**원인**: 동일한 아이디로 이미 가입됨

**해결 방법**:
- 다른 아이디로 시도
- 또는 기존 데이터 삭제:
```sql
DELETE FROM custom_users WHERE username = '아이디';
```

---

### ❌ 오류 4: 페이지가 로딩되지 않거나 버튼이 작동하지 않음

**원인**: JavaScript 파일 로딩 순서 문제

**해결 방법**:
1. 브라우저 콘솔 확인 (F12)
2. 캐시 삭제 후 새로고침 (Ctrl+Shift+R)
3. index.html의 스크립트 로딩 순서 확인:
```html
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
<script defer src="supabase-auth.js"></script>
<script defer src="script.js"></script>
```

---

### ❌ 오류 5: "초기화 중입니다" 메시지 계속 표시

**원인**: Supabase 클라이언트 초기화 실패

**해결 방법**:
1. `supabase-auth.js` 파일에서 URL과 KEY 확인:
```javascript
const SUPABASE_URL = 'https://ueuximbodizernqeslxz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGc...';
```

2. Supabase Dashboard에서 정확한 값 복사:
   - Settings → API → Project URL
   - Settings → API → anon/public key

---

## 🔧 수동 테스트 방법

### 브라우저 콘솔에서 직접 테스트:

```javascript
// 1. Supabase 연결 테스트
const supabase = window.supabase.createClient(
    'https://ueuximbodizernqeslxz.supabase.co',
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...'
);
console.log('Supabase 연결:', supabase);

// 2. 테이블 존재 확인
const { data, error } = await supabase
    .from('custom_users')
    .select('count')
    .limit(1);
console.log('테이블 확인:', { data, error });

// 3. 비밀번호 해시 테스트
async function testHash(password) {
    const msgBuffer = new TextEncoder().encode(password);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}
const hash = await testHash('test1234');
console.log('해시 결과:', hash);

// 4. 회원가입 테스트
const { data: signupData, error: signupError } = await supabase
    .from('custom_users')
    .insert({
        username: 'testuser',
        nickname: '테스트',
        password_hash: hash
    })
    .select()
    .single();
console.log('회원가입 결과:', { signupData, signupError });
```

---

## 📊 디버깅 체크리스트

- [ ] Supabase Dashboard에 로그인 가능
- [ ] `custom_users` 테이블이 존재함
- [ ] RLS 정책이 올바르게 설정됨
- [ ] `supabase-auth.js`의 URL/KEY가 정확함
- [ ] 브라우저 콘솔에 오류 없음
- [ ] `test-auth.html`에서 모든 테스트 통과
- [ ] 네트워크 탭에서 Supabase API 호출 확인 가능

---

## 💡 추가 도움말

### LocalStorage 초기화
기존 세션 문제가 있을 경우:
```javascript
localStorage.removeItem('custom_user');
location.reload();
```

### 테이블 완전 재생성
```sql
DROP TABLE IF EXISTS custom_users CASCADE;
-- 그 다음 supabase-setup-users.sql 재실행
```

### RLS 정책 확인
```sql
SELECT * FROM pg_policies WHERE tablename = 'custom_users';
```

---

## 🆘 그래도 해결되지 않으면

1. **브라우저 콘솔 스크린샷** 캡처
2. **Supabase Dashboard → Table Editor → custom_users** 스크린샷 캡처
3. **에러 메시지 전체 내용** 복사
4. 위 정보와 함께 문의

---

## ✅ 성공 확인

회원가입이 성공하면:
1. "회원가입 성공! 로그인해주세요" 메시지 표시
2. 1.5초 후 자동으로 로그인 모드로 전환
3. Supabase Dashboard → Table Editor → custom_users에서 데이터 확인 가능
