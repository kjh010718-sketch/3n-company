# 3N company

셋이서 로블록스 맵을 공동작업하는 우리 팀 사이트입니다.
아이디어 제출·좋아요 투표·채택/보류, 작업보드(다음에 만들 것 관리),
AI(클로드)에게 시킬 지시문 적어두고 복사하기, 지시문 양식 6개가 들어 있습니다.
데이터는 서버에 저장되므로, 셋이 각자 다른 PC·폰에서 같은 링크로 들어오면 같은 내용을 봅니다.

## 입장 코드

- 기본 입장 코드: `3n1234`
- 셋만 아는 코드로 바꾸는 걸 추천합니다. 바꾸는 법은 아래 "입장 코드 바꾸기" 참고.
- 이름은 각자 자기 이름(예: 공지호)을 적고 들어가면 됩니다. 회원가입은 없습니다.

## 방법 1. 인터넷에 올려서 링크로 같이 쓰기 (추천, Render 무료)

링크 하나를 셋이 공유하는 방법입니다. 순서대로 따라 하세요.

1. 이 폴더를 GitHub에 올립니다.
   - github.com에서 계정을 만들고, 새 저장소(repository)를 만듭니다. 이름은 `3n-company`.
   - 이 폴더 안 파일들을 그 저장소에 업로드합니다. (Add file → Upload files)
2. render.com에 가입합니다. (GitHub 계정으로 가입하면 편합니다)
3. Render 화면에서 **New +** → **Web Service**를 누릅니다.
4. 방금 만든 GitHub 저장소 `3n-company`를 선택합니다.
5. 설정은 이렇게 둡니다.
   - Name: `3n-company`
   - Runtime: Node
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Instance Type: **Free**
6. **Environment Variables**에 입장 코드를 넣습니다.
   - Key: `ROOM_CODE`, Value: 셋만 아는 코드 (예: `3n1234` 말고 다른 걸로)
7. **Create Web Service**를 누르고 몇 분 기다리면
   `https://3n-company-xxxx.onrender.com` 같은 링크가 생깁니다.
8. 그 링크와 입장 코드를 두 사람에게 보내면 끝입니다.
   각자 이름과 코드를 넣고 들어가면 같은 보드를 봅니다.

### 무료 플랜 주의 (솔직히)

- **첫 접속이 느립니다.** 무료 서버는 한동안 아무도 안 들어오면 잠들어서,
  오랜만에 열면 30초~1분 정도 기다릴 수 있습니다. 고장 난 게 아닙니다.
- **데이터가 사라질 수 있습니다.** 무료 플랜은 서버가 재시작되면
  저장된 아이디어·작업이 초기화될 수 있습니다.
  중요한 내용은 가끔 화면을 캡처하거나 따로 적어 두세요.
  데이터가 절대 사라지면 안 되는 단계가 되면, Render 유료 디스크나
  외부 DB를 붙이는 방식으로 바꿀 수 있습니다. (그때 Muse에게 물어보세요)

### 대안

- Railway(railway.app)도 비슷합니다. GitHub 저장소를 연결하고
  Start Command만 `npm start`로 두면 됩니다. 무료 크레딧이 끝나면 유료입니다.

## 방법 2. 내 PC에서만 실행해 보기

Node.js 22.5 이상이 필요합니다. (nodejs.org에서 LTS 설치)

```bash
cd 3n-company
npm start
```

브라우저에서 `http://localhost:3000`을 열면 됩니다.
이 방법은 내 PC에서만 열리는 거라, 두 사람과 같이 쓰려면 방법 1이 필요합니다.

## 입장 코드 바꾸기

- Render에 올린 경우: Render 화면 → 내 서비스 → Environment →
  `ROOM_CODE` 값을 바꾸고 저장하면 서버가 다시 시작되면서 적용됩니다.
- 내 PC에서 실행하는 경우:

```bash
ROOM_CODE=새코드 npm start
```

## 파일 구성

- `server.js` — 서버 (설치할 패키지 없이 Node.js 내장 기능만 사용)
- `public/index.html` — 화면
- `data.db` — 아이디어·작업이 저장되는 파일 (자동 생성, 지우면 초기화)
- `render.yaml` — Render 배포 설정
