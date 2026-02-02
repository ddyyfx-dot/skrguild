-- user_data 테이블 수정 (username 컬럼 추가)
-- Supabase Dashboard > SQL Editor에서 실행

-- username 컬럼 추가 (없으면)
ALTER TABLE user_data ADD COLUMN IF NOT EXISTS username TEXT;

-- username 인덱스 생성 (없으면)
CREATE INDEX IF NOT EXISTS idx_user_data_username ON user_data(username);

-- 확인
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'user_data';
