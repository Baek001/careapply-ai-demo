// 국민행복 신청도우미 AI — 복지서비스 데이터 및 매칭 로직
// 공모전 MVP에서는 공식 공개 데이터의 구조와 주요 필드를 정규화한 seed 데이터를 사용합니다.
// 실시간 공공 API 호출은 v1 이후 확장 지점이며, 현재 코드는 과장 없이 "출처명시 seed" 방식입니다.

export interface UserProfile {
  age: number;
  region: string;
  householdType: string;
  incomeLevel: string;
  hasDisability: boolean;
  hasIllness: boolean;
  hasCaregiving: boolean;
  issues: string[];
}

export interface WelfareService {
  id: string;
  name: string;
  category: string;
  categoryColor: string;
  description: string;
  eligibility: string;
  benefit: string;
  agency: string;
  applicationMethod: string;
  requiredDocs: string[];
  score: number;
  priority: "urgent" | "high" | "medium";
  tags: string[];
  url: string;
}

export interface MatchResult {
  services: WelfareService[];
  totalFound: number;
  urgentCount: number;
  checklist: ChecklistItem[];
  inquiryScript: string;
  hiddenServices: WelfareService[];
  stats: {
    avgScore: number;
    topCategory: string;
    estimatedBenefit: string;
  };
}

export interface ChecklistItem {
  id: string;
  doc: string;
  required: boolean;
  services: string[];
  tip?: string;
}

export interface PublicDataSource {
  name: string;
  provider: string;
  url: string;
  usedFor: string;
}

export const PUBLIC_DATA_SOURCES: PublicDataSource[] = [
  {
    name: "복지서비스 정보",
    provider: "복지로",
    url: "https://www.bokjiro.go.kr",
    usedFor: "복지서비스명, 지원대상, 신청기관, 신청방법, 필요서류 seed 구성",
  },
  {
    name: "복지·사회보장 공개 데이터",
    provider: "공공데이터포털",
    url: "https://www.data.go.kr",
    usedFor: "공공지원 서비스 분류와 기관/서비스 탐색 기준 구성",
  },
  {
    name: "사회서비스 제공기관·전자바우처 공개 정보",
    provider: "사회서비스 전자바우처",
    url: "https://www.socialservice.or.kr",
    usedFor: "돌봄·바우처·제공기관 안내 항목의 출처 범주 구성",
  },
  {
    name: "지역 인구·가구·고령화·1인가구 통계",
    provider: "통계청 KOSIS",
    url: "https://kosis.kr",
    usedFor: "노인, 청년, 1인가구, 돌봄가구 등 복지 사각지대 유형 설명",
  },
  {
    name: "장기요양·의료급여 공개 기준",
    provider: "국민건강보험공단 / 보건복지부",
    url: "https://www.mohw.go.kr",
    usedFor: "의료·요양·보건복지 상담 안내와 최종 기관 확인 문구 구성",
  },
];

export const WELFARE_DATASET_NOTE =
  "본 MVP는 공식 공공데이터 출처를 기반으로 복지서비스명, 대상 조건, 필요서류, 신청기관을 정규화한 seed 데이터를 사용하며 실시간 공공 API를 호출하지 않습니다.";

// 복지서비스 seed 데이터베이스 (공공데이터 출처 기반 정규화 예시)
const welfareDatabase: WelfareService[] = [
  {
    id: "basic-livelihood",
    name: "국민기초생활보장 생계급여",
    category: "기초생활",
    categoryColor: "#1E3A8A",
    description: "생활이 어려운 분들의 기본 생계를 보장하는 현금 급여입니다.",
    eligibility: "기준 중위소득 30% 이하 가구",
    benefit: "월 최대 713,102원 (1인 기준)",
    agency: "주민센터(행정복지센터)",
    applicationMethod: "주민센터 방문 신청",
    requiredDocs: [
      "신분증",
      "가족관계증명서",
      "금융정보 제공 동의서",
      "소득·재산 신고서",
    ],
    score: 0,
    priority: "urgent",
    tags: ["저소득", "현금급여", "기초생활"],
    url: "https://www.bokjiro.go.kr",
  },
  {
    id: "housing-benefit",
    name: "국민기초생활보장 주거급여",
    category: "주거",
    categoryColor: "#0369A1",
    description: "임차료 또는 주택 수선비를 지원합니다.",
    eligibility: "기준 중위소득 48% 이하 가구",
    benefit: "지역·가구원 수에 따라 월 최대 341,000원",
    agency: "주민센터(행정복지센터)",
    applicationMethod: "주민센터 방문 또는 복지로 온라인 신청",
    requiredDocs: [
      "신분증",
      "임대차계약서",
      "가족관계증명서",
      "소득·재산 신고서",
    ],
    score: 0,
    priority: "high",
    tags: ["주거", "임차료", "저소득"],
    url: "https://www.bokjiro.go.kr",
  },
  {
    id: "medical-benefit",
    name: "국민기초생활보장 의료급여",
    category: "의료",
    categoryColor: "#047857",
    description: "의료비 본인부담금을 지원합니다.",
    eligibility: "기준 중위소득 40% 이하 가구",
    benefit: "외래·입원 진료비 본인부담 경감",
    agency: "주민센터(행정복지센터)",
    applicationMethod: "주민센터 방문 신청",
    requiredDocs: [
      "신분증",
      "가족관계증명서",
      "진단서(해당 시)",
      "소득·재산 신고서",
    ],
    score: 0,
    priority: "urgent",
    tags: ["의료", "저소득", "건강"],
    url: "https://www.bokjiro.go.kr",
  },
  {
    id: "disability-allowance",
    name: "장애인연금",
    category: "장애",
    categoryColor: "#7C3AED",
    description: "중증장애인의 소득 보전을 위한 연금입니다.",
    eligibility: "만 18세 이상 등록 중증장애인, 소득인정액 기준 이하",
    benefit: "월 최대 403,180원",
    agency: "주민센터(행정복지센터)",
    applicationMethod: "주민센터 방문 신청",
    requiredDocs: [
      "신분증",
      "장애인등록증",
      "가족관계증명서",
      "금융정보 제공 동의서",
    ],
    score: 0,
    priority: "urgent",
    tags: ["장애", "연금", "중증"],
    url: "https://www.bokjiro.go.kr",
  },
  {
    id: "disability-activity-support",
    name: "장애인 활동지원 서비스",
    category: "장애",
    categoryColor: "#7C3AED",
    description: "일상생활·사회활동 지원을 위한 활동보조 서비스입니다.",
    eligibility: "만 6세 이상 65세 미만 등록 장애인",
    benefit: "월 최대 1,885,000원 상당 서비스",
    agency: "국민연금공단 지사",
    applicationMethod: "국민연금공단 방문 또는 온라인 신청",
    requiredDocs: ["신분증", "장애인등록증", "의사소견서"],
    score: 0,
    priority: "high",
    tags: ["장애", "활동지원", "돌봄"],
    url: "https://www.bokjiro.go.kr",
  },
  {
    id: "senior-basic-pension",
    name: "기초연금",
    category: "노인",
    categoryColor: "#B45309",
    description: "어르신의 안정된 노후 생활을 위한 연금입니다.",
    eligibility: "만 65세 이상, 소득인정액 기준 이하 (하위 70%)",
    benefit: "월 최대 334,810원",
    agency: "주민센터(행정복지센터), 국민연금공단",
    applicationMethod: "주민센터 방문 또는 복지로 온라인 신청",
    requiredDocs: ["신분증", "통장사본", "금융정보 제공 동의서"],
    score: 0,
    priority: "high",
    tags: ["노인", "연금", "65세이상"],
    url: "https://www.bokjiro.go.kr",
  },
  {
    id: "senior-care-service",
    name: "노인 장기요양보험",
    category: "노인",
    categoryColor: "#B45309",
    description: "거동이 불편한 어르신께 요양서비스를 제공합니다.",
    eligibility: "만 65세 이상 또는 노인성 질환자",
    benefit: "방문요양, 주야간보호, 요양시설 입소 등",
    agency: "국민건강보험공단",
    applicationMethod: "국민건강보험공단 방문 또는 전화(1577-1000)",
    requiredDocs: ["신분증", "의사소견서", "장기요양인정신청서"],
    score: 0,
    priority: "high",
    tags: ["노인", "요양", "돌봄"],
    url: "https://www.longtermcare.or.kr",
  },
  {
    id: "youth-employment",
    name: "청년 취업성공패키지",
    category: "청년",
    categoryColor: "#0891B2",
    description: "청년의 취업 역량 강화와 취업 연계를 지원합니다.",
    eligibility: "만 15~69세 취업취약계층 청년",
    benefit: "훈련비 지원 + 취업활동비 최대 300만원",
    agency: "고용센터",
    applicationMethod: "워크넷(www.work.go.kr) 온라인 신청",
    requiredDocs: ["신분증", "주민등록등본", "구직신청서"],
    score: 0,
    priority: "high",
    tags: ["청년", "취업", "실직"],
    url: "https://www.work.go.kr",
  },
  {
    id: "youth-monthly-rent",
    name: "청년 월세 한시 특별지원",
    category: "청년",
    categoryColor: "#0891B2",
    description: "독립 청년의 월세 부담을 경감합니다.",
    eligibility: "만 19~34세 독립 청년, 소득 기준 이하",
    benefit: "월 최대 20만원, 최대 12개월",
    agency: "주민센터(행정복지센터)",
    applicationMethod: "복지로 온라인 신청",
    requiredDocs: ["신분증", "임대차계약서", "주민등록등본", "소득 증빙서류"],
    score: 0,
    priority: "medium",
    tags: ["청년", "주거", "1인가구"],
    url: "https://www.bokjiro.go.kr",
  },
  {
    id: "child-care-support",
    name: "아동수당",
    category: "아동·가족",
    categoryColor: "#DB2777",
    description: "아동의 건강한 성장을 위한 수당입니다.",
    eligibility: "만 8세 미만 아동",
    benefit: "월 10만원",
    agency: "주민센터(행정복지센터)",
    applicationMethod: "복지로 온라인 또는 주민센터 방문",
    requiredDocs: ["신분증", "가족관계증명서", "통장사본"],
    score: 0,
    priority: "high",
    tags: ["아동", "가족", "수당"],
    url: "https://www.bokjiro.go.kr",
  },
  {
    id: "energy-voucher",
    name: "에너지바우처",
    category: "기초생활",
    categoryColor: "#1E3A8A",
    description: "취약계층의 에너지 비용을 지원합니다.",
    eligibility: "기초생활수급자, 차상위계층 중 노인·장애인·영유아 등",
    benefit: "연간 최대 59만원 상당 바우처",
    agency: "주민센터(행정복지센터)",
    applicationMethod: "주민센터 방문 신청",
    requiredDocs: ["신분증", "수급자 증명서류"],
    score: 0,
    priority: "medium",
    tags: ["에너지", "바우처", "저소득"],
    url: "https://www.bokjiro.go.kr",
  },
  {
    id: "single-parent-support",
    name: "한부모가족 아동양육비",
    category: "아동·가족",
    categoryColor: "#DB2777",
    description: "한부모 가족의 아동 양육을 지원합니다.",
    eligibility: "소득 기준 이하 한부모 가족, 만 18세 미만 아동",
    benefit: "아동 1인당 월 21만원",
    agency: "주민센터(행정복지센터)",
    applicationMethod: "주민센터 방문 신청",
    requiredDocs: [
      "신분증",
      "가족관계증명서",
      "소득·재산 신고서",
      "한부모 확인서류",
    ],
    score: 0,
    priority: "high",
    tags: ["한부모", "아동", "양육비"],
    url: "https://www.bokjiro.go.kr",
  },
  {
    id: "emergency-welfare",
    name: "긴급복지지원",
    category: "위기지원",
    categoryColor: "#DC2626",
    description: "갑작스러운 위기 상황에 처한 가구를 신속 지원합니다.",
    eligibility: "갑작스러운 위기사유(실직, 질병, 화재 등)로 생계유지 곤란",
    benefit: "생계·의료·주거·복지시설 이용 등 지원",
    agency: "주민센터(행정복지센터), 보건복지상담센터(129)",
    applicationMethod: "주민센터 방문 또는 129 전화 신청",
    requiredDocs: ["신분증", "위기사유 증빙서류", "가족관계증명서"],
    score: 0,
    priority: "urgent",
    tags: ["위기", "긴급", "실직", "질병"],
    url: "https://www.bokjiro.go.kr",
  },
  {
    id: "mental-health",
    name: "정신건강복지센터 서비스",
    category: "의료",
    categoryColor: "#047857",
    description: "정신건강 문제에 대한 상담·치료·재활 서비스입니다.",
    eligibility: "정신건강 문제가 있는 모든 시민",
    benefit: "무료 상담, 치료 연계, 재활 프로그램",
    agency: "지역 정신건강복지센터",
    applicationMethod: "전화 또는 방문 상담",
    requiredDocs: ["신분증"],
    score: 0,
    priority: "medium",
    tags: ["정신건강", "상담", "의료"],
    url: "https://www.bokjiro.go.kr",
  },
  {
    id: "caregiver-support",
    name: "가족돌봄청년(영케어러) 지원",
    category: "돌봄",
    categoryColor: "#0891B2",
    description: "가족을 돌보는 청년의 심리·경제적 부담을 경감합니다.",
    eligibility: "만 13~34세 가족 돌봄 청년",
    benefit: "심리상담, 돌봄 서비스 연계, 생활비 지원",
    agency: "지역 청년센터, 주민센터",
    applicationMethod: "주민센터 방문 또는 청년센터 상담",
    requiredDocs: ["신분증", "가족관계증명서", "돌봄 대상자 진단서"],
    score: 0,
    priority: "medium",
    tags: ["청년", "돌봄", "영케어러"],
    url: "https://www.bokjiro.go.kr",
  },
];

// 매칭 점수 계산 로직
export function calculateMatches(profile: UserProfile): MatchResult {
  const scored = welfareDatabase.map(service => {
    let score = 0;
    const s = { ...service };

    // 나이 기반 매칭
    if (
      profile.age >= 65 &&
      (s.tags.includes("노인") || s.tags.includes("65세이상"))
    )
      score += 35;
    if (profile.age >= 18 && profile.age <= 34 && s.tags.includes("청년"))
      score += 30;
    if (
      profile.age >= 18 &&
      profile.age <= 34 &&
      s.tags.includes("1인가구") &&
      profile.householdType === "single"
    )
      score += 15;

    // 소득 기반 매칭
    if (profile.incomeLevel === "very-low" && s.tags.includes("저소득"))
      score += 40;
    if (profile.incomeLevel === "low" && s.tags.includes("저소득")) score += 25;
    if (profile.incomeLevel === "medium-low" && s.tags.includes("저소득"))
      score += 10;

    // 장애 여부
    if (profile.hasDisability && s.tags.includes("장애")) score += 45;

    // 질병 여부
    if (profile.hasIllness && s.tags.includes("의료")) score += 30;
    if (profile.hasIllness && s.tags.includes("요양")) score += 20;

    // 돌봄 여부
    if (profile.hasCaregiving && s.tags.includes("돌봄")) score += 30;
    if (
      profile.hasCaregiving &&
      s.tags.includes("영케어러") &&
      profile.age <= 34
    )
      score += 35;

    // 문제 상황 기반
    if (profile.issues.includes("unemployment") && s.tags.includes("취업"))
      score += 35;
    if (profile.issues.includes("unemployment") && s.tags.includes("실직"))
      score += 30;
    if (profile.issues.includes("unemployment") && s.tags.includes("긴급"))
      score += 20;
    if (profile.issues.includes("housing") && s.tags.includes("주거"))
      score += 35;
    if (profile.issues.includes("medical") && s.tags.includes("의료"))
      score += 35;
    if (profile.issues.includes("medical") && s.tags.includes("정신건강"))
      score += 20;
    if (profile.issues.includes("education") && s.tags.includes("청년"))
      score += 15;
    if (profile.issues.includes("crisis") && s.tags.includes("위기"))
      score += 50;
    if (profile.issues.includes("crisis") && s.tags.includes("긴급"))
      score += 45;

    // 가구형태 기반
    if (profile.householdType === "single-parent" && s.tags.includes("한부모"))
      score += 45;
    if (profile.householdType === "family" && s.tags.includes("아동"))
      score += 25;

    // 에너지 바우처 — 저소득 + 노인/장애 조합
    if (
      s.id === "energy-voucher" &&
      profile.incomeLevel === "very-low" &&
      (profile.age >= 65 || profile.hasDisability)
    )
      score += 30;

    // 점수 정규화 (0~100)
    s.score = Math.min(100, score);
    return s;
  });

  // 점수 기준 정렬, 30점 이상만 추천
  const relevant = scored
    .filter(s => s.score >= 30)
    .sort((a, b) => b.score - a.score);
  const main = relevant.slice(0, 6);
  const hidden = relevant.slice(6);

  // 서류 체크리스트 생성
  const docMap = new Map<string, ChecklistItem>();
  main.forEach(service => {
    service.requiredDocs.forEach(doc => {
      if (docMap.has(doc)) {
        docMap.get(doc)!.services.push(service.name);
      } else {
        docMap.set(doc, {
          id: doc,
          doc,
          required: true,
          services: [service.name],
          tip: getDocTip(doc),
        });
      }
    });
  });
  const checklist = Array.from(docMap.values());

  // 주민센터 문의 문장 생성
  const serviceNames = main
    .slice(0, 3)
    .map(s => s.name)
    .join(", ");
  const inquiryScript = generateInquiryScript(profile, serviceNames);

  // 통계
  const avgScore =
    main.length > 0
      ? Math.round(main.reduce((sum, s) => sum + s.score, 0) / main.length)
      : 0;
  const categoryCount: Record<string, number> = {};
  main.forEach(s => {
    categoryCount[s.category] = (categoryCount[s.category] || 0) + 1;
  });
  const topCategory =
    Object.entries(categoryCount).sort((a, b) => b[1] - a[1])[0]?.[0] || "";

  return {
    services: main,
    totalFound: relevant.length,
    urgentCount: main.filter(s => s.priority === "urgent").length,
    checklist,
    inquiryScript,
    hiddenServices: hidden,
    stats: {
      avgScore,
      topCategory,
      estimatedBenefit: estimateBenefit(main),
    },
  };
}

function getDocTip(doc: string): string {
  const tips: Record<string, string> = {
    신분증: "주민등록증 또는 운전면허증",
    가족관계증명서: "주민센터 또는 정부24에서 무료 발급",
    "소득·재산 신고서": "주민센터 비치 서식 작성",
    "금융정보 제공 동의서": "주민센터 비치 서식 작성",
    통장사본: "본인 명의 통장 앞면 복사",
    임대차계약서: "현재 거주 중인 집의 계약서",
    장애인등록증: "장애인복지카드 또는 장애인등록증",
    의사소견서: "담당 의사에게 발급 요청",
    주민등록등본: "주민센터 또는 정부24에서 발급",
  };
  return tips[doc] || "";
}

function generateInquiryScript(profile: UserProfile, services: string): string {
  const ageGroup =
    profile.age >= 65 ? "어르신" : profile.age <= 34 ? "청년" : "분";
  const issues = [];
  if (profile.issues.includes("unemployment")) issues.push("실직 상태");
  if (profile.issues.includes("housing")) issues.push("주거 문제");
  if (profile.issues.includes("medical")) issues.push("의료비 부담");
  if (profile.hasDisability) issues.push("장애");
  if (profile.hasCaregiving) issues.push("가족 돌봄");

  const issueText =
    issues.length > 0 ? `현재 ${issues.join(", ")} 상황에 있으며, ` : "";

  return `안녕하세요. ${profile.age}세 ${ageGroup}으로, ${profile.region}에 거주하고 있습니다. ${issueText}${services} 등의 복지서비스 신청 자격이 되는지 확인하고 싶습니다. 신청 방법과 필요 서류를 안내받을 수 있을까요?`;
}

function estimateBenefit(services: WelfareService[]): string {
  const benefitMap: Record<string, number> = {
    "basic-livelihood": 713102,
    "housing-benefit": 341000,
    "medical-benefit": 200000,
    "disability-allowance": 403180,
    "senior-basic-pension": 334810,
    "youth-monthly-rent": 200000,
    "child-care-support": 100000,
    "single-parent-support": 210000,
    "youth-employment": 250000,
  };

  const total = services.reduce((sum, s) => sum + (benefitMap[s.id] || 0), 0);
  if (total === 0) return "서비스별 상이";
  return `월 최대 ${total.toLocaleString("ko-KR")}원 상당`;
}

export const REGIONS = [
  "서울특별시",
  "부산광역시",
  "대구광역시",
  "인천광역시",
  "광주광역시",
  "대전광역시",
  "울산광역시",
  "세종특별자치시",
  "경기도",
  "강원도",
  "충청북도",
  "충청남도",
  "전라북도",
  "전라남도",
  "경상북도",
  "경상남도",
  "제주특별자치도",
];

export const HOUSEHOLD_TYPES = [
  { value: "single", label: "1인 가구" },
  { value: "couple", label: "부부 가구" },
  { value: "family", label: "자녀 있는 가구" },
  { value: "single-parent", label: "한부모 가구" },
  { value: "extended", label: "3세대 이상 가구" },
  { value: "other", label: "기타" },
];

export const INCOME_LEVELS = [
  {
    value: "very-low",
    label: "기준 중위소득 30% 이하",
    desc: "약 월 62만원 이하 (1인)",
  },
  {
    value: "low",
    label: "기준 중위소득 50% 이하",
    desc: "약 월 104만원 이하 (1인)",
  },
  {
    value: "medium-low",
    label: "기준 중위소득 100% 이하",
    desc: "약 월 208만원 이하 (1인)",
  },
  {
    value: "medium",
    label: "기준 중위소득 150% 이하",
    desc: "약 월 312만원 이하 (1인)",
  },
  {
    value: "high",
    label: "기준 중위소득 150% 초과",
    desc: "약 월 312만원 초과 (1인)",
  },
];

export const ISSUE_OPTIONS = [
  { value: "unemployment", label: "실직 / 구직 중", icon: "💼" },
  { value: "housing", label: "주거 불안정", icon: "🏠" },
  { value: "medical", label: "의료비 부담", icon: "🏥" },
  { value: "education", label: "교육·훈련 필요", icon: "📚" },
  { value: "crisis", label: "갑작스러운 위기 상황", icon: "🚨" },
  { value: "none", label: "해당 없음", icon: "✓" },
];
