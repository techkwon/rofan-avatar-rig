# Rêverie 3D 한국어 대사 제작 기록

원문과 각 대사의 재생 시간은 `public/choreography.js`의 `scenes`에서 읽는다. 황태자는 27세의 밝고 우아한 남성, 북부대공은 35세의 낮고 절제된 남성으로 설계했다. 각 배역의 첫 문장을 음색 설명만으로 합성한 뒤 이 프로젝트에서 생성한 두 가상 음색을 배역별 기준으로 삼았다. 실제 인물의 녹음, 외부 음성 서비스, 개인 인증 정보는 사용하지 않았다.

## 작업 환경

| 용도 | 로컬 모델 또는 도구 |
| --- | --- |
| 가상 음색 설계 | `mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-bf16` · `7d3824abff87e49756bb0f83fb5411de75d160c4` |
| 대사 합성 | `mlx-community/Qwen3-TTS-12Hz-1.7B-Base-bf16` · `a6eb4f68e4b056f1215157bb696209bc82a6db48` |
| 추론 | Apple Silicon, Python 3.12, mlx-audio 0.6.10 |
| 편집·측정 | NumPy, SciPy, FFmpeg 9.0.2, ffprobe |
| 전사 대조 | faster-whisper 1.2.1, `Systran/faster-whisper-small`, `Systran/faster-whisper-medium` |

모델은 기존 로컬 캐시에서 읽는다. 서버와 마이크가 필요 없다. 생성 음성에는 모델 추론 결과에 따른 변동이 있을 수 있다. 마스터는 `qa/3d/voice-work` 안에만 보관하고 앱은 선택된 MP3만 읽는다.

## 다시 생성하기

`regalia`에서 실행한다. `TTS_PYTHON`은 mlx-audio가 있는 기존 인터프리터, `ASR_PYTHON`은 NumPy·SciPy·faster-whisper가 있는 기존 인터프리터 경로다. 중간 WAV가 있으면 같은 시드의 추론은 건너뛴다.

```sh
export PYTHONDONTWRITEBYTECODE=1 HF_HUB_OFFLINE=1 HF_HUB_DISABLE_IMPLICIT_TOKEN=1
export HF_HUB_DISABLE_TELEMETRY=1 TRANSFORMERS_OFFLINE=1 DO_NOT_TRACK=1
"$TTS_PYTHON" tools/cinema/dialogue.py design --seeds 816 --lines prince-0-0
"$TTS_PYTHON" tools/cinema/dialogue.py design --seeds 1429 --lines duke-0-0
"$TTS_PYTHON" tools/cinema/dialogue.py voice --seeds 1204
"$TTS_PYTHON" tools/cinema/dialogue.py voice --seeds 927 --lines prince-1-0
"$ASR_PYTHON" tools/cinema/dialogue_mix.py
"$ASR_PYTHON" tools/cinema/dialogue_audit.py --size small --report asr-small.json
```

## 편집과 검증

- 음성 원본은 24 kHz 부동소수점 WAV이다. 발화의 앞뒤 숨소리를 남기고 음높이를 유지한 채 속도를 보정해 대사 시간에 맞췄다.
- `public/voices`의 브라우저용 파일은 48 kHz 모노 128 kbps MP3이다. 압축이 끝난 파일을 다시 디코딩하여 음량과 실제 피크를 검사한다.
- `qa/3d/dialogue.wav`는 각 배역의 첫 장면만 포함한다. 시작점은 황태자 13.7초, 북부대공 41.2초이고 각 첫 음절은 해당 대사 시작 후 약 0.15초에 나온다. 48 kHz 모노 16비트 PCM 2,640,000 프레임으로 55초다. 원곡은 포함하지 않았다.
- `levels.json`에는 대사별 제작 원본, 슬롯 길이, 파일 길이, 첫 음절 전·마지막 음절 후 여백, 음높이 분포, LUFS와 dBTP 측정치를 기록했다.
- `dialogue_audit.py`는 대본을 인식 모델의 힌트로 제공하지 않는다. 전사 결과의 띄어쓰기와 문장부호를 제외하고 한글 자모 단위로 대조한다. 자동 인식에는 동음어 전사와 철자 오류가 있을 수 있다.

## 3D 입 모양

18개 녹음에서 한국어 음절의 위치를 로컬 `kresnik/wav2vec2-large-xlsr-korean`(리비전 `629c9a3501c10ba128bf3fa1eebb12af3be03f61`)으로 추정하고 각 발음의 음량이 커지는 시점에 맞췄다. [speech.js](../../../public/royal/speech.js)의 `nuclei` 값은 소리가 시작된 뒤 20ms 단위로 센 위치다. 크기가 같은 소리도 한글 중성에 따라 ‘우’에서는 입술을 모으고 ‘이’에서는 펼친다. 숨을 쉬거나 자막만 남아 있는 동안에는 입을 다문다.

앱은 MP3와 이 시점 정보로 동작한다. 대사를 다시 녹음하면 음절 위치와 `voices.json`의 파일 해시도 갱신해야 한다. [입 모양 검사](../polish/diction.mjs)는 실제 MP3를 읽고, 대사 중간부터 재생할 때와 음성이 끝난 뒤의 입 모양도 검사한다.

## 최종 파일

`voices.json`에 선택한 18개 MP3의 SHA-256, 발화 원문과 전사, 재생 시간과 음량, 55초 대사 WAV의 SHA-256을 기록했다. 추론 중간 파일과 이전 테이크는 배포용 압축 파일에서 제외했다.

황태자의 `prince-1-0`에는 ‘파혼장’의 ㅎ 발음이 명확한 시드 927을 채택했다. 북부대공의 `duke-0-0`은 ‘일 년만’이 정확히 인식된 음색 설계 원본을 사용했다. 두 파일을 포함한 17개 대사는 숫자·띄어쓰기·구두점을 정규화한 뒤 원문과 일치한다. 황태자 `prince-0-1`의 끝말 ‘다고요’는 ‘다구요’로 전사됐다. 최종 18줄을 장면 순서대로 듣고 자막과 대조했을 때 ‘황실 예법에 어긋난다고요?’를 포함한 대사에서 문구의 누락이나 배역이 뒤바뀐 부분은 없었다.

최종 MP3 길이는 2.098~3.868초이며, 발화 시작 전 여백은 0.150초이고 뒤 여백은 0.198~0.223초다. 음량은 −17.22~−17.07 LUFS, 최고 피크는 −2.88 dBTP다. 55초 대사 WAV는 −16.66 LUFS, −3.16 dBTP이고 지정한 대사 구간 밖의 샘플은 모두 0이다.
