# 소금길 디자인 · 223장

기존 170장에 항해 수첩과 추가안 비교 33장, 협동 연결과 거래 14장, 화면 접기 6장을 더했다. 아래 번호를 누르면 해당 시안을 원본 크기로 볼 수 있다.

## P0 1순위 · 화면 가림 해소

[개발 요청 00](../docs/requests/00-hud.md) · [조작 시안](hud.html#208) · [시험 기준](../docs/requests/acceptance.md#hud-tests)

| 펼친 화면 | 두 곳을 접은 화면 |
|---|---|
| ![우측 카드와 키 안내](boards/208-hud.webp) | ![버튼 두 개만 남긴 화면](boards/211-hud.webp) |

[208 퀘스트와 키 안내 펼침](boards/208-hud.webp) · [209 우측 퀘스트만 접기](boards/209-hud.webp) · [210 하단 키 안내만 접기](boards/210-hud.webp) · [211 두 영역 모두 접기](boards/211-hud.webp) · [212 접힌 퀘스트에 의뢰 갱신 표시](boards/212-hud.webp) · [213 설정에서 하단 키 안내 끄기](boards/213-hud.webp)

## 주요 화면

| [협동 초대](boards/64-atlas.webp) | [우측 염천 진단](boards/99-atlas.webp) |
| --- | --- |
| ![초대장](boards/64-atlas.webp) | ![물길 없음](boards/99-atlas.webp) |
| [갈대만 직조 라인](boards/157-atlas.webp) | [여덟 항구 해도](boards/140-atlas.webp) |
| ![천 생산](boards/157-atlas.webp) | ![항구 해도](boards/140-atlas.webp) |

## 협동 · 두 명의 첫 거래

[개발 요청서](../docs/requests/01-prototype.md) · [협동 화면](atlas.html#197) · [인수 시험](../docs/requests/acceptance.md)

| [197 이동과 채집](boards/197-atlas.webp) | [199 부두 진입](boards/199-atlas.webp) |
| --- | --- |
| ![두 시점](boards/197-atlas.webp) | ![같은 금액](boards/199-atlas.webp) |
| [200 각각의 요청](boards/200-atlas.webp) | [202 거래 후](boards/202-atlas.webp) |
| ![승인 대기](boards/200-atlas.webp) | ![개인별 비축](boards/202-atlas.webp) |

1. 63번에서 방 만들기 → 초대 코드 입력 → 195번 동기화 → 68번 두 명 접속을 거친다. 오류와 재시도는 194·196번에서 본다.
2. 197번에서 두 화면의 점선이 서로 다른 사람을 가리킨다. WASD로 이동을 비교한다. X는 조작할 사람을 바꾸는 시안용 키다. F를 두 번 누르면 0.3초씩 이어서 긁은 결과를 본다. 게임에서는 F를 직접 길게 누른다.
3. 198번부터 각자 5개씩 모은 예다. E로 진입 후 상태를 보고 U로 상점을 연 뒤 두 번의 확정 결과를 비교한다. 실제 게임은 부두에 들어가는 순간 자동 판매된다.
4. 203~207번은 참가자의 자발적 퇴장, 방장의 종료와 저장 실패, 개인 군도 복귀, 방 재개방을 구분한다. 창고 예시는 창고가 열린 군도 기준이다.

## 화면을 따라가는 방법

저장소를 내려받고 폴더를 유지한 채 브라우저에서 연다.

- [review.html](review.html)에서 번호나 제목으로 전체 시안을 검색한다.
- [hud.html](hud.html)에서 208~213번을 확인한다. 화살표나 탭을 누르거나 `[`로 퀘스트, `]`로 하단 안내를 전환한다.
- [atlas.html](atlas.html)에서 63~160번과 194~207번을 조작한다. E로 진행하고 Esc로 이전 장면으로 돌아간다. ←와 →는 번호 순서로 이동한다. 초대 코드 `TIDE24`는 참가 성공, `FULL04`는 정원 초과다. 다른 코드는 오류를 표시한다.
- [deck.html](deck.html)에서 161~193번을 확인한다. T 연구, I 재고, P 장비, Y 통계, Tab 해도, K 도감, H 평면 보기다. [비교안](../docs/review/Saltway-v11-review.html)의 가격·일꾼 인계·준설·오프라인 진입은 검토 후보이며 단계별 요청서에서 적용 여부를 구분했다.
- [market.html](market.html)에서는 마우스로 상점과 일꾼을, [post.html](post.html)에서는 등대 우편국을 확인한다. [motion.html](motion.html)에는 캐릭터와 설비의 동작이 있다.

[통합 GDD](../docs/Saltway_GDD.html#s40)의 40장에서 실제 구현 범위를 확인할 수 있다. 협동과 후반 항구는 설계 화면이다. 압축기는 현재 빌드의 4초에서 39장의 3초로 단축했을 때를 그렸다. 추가 건설 설비 7종은 첫 6개 제조법을 기준으로 선정했다.

## 점검한 15개 항목

| 대상 | 반영 내용 | 해당 시안 |
| --- | --- | --- |
| 협동 군도 생성과 참가 | 초대장, 정상 코드, 오류, 정원 초과 | [63](boards/63-atlas.webp) · [64](boards/64-atlas.webp) · [65](boards/65-atlas.webp) · [66](boards/66-atlas.webp) · [67](boards/67-atlas.webp) · [68](boards/68-atlas.webp) |
| 도중 합류와 이탈 | 참가자 자리 유지, 방장 대기, 복귀와 종료 | [71](boards/71-atlas.webp) · [72](boards/72-atlas.webp) · [77](boards/77-atlas.webp) · [78](boards/78-atlas.webp) · [79](boards/79-atlas.webp) · [80](boards/80-atlas.webp) · [83](boards/83-atlas.webp) |
| 공동 자금 | 지출 장부, 방장 승인과 거절, 중복 결제 방지 | [27A](boards/27A-dock.webp) · [73](boards/73-atlas.webp) · [74](boards/74-atlas.webp) · [75](boards/75-atlas.webp) · [76](boards/76-atlas.webp) · [81](boards/81-atlas.webp) · [82](boards/82-atlas.webp) |
| 공동 채집 | 같은 칸의 채집 진행도를 이어받고 보상을 한 번만 지급 | [69](boards/69-atlas.webp) · [70](boards/70-atlas.webp) |
| 첫 판매와 강화 | 부두 진입으로 20원 정산 후 10원씩 두 번 구매 | [30A](boards/30A-collect.webp) · [30B](boards/30B-return.webp) · [30C](boards/30C-upgrade.webp) · [28A](boards/28A-sale.webp) · [28B](boards/28B-bought.webp) |
| 기본 짐과 강화표 | 기본 40칸, 3×3 상점, 한도와 단가 | [02](boards/02-solo.webp) · [11](boards/11-wharf.webp) · [23](boards/23-arrive.webp) · [37](boards/37-starter.webp) · [51](boards/51-value.webp) · [52](boards/52-stride.webp) · [53](boards/53-limit.webp) · [54](boards/54-payout.webp) |
| 가득 찬 짐 | 계속 채집, 낙하물, 정기 판매와 회수함 정산 | [87](boards/87-atlas.webp) · [88](boards/88-atlas.webp) · [89](boards/89-atlas.webp) · [90](boards/90-atlas.webp) |
| 하단 조작 안내 | 설정 켜기와 끄기, 안내를 숨긴 현장 | [18](boards/18-pause.webp) · [91](boards/91-atlas.webp) · [92](boards/92-atlas.webp) · [95](boards/95-atlas.webp) · [97](boards/97-atlas.webp) |
| 서버 PC 인증 | 닉네임 저장 도중 연결 끊김, 재인증, 개인 군도 복귀 | [21](boards/21-login.webp) · [22](boards/22-nickname.webp) · [23](boards/23-arrive.webp) · [84](boards/84-atlas.webp) · [85](boards/85-atlas.webp) · [86](boards/86-atlas.webp) · [96](boards/96-atlas.webp) |
| 우측 염천 | 물길 없음, 서쪽 수로, 부표 없음, 출고 재개 | [98](boards/98-atlas.webp) · [99](boards/99-atlas.webp) · [110](boards/110-atlas.webp) · [100](boards/100-atlas.webp) · [109](boards/109-atlas.webp) · [101](boards/101-atlas.webp) |
| 건설과 철거 | 잘못된 부지, 물가와 충돌, 환불과 재고 이동 | [114](boards/114-atlas.webp) · [115](boards/115-atlas.webp) · [116](boards/116-atlas.webp) · [118](boards/118-atlas.webp) · [150](boards/150-atlas.webp) |
| 압축기 개선안 | 운송·전력·처리량 구분, 증설 비교, 압착축 구매와 최대치 | [05](boards/05-production.webp) · [15](boards/15-build-press.webp) · [35](boards/35-loadout.webp) · [102](boards/102-atlas.webp) · [103](boards/103-atlas.webp) · [104](boards/104-atlas.webp) · [105](boards/105-atlas.webp) · [106](boards/106-atlas.webp) · [107](boards/107-atlas.webp) · [108](boards/108-atlas.webp) · [111](boards/111-atlas.webp) · [112](boards/112-atlas.webp) · [117](boards/117-atlas.webp) |
| 갈대만과 연구 | 설비 7종, 제조법, 분배 비율, 연구 잠금과 생산 | [122](boards/122-atlas.webp) · [123](boards/123-atlas.webp) · [124](boards/124-atlas.webp) · [125](boards/125-atlas.webp) · [126](boards/126-atlas.webp) · [127](boards/127-atlas.webp) · [128](boards/128-atlas.webp) · [129](boards/129-atlas.webp) · [130](boards/130-atlas.webp) · [131](boards/131-atlas.webp) · [132](boards/132-atlas.webp) · [133](boards/133-atlas.webp) · [155](boards/155-atlas.webp) · [156](boards/156-atlas.webp) · [157](boards/157-atlas.webp) · [158](boards/158-atlas.webp) |
| 접근성·설계도·저장 | 150% 글자, 키 충돌, 복사와 취소, 부재 정산과 복구 | [93](boards/93-atlas.webp) · [94](boards/94-atlas.webp) · [113](boards/113-atlas.webp) · [119](boards/119-atlas.webp) · [120](boards/120-atlas.webp) · [121](boards/121-atlas.webp) · [151](boards/151-atlas.webp) · [152](boards/152-atlas.webp) · [153](boards/153-atlas.webp) · [154](boards/154-atlas.webp) |
| 본항과 재항해 | 지역별 운송, 마지막 편지, 업적, 유산과 새 슬롯 | [133](boards/133-atlas.webp) · [134](boards/134-atlas.webp) · [135](boards/135-atlas.webp) · [136](boards/136-atlas.webp) · [137](boards/137-atlas.webp) · [138](boards/138-atlas.webp) · [139](boards/139-atlas.webp) · [140](boards/140-atlas.webp) · [141](boards/141-atlas.webp) · [142](boards/142-atlas.webp) · [143](boards/143-atlas.webp) · [144](boards/144-atlas.webp) · [145](boards/145-atlas.webp) · [146](boards/146-atlas.webp) · [147](boards/147-atlas.webp) · [148](boards/148-atlas.webp) · [149](boards/149-atlas.webp) · [159](boards/159-atlas.webp) · [160](boards/160-atlas.webp) |

## 전체 목록

### 기본 플레이

[01 시작 메뉴](boards/01-start.webp) · [02 혼자 채집하기](boards/02-solo.webp) · [03 4인 협동](boards/03-coop.webp) · [04 방향 부표 설치](boards/04-build.webp) · [05 자동화 공장](boards/05-production.webp) · [06 운송 중단](boards/06-blockage.webp) · [07 원정대와 신호](boards/07-crew.webp) · [08 물길 전환](boards/08-channel.webp) · [09 캐릭터 동작](boards/09-crew-art.webp) · [10 가림 처리](boards/10-visibility.webp)

### 부두와 건설

[11 부두 판매와 장비 강화](boards/11-wharf.webp) · [12 흰부두 해도](boards/12-chart.webp) · [13 취수기 설치](boards/13-build-pump.webp) · [14 물레 설치](boards/14-build-wheel.webp) · [15 압축기 설치](boards/15-build-press.webp) · [16 방향 부표 설치](boards/16-build-buoy.webp) · [17 선적대 설치](boards/17-build-dock.webp) · [18 일시정지와 설정](boards/18-pause.webp) · [19 흰부두 개척 완료](boards/19-complete.webp) · [20 작업 알림 세 가지](boards/20-notices.webp)

### 로그인

[21 로그인](boards/21-login.webp) · [22 첫 로그인 · 닉네임](boards/22-nickname.webp) · [23 게임 바로 입장](boards/23-arrive.webp) · [24 로그인 실패](boards/24-invalid.webp) · [25 서버 PC 연결 실패](boards/25-offline.webp) · [26 닉네임 중복](boards/26-taken.webp)

### 등대 우편국

[27 모래의 첫 편지](boards/27-letters.webp) · [28 첫 우편함을 여는 날](boards/28-deliver.webp) · [29 곁섬 해도](boards/29-archipelago.webp) · [30 물때섬 · 바닷물 한 모금](boards/30-tide.webp) · [31 단풍제철소 · 쌍둥이 수차](boards/31-copper.webp) · [32 눈샘섬 · 얼어붙은 우편선](boards/32-frost.webp) · [33 별빛여 · 잠든 등대](boards/33-reef.webp) · [34 흰부두 · 우편국 복구](boards/34-rebuild.webp) · [35 특송 장비 · 병목 예측](boards/35-loadout.webp) · [36 엔딩 이후 · 야간 특송](boards/36-relay.webp) · [37 흰부두 · 초반 강화 9종](boards/37-starter.webp)

### 첫 강화와 채집

[27A 협동 상점 · 기본 강화 9종](boards/27A-dock.webp) · [28A 첫 거래 · 채집 속도](boards/28A-sale.webp) · [28B 구매 직후 · 다음 추천](boards/28B-bought.webp) · [29A 채집 범위 · 구매 전 미리보기](boards/29A-preview.webp) · [30A 첫 목표 · 소금 10개](boards/30A-collect.webp) · [30B 첫 목표 · 부두로 이동](boards/30B-return.webp) · [30C 첫 목표 · 첫 강화](boards/30C-upgrade.webp) · [31A 세 칸 동시 채집](boards/31A-wide.webp) · [31B F를 떼고 이어서 긁기](boards/31B-resume.webp) · [31C 다른 칸의 진행도](boards/31C-stored.webp)

### 현장 상점

[38 부두 진입](boards/38-arrival.webp) · [39 첫 구매](boards/39-tools.webp) · [40 정기 판매](boards/40-sale.webp) · [41 비축 설정](boards/41-stock.webp) · [42 첫 고용](boards/42-hire.webp) · [43 역할 배정](boards/43-roles.webp) · [44 구역 지정 (선택)](boards/44-area.webp) · [45 작업 현장](boards/45-crew.webp) · [46 연타](boards/46-rush.webp) · [47 파쇄](boards/47-crush.webp) · [48 결정](boards/48-prism.webp) · [49 메아리](boards/49-echo.webp) · [50 방향 부표](boards/50-buoy.webp) · [51 소금 단가](boards/51-value.webp) · [52 장화 강화](boards/52-stride.webp) · [53 최대 단계](boards/53-limit.webp) · [54 강화 후 정산](boards/54-payout.webp)

### 일꾼과 마우스

[55 자동 작업](boards/55-search.webp) · [56 자동 고용](boards/56-auto.webp) · [57 마우스 구매](boards/57-click.webp) · [58 수량 입력](boards/58-keypad.webp) · [59 구역 미리보기](boards/59-preview.webp) · [60 구역 소진](boards/60-empty.webp) · [61 개조 비교](boards/61-compare.webp) · [62 지정 작업](boards/62-assign.webp)

### 협동

[63 군도 선택](boards/63-atlas.webp) · [64 방 만들기 · 초대장](boards/64-atlas.webp) · [65 초대 코드 입력](boards/65-atlas.webp) · [66 초대 코드 오류](boards/66-atlas.webp) · [67 참가 인원 초과](boards/67-atlas.webp) · [68 두 명 접속](boards/68-atlas.webp) · [69 동료가 이어서 긁기](boards/69-atlas.webp) · [70 공동 완파 · 한 번만 지급](boards/70-atlas.webp) · [71 도중 합류와 원정대](boards/71-atlas.webp) · [72 신호 위치 확인](boards/72-atlas.webp) · [73 공동 구매 장부](boards/73-atlas.webp) · [74 방장 지출 기준](boards/74-atlas.webp) · [75 구매 승인](boards/75-atlas.webp) · [76 동시 구매 결과](boards/76-atlas.webp) · [77 참가자 연결 끊김](boards/77-atlas.webp) · [78 방장 연결 끊김](boards/78-atlas.webp) · [79 재접속 성공](boards/79-atlas.webp) · [80 참가자 자리 반환](boards/80-atlas.webp) · [81 승인 완료](boards/81-atlas.webp) · [82 구매 거절](boards/82-atlas.webp) · [83 방 종료와 저장](boards/83-atlas.webp)

### 흰부두

[84 닉네임 저장 중 단절](boards/84-atlas.webp) · [85 세션 만료](boards/85-atlas.webp) · [86 개인 군도 복귀](boards/86-atlas.webp) · [87 짐이 찬 순간](boards/87-atlas.webp) · [88 초과 수확과 낙하물](boards/88-atlas.webp) · [89 정기 판매 후 잔량](boards/89-atlas.webp) · [90 회수함 정산](boards/90-atlas.webp) · [91 하단 안내 켜짐](boards/91-atlas.webp) · [92 하단 안내 꺼짐](boards/92-atlas.webp) · [93 글자 150%와 접근성](boards/93-atlas.webp) · [94 키 변경과 충돌 안내](boards/94-atlas.webp) · [95 키 안내](boards/95-atlas.webp) · [96 저장 확인 후 닉네임 입력](boards/96-atlas.webp) · [97 하단 안내를 숨긴 채집](boards/97-atlas.webp)

### 공장

[98 우측 염천 · 설치 전](boards/98-atlas.webp) · [99 물길 없음](boards/99-atlas.webp) · [100 부표 없음](boards/100-atlas.webp) · [101 정상 출고](boards/101-atlas.webp) · [102 속도 부족](boards/102-atlas.webp) · [103 전력 부족](boards/103-atlas.webp) · [104 출구 포화](boards/104-atlas.webp) · [105 압착축 3 → 4단계](boards/105-atlas.webp) · [106 압착축 구입 확인](boards/106-atlas.webp) · [107 압착축 4단계 적용](boards/107-atlas.webp) · [108 적체 해소](boards/108-atlas.webp) · [109 역방향 부표 표시](boards/109-atlas.webp) · [110 서쪽 수로 연결 경로](boards/110-atlas.webp) · [111 강화와 증설 비교](boards/111-atlas.webp) · [112 압착축 최대 단계 확인](boards/112-atlas.webp) · [117 압착축 최대 단계](boards/117-atlas.webp)

### 건설과 저장

[113 저장과 복구 기록](boards/113-atlas.webp) · [114 부지 부족 · 압축기](boards/114-atlas.webp) · [115 물가 부족 · 물레](boards/115-atlas.webp) · [116 다른 건물과 겹침](boards/116-atlas.webp) · [118 철거 · 자금과 재고](boards/118-atlas.webp) · [119 범위 복사와 설계도](boards/119-atlas.webp) · [120 부재 생산 정산](boards/120-atlas.webp) · [121 저장 오류와 정상본 복원](boards/121-atlas.webp)

### 갈대만 설비

[122 설치 · 창고](boards/122-atlas.webp) · [123 설치 · 분배기](boards/123-atlas.webp) · [124 설치 · 채집장](boards/124-atlas.webp) · [125 설치 · 세척기](boards/125-atlas.webp) · [126 설치 · 건조장](boards/126-atlas.webp) · [127 설치 · 직조기](boards/127-atlas.webp) · [128 설치 · 조사실](boards/128-atlas.webp) · [129 조사실 · 연구 트리](boards/129-atlas.webp) · [130 직조기 · 제조법 선택](boards/130-atlas.webp) · [131 분배기 · 비율 설정](boards/131-atlas.webp) · [132 갈대만 수문 개방](boards/132-atlas.webp)

### 일곱 본항

[133 본항 · 갈대만](boards/133-atlas.webp) · [134 본항 · 붉은톱](boards/134-atlas.webp) · [135 본항 · 유목항](boards/135-atlas.webp) · [136 본항 · 거울여](boards/136-atlas.webp) · [137 본항 · 온천섬](boards/137-atlas.webp) · [138 본항 · 진주협](boards/138-atlas.webp) · [139 본항 · 편지바다](boards/139-atlas.webp)

### 우편 항로

[140 여덟 항구 해도](boards/140-atlas.webp) · [141 마지막 출항 준비](boards/141-atlas.webp) · [142 미도착 구간 확인](boards/142-atlas.webp) · [143 마지막 편지 도착](boards/143-atlas.webp) · [144 엔딩 · 우리가 파낸 길](boards/144-atlas.webp) · [145 재항해 · 새 슬롯](boards/145-atlas.webp) · [146 항해 유산](boards/146-atlas.webp) · [147 업적과 도감](boards/147-atlas.webp) · [148 선택 계약 · 사본](boards/148-atlas.webp) · [149 재항해 시작 확인](boards/149-atlas.webp)

### 작업 결과

[150 철거 완료](boards/150-atlas.webp) · [151 설계도 보관함](boards/151-atlas.webp) · [152 범위 붙여넣기](boards/152-atlas.webp) · [153 직전 작업 취소](boards/153-atlas.webp) · [154 정상본 복구 완료](boards/154-atlas.webp) · [155 기술 계열과 잠금](boards/155-atlas.webp) · [156 연구 진행](boards/156-atlas.webp) · [157 천 생산 경로](boards/157-atlas.webp) · [158 연구 선행 조건](boards/158-atlas.webp) · [159 유산 구입 결과](boards/159-atlas.webp) · [160 두 번째 항해](boards/160-atlas.webp)

### 항해 수첩

[161 연구 9계열](boards/161-deck.webp) · [162 최종 연구 잠금](boards/162-deck.webp) · [163 통합 재고 53종](boards/163-deck.webp) · [164 철판 비축과 사용처](boards/164-deck.webp) · [165 장비와 유물 교체](boards/165-deck.webp) · [166 작업대 밖에서 열람](boards/166-deck.webp) · [167 전 항구 수지와 부하](boards/167-deck.webp) · [168 병목 위치 추적](boards/168-deck.webp) · [169 군도와 네 곁섬](boards/169-deck.webp) · [170 항구 수출입 비교](boards/170-deck.webp) · [171 업적 보상](boards/171-deck.webp) · [172 유물 24종과 단서](boards/172-deck.webp) · [173 봉인 편지 8통](boards/173-deck.webp)

### 운송과 운영

[174 선착장 정기 운송](boards/174-deck.webp) · [175 도착지 포화와 우회](boards/175-deck.webp) · [176 준설 구역과 보호](boards/176-deck.webp) · [177 출고 포화와 처리 방식](boards/177-deck.webp) · [178 상업 계약 납품](boards/178-deck.webp) · [179 제약 계약 사본](boards/179-deck.webp) · [180 단계별 일괄 구매](boards/180-deck.webp) · [181 설비 도감 27종](boards/181-deck.webp) · [182 조선대와 수문핵](boards/182-deck.webp) · [183 계정별 저장 이동](boards/183-deck.webp) · [184 다른 계정의 저장](boards/184-deck.webp)

### 생산선과 비교안

[185 유목항 전력과 예비량](boards/185-deck.webp) · [186 소금벽돌 생산선](boards/186-deck.webp) · [187 마지막 조선망](boards/187-deck.webp) · [188 유목항 펌프 생산선](boards/188-deck.webp) · [189 로컬과 협동 분리](boards/189-deck.webp) · [190 부두와 일꾼 인계](boards/190-deck.webp) · [191 공장 평면 보기](boards/191-deck.webp) · [192 현장 점검과 과급](boards/192-deck.webp) · [193 현장 위탁 판매 비교](boards/193-deck.webp)

### 두 명의 첫 거래

[194 군도 전환 전 저장 실패](boards/194-atlas.webp) · [195 방장에게 지도 받기](boards/195-atlas.webp) · [196 참가 지연과 다시 받기](boards/196-atlas.webp) · [197 두 시점 · 이동과 채집](boards/197-atlas.webp) · [198 두 시점 · 부두 진입 전](boards/198-atlas.webp) · [199 두 시점 · 자동 정산](boards/199-atlas.webp) · [200 두 시점 · 결제 대기](boards/200-atlas.webp) · [201 두 시점 · 속도 구매](boards/201-atlas.webp) · [202 두 시점 · 정기 판매 구매](boards/202-atlas.webp) · [203 참가자가 직접 나가기](boards/203-atlas.webp) · [204 방장이 직접 종료](boards/204-atlas.webp) · [205 개인 군도 복귀 확인](boards/205-atlas.webp) · [206 방장 저장 실패와 복구](boards/206-atlas.webp) · [207 방장 저장본 다시 열기](boards/207-atlas.webp)

## 편집 원본

[두 화면 비교](source/coop.js) · [항해 수첩](source/deck/deck.js) · [수첩 데이터](source/deck/db.json) · [수첩 레이아웃](source/deck/view.css)　수첩의 데이터나 아트 목록을 바꾼 뒤 저장소 루트에서 `python3 design/source/deck/build.py`를 실행하면 `design/deck.html`을 다시 만든다.

[기존 시안](README.md) · [추가 시안과 예시 값](source/atlas.js) · [화면 전환](source/controls.js) · [레이아웃](source/atlas.css) · [항구 지형](source/ports.js) · [설비 픽셀 원본 생성](source/buildings.mjs)
