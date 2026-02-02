-- 최소 버전: RLS 없이 테이블만 생성

CREATE TABLE custom_users (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    nickname TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    last_login TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_custom_users_username ON custom_users(username);

ALTER TABLE custom_users DISABLE ROW LEVEL SECURITY;
