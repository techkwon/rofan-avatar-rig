# 옆모습의 윤곽과 원화 비교

[황태자 90°](https://rofan-avatar-rig.netlify.app/compare/?actor=prince&angle=90) · [북부대공 90°](https://rofan-avatar-rig.netlify.app/compare/?actor=duke&angle=90) · [눈과 눈썹 비교](../features/README.md) · [얼굴과 골격](https://rofan-avatar-rig.netlify.app/structure/)

![황태자와 북부대공의 옆모습 원화와 수정 전후](../../../deliverables/Reverie-Profiles.png)

[22초 영상](https://rofan-avatar-rig.netlify.app/watch/Faces.mp4)의 왼쪽에 사선과 옆모습 원화를 놓고, [2026년 12월 14일 22시 59분(KST) 모델](../features/base/royal/)과 [12월 15일 수정한 모델](../../../public/royal/)을 같은 시점에서 돌렸습니다. 카이엘은 처음부터, 카시안은 11초부터 나옵니다. **원화 사선**은 그림의 시점을 근사한 수평 32°, 높이 −7°입니다. 45°와 90°는 눈높이에서 봅니다.

## 90° 옆모습에서 보이는 차이

원화에서 코끝과 턱끝 사이의 세로 길이를 100으로 맞추고 코끝을 가로 원점으로 잡았습니다. 각 높이에서 3D 윤곽과 원화 사이의 가로 거리 차이를 절댓값으로 구해 평균을 냈습니다. 값이 작을수록 해당 구간의 옆선이 가깝습니다.

| 구간 | 지점 수 | 카이엘 이전 | 수정 후 | 카시안 이전 | 수정 후 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 콧대 | 7 | 0.70 | 0.70 | 0.64 | 0.64 |
| 코밑 | 7 | 0.36 | 0.36 | 0.51 | 0.51 |
| 윗입술 | 5 | 0.29 | 0.29 | 0.39 | 0.39 |
| 아랫입술 | 5 | 0.87 | 0.19 | 0.34 | 0.34 |
| 턱끝 주변 | 8 | 0.35 | 0.19 | 0.81 | 0.81 |
| 전체 평균 | 32 | 0.50 | 0.35 | 0.57 | 0.57 |

카이엘은 아랫입술과 턱 사이의 굴곡을 줄이면서 이 두 구간의 차이가 작아졌습니다. 카시안은 눈과 눈썹 위주로 다듬어 옆선의 측정값은 그대로입니다. [카이엘의 입술과 턱 확대한 사진](../../../deliverables/Kael-Chin.png)

이마, 눈매와 목은 측정에서 뺐습니다. 손으로 고른 기준점과 원화의 선 굵기, 해상도에 따라 값이 달라집니다. 이 검사로 45°의 인상이나 원화와의 일치율을 판단할 수는 없습니다.

## 재현 방법

1. Python에 NumPy와 Pillow가 있는 환경에서 `python3 qa/3d/proportion/measure.py --plates`를 실행합니다. [기준점과 계산 코드](measure.py)는 저장소의 무손실 비교표 네 장에서 13번째 칸을 읽습니다. [측정값](../results/face-proportions.json)과 비교하세요.
2. 비교표를 다시 만들려면 `python3 qa/3d/run-local.py --qa`로 로컬 서버를 열고 [황태자 비교표](http://127.0.0.1:8471/qa/3d/angles.html?a=-90,-75,-60,-45,-30,-15,0,15,30,45,60,75,90&cols=4&w=540&h=510&ss=1.85&z=3&target=0,174.1,3&t=1.6&clean=1&who=prince&comparison=1&revision=after)를 엽니다. `who=duke`는 북부대공, `revision=before`는 이전 모델입니다.
3. 각 캔버스를 `qa/3d/mandible/{prince,duke}-{before,after}.png` 경로에 저장하면 [원화 대조표](http://127.0.0.1:8471/qa/3d/jaw-review.html)와 웹 비교 화면 제작에 사용할 수 있습니다.
