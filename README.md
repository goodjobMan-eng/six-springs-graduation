# 우리의 모든 순간 · 졸업영화 편집실

학년별 사진과 편지, 음악으로 성장 영화를 만드는 태블릿용 웹 편집기입니다. 사진 고르기부터 영상 저장까지 모든 작업이 기기의 브라우저 안에서 이루어지며, 어떤 서버로도 파일을 보내지 않습니다. 작업 파일에는 개인 사진이 들어 있으므로 기기에 보관하세요.

원하면 짧은 영상(MP4·WebM, 50MB 이하)을 ‘처음과 지금’과 ‘편지 속 사진’ 장면에 넣을 수 있습니다.

## GitHub Pages 발행

공개 저장소의 main 브랜치에 docs와 tests 폴더 및 README.md를 올리세요. Settings → Pages → Deploy from a branch에서 main과 /docs를 선택한 후 Save를 누르세요. 배포가 끝나면 Visit site로 접속할 수 있습니다.

## 파일 구성

- `docs/core.js` 작업 데이터, 사진·영상·소리, 재생, 영상 저장, 기기 저장
- `docs/film.js` 영상 화면 그리기
- `docs/editor.js` 편집 화면 6단계, 장면 타임라인, 대화상자
- `docs/model.js`, `docs/direction.js` 장면 길이와 연출 계산 (테스트 대상)
- `docs/expressions.js` 사진 속 미소 효과
- `docs/fonts/` 글꼴(WOFF2)과 SIL Open Font License 원문

스크립트를 고친 뒤에는 `index.html`의 `?v=` 숫자를 올려 태블릿이 새 파일을 받게 하세요.

## 확인

프로젝트 폴더에서 `node --test tests/*.cjs`로 테스트를 실행하세요.

영상 저장(MP4)에는 [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) 5.1.3(MIT, docs/mp4-muxer-LICENSE.txt)을 사용합니다.
