# 📧 이메일 Rate Limit 오류 해결 가이드

## ❌ 문제
```
email rate limit exceeded
```

이 오류는 Supabase의 이메일 전송 제한에 걸렸을 때 발생합니다.

---

## ✅ 해결 방법 (추천)

### 방법 1: 이메일 인증 비활성화 ⭐ 가장 간단

#### 1. Supabase Dashboard 접속
```
https://supabase.com/dashboard/project/YOUR_PROJECT_ID
```

#### 2. 설정 변경
1. 왼쪽 메뉴 → **Authentication** 클릭
2. 상단 탭 → **Providers** 클릭
3. 아래로 스크롤 → **Email** 섹션 찾기
4. **"Confirm email"** 토글을 **OFF**로 변경 (파란색 → 회색)
5. 오른쪽 하단 **Save** 버튼 클릭

#### 3. 확인
```
✓ 이제 회원가입 시 이메일 인증 없이 바로 로그인 가능
✓ Rate Limit 걱정 없음
✓ 개발 단계에서 권장
```

---

### 방법 2: Rate Limit 대기

#### Supabase Free Tier 제한
```
시간당 최대 4개 이메일 전송
```

#### 해결
```
1시간 후 다시 시도하면 정상 작동
```

---

### 방법 3: 테스트 계정 미리 생성

#### SQL Editor에서 실행

```sql
-- Supabase Dashboard > SQL Editor > New Query

-- 테스트 계정 생성 (이메일 인증 완료 상태)
INSERT INTO auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    created_at,
    updated_at,
    confirmation_token,
    raw_app_meta_data,
    raw_user_meta_data
)
VALUES (
    '00000000-0000-0000-0000-000000000000',
    gen_random_uuid(),
    'authenticated',
    'authenticated',
    'test@example.com',
    crypt('password123', gen_salt('bf')),
    NOW(),
    NOW(),
    NOW(),
    '',
    '{"provider":"email","providers":["email"]}',
    '{}'
);

-- 결과 확인
SELECT email, created_at FROM auth.users WHERE email = 'test@example.com';
```

#### 로그인 정보
```
이메일: test@example.com
비밀번호: password123
```

---

### 방법 4: Pro 플랜 업그레이드

#### Pro Tier 혜택
```
✓ 무제한 이메일 전송
✓ 더 높은 Rate Limit
✓ 프로덕션 환경 권장
```

#### 가격
```
$25/월
```

---

## 🔍 현재 상태 확인

### Rate Limit 상태 보기

1. Supabase Dashboard 접속
2. 왼쪽 메뉴 → **Settings** → **Rate Limits**
3. **Email** 항목 확인

### 발송된 이메일 수 확인

```sql
-- SQL Editor에서 실행
SELECT 
    COUNT(*) as total_emails,
    DATE_TRUNC('hour', created_at) as hour
FROM auth.users
WHERE created_at > NOW() - INTERVAL '1 hour'
GROUP BY hour
ORDER BY hour DESC;
```

---

## 🎯 권장 설정 (개발 환경)

### Authentication 설정

```
✅ Confirm email: OFF (이메일 인증 비활성화)
✅ Enable email signups: ON (이메일 회원가입 활성화)
✅ Minimum password length: 6
```

### 장점
- 빠른 테스트 가능
- Rate Limit 걱정 없음
- 개발 속도 향상

### 주의사항
- 프로덕션 배포 전에 이메일 인증 다시 활성화 권장

---

## 📱 프로덕션 환경 권장 설정

### Authentication 설정

```
✅ Confirm email: ON (이메일 인증 활성화)
✅ Rate Limit: Pro 플랜 사용
✅ Custom SMTP: 설정 (선택사항)
```

### Custom SMTP 설정 (무제한 발송)

1. Supabase Dashboard → **Project Settings** → **Auth**
2. **SMTP Settings** 섹션
3. Gmail, SendGrid, AWS SES 등 연동
4. Rate Limit 걱정 없음

---

## 🐛 트러블슈팅

### Q1: "Confirm email"을 OFF로 했는데도 작동 안 함
```
A: Save 버튼을 눌렀는지 확인
   브라우저 새로고침 (F5)
   다시 회원가입 시도
```

### Q2: 이미 가입한 계정은 어떻게 하나요?
```
A: SQL Editor에서 이메일 확인 처리:

UPDATE auth.users
SET email_confirmed_at = NOW()
WHERE email = 'your@email.com';
```

### Q3: Rate Limit이 언제 리셋되나요?
```
A: 매 시간마다 리셋
   예: 14:30에 4개 발송 → 15:00에 다시 4개 가능
```

---

## 📊 Rate Limit 표

| Tier | 시간당 이메일 | 일일 이메일 | 가격 |
|------|--------------|------------|------|
| Free | 4개 | 96개 | 무료 |
| Pro | 무제한 | 무제한 | $25/월 |

---

## ✨ 최종 정리

### 개발 중이라면
```
1. Confirm email OFF
2. 빠른 테스트
3. Rate Limit 걱정 없음
```

### 프로덕션이라면
```
1. Pro 플랜 사용
2. 또는 Custom SMTP 설정
3. Confirm email ON
```

---

## 🆘 여전히 안 되나요?

1. F12 → Console 탭에서 에러 확인
2. Supabase Dashboard → Logs 확인
3. 브라우저 캐시 삭제
4. 시크릿 모드에서 시도

---

**참고:** 이 가이드는 개발 환경 기준입니다. 실제 서비스에서는 이메일 인증을 활성화하는 것을 권장합니다.
