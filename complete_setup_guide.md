# 🔧 Supabase 완전 설정 가이드

## 📋 필요한 테이블 3개

### 1️⃣ custom_users (사용자 인증)
### 2️⃣ user_data (시트 데이터)
### 3️⃣ collaboration_rooms (협업 룸)

---

## 🚀 한 번에 모두 설정하기

### Supabase Dashboard → SQL Editor에서 실행:

```sql
-- ============================================
-- 1. custom_users 테이블 (사용자 인증)
-- ============================================

-- 기존 정책 삭제
DROP POLICY IF EXISTS "Enable read access for all users" ON custom_users;
DROP POLICY IF EXISTS "Enable insert for all users" ON custom_users;
DROP POLICY IF EXISTS "Enable update for users based on id" ON custom_users;

-- 테이블 생성
CREATE TABLE IF NOT EXISTS custom_users (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    nickname TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    last_login TIMESTAMPTZ DEFAULT NOW()
);

-- 인덱스
CREATE INDEX IF NOT EXISTS idx_custom_users_username ON custom_users(username);

-- RLS 비활성화
ALTER TABLE custom_users DISABLE ROW LEVEL SECURITY;


-- ============================================
-- 2. user_data 테이블 (시트 데이터)
-- ============================================

-- 기존 정책 삭제
DROP POLICY IF EXISTS "Enable read access for all users" ON user_data;
DROP POLICY IF EXISTS "Enable insert for all users" ON user_data;
DROP POLICY IF EXISTS "Enable update for all users" ON user_data;

-- 테이블 생성
CREATE TABLE IF NOT EXISTS user_data (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL UNIQUE,
    username TEXT,
    guilds JSONB DEFAULT '[]'::jsonb,
    guild_data JSONB DEFAULT '{}'::jsonb,
    current_guild_id TEXT DEFAULT 'guild-1',
    ai_request_count INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 인덱스
CREATE INDEX IF NOT EXISTS idx_user_data_user_id ON user_data(user_id);
CREATE INDEX IF NOT EXISTS idx_user_data_username ON user_data(username);

-- RLS 비활성화
ALTER TABLE user_data DISABLE ROW LEVEL SECURITY;


-- ============================================
-- 3. collaboration_rooms 테이블 (협업 룸)
-- ============================================

-- 기존 정책 삭제
DROP POLICY IF EXISTS "Enable read access for all users" ON collaboration_rooms;
DROP POLICY IF EXISTS "Enable insert for all users" ON collaboration_rooms;
DROP POLICY IF EXISTS "Enable update for all users" ON collaboration_rooms;
DROP POLICY IF EXISTS "Enable delete for all users" ON collaboration_rooms;

-- 테이블 생성
CREATE TABLE IF NOT EXISTS collaboration_rooms (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    room_code TEXT UNIQUE NOT NULL,
    room_name TEXT NOT NULL,
    host_id UUID NOT NULL,
    host_email TEXT NOT NULL,
    permission TEXT NOT NULL CHECK (permission IN ('edit', 'view')),
    guild_data JSONB NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 인덱스
CREATE INDEX IF NOT EXISTS idx_room_code ON collaboration_rooms(room_code);
CREATE INDEX IF NOT EXISTS idx_host_id ON collaboration_rooms(host_id);

-- RLS 비활성화
ALTER TABLE collaboration_rooms DISABLE ROW LEVEL SECURITY;

-- Realtime 활성화 (선택사항)
-- ALTER PUBLICATION supabase_realtime ADD TABLE collaboration_rooms;


-- ============================================
-- 완료 확인
-- ============================================

SELECT 
    'custom_users' as table_name, 
    COUNT(*) as row_count 
FROM custom_users
UNION ALL
SELECT 
    'user_data' as table_name, 
    COUNT(*) as row_count 
FROM user_data
UNION ALL
SELECT 
    'collaboration_rooms' as table_name, 
    COUNT(*) as row_count 
FROM collaboration_rooms;
```

---

## ✅ 설정 확인

### SQL 실행 후 확인할 것:

1. **테이블 생성 확인**
   - Table Editor에서 3개 테이블 확인
   - ✅ custom_users
   - ✅ user_data
   - ✅ collaboration_rooms

2. **RLS 상태 확인**
   - 모든 테이블의 RLS: **Disabled** (비활성화)

3. **인덱스 확인**
   - custom_users: `idx_custom_users_username`
   - user_data: `idx_user_data_user_id`, `idx_user_data_username`
   - collaboration_rooms: `idx_room_code`, `idx_host_id`

---

## 🧪 테스트

### 1. 회원가입 테스트

브라우저에서:
1. 아이디: `test123`
2. 닉네임: `테스트`
3. 비밀번호: `test1234`
4. 회원가입 클릭

**확인:**
- Supabase Table Editor → custom_users 테이블에 데이터 생성됨

---

### 2. 로그인 & 데이터 저장 테스트

1. 로그인
2. 길드원 추가
3. 시트 생성
4. **수동 저장 버튼 클릭** (☁️ 저장)
5. "클라우드에 저장되었습니다!" 메시지 확인

**확인:**
- Supabase Table Editor → user_data 테이블에 데이터 생성됨
- `guild_data` 컬럼에 JSON 데이터 있음

---

### 3. 다중 브라우저 테스트

1. **Chrome에서 작업**
   - 시트 추가, 멤버 추가
   - 수동 저장

2. **Edge 또는 시크릿 모드에서 로그인**
   - 같은 아이디로 로그인
   - 시트와 멤버가 동일하게 표시되는지 확인

**성공 조건:**
- ✅ 모든 브라우저에서 동일한 데이터
- ✅ "○○○님의 데이터를 불러왔습니다" 메시지

---

## 🐛 문제 해결

### ❌ "테이블이 없습니다" 오류

**원인:** SQL 실행 안 됨

**해결:**
1. Supabase Dashboard → SQL Editor
2. 위의 SQL 전체 복사
3. Run 클릭
4. "Success" 확인

---

### ❌ "클라우드 저장 실패" 오류

**원인:** RLS 활성화되어 있음

**해결:**
```sql
ALTER TABLE user_data DISABLE ROW LEVEL SECURITY;
```

---

### ❌ 다른 브라우저에서 데이터 안 보임

**원인:** 저장이 안 됨

**해결:**
1. 수동 저장 버튼 클릭
2. F12 콘솔 확인
3. 오류 메시지 확인
4. Table Editor에서 user_data 확인

---

## 📊 데이터 확인 방법

### Supabase Dashboard에서:

1. **Table Editor** 클릭

2. **user_data** 테이블 선택

3. **확인할 컬럼:**
   - `user_id`: 사용자 UUID
   - `username`: 아이디
   - `guilds`: 길드 목록 (JSON)
   - `guild_data`: 시트/멤버 데이터 (JSON)
   - `updated_at`: 마지막 저장 시간

4. **JSON 데이터 보기:**
   - `guild_data` 컬럼 클릭
   - JSON Viewer에서 확인

---

## 🎯 성공 체크리스트

- [ ] SQL 실행 완료
- [ ] 3개 테이블 모두 생성됨
- [ ] RLS 모두 비활성화됨
- [ ] 회원가입 성공
- [ ] 로그인 성공
- [ ] 시트/멤버 추가 가능
- [ ] 수동 저장 시 "클라우드에 저장되었습니다!" 메시지
- [ ] Table Editor에서 데이터 확인됨
- [ ] 다른 브라우저에서 같은 데이터 표시됨

---

## 💡 중요 사항

### RLS를 비활성화하는 이유:

1. **간단함:** 복잡한 정책 불필요
2. **커스텀 인증:** Supabase Auth 미사용
3. **테스트 환경:** 프로토타입 단계

### 프로덕션 환경에서는:

```sql
-- RLS 활성화 + 모든 접근 허용
ALTER TABLE user_data ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all"
    ON user_data
    FOR ALL
    USING (true)
    WITH CHECK (true);
```

---

## 🎉 완료!

모든 설정이 완료되면 **어느 기기, 어느 브라우저**에서든 같은 계정으로 로그인하면 동일한 데이터를 사용할 수 있습니다!
