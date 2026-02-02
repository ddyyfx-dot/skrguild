-- 협업 룸 테이블 생성 (커스텀 인증 시스템용)
-- Supabase Dashboard > SQL Editor에서 실행하세요

-- 기존 정책 삭제 (있으면)
DROP POLICY IF EXISTS "Anyone can read rooms by code" ON collaboration_rooms;
DROP POLICY IF EXISTS "Authenticated users can create rooms" ON collaboration_rooms;
DROP POLICY IF EXISTS "Hosts can update their rooms" ON collaboration_rooms;
DROP POLICY IF EXISTS "Hosts can delete their rooms" ON collaboration_rooms;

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

-- 인덱스 생성 (빠른 검색을 위해)
CREATE INDEX IF NOT EXISTS idx_room_code ON collaboration_rooms(room_code);
CREATE INDEX IF NOT EXISTS idx_host_id ON collaboration_rooms(host_id);

-- RLS 비활성화 (커스텀 인증 사용 시)
ALTER TABLE collaboration_rooms DISABLE ROW LEVEL SECURITY;

-- 또는 RLS를 사용하려면 아래 정책 활성화
-- ALTER TABLE collaboration_rooms ENABLE ROW LEVEL SECURITY;

-- 정책 1: 모든 사용자가 룸 읽기 가능
-- CREATE POLICY "Enable read access for all users"
--     ON collaboration_rooms
--     FOR SELECT
--     USING (true);

-- 정책 2: 모든 사용자가 룸 생성 가능
-- CREATE POLICY "Enable insert for all users"
--     ON collaboration_rooms
--     FOR INSERT
--     WITH CHECK (true);

-- 정책 3: 모든 사용자가 룸 업데이트 가능
-- CREATE POLICY "Enable update for all users"
--     ON collaboration_rooms
--     FOR UPDATE
--     USING (true)
--     WITH CHECK (true);

-- 정책 4: 모든 사용자가 룸 삭제 가능
-- CREATE POLICY "Enable delete for all users"
--     ON collaboration_rooms
--     FOR DELETE
--     USING (true);

-- Realtime 활성화 (실시간 동기화를 위해)
ALTER PUBLICATION supabase_realtime ADD TABLE collaboration_rooms;

-- 완료 메시지
SELECT 'collaboration_rooms 테이블 생성 완료!' as message;
