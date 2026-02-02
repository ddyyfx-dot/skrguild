-- 1:1 채팅 메시지 테이블

CREATE TABLE IF NOT EXISTS direct_messages (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    sender_id UUID NOT NULL,
    receiver_id UUID NOT NULL,
    sender_username TEXT NOT NULL,
    receiver_username TEXT NOT NULL,
    content TEXT NOT NULL CHECK (char_length(content) > 0 AND char_length(content) <= 1000),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    read_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_direct_messages_sender ON direct_messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_direct_messages_receiver ON direct_messages(receiver_id);
CREATE INDEX IF NOT EXISTS idx_direct_messages_created_at ON direct_messages(created_at);

ALTER TABLE direct_messages ENABLE ROW LEVEL SECURITY;

-- 로그인용 커스텀 테이블을 쓰고 있으므로, 간단히 전체 접근 허용
CREATE POLICY "Enable read access for all users"
    ON direct_messages
    FOR SELECT
    USING (true);

CREATE POLICY "Enable insert for all users"
    ON direct_messages
    FOR INSERT
    WITH CHECK (true);

CREATE POLICY "Enable update for all users"
    ON direct_messages
    FOR UPDATE
    USING (true)
    WITH CHECK (true);

COMMENT ON TABLE direct_messages IS '1:1 채팅 메시지 테이블';

-- 채팅 요청 테이블
CREATE TABLE IF NOT EXISTS direct_chat_requests (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    requester_id UUID NOT NULL,
    requester_username TEXT NOT NULL,
    target_id UUID NOT NULL,
    target_username TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_direct_chat_requests_target ON direct_chat_requests(target_id);
CREATE INDEX IF NOT EXISTS idx_direct_chat_requests_requester ON direct_chat_requests(requester_id);

ALTER TABLE direct_chat_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Enable read access for all users"
    ON direct_chat_requests
    FOR SELECT
    USING (true);

CREATE POLICY "Enable insert for all users"
    ON direct_chat_requests
    FOR INSERT
    WITH CHECK (true);

CREATE POLICY "Enable update for all users"
    ON direct_chat_requests
    FOR UPDATE
    USING (true)
    WITH CHECK (true);
