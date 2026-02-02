# 🔥 Supabase 설정 가이드 (2026년 최신 버전)

Supabase를 연결하여 로그인 시스템과 클라우드 데이터 저장을 활성화하세요!

---

## 🚀 1단계: Supabase 프로젝트 생성

### 1. Supabase 가입
1. https://supabase.com 접속
2. 우측 상단 **"Start your project"** 또는 **"Sign in"** 클릭
3. GitHub, Google, 또는 이메일로 가입

### 2. 새 프로젝트 생성
1. 대시보드에서 **"New Project"** 클릭
2. Organization 선택 (없으면 자동 생성됨)
3. 프로젝트 정보 입력:
   - **Project name**: `ai-spreadsheet` (또는 원하는 이름)
   - **Database Password**: 강력한 비밀번호 설정 (꼭 저장해두세요!)
   - **Region**: `Northeast Asia (Tokyo)` 또는 `Southeast Asia (Singapore)` 선택
   - **Pricing Plan**: **Free** 선택 (무료)
4. **"Create new project"** 클릭
5. 프로젝트 생성 완료까지 약 2분 대기

---

## 🔧 2단계: Database 테이블 생성

### SQL 에디터에서 실행

1. 좌측 사이드바에서 **"SQL Editor"** 아이콘 클릭 (또는 Database → SQL Editor)
2. 우측 상단 **"+ New query"** 버튼 클릭
3. 프로젝트 폴더의 **`setup.sql`** 파일을 메모장으로 열기
4. 전체 내용 복사 (Ctrl+A → Ctrl+C)
5. SQL Editor에 붙여넣기 (Ctrl+V)
6. 우측 하단 **"Run"** 버튼 클릭 (또는 Ctrl+Enter)

✅ **"Success. No rows returned"** 메시지가 표시되면 완료!

---

## 🔑 3단계: API 키 복사 (2026년 최신 방법)

### 가장 쉬운 방법: Project Settings

1. **좌측 사이드바 맨 아래** 톱니바퀴 아이콘 ⚙️ 클릭
2. **"Project Settings"** 선택
3. 좌측 Configuration 메뉴에서 **"API"** 클릭
4. 또는 주소창에 직접 입력: `https://supabase.com/dashboard/project/YOUR_PROJECT_ID/settings/api`

### 복사할 값

**Project API keys** 섹션에서:

1. **Project URL**
   ```
   https://xxxxxxxxxxxxx.supabase.co
   ```
   - "Copy" 버튼 클릭

2. **anon public** 키
   ```
   eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
   ```
   - 키 옆 👁️ 아이콘 클릭하여 표시
   - "Copy" 버튼 클릭

⚠️ **중요**: 
- ✅ `anon` `public` 키를 사용하세요
- ❌ `service_role` `secret` 키는 **절대 사용하지 마세요** (보안 위험!)

---

## ✏️ 4단계: 프로젝트에 설정 적용

### `supabase-auth.js` 파일 수정

1. 프로젝트 폴더에서 **`supabase-auth.js`** 파일을 메모장으로 열기
2. **첫 두 줄**을 복사한 값으로 교체:

**수정 전:**
```javascript
const SUPABASE_URL = 'YOUR_SUPABASE_URL';
const SUPABASE_ANON_KEY = 'YOUR_SUPABASE_ANON_KEY';
```

**수정 후:**
```javascript
const SUPABASE_URL = 'https://xxxxxxxxxxxxx.supabase.co'; // 복사한 Project URL
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...'; // 복사한 anon public 키
```

3. 파일 저장 (Ctrl+S)

---

## 🔐 5단계: 이메일 인증 설정

### Email Auth Provider 활성화 (2026년 기본 설정)

1. 좌측 사이드바에서 **"Authentication"** 클릭
2. 상단 탭에서 **"Providers"** 클릭
3. **"Email"** 항목 확인:
   - 이미 활성화되어 있어야 함 (기본값)
   - "Enable Email provider" 토글이 **ON** 상태인지 확인

### Email 확인 비활성화 (테스트용)

개발/테스트 단계에서는 이메일 확인을 건너뛸 수 있습니다:

1. **Authentication** → **Settings**
2. **"Email Auth"** 섹션 찾기
3. **"Enable email confirmations"** 토글 **OFF**

⚠️ 프로덕션 배포 시에는 다시 **ON**으로 설정하세요!

---

## 🔐 6단계: Google 로그인 설정 (선택사항)

Google 로그인을 사용하려면:

### 1. Google Cloud Console 설정

1. https://console.cloud.google.com 접속
2. 새 프로젝트 생성 또는 기존 프로젝트 선택
3. 좌측 메뉴 **"APIs & Services"** → **"Credentials"**
4. **"+ CREATE CREDENTIALS"** → **"OAuth 2.0 Client IDs"**
5. Application type: **"Web application"**
6. Name: `AI Spreadsheet`
7. **Authorized redirect URIs** 추가:
   ```
   https://xxxxxxxxxxxxx.supabase.co/auth/v1/callback
   ```
   (xxxxx는 본인의 Supabase Project URL)
8. **"CREATE"** 클릭
9. **Client ID**와 **Client Secret** 복사 (팝업창)

### 2. Supabase에 Google Provider 설정

1. Supabase Dashboard → **"Authentication"** → **"Providers"**
2. **"Google"** 클릭
3. **"Enable Google provider"** 토글 **ON**
4. Google Cloud Console에서 복사한 값 입력:
   - **Client ID (for OAuth)**
   - **Client Secret (for OAuth)**
5. **"Save"** 클릭

---

## ✅ 7단계: 테스트

### 로컬 테스트

1. `index.html` 파일을 더블클릭하여 브라우저에서 열기
2. 로그인 화면이 표시되어야 합니다
3. **회원가입** 테스트:
   - 이메일: `test@example.com`
   - 비밀번호: `test1234` (최소 6자)
   - "회원가입" 버튼 클릭
4. **로그인** 테스트:
   - 동일한 이메일/비밀번호 입력
   - "로그인" 버튼 클릭
5. 앱이 로드되면 성공! 🎉

### 브라우저 콘솔 확인

문제가 있다면:
1. F12 키 눌러서 개발자 도구 열기
2. **"Console"** 탭 확인
3. 오류 메시지 확인

---

## 🌐 8단계: 배포 시 설정 (Netlify/Vercel)

### 배포 후 Redirect URL 설정

1. Supabase Dashboard → **"Authentication"** → **"URL Configuration"**
2. **"Site URL"** 설정:
   ```
   https://your-app.netlify.app
   ```

3. **"Redirect URLs"** 추가:
   ```
   https://your-app.netlify.app
   https://your-app.netlify.app/**
   http://localhost
   http://localhost:*
   ```

4. **"Save"** 클릭

💡 로컬 테스트용으로 `http://localhost`도 추가해두는 것을 추천합니다!

---

## 🔒 보안 체크리스트

- ✅ `anon public` 키만 사용 (절대 `service_role` 키 사용 금지)
- ✅ Row Level Security (RLS) 활성화 확인
- ✅ 각 정책이 `auth.uid() = user_id` 조건 사용
- ✅ Redirect URLs에 실제 도메인만 등록
- ✅ 프로덕션에서는 Email confirmation 활성화

---

## ❓ 문제 해결 (2026년 업데이트)

### 1. "Invalid API key" 오류
**원인**: 잘못된 키 복사
**해결**: 
- `anon` 키를 복사했는지 확인 (`service_role` 아님!)
- 키 앞뒤 공백 제거
- 작은따옴표 안에 정확히 입력

### 2. "Email not confirmed" 오류
**원인**: 이메일 확인 설정이 켜져 있음
**해결**: 
- Authentication → Settings → "Enable email confirmations" **OFF**

### 3. 로그인 화면이 안 나옴
**원인**: `supabase-auth.js` 로딩 순서 문제
**해결**: 
- `index.html`에서 `<script src="supabase-auth.js"></script>`가 `script.js` **앞**에 있는지 확인

### 4. "Failed to fetch" 오류
**원인**: CORS 또는 네트워크 문제
**해결**: 
- Project URL이 `https://`로 시작하는지 확인
- 브라우저 확장 프로그램(광고 차단기 등) 비활성화

### 5. Google 로그인 후 에러
**원인**: Redirect URI 불일치
**해결**: 
- Google Cloud Console의 Authorized redirect URIs에 정확히 입력:
  ```
  https://YOUR_PROJECT_ID.supabase.co/auth/v1/callback
  ```

---

## 📊 무료 플랜 제한 (2026년 기준)

| 항목 | 무료 플랜 |
|------|-----------|
| Database | 500MB |
| Storage | 1GB |
| Bandwidth | 5GB/월 |
| 월간 활성 사용자 | 50,000명 |
| API 요청 | 무제한 |

개인/소규모 길드 사용에는 충분합니다! 🎉

---

## 🎉 완료!

이제 다음 기능을 사용할 수 있습니다:

- ✅ 이메일/비밀번호 회원가입 및 로그인
- ✅ Google 소셜 로그인 (설정한 경우)
- ✅ 계정별 데이터 클라우드 저장
- ✅ 여러 기기에서 동일 계정으로 접속
- ✅ 데이터 자동 동기화
- ✅ 완전 무료!

**Powered by Supabase 🔥**

---

## 📞 추가 도움

- Supabase 공식 문서: https://supabase.com/docs
- Discord 커뮤니티: https://discord.supabase.com
- 이슈 발생 시: GitHub Issues 또는 Supabase Support
