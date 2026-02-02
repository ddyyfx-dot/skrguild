-- 협업 룸 RLS 비활성화 (빠른 수정)

-- 기존 RLS 정책 모두 삭제
DROP POLICY IF EXISTS "Anyone can read rooms by code" ON collaboration_rooms;
DROP POLICY IF EXISTS "Authenticated users can create rooms" ON collaboration_rooms;
DROP POLICY IF EXISTS "Hosts can update their rooms" ON collaboration_rooms;
DROP POLICY IF EXISTS "Hosts can delete their rooms" ON collaboration_rooms;

-- RLS 비활성화
ALTER TABLE collaboration_rooms DISABLE ROW LEVEL SECURITY;

-- 확인 메시지
SELECT 'RLS 비활성화 완료!' as message;
