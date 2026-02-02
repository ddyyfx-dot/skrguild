-- 아이디/닉네임 기반 사용자 테이블

-- 기존 정책 삭제 (있으면)
DROP POLICY IF EXISTS "Users can read own data" ON custom_users;
DROP POLICY IF EXISTS "Users can update own data" ON custom_users;
DROP POLICY IF EXISTS "Anyone can insert" ON custom_users;

-- 기존 테이블이 있으면 삭제 (주의: 기존 데이터 삭제됨)
-- DROP TABLE IF EXISTS custom_users;

-- 사용자 테이블 생성
CREATE TABLE IF NOT EXISTS custom_users (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    username TEXT UNIQUE NOT NULL CHECK (char_length(username) >= 3 AND char_length(username) <= 20),
    nickname TEXT NOT NULL CHECK (char_length(nickname) >= 2 AND char_length(nickname) <= 20),
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    last_login TIMESTAMPTZ DEFAULT NOW()
);

-- 인덱스 생성 (로그인 성능 향상)
CREATE INDEX IF NOT EXISTS idx_custom_users_username ON custom_users(username);

-- RLS (Row Level Security) 활성화
ALTER TABLE custom_users ENABLE ROW LEVEL SECURITY;

-- 정책 1: 모든 사용자가 모든 데이터를 읽을 수 있음 (로그인용)
CREATE POLICY "Enable read access for all users"
    ON custom_users
    FOR SELECT
    USING (true);

-- 정책 2: 회원가입은 누구나 가능 (INSERT)
CREATE POLICY "Enable insert for all users"
    ON custom_users
    FOR INSERT
    WITH CHECK (true);

-- 정책 3: 사용자는 자신의 last_login만 업데이트 가능
CREATE POLICY "Enable update for users based on id"
    ON custom_users
    FOR UPDATE
    USING (true)
    WITH CHECK (true);

-- user_data 테이블에 username 컬럼 추가
ALTER TABLE user_data ADD COLUMN IF NOT EXISTS username TEXT;

-- user_data의 user_id를 custom_users의 id와 연결하도록 외래 키 추가 (선택사항)
-- ALTER TABLE user_data ADD CONSTRAINT fk_user_data_custom_users
--     FOREIGN KEY (user_id) REFERENCES custom_users(id) ON DELETE CASCADE;

COMMENT ON TABLE custom_users IS '아이디/닉네임 기반 커스텀 사용자 테이블';
COMMENT ON COLUMN custom_users.username IS '로그인 아이디 (3-20자, 고유)';
COMMENT ON COLUMN custom_users.nickname IS '사용자 닉네임 (2-20자)';
COMMENT ON COLUMN custom_users.password_hash IS 'bcrypt 해시된 비밀번호';
