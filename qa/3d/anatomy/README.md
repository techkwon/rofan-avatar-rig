# 카이엘과 카시안의 두개골 기준

[얼굴과 골격](https://rofan-avatar-rig.netlify.app/structure/)에서 두개골, 피부 아래에 겹친 골격, 무대 얼굴을 같은 각도로 볼 수 있습니다. 옆면을 보려면 **90°**를 선택하고 **입 벌림**을 조절하세요. 금색으로 표시한 아래턱과 아래 치열이 귀 앞의 관절을 중심으로 움직입니다.

## 기준과 해석

[Blender Studio의 Skull – Realistic](<https://commons.wikimedia.org/wiki/File%3ASkull_-_Realistic_by_Paul_Kotelevets%2C_Tonatiuh_de_San_Juli%C3%A1n_%28CC0%29.stl>)은 Dan Ulrich, Paul Kotelevets, Tonatiuh de San Julián, Julien Kaspar가 참여한 조형 자료입니다. [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)으로 공개된 STL을 축소하고 아래턱을 분리해 사용했습니다. 뼈의 명칭과 위치는 [OpenStax, Anatomy and Physiology 2e §7.2](https://openstax.org/books/anatomy-and-physiology-2e/pages/7-2-the-skull)를 참고했습니다.

두 배우는 원화의 길고 갸름한 얼굴에 맞춰 하나의 기준 골격을 공유합니다. 눈확과 치열 위치를 맞추고 뒤통수의 깊이와 턱뼈 폭을 조정했습니다. 피부, 입술, 눈꺼풀, 코끝과 머리카락은 별도 조형입니다. 피부 두께와 관절 가동 범위는 표정 연기를 위해 정했습니다. 임상 측정이나 진단에 사용할 수 없습니다.

1. `parts.cpp`에서 STL의 삼각형 5,956,608개를 꼭짓점의 연결 관계로 구분했습니다. `samples.py`는 30개 부분을 분리한 채 근처 점의 평균을 사용해 `study.bin`을 만듭니다. 이 자료에는 꼭짓점 194,537개와 삼각형 397,700개가 있고, 0부터 센 147,543번 꼭짓점부터 아래턱과 아래 치열이 시작합니다.
2. `register.mjs`가 3D 무대의 cm 단위 좌표에 골격을 맞춥니다. `probe.mjs`로 중앙의 이마뼈·코뼈와 양쪽 눈확·광대뼈·위턱뼈의 깊이를 구했습니다. [cranium.js](../../../public/royal/cranium.js)에 필요한 단면과 살집 보정량만 담았습니다. 표본이 비어 있던 가장자리 한 칸(x 5.42, y 173.34)의 3.91은 곡선 보간을 위한 추정값입니다. 그 높이에서 보정 가중치는 0입니다.
3. 아래턱 양쪽 관절돌기 위쪽을 기준으로 회전축의 양 끝을 (±4.757, 175.021, 0.261)cm에 두었습니다. 최대로 입을 벌린 자세는 0.049라디안 회전으로 구하고 중간 표정은 그 변위를 보간합니다. 미소와 입 벌림은 독립적으로 조절됩니다.
4. 일반 무대와 GLB에는 조정한 얼굴 표면이 들어갑니다. 골격을 렌더링하는 별도 화면만 `study.bin`을 사용합니다.

## 검증

제공된 `study.bin`만 있으면 프로젝트 루트에서 아래 검사를 실행할 수 있습니다. Node.js 22.20 이상을 사용하세요.

```sh
node qa/3d/anatomy/probe.mjs
node qa/3d/anatomy/contain.mjs
node qa/3d/portrait.mjs
node qa/3d/anatomy/fringe.mjs
node qa/3d/anatomy/fringe.mjs --lite
node qa/3d/anatomy/fringe.mjs --glb
node qa/3d/anatomy/fringe.mjs --glb --lite
```

`contain.mjs`는 두 배역의 입 벌림 0%, 50%, 100%에서 골격 꼭짓점이 머리와 목 표면 안에 있는지 검사합니다. `portrait.mjs`는 표정에 따른 삼각형의 방향과 목 연결을 확인합니다. `fringe.mjs`는 연기 중 이마와 콧대 앞의 머리카락 꼭짓점을 검사합니다. 이 표본 검사는 모든 삼각형 내부와 모든 동작 조합의 교차를 보장하지 않습니다.

## 원본으로 다시 만들기

원본 STL은 약 284MiB로 배포 묶음에서 제외했습니다. 재생성에만 C++17, Python 3과 NumPy, SciPy가 필요합니다. 선택 사항인 `python3 study.py`로 투영 그림을 그리려면 Matplotlib도 필요합니다. 아래 명령은 복사한 작업 폴더에서 실행하세요.

```sh
cd qa/3d/anatomy
curl -fL 'https://upload.wikimedia.org/wikipedia/commons/9/96/Skull_-_Realistic_by_Paul_Kotelevets%2C_Tonatiuh_de_San_Juli%C3%A1n_%28CC0%29.stl' -o studio-skull.stl
echo '5c691051fc8e0323e9f80f8f85cba2a85ad75a45fbf8e14e800938a26b20f869  studio-skull.stl' | shasum -a 256 -c -
clang++ -std=c++17 -O3 parts.cpp -o parts
./parts
python3 samples.py
node probe.mjs
shasum -a 256 study.bin
```

이 빌드의 `study.bin` SHA-256은 `5a91d4df6de76c0fbb27b00f4d5033eb3387c81dd0e00306681123c9d2f2db04`입니다. 프로젝트 루트에서 esbuild를 PATH 또는 `ESBUILD_BINARY_PATH`로 지정하고 `node tools/structure/build.mjs --web`을 실행하면 온라인과 오프라인 골격 페이지가 함께 생성됩니다.
