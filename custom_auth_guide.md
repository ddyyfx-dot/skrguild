# 아이디/닉네임 기반 로그인 시스템 가이드

## 📋 개요

이메일 인증 없이 **아이디**와 **닉네임**으로 간편하게 로그인할 수 있는 시스템입니다.

---

## 🚀 설정 방법

### 1️⃣ Supabase 테이블 생성

Supabase Dashboard에 접속하여 SQL Editor를 실행하고 `supabase-setup-users.sql` 파일의 내용을 실행하세요.

```sql
-- custom_users 테이블 생성
CREATE TABLE IF NOT EXISTS custom_users (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    username TEXT UNIQUE NOT NULL CHECK (char_length(username) >= 3 AND char_length(username) <= 20),
    nickname TEXT NOT NULL CHECK (char_length(nickname) >= 2 AND char_length(nickname) <= 20),
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    last_login TIMESTAMPTZ DEFAULT NOW()
);
```

### 2️⃣ user_data 테이블에 username 컬럼 추가

```sql
ALTER TABLE user_data ADD COLUMN IF NOT EXISTS username TEXT;
```

---

## 🎯 사용법

### 회원가입

1. 로그인 화면에서 **"회원가입"** 버튼 클릭
2. 입력 항목:
   - **아이디**: 3-20자, 영문/숫자/_ 만 사용 가능
   - **닉네임**: 2-20자, 한글/영문/숫자 모두 가능
   - **비밀번호**: 최소 6자 이상
3. **"가입하기"** 버튼 클릭
4. 즉시 로그인 가능 (이메일 인증 불필요!)

### 로그인

1. 아이디와 비밀번호 입력
2. **"로그인"** 버튼 클릭 또는 Enter 키
3. 환영 메시지와 함께 자동 로그인

---

## 🔐 보안

### 비밀번호 해시

- SHA-256을 사용한 단방향 해시
- 비밀번호는 평문으로 저장되지 않음
- **프로덕션 환경에서는 bcrypt 사용 권장**

### Row Level Security (RLS)

- 각 사용자는 자신의 데이터만 읽기/수정 가능
- 회원가입은 누구나 가능 (INSERT)
- 타인의 데이터 접근 차단

---

## 💾 데이터 저장

### LocalStorage (브라우저)

- 로그인 세션 정보
- 자동 로그인 지원

### Supabase (클라우드)

- 시트 데이터
- 길드 정보
- 멤버 데이터
- 실시간 협업 룸 정보

---

## 🎨 UI 특징

### 로그인 모드
- 아이디 / 비밀번호 입력
- 로그인 버튼 활성화

### 회원가입 모드
- 아이디 / 닉네임 / 비밀번호 입력
- "가입하기" 버튼으로 변경
- 녹색 버튼으로 강조

---

## 🐛 트러블슈팅

### Q1. "이미 사용 중인 아이디입니다" 오류
- 아이디는 고유해야 합니다
- 다른 아이디로 시도하세요

### Q2. "아이디는 영문, 숫자, _만 사용 가능합니다" 오류
- 특수문자 제거
- 영문 대소문자, 숫자, 언더스코어(_)만 사용

### Q3. "비밀번호는 최소 6자 이상이어야 합니다" 오류
- 비밀번호를 6자 이상으로 설정

### Q4. 로그인 후에도 데이터가 없어요
- 처음 로그인하면 빈 상태입니다
- 길드원 추가 → 시트 생성 순서로 진행하세요

### Q5. 협업 룸에서 닉네임이 표시 안 돼요
- 기존 세션 삭제: `localStorage.removeItem('custom_user')`
- 다시 로그인하면 정상 작동

---

## 🔄 기존 이메일 시스템과의 차이점

| 항목 | 이메일 방식 | 아이디/닉네임 방식 |
|------|------------|-------------------|
| 인증 | 이메일 인증 필요 | 즉시 로그인 가능 |
| 가입 | Rate Limit 제한 | 무제한 |
| 로그인 ID | 이메일 주소 | 사용자 정의 아이디 |
| 표시 이름 | 이메일 | 닉네임 |
| 보안 | Supabase Auth | Custom 테이블 + SHA-256 |

---

## 📝 예제

### 회원가입 예제
```
아이디: user123
닉네임: 홍길동
비밀번호: password123
→ 즉시 로그인 완료!
```

### 로그인 예제
```
아이디: user123
비밀번호: password123
→ "홍길동님 환영합니다!"
```

---

## ⚠️ 주의사항

1. **비밀번호 찾기 기능 없음**: 아이디와 비밀번호를 잊어버리면 복구 불가
2. **테스트 환경**: 실제 서비스 배포 시 bcrypt 등 강력한 해시 알고리즘 사용 권장
3. **아이디 중복 체크**: 회원가입 시 자동으로 중복 확인됨

---

## 🎉 완료!

이제 이메일 인증 없이 아이디와 닉네임으로 간편하게 로그인할 수 있습니다!
