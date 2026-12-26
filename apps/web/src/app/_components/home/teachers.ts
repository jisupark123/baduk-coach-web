/**
 * 홈에 소개하는 사범님.
 * 이름 · 사진 · 이력은 본인이 공개하기로 한 것만 적는다 (docs/marketing/POSITIONING.md "사범님").
 * 비어 있으면 홈은 사범님 카드 없이 소개 문장만 보여 준다.
 */
export type Teacher = {
  name: string;
  /** 단위 (예: 프로 5단, 아마 7단) */
  rank: string;
  /** 이름 아래 한 줄 소개 */
  summary: string;
  /** 이력 묶음 — 묶음 안은 연도순, 한 줄에 하나씩 */
  careers: readonly { title: string; items: readonly string[] }[];
  /** 프로필 사진 경로 (`public/` 기준). 없으면 이름 첫 글자를 보여 준다 */
  photoSrc?: string;
};

export const TEACHERS: readonly Teacher[] = [
  {
    name: '박지수',
    rank: '아마 7단',
    summary: '한국기원 연구생 1조 출신 · 지도 경력 7년',
    photoSrc: '/teachers/park-jisu.jpg',
    careers: [
      {
        title: '기력 · 수상',
        items: [
          '한국기원 공인 아마 7단',
          '한국기원 연구생 1조 출신',
          '2018 국수산맥배 전국바둑대회 준우승',
          '2019 문화체육관광부장관배 대학생부 우승',
          '2022~현재 도민체전 파주시 대표',
          '2022 노사초배 전국바둑대회 3위',
          '2022 · 2023 도민체전 개인전 동메달',
          '2024 도민체전 단체전 은메달',
          '2025 KBF 바둑리그 제주시 대표',
        ],
      },
      {
        title: '지도 경력',
        items: [
          '2019~현재 성인 1:1 바둑 과외 지도',
          '2022~2024 하오 바둑학원 사범',
          '2025 일산 바둑기원 초등학생 · 학부모 방학 특강 진행',
          '2025 일산 바둑기원 성인 1:1 개인 지도반 운영',
          '2025~현재 북성초 · 와동초 · 송포초 방과후 바둑부 지도',
        ],
      },
    ],
  },
];
