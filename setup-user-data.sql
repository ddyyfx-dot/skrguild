-- user_data 테이블 생성 (커스텀 인증용)
-- Supabase Dashboard > SQL Editor에서 실행하세요

-- 1. 기존 정책 삭제
DROP POLICY IF EXISTS "Enable read access for all users" ON user_data;
DROP POLICY IF EXISTS "Enable insert for all users" ON user_data;
DROP POLICY IF EXISTS "Enable update for all users" ON user_data;
DROP POLICY IF EXISTS "Enable delete for all users" ON user_data;

-- 2. 테이블 생성 (있으면 건너뜀)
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

-- 3. 인덱스 생성
CREATE INDEX IF NOT EXISTS idx_user_data_user_id ON user_data(user_id);
CREATE INDEX IF NOT EXISTS idx_user_data_username ON user_data(username);

-- 4. RLS 비활성화 (모든 사용자 접근 허용)
ALTER TABLE user_data DISABLE ROW LEVEL SECURITY;

-- 5. 확인 메시지
SELECT 'user_data table created successfully!' as message;
