-- ============================================
-- AI 스프레드시트 Pro - 전체 테이블 설정
-- Supabase Dashboard > SQL Editor에서 실행
-- ============================================

-- 1. custom_users 테이블 (사용자 인증)
-- ============================================

DROP POLICY IF EXISTS "Enable read access for all users" ON custom_users;
DROP POLICY IF EXISTS "Enable insert for all users" ON custom_users;
DROP POLICY IF EXISTS "Enable update for users based on id" ON custom_users;

CREATE TABLE IF NOT EXISTS custom_users (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    nickname TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    last_login TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_custom_users_username ON custom_users(username);
ALTER TABLE custom_users DISABLE ROW LEVEL SECURITY;


-- 2. user_data 테이블 (시트 데이터)
-- ============================================

DROP POLICY IF EXISTS "Enable read access for all users" ON user_data;
DROP POLICY IF EXISTS "Enable insert for all users" ON user_data;
DROP POLICY IF EXISTS "Enable update for all users" ON user_data;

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

CREATE INDEX IF NOT EXISTS idx_user_data_user_id ON user_data(user_id);
CREATE INDEX IF NOT EXISTS idx_user_data_username ON user_data(username);
ALTER TABLE user_data DISABLE ROW LEVEL SECURITY;


-- 3. collaboration_rooms 테이블 (협업 룸)
-- ============================================

DROP POLICY IF EXISTS "Enable read access for all users" ON collaboration_rooms;
DROP POLICY IF EXISTS "Enable insert for all users" ON collaboration_rooms;
DROP POLICY IF EXISTS "Enable update for all users" ON collaboration_rooms;
DROP POLICY IF EXISTS "Enable delete for all users" ON collaboration_rooms;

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

CREATE INDEX IF NOT EXISTS idx_room_code ON collaboration_rooms(room_code);
CREATE INDEX IF NOT EXISTS idx_host_id ON collaboration_rooms(host_id);
ALTER TABLE collaboration_rooms DISABLE ROW LEVEL SECURITY;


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
