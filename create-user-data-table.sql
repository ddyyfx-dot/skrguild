-- user_data 테이블 생성 (간단 버전)
-- Supabase Dashboard > SQL Editor에서 실행하세요

-- 기존 정책 삭제
DROP POLICY IF EXISTS "Enable read access for all users" ON user_data;
DROP POLICY IF EXISTS "Enable insert for all users" ON user_data;
DROP POLICY IF EXISTS "Enable update for all users" ON user_data;
DROP POLICY IF EXISTS "Enable delete for all users" ON user_data;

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

-- 인덱스 생성
CREATE INDEX IF NOT EXISTS idx_user_data_user_id ON user_data(user_id);
CREATE INDEX IF NOT EXISTS idx_user_data_username ON user_data(username);

-- RLS 비활성화 (간단하게)
ALTER TABLE user_data DISABLE ROW LEVEL SECURITY;

-- 완료 메시지
SELECT 'user_data 테이블 생성 완료!' as message;
